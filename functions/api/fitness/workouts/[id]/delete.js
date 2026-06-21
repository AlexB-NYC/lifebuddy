import { current_user_id } from '../../../../_lib/auth_repository.mjs';
import { delete_fitness_workout } from '../../../../_lib/fitness_repository.mjs';
import { error_response, json_response, read_json } from '../../../../_lib/http.mjs';
import { has_db } from '../../../../_lib/journal_repository.mjs';

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const result = await delete_fitness_workout(context.env.DB, current_user_id(context), context.params.id, {
      reference_action: body.reference_action,
    });
    return json_response({ success: true, data: result, error: null });
  } catch (error) {
    const status = /not found|already deleted/i.test(error?.message || '') ? 404 : 400;
    return error_response(error.message, status);
  }
}
