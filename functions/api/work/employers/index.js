import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import { create_work_employer, list_work_employers } from '../../../_lib/work_repository.mjs';
import { current_user_id } from '../../../_lib/auth_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Work storage is not configured.', 503);
  try {
    const employers = await list_work_employers(context.env.DB, current_user_id(context));
    return json_response({ success: true, data: employers, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Work storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const employer = await create_work_employer(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data: employer, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
