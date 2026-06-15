# Lifebuddy V1 Telegram Todos

## What V1 Does

Lifebuddy v1 accepts private Telegram bot messages, parses simple natural-language todo text deterministically, stores todos in Cloudflare D1, and replies with a confirmation. Telegram is only an adapter; the core todo service accepts a normalized incoming message shape so WhatsApp, SMS, voice, or web adapters can be added later.

V1 does not use paid LLM APIs and does not implement reminders, recurring todos, WhatsApp, SMS, email intake, voice input, or calendar sync.

## Cloudflare D1 Setup In The Web UI

1. Open the Cloudflare dashboard.
2. Go to Workers & Pages, then D1.
3. Create a D1 database for Lifebuddy.
4. Open the D1 database console.
5. Copy and run the SQL from `migrations/0001_initial_todos.sql`.
6. Copy and run the SQL from `migrations/0002_tags.sql`.
7. Copy and run the SQL from `migrations/0006_finances.sql` if you want Telegram finance entries.
8. Open the Lifebuddy Pages project settings.
9. Add a D1 database binding with binding name `DB`.
10. Select the D1 database you created.

The binding name must be exactly `DB`.

## Cloudflare Pages Environment Variables

Set these in the Lifebuddy Pages project dashboard. Do not commit real values.

`TELEGRAM_BOT_TOKEN`
: Bot token from BotFather. Required only for live Telegram replies.

`TELEGRAM_WEBHOOK_SECRET`
: Long random secret used to validate Telegram's `X-Telegram-Bot-Api-Secret-Token` header.

`TELEGRAM_ALLOWED_USER_IDS`
: Comma-separated numeric Telegram user IDs allowed to use the bot, for example `123456789,987654321`.

`DEFAULT_USER_ID`
: MVP Lifebuddy user ID. Defaults to `default` when unset.

`APP_TIMEZONE`
: Timezone for parsing relative dates and storing parsed times. Set this to `America/Anchorage` for the current Lifebuddy deployment. The code defaults to `America/Los_Angeles` if unset.

## Telegram BotFather Setup

1. Open Telegram and message `@BotFather`.
2. Use `/newbot`.
3. Follow the prompts to choose a bot name and username.
4. Store the bot token securely.
5. Add the bot token to Cloudflare Pages as `TELEGRAM_BOT_TOKEN`.

## Telegram Webhook Setup

Use Telegram's `setWebhook` endpoint with the deployed Pages URL ending in `/api/telegram/webhook`.

Example JSON request body:

```json
{
  "url": "https://your-lifebuddy-site.pages.dev/api/telegram/webhook",
  "secret_token": "your-long-random-secret",
  "allowed_updates": ["message"],
  "drop_pending_updates": true
}
```

Send that body to:

```text
https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook
```

Do not put real tokens or secrets in source control.

## Getting Your Telegram User ID

`TELEGRAM_ALLOWED_USER_IDS` requires numeric Telegram user IDs, not `@username` handles.

Options:

- Message the bot once and check safe Cloudflare logs for the numeric `from.id` if you temporarily add a safe diagnostic.
- Use a Telegram user ID helper bot, then copy the numeric ID into `TELEGRAM_ALLOWED_USER_IDS`.

## Local Testing

Local tests do not require live Telegram credentials or a live D1 instance. They use a fake D1 binding.

Run:

```sh
npm test
```

The Telegram webhook route does not crash when `TELEGRAM_BOT_TOKEN` is missing. It logs that it would send a reply and returns success.

Parser endpoint example:

```sh
curl -X POST http://localhost:8788/api/todos/parse \
  -H 'content-type: application/json' \
  -d '{"text":"remind me to pay rent Friday"}'
```

Webhook sample:

```sh
curl -X POST http://localhost:8788/api/telegram/webhook \
  -H 'content-type: application/json' \
  -H 'X-Telegram-Bot-Api-Secret-Token: your-long-random-secret' \
  -d '{
    "update_id": 1000,
    "message": {
      "message_id": 2000,
      "date": 1780833600,
      "chat": { "id": 3000, "type": "private" },
      "from": { "id": 123456789, "first_name": "Alex" },
      "text": "remind me to pay rent Friday"
    }
  }'
```

## Date And Time Parsing

