import { error_response, json_response } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/todo_repository.mjs';
import { delete_journal_entry } from '../../../_lib/finance_repository.mjs';

function user_id(env = {}) {
  return env.DEFAULT_USER_ID || 'default';
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  try {
    const entry = await delete_journal_entry(context.env.DB, user_id(context.env), context.params.id);
    return json_response({ success: true, data: entry, error: null });
  } catch (error) {
    return error_response(error.message, /not found/i.test(error.message) ? 404 : 400);
  }
}
