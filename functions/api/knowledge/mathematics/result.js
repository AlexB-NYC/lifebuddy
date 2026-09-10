import { current_user_id } from '../../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import { record_mathematics_result } from '../../../_lib/mathematics_repository.mjs';

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Knowledge storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const data = await record_mathematics_result(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