The parser is deterministic and uses `APP_TIMEZONE` as the destination timezone. Parsed `due_date` values are stored as `YYYY-MM-DD` in `APP_TIMEZONE`, and explicit parsed `due_time` values are stored as `HH:mm` in `APP_TIMEZONE`.

Examples:

- `remind me to pay rent Friday`
- `call the dentist tomorrow morning`
- `Call GOAT at 7am tomorrow morning`
- `I have a call tomorrow with GOAT at 7am, Alaska time`
- `I have a call with Ex Machina at 3pm NY time`
- `I have a call with Ex Machina at 3pm NY time, 11am Alaska time`
- `finish deck by 10 a.m. on Thursday for the ACME project`

Supported clock formats include:

- Compact AM/PM: `9a`, `9p`, `9:30a`, `9:30p`
- Standard AM/PM: `7am`, `7 pm`, `7:00am`, `7:30 PM`
- Period AM/PM: `10 a.m.`, `9:30 p.m.`, `9:30 a. m.`
- `15:00`
- `noon`, `midnight`
- `@ 7am`, `at 7am`, `by 5pm`, `due at 11am`
- Natural meridiem phrases: `in the morning`, `in the afternoon`, `in the evening`, `at night`

Configurable semantic time abstractions are also supported. Built-ins include `morning`, `afternoon`, `evening`, and `lunch`/`lunchtime`; users can edit their start times, durations, and aliases from Settings -> Calendar Config. Examples:

- `Need to respond to Datamoon email tomorrow morning for GOAT`
- `Need to call Bob at lunch`
- `Pay bill lunchtime`
- `Send invoice tomorrow afternoon`

Abstraction-based todos keep the semantic label in confirmations and the web UI, such as `(2026-06-15 morning)`. They do not trigger the AM/PM prompt.

Supported date formats include:

- `today`, `tomorrow`, `tonight`
- `Friday`, `this Friday`, `next Friday`
- `Monday morning`, `tomorrow morning`, `tomorrow afternoon`, `tomorrow evening`
- `June 12`, `Jun 12`, `June 12th`
- `6/12`, `6/12/2026`, `2026-06-12`

Supported timezone aliases:

- Alaska: `Alaska time`, `AK time`, `AK`, `AKST`, `AKDT`, `Anchorage time`
- Arizona: `AZ time`, `Arizona time`, `Phoenix time`
- New York/Eastern: `NY time`, `NYC time`, `New York time`, `Eastern time`, `ET`, `EST`, `EDT`
- Pacific: `Pacific time`, `PT`, `PST`, `PDT`, `LA time`, `Los Angeles time`
- Central: `Central time`, `CT`
- Mountain: `Mountain time`, `MT`
- Hawaii: `Hawaii time`, `HST`, `Honolulu time`
- Atlantic/Puerto Rico: `Atlantic time`, `AST`, `Puerto Rico time`, `PR time`
- UTC/GMT: `UTC`, `GMT`
- City/country examples: `London time`, `UK time`, `Dubai time`, `Japan time`, `Tokyo time`, `Thailand time`, `Vietnam time`, `Singapore time`, `Sydney time`, `Toronto time`

If a time includes a source timezone, Lifebuddy interprets that local source date/time and converts it to `APP_TIMEZONE` using IANA timezone rules. For example, with `APP_TIMEZONE=America/Anchorage`, `3pm NY time` is stored as `11:00` during US daylight saving time.

Timezone phrases can appear after a comma or alongside the date:

- `Call Adam at 9:30 AZ time on Saturday`
- `Meeting at 3pm London time tomorrow`
- `Call team at 10am Dubai time`
- `Saturday at 9:30 Arizona time`
- `9:30 Saturday, AZ time`

Some location phrases cover multiple timezones. Telegram will ask a follow-up question before creating the todo:

```text
Which time zone?
1 - Eastern (America/New_York)
2 - Central (America/Chicago)
3 - Mountain (America/Denver)
4 - Arizona (America/Phoenix)
5 - Pacific (America/Los_Angeles)
6 - Alaska (America/Anchorage)
7 - Hawaii (Pacific/Honolulu)
8 - Atlantic / Puerto Rico (America/Puerto_Rico)
```

