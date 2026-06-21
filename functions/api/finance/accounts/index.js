import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import { create_finance_account, list_finance_accounts } from '../../../_lib/finance_repository.mjs';
import { current_user_id } from '../../../_lib/auth_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  try {
    const accounts = await list_finance_accounts(context.env.DB, current_user_id(context));
    return json_response({ success: true, data: accounts, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const account = await create_finance_account(context.env.DB, current_user_id(context), body);
    return json_response({ success: true, data: account, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
