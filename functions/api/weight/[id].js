import { current_user_id } from '../../_lib/auth_repository.mjs';
import { error_response, json_response } from '../../_lib/http.mjs';
import { delete_weight_entry } from '../../_lib/weight_repository.mjs';

export async function onRequestDelete(context) {
  try {
    const data = await delete_weight_entry(context.env.DB, current_user_id(context), context.params.id);
    if (!data) return error_response('Weight entry not found.', 404);
    return json_response({ success: true, data, error: null });
  } catch (error) {
    return error_response(error.message);
  }
}
