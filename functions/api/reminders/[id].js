import { current_user_id } from '../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import { delete_reminder, update_reminder } from '../../_lib/reminder_service.mjs';

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Reminder storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const reminder = await update_reminder(context.env.DB, context.env, current_user_id(context), context.params.id, body);
    return json_response({ success: true, data: reminder, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Reminder storage is not configured.', 503);
  const result = await delete_reminder(context.env.DB, current_user_id(context), context.params.id);
  return json_response({ success: true, data: result, error: null });
}
