# Telegram reminders

LifeBuddy stores per-entry Telegram reminders in `telegram_reminders`. Apply migrations with `npm run d1:migrate:local` or `npm run d1:migrate:remote`.

## Deployment model

LifeBuddy uses two Cloudflare deployments:

- **Pages app**: configured by the root `wrangler.toml`, deployed by the existing Cloudflare Pages Git integration. This config keeps `pages_build_output_dir = "public"`, the existing `DB` D1 binding, the existing R2 bucket, and Pages variables.
- **Reminder dispatcher**: configured by `wrangler.reminder-worker.toml`, deployed as the standalone Worker `lifebuddy-reminder-worker`. It uses `src/reminder_worker.mjs`, the same `DB` D1 database binding, `APP_TIMEZONE`, and a one-minute Cron Trigger. It intentionally does not include `pages_build_output_dir` or the Pages-only R2 binding.

The standalone reminder Worker needs its own Telegram secret. A token configured for the Pages project is not automatically available to a separate Worker. Configure it with:

```sh
wrangler secret put TELEGRAM_BOT_TOKEN --config wrangler.reminder-worker.toml
```

Never commit the Telegram bot token.

## Local and deployment commands

- Pages local dev remains `npm run dev`.
- Reminder Worker local dev is `npm run dev:reminder-worker`.
- Reminder Worker bundle/config validation is `npm run validate:reminder-worker`.
- Reminder Worker deployment is `npm run deploy:reminder-worker`.

Do not deploy the reminder Worker for preview branches. There should be one intended production dispatcher so multiple cron workers do not race to send the same reminders.

## Safe production activation order

1. Apply migration `0030_telegram_reminders.sql` with `npm run d1:migrate:remote`.
2. Confirm the normal Pages deployment succeeds using the root `wrangler.toml`.
3. Configure the standalone Worker secret: `wrangler secret put TELEGRAM_BOT_TOKEN --config wrangler.reminder-worker.toml`.
4. Deploy the standalone reminder Worker: `npm run deploy:reminder-worker`.
5. Verify the one-minute Cron Trigger exists for `lifebuddy-reminder-worker` in Cloudflare.
6. Create one controlled test reminder and confirm exactly one Telegram message is sent.
7. Confirm repeated cron invocations do not normally duplicate delivery.

Cloudflare Cron Trigger changes may take time to propagate.

Dispatch is best-effort idempotent: each due reminder is claimed with a conditional D1 update before sending. A process crash after Telegram accepts a message but before D1 records `sent` can still allow a retry.
