import { create_telegram_link_code, current_user_id, telegram_setup_payload } from '../../_lib/auth_repository.mjs';
import { error_response, json_response } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Authentication storage is not configured.', 503);
  if (!context.data?.current_user) return error_response('Authentication required.', 401);
  try {
    const telegram = await create_telegram_link_code(context.env.DB, current_user_id(context), new Date());
    return json_response({
      success: true,
      data: telegram_setup_payload({ ...telegram, env: context.env }),
      error: null,
    });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
