import { get_app_timezone, to_local_date_string } from '../../../_lib/date_utils.mjs';
import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import {
  create_loan_finance_entry,
  create_external_savings_entry,
  create_finance_transfer,
  create_reconciliation_entry,
  create_simple_finance_entry,
  is_finance_date,
  list_finance_entries,
  normalize_finance_date_range,
} from '../../../_lib/finance_repository.mjs';
import { current_user_id } from '../../../_lib/auth_repository.mjs';

function has_db(env = {}) {
  return !!env.DB;
}

function default_date(env = {}) {
  return to_local_date_string(new Date(), get_app_timezone(env));
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  const url = new URL(context.request.url);
  const today = url.searchParams.get('today') || default_date(context.env);
  if (!is_finance_date(today)) return error_response('today must be a YYYY-MM-DD date.', 400);

  try {
    const range = normalize_finance_date_range({
      start_date: url.searchParams.get('start') || null,
      end_date: url.searchParams.get('end') || null,
      today,
      days: Number(url.searchParams.get('days') || 30),
    });
    const entries = await list_finance_entries(context.env.DB, {
      user_id: current_user_id(context),
      start_date: range.start_date,
      end_date: range.end_date,
    });
    return json_response({ success: true, data: entries, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Finance storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  try {
    const entry_kind = body.entry_kind || body.kind;
    const entry_input = {
      user_id: current_user_id(context),
      amount_cents: body.amount_cents,
      amount: body.amount,
      entry_date: body.entry_date || body.date || default_date(context.env),
      description: body.description,
      bank_account_id: body.bank_account_id,
      account_name: body.account_name,
      source: body.source || 'web',
      raw_input: body.raw_input || null,
      tags: body.tags,
      tag_names: body.tag_names,
    };
    let entry;
    if (entry_kind === 'loan') {
      entry = await create_loan_finance_entry(context.env.DB, {
        ...entry_input,
        principal_cents: body.principal_cents,
        due_date: body.due_date,
        lender: body.lender || body.borrowed_from || body.description,
        charge: body.charge || body.interest_fee || body.fee || body.interest,
      });
    } else if (entry_kind === 'reconciliation') {
      entry = await create_reconciliation_entry(context.env.DB, entry_input);
    } else if (entry_kind === 'transfer') {
      entry = await create_finance_transfer(context.env.DB, {
        ...entry_input,
        source_account_id: body.source_account_id,
        destination_account_id: body.destination_account_id,
      });
    } else if (entry_kind === 'savings_deposit' || entry_kind === 'savings_withdrawal') {
      entry = await create_external_savings_entry(context.env.DB, {
        ...entry_input,
        direction: entry_kind === 'savings_deposit' ? 'deposit' : 'withdrawal',
        savings_account_id: body.savings_account_id || body.bank_account_id,
      });
    } else {
      entry = await create_simple_finance_entry(context.env.DB, {
        ...entry_input,
        entry_kind,
        offset_account_id: body.offset_account_id,
      });
    }
    return json_response({ success: true, data: entry, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
