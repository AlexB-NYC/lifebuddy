import { current_user_id } from '../../../_lib/auth_repository.mjs';
import {
  create_nutrition_food,
  list_nutrition_foods,
} from '../../../_lib/nutrition_repository.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Nutrition storage is not configured.', 503);
  try {
    const url = new URL(context.request.url);
    const foods = await list_nutrition_foods(context.env.DB, current_user_id(context), {
      include_archived: url.searchParams.get('include_archived') === '1',
      q: url.searchParams.get('q') || '',
    });
    return json_response({ success: true, data: foods, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Nutrition storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const food = await create_nutrition_food(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data: food, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
