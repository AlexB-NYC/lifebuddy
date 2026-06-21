import { error_response, json_response, read_json } from '../../../../_lib/http.mjs';
import { has_db } from '../../../../_lib/journal_repository.mjs';
import { set_recurring_skip } from '../../../../_lib/finance_repository.mjs';
import { current_user_id } from '../../../../_lib/auth_repository.mjs';

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const template = await set_recurring_skip(
      context.env.DB,
      current_user_id(context),
      context.params.id,
      body.occurrence_date,
      body.skipped !== false,
    );
    return json_response({
      success: true,
      data: { template_id: template.id, occurrence_date: body.occurrence_date, skipped: body.skipped !== false },
      error: null,
    });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}
