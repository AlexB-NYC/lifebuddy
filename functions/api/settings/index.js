import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { load_user_settings, save_user_settings } from '../../_lib/settings_repository.mjs';
import { has_db } from '../../_lib/todo_repository.mjs';

function user_id(env = {}) {
  return env.DEFAULT_USER_ID || 'default';
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Settings storage is not configured.', 503);
  try {
    const settings = await load_user_settings(context.env.DB, user_id(context.env));
    return json_response({ success: true, data: settings, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Settings storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const settings = await save_user_settings(context.env.DB, user_id(context.env), body);
    return json_response({ success: true, data: settings, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
