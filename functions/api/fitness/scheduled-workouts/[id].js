import { current_user_id } from '../../../_lib/auth_repository.mjs';
import { delete_scheduled_workout, update_scheduled_workout } from '../../../_lib/fitness_repository.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  try {
    const workout = await update_scheduled_workout(
      context.env.DB,
      current_user_id(context),
      context.params.id,
      body,
      new Date(),
      { env: context.env },
    );
    return json_response({ success: true, data: workout, error: null });
  } catch (error) {
    const status = /not found/i.test(error?.message || '') ? 404 : 400;
    const message = /d1_error|sqlite|database/i.test(error?.message || '')
      ? 'Unable to update scheduled workout.'
      : error.message;
    return error_response(status === 404 ? 'Scheduled workout not found.' : message, status);
  }
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);

  try {
    const result = await delete_scheduled_workout(
      context.env.DB,
      current_user_id(context),
      context.params.id,
    );
    return json_response({ success: true, data: result, error: null });
  } catch (error) {
    const status = /not found/i.test(error?.message || '') ? 404 : 400;
    const message = /d1_error|sqlite|database/i.test(error?.message || '')
      ? 'Unable to delete scheduled workout.'
      : error.message;
    return error_response(status === 404 ? 'Scheduled workout not found.' : message, status);
  }
}
