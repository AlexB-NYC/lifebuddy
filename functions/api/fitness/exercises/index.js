import { current_user_id } from '../../../_lib/auth_repository.mjs';
import { create_fitness_exercise, list_fitness_exercises } from '../../../_lib/fitness_repository.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);
  try {
    const exercises = await list_fitness_exercises(context.env.DB, current_user_id(context));
    return json_response({ success: true, data: exercises, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const exercise = await create_fitness_exercise(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data: exercise, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