For example, `Call at 9 US time` prompts for a US timezone. `Canada time`, `Australia time`, `Brazil time`, `Mexico time`, `Russia time`, `Indonesia time`, and `Greenland time` also prompt because those regions span multiple timezones. Reply with the number, a supported abbreviation such as `ET` or `PT`, or the option label such as `Eastern`. If the time itself is also missing AM/PM for a future date, Lifebuddy asks the timezone question first, then asks:

```text
AM or PM?
1 - AM
2 - PM
```

If a time has no date, Lifebuddy assumes today when the app-local time has not passed yet. If that time has already passed, it assumes tomorrow and adds a parser warning.

If AM/PM is omitted but a phrase such as `in the morning`, `in the afternoon`, `in the evening`, or `at night` is attached to a numeric time, Lifebuddy uses that phrase to resolve the time and removes the phrase from the todo title. If a configured abstraction such as `morning` or `lunch` is used without a numeric time, Lifebuddy stores the semantic label and configured time window. If AM/PM cannot be inferred for a future date, Telegram asks:

```text
AM or PM?
1 - AM
2 - PM
```

Multiple equivalent time mentions are accepted. For example, `3pm NY time, 11am Alaska time` stores `11:00` in `America/Anchorage` and does not warn when both times resolve to the same instant. If multiple time mentions conflict, Lifebuddy uses the app-timezone candidate when present, otherwise the first candidate, and adds a parser warning.

Configurable time abstractions require `migrations/0014_time_abstractions.sql`. Date-only values remain date-only; exact timestamps use timezone-aware fields.

## Tags

Todos can have tags. The web UI shows tags as small chips on each todo card. Use the inline `add tag` link after the chips; press Enter to save or Escape/blur to cancel. A typed value like `conditioning, running` creates two tags. Hover a tag chip on desktop and click its small `x` to remove that tag from that todo. Todo API responses include a `tags` array with `{ id, name, slug }` objects.

Telegram-created todos create tags from text after the final standalone word `for`:

- `finish deck by 10 a.m. on Thursday for the ACME project` creates tag `ACME`.
- `GOAT executive team call at 7am for GOAT` creates tag `GOAT`.
- `finish workout plan for personal fitness` creates tag `personal fitness`.
- `prep gear list for mountaineering project` creates tag `mountaineering`.
- `Run at 9:30am for conditioning, running` creates tags `conditioning` and `running`.
- `call Bob for advice` creates tag `advice`.

The parser uses the final standalone `for` so words like `forecast`, `before`, and `therefore` are not tag delimiters. Commas split multiple tags, and empty tag fragments are ignored. If any parsed tag ends with the final word `project`, that word is removed. The word `project` is not globally stripped from manually entered tags.

## Finance Messages

Telegram also supports one-off finance journal entries when the message starts with a supported finance verb and a valid amount.

Expense examples:

- `spent $5 on pizza`
- `spent 12.50 at Starbucks`
- `spent $23.10 with groceries`

Income examples:

- `received $500 from paycheck`
- `got 20 from refund`
- `earned 75 from coaching`

Finance entries use today's local date in `APP_TIMEZONE`, the default bank account, and the system Uncategorized Expense or Uncategorized Income account. Lifebuddy stores them as balanced journal entries and replies with the amount, description, date, and projected balance.

Finance parsing is intentionally narrow so it does not steal normal todo messages. Messages that do not begin with `spent`, `received`, `got`, or `earned` plus a valid money amount continue through the todo parser.

## Supported Commands

- `/start`
- `/help`
- `list` or `/list`
- `list today` or `/today`
- `list tomorrow` or `/tomorrow`
- `done 1` or `/done 1`
- `delete 1` or `/delete 1`

Numbered `done` and `delete` actions use the current deterministic open-list order: due date, due time, then creation time. V1 does not persist per-chat list context, so `done 1` always applies to the first item in the open list, not the last filtered list.

## Known Limitations

- Deterministic parser only.
- No reminder notifications yet.
- No recurring tasks.
- No calendar sync.
- No WhatsApp or SMS yet.
- No email intake.
- Simple single-user mapping through `DEFAULT_USER_ID`.
- Duplicate Telegram retries do not create duplicate todos, but duplicate responses are not replayed exactly.
- Date/time parsing is deterministic and intentionally limited to supported phrases and timezone aliases.

## Future Adapter Plan

The core service accepts normalized incoming messages. Future adapters can convert their provider payloads into that shape and call the same todo service:

- WhatsApp
- SMS
- voice
- web UI
