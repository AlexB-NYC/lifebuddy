import { current_user_id } from '../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import {
  archive_time_abstraction,
  get_time_abstraction,
  update_time_abstraction,
} from '../../_lib/time_abstractions_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Time abstraction storage is not configured.', 503);
  const abstraction = await get_time_abstraction(context.env.DB, current_user_id(context), context.params.id);
  if (!abstraction) return error_response('Time abstraction not found.', 404);
  return json_response({ success: true, data: abstraction, error: null });
}

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Time abstraction storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const abstraction = await update_time_abstraction(context.env.DB, current_user_id(context), context.params.id, body);
    if (!abstraction) return error_response('Time abstraction not found.', 404);
    return json_response({ success: true, data: abstraction, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Time abstraction storage is not configured.', 503);
  const abstraction = await archive_time_abstraction(context.env.DB, current_user_id(context), context.params.id);
  if (!abstraction) return error_response('Time abstraction not found.', 404);
  return json_response({ success: true, data: abstraction, error: null });
}
