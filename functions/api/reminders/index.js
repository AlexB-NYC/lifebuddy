import { current_user_id } from '../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import { create_reminder, list_reminders_for_entity } from '../../_lib/reminder_service.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Reminder storage is not configured.', 503);
  const url = new URL(context.request.url);
  const entity_type = url.searchParams.get('entity_type');
  const entity_id = url.searchParams.get('entity_id');
  if (!entity_type || !entity_id) return error_response('entity_type and entity_id are required.', 400);
  try {
    const reminders = await list_reminders_for_entity(context.env.DB, current_user_id(context), entity_type, entity_id);
    return json_response({ success: true, data: reminders, error: null });
  } catch (error) {
    return error_response(error.message, /Unsupported/.test(error.message) ? 400 : 404);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Reminder storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const reminder = await create_reminder(context.env.DB, context.env, current_user_id(context), body);
    return json_response({ success: true, data: reminder, error: null }, { status: 201 });
  } catch (error) {
    const status = /not found/i.test(error.message) ? 404 : 400;
    return error_response(error.message, status);
  }
}
