# Telegram reminders

LifeBuddy stores per-entry Telegram reminders in `telegram_reminders`. Apply migrations with `npm run d1:migrate:local` or `npm run d1:migrate:remote`.

Cloudflare scheduled delivery uses `src/reminder_worker.mjs` and the cron trigger in `wrangler.toml` (`* * * * *`). The worker requires the existing `DB` D1 binding and `TELEGRAM_BOT_TOKEN` secret. Users must link Telegram so a `user_identities` row exists for provider `telegram`.

Dispatch is best-effort idempotent: each due reminder is claimed with a conditional D1 update before sending. A process crash after Telegram accepts a message but before D1 records `sent` can still allow a retry.
