import { dispatch_due_reminders } from '../functions/_lib/reminder_service.mjs';

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(dispatch_due_reminders(env.DB, env));
  },
  async fetch(_request) {
    return new Response('LifeBuddy reminder worker: scheduled trigger only.', { status: 200 });
  },
};
