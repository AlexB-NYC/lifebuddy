import { current_user_id } from '../../../_lib/auth_repository.mjs';
import { delete_fitness_workout, update_fitness_workout } from '../../../_lib/fitness_repository.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';

function delete_error_response(error) {
  if (error?.code === 'WORKOUT_REFERENCED') {
    return json_response({
      success: false,
      data: null,
      error: 'WORKOUT_REFERENCED',
      message: error.message,
      referenced_by: error.referenced_by || [],
      actions: error.actions || ['delete_references', 'keep_standalone', 'cancel'],
    }, { status: 409 });
  }
  const status = /not found|already deleted/i.test(error?.message || '') ? 404 : 400;
  return error_response(error.message, status);
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);
  try {
    const result = await delete_fitness_workout(context.env.DB, current_user_id(context), context.params.id);
    return json_response({ success: true, data: result, error: null });
  } catch (error) {
    return delete_error_response(error);
  }
}

async function update_request(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const workout = await update_fitness_workout(context.env.DB, current_user_id(context), context.params.id, body);
    return json_response({ success: true, data: workout, error: null });
  } catch (error) {
    const status = /not found|deleted/i.test(error?.message || '') ? 404 : 400;
    return error_response(error.message, status);
  }
}

export const onRequestPatch = update_request;
export const onRequestPut = update_request;
