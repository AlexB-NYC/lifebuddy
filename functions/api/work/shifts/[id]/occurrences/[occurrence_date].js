import { error_response, json_response, read_json } from '../../../../../_lib/http.mjs';
import { has_db } from '../../../../../_lib/journal_repository.mjs';
import { upsert_work_shift_occurrence_override } from '../../../../../_lib/work_repository.mjs';
import { current_user_id } from '../../../../../_lib/auth_repository.mjs';

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Work storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const occurrence = await upsert_work_shift_occurrence_override(
      context.env.DB,
      current_user_id(context),
      context.params.id,
      context.params.occurrence_date,
      body,
    );
    return json_response({ success: true, data: occurrence, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}
