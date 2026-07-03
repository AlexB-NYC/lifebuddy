import { error_response, json_response } from '../../../../_lib/http.mjs';
import { has_db } from '../../../../_lib/journal_repository.mjs';
import { get_finance_entry_edit_history } from '../../../../_lib/finance_repository.mjs';
import { current_user_id } from '../../../../_lib/auth_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  try {
    const history = await get_finance_entry_edit_history(context.env.DB, current_user_id(context), context.params.id);
    return json_response({ success: true, data: history, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}
