import { get_app_timezone } from '../../_lib/date_utils.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { load_user_settings, save_user_settings } from '../../_lib/settings_repository.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Settings storage is not configured.', 503);
  try {
    const settings = await load_user_settings(context.env.DB, current_user_id(context));
    return json_response({ success: true, data: { ...settings, app_timezone: get_app_timezone(context.env) }, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Settings storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const settings = await save_user_settings(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data: settings, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
