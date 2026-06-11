import { error_response, json_response } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/todo_repository.mjs';
import { is_finance_date, projected_balances } from '../../_lib/finance_repository.mjs';

function user_id(env = {}) {
  return env.DEFAULT_USER_ID || 'default';
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  const url = new URL(context.request.url);
  const start = url.searchParams.get('start');
  const end = url.searchParams.get('end');
  if (!is_finance_date(start) || !is_finance_date(end)) return error_response('start and end must be YYYY-MM-DD dates.', 400);

  try {
    const data = await projected_balances(context.env.DB, {
      user_id: user_id(context.env),
      start_date: start,
      end_date: end,
      account_id: url.searchParams.get('account_id') || null,
    });
    return json_response({ success: true, data, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
