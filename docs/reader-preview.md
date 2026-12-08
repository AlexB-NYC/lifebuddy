# Connect Kit to the LifeBuddy reader

Use the same HTTPS **branch preview hostname** for both browsers. Preview shares the existing LifeBuddy D1 database and R2 file bucket. The reader routes are enabled by the branch's preview configuration.

1. In your own browser, open `/reader/access` on the preview. If redirected, sign in normally, then reopen `/reader/access`.
2. Choose **Kit** and the number of days (1–30, default 7), then **Issue access code**. The first issuance creates the reader grant table and its index in the shared D1 database. The page shows the single-use code once. It expires in 15 minutes.
3. Give Kit only the preview URL ending in `/reader`. In Kit’s browser, use **Take over**, enter the code on the LifeBuddy sign-in form yourself, then **Return control**. Keep the owner browser separate. Keep the code out of chat and URLs.
4. Ask Kit to read a familiar upcoming item, then start a fresh Kit task on the same hostname and ask for a different item. After confirming access, tell Kit when to check and what deserves a follow-up. The reader itself schedules nothing.
5. To cut off access, reopen `/reader/access` in your owner browser and choose **Revoke access**. The next page request and file download check the grant again. Issue a fresh code after expiry or if Kit clears its browser state. Content already displayed or downloaded cannot be recalled.

## Coverage

| Organizer area | Reader views |
| --- | --- |
| Calendar | Daily agenda by date, locations, lodging, notes, entries and travel details |
| Journal and todos | Notes and bodies, events, multi-day dates, open/completed todos, snoozes, tags and tag assignments |
| Reminders | Schedules, attempts, delivery status and dates |
| Finances | Accounts, ledger, debit/credit lines and memos, recurring rules, skips and overrides, daily balances and projections, edit history and before/after values |
| Work | Employers, notes, active/archived shift schedules, skips, moved/edited shifts and daily occurrences |
| Health | Exercises, workouts, blocks, exercise prescriptions, scheduled/completed workouts, foods, daily logs and totals, meal plans, items and notes |
| Knowledge | Language cards and both directions of progress, unlocked Spanish forms and progress, Algebra concepts, chapter progress, recorded attempts and all nine chapter PDFs |
| My Files | Active uploads and saved text notes, file metadata and owner-authorized downloads |
| Settings and activity | Display and journal preferences, named times, and structured metadata for account-attributed platform activity |

Physics and Chemistry are placeholders in this checkout. The active Journal supplies todos. The legacy todos table and internal sync, parser, identity, session and Telegram control tables are outside the reader. The platform log screen in the owner app includes global and free-form diagnostics. The reader shows only the signed-in account’s event time, level, source and operation. It omits raw diagnostic bodies, provider errors and internal storage keys.

## Verification

Run `node --test tests/reader*.test.mjs` with Node 22.13+ or 24. The fixtures use an in-memory SQLite database and an in-memory file store. The middleware tests exercise all catalog sections, the grant lifecycle, direct API denials, cross-account relationships, downloads and the normal owner path. Use isolated local storage for fixture tests. On the hosted preview, your grant operations affect the shared database.
