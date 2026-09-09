import { current_user_id } from '../../../_lib/auth_repository.mjs';
import { error_response, json_response } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import { get_mathematics_progress } from '../../../_lib/mathematics_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Knowledge storage is not configured.', 503);
  try {
    const subject = new URL(context.request.url).searchParams.get('subject');
    const data = await get_mathematics_progress(context.env.DB, current_user_id(context), subject);
    return json_response({ success: true, data, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
