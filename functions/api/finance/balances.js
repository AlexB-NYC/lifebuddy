import { get_app_timezone, to_local_date_string } from '../../_lib/date_utils.mjs';
import { error_response, json_response } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import { is_finance_date, normalize_finance_date_range, projected_balances } from '../../_lib/finance_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  const url = new URL(context.request.url);
  const today = url.searchParams.get('today') || to_local_date_string(new Date(), get_app_timezone(context.env));
  if (!is_finance_date(today)) return error_response('today must be a YYYY-MM-DD date.', 400);

  try {
    const range = normalize_finance_date_range({
      start_date: url.searchParams.get('start') || null,
      end_date: url.searchParams.get('end') || null,
      today,
      days: Number(url.searchParams.get('days') || 30),
    });
    const data = await projected_balances(context.env.DB, {
      user_id: current_user_id(context),
      start_date: range.start_date,
      end_date: range.end_date,
      account_id: url.searchParams.get('account_id') || null,
    });
    return json_response({ success: true, data, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
