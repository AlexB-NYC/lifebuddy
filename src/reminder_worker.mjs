import { dispatch_due_reminders } from '../functions/_lib/reminder_service.mjs';

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(dispatch_due_reminders(env.DB, env));
  },
};
