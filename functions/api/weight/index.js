import { current_user_id } from '../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { create_weight_entry, list_weight_entries } from '../../_lib/weight_repository.mjs';

export async function onRequestGet(context) {
  try {
    const data = await list_weight_entries(context.env.DB, current_user_id(context));
    return json_response({ success: true, data, error: null });
  } catch (error) {
    return error_response(error.message, 500);
  }
}

export async function onRequestPost(context) {
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.');
  try {
    const data = await create_weight_entry(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message);
  }
}
