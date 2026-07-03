import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import { delete_journal_entry, get_finance_entry_detail, update_simple_finance_entry } from '../../../_lib/finance_repository.mjs';
import { current_user_id } from '../../../_lib/auth_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  try {
    const entry = await get_finance_entry_detail(context.env.DB, current_user_id(context), context.params.id);
    return json_response({ success: true, data: entry, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const entry = await update_simple_finance_entry(context.env.DB, current_user_id(context), context.params.id, body);
    return json_response({ success: true, data: entry, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  try {
    const entry = await delete_journal_entry(context.env.DB, current_user_id(context), context.params.id);
    return json_response({ success: true, data: entry, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}
