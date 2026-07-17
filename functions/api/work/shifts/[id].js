import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import { archive_work_shift_template, update_work_shift_template } from '../../../_lib/work_repository.mjs';
import { current_user_id } from '../../../_lib/auth_repository.mjs';

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Work storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const template = await update_work_shift_template(context.env.DB, current_user_id(context), context.params.id, body, new Date(), { env: context.env });
    return json_response({ success: true, data: template, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Work storage is not configured.', 503);
  try {
    const template = await archive_work_shift_template(context.env.DB, current_user_id(context), context.params.id, new Date(), { env: context.env });
    return json_response({ success: true, data: template, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}
