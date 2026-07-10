import { compare_date_strings } from '../../../_lib/date_utils.mjs';
import { current_user_id } from '../../../_lib/auth_repository.mjs';
import {
  list_scheduled_workouts,
  schedule_fitness_workout,
  validate_fitness_date,
} from '../../../_lib/fitness_repository.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';

function range_from_url(url) {
  const start_date = validate_fitness_date(url.searchParams.get('start_date'), 'start_date');
  const end_date = validate_fitness_date(url.searchParams.get('end_date'), 'end_date');
  if (compare_date_strings(start_date, end_date) > 0) throw new Error('end_date must be on or after start_date.');
  const [start_year, start_month, start_day] = start_date.split('-').map(Number);
  const [end_year, end_month, end_day] = end_date.split('-').map(Number);
  const days = Math.round((Date.UTC(end_year, end_month - 1, end_day) - Date.UTC(start_year, start_month - 1, start_day)) / 86400000) + 1;
  if (days > 370) throw new Error('Scheduled workout range is too large.');
  return { start_date, end_date };
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);
  try {
    const range = range_from_url(new URL(context.request.url));
    const workouts = await list_scheduled_workouts(context.env.DB, {
      user_id: current_user_id(context),
      ...range,
    });
    return json_response({ success: true, data: workouts, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Fitness storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const workout = await schedule_fitness_workout(context.env.DB, current_user_id(context), body, new Date(), { env: context.env });
    return json_response({ success: true, data: workout, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
