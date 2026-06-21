import { current_user_id } from '../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import {
  create_time_abstraction,
  list_time_abstractions,
} from '../../_lib/time_abstractions_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Time abstraction storage is not configured.', 503);
  try {
    const abstractions = await list_time_abstractions(context.env.DB, current_user_id(context));
    return json_response({ success: true, data: abstractions, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Time abstraction storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const abstraction = await create_time_abstraction(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data: abstraction, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
