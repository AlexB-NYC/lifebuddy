import { current_user_id } from '../../../_lib/auth_repository.mjs';
import {
  create_nutrition_meal_plan,
  list_nutrition_meal_plans,
} from '../../../_lib/nutrition_repository.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';

function nutrition_date_filters(request) {
  const url = new URL(request.url);
  const date = url.searchParams.get('date');
  if (date) return { date };
  return {
    start_date: url.searchParams.get('start'),
    end_date: url.searchParams.get('end'),
  };
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Nutrition storage is not configured.', 503);
  try {
    const plans = await list_nutrition_meal_plans(
      context.env.DB,
      current_user_id(context),
      nutrition_date_filters(context.request),
    );
    return json_response({ success: true, data: plans, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Nutrition storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const plan = await create_nutrition_meal_plan(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data: plan, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
