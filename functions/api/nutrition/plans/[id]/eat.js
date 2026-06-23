import { current_user_id } from '../../../../_lib/auth_repository.mjs';
import { mark_meal_plan_eaten } from '../../../../_lib/nutrition_repository.mjs';
import { error_response, json_response } from '../../../../_lib/http.mjs';
import { has_db } from '../../../../_lib/journal_repository.mjs';

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Nutrition storage is not configured.', 503);
  try {
    const result = await mark_meal_plan_eaten(context.env.DB, current_user_id(context), context.params.id);
    return json_response({ success: true, data: result, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}
