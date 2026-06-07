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
6. Open the Lifebuddy Pages project settings.
7. Add a D1 database binding with binding name `DB`.
8. Select the D1 database you created.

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
: Timezone for parsing relative dates like today/tomorrow. Defaults to `America/Los_Angeles`.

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

## Future Adapter Plan

The core service accepts normalized incoming messages. Future adapters can convert their provider payloads into that shape and call the same todo service:

- WhatsApp
- SMS
- voice
- web UI
