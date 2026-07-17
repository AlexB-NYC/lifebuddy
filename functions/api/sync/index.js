import { compare_date_strings, get_app_timezone, to_local_date_string } from '../../_lib/date_utils.mjs';
import { error_response, json_response } from '../../_lib/http.mjs';
import { list_calendar_range } from '../../_lib/calendar_repository.mjs';
import {
  list_finance_accounts,
  list_finance_entries,
  list_recurring_templates,
  finance_overview,
  projected_balances,
} from '../../_lib/finance_repository.mjs';
import { has_db, list_journal_entries } from '../../_lib/journal_repository.mjs';
import { latest_sync_cursor, list_sync_changes } from '../../_lib/sync_repository.mjs';
import { list_work_employers, list_work_shift_occurrences, list_work_shift_templates } from '../../_lib/work_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';

const SYNC_LIMIT = 500;

function is_date_string(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function date_string(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function add_days(date, offset) {
  const [year, month, day] = date.split('-').map(Number);
  return date_string(new Date(Date.UTC(year, month - 1, day + offset)));
}

function default_range() {
  const today = date_string(new Date());
  return {
    start: today.slice(0, 8) + '01',
    end: add_days(today, 60),
  };
}

function range_days(start, end) {
  const [start_year, start_month, start_day] = start.split('-').map(Number);
  const [end_year, end_month, end_day] = end.split('-').map(Number);
  return Math.round((Date.UTC(end_year, end_month - 1, end_day) - Date.UTC(start_year, start_month - 1, start_day)) / 86400000) + 1;
}

function range_from_params(url, prefix, fallback = default_range()) {
  const start = url.searchParams.get(`${prefix}_start`) || fallback.start;
  const end = url.searchParams.get(`${prefix}_end`) || fallback.end;
  if (!is_date_string(start) || !is_date_string(end)) throw new Error(`${prefix} range must use YYYY-MM-DD dates.`);
  if (compare_date_strings(start, end) > 0) throw new Error(`${prefix} start must be before or equal to end.`);
  if (range_days(start, end) > 370) throw new Error(`${prefix} range is too large.`);
  return { start, end };
}

async function bootstrap_payload(db, current_user_id, url, env = {}) {
  const calendar_range = range_from_params(url, 'calendar');
  const finance_range = range_from_params(url, 'finance');
  const work_range = range_from_params(url, 'work', calendar_range);
  const today = to_local_date_string(new Date(), get_app_timezone(env));
  const [journal_entries, calendar_days, calendar_balances, accounts, entries, recurring, balances, overview, employers, work_templates, work_occurrences, cursor] = await Promise.all([
    list_journal_entries(db, { user_id: current_user_id }),
    list_calendar_range(db, {
      user_id: current_user_id,
      start_date: calendar_range.start,
      end_date: calendar_range.end,
    }),
    projected_balances(db, {
      user_id: current_user_id,
      start_date: calendar_range.start,
      end_date: calendar_range.end,
    }),
    list_finance_accounts(db, current_user_id),
    list_finance_entries(db, {
      user_id: current_user_id,
      start_date: finance_range.start,
      end_date: finance_range.end,
    }),
    list_recurring_templates(db, current_user_id),
    projected_balances(db, {
      user_id: current_user_id,
      start_date: finance_range.start,
      end_date: finance_range.end,
    }),
    finance_overview(db, {
      user_id: current_user_id,
      today,
      days: 30,
    }),
    list_work_employers(db, current_user_id),
    list_work_shift_templates(db, current_user_id),
    list_work_shift_occurrences(db, {
      user_id: current_user_id,
      start_date: work_range.start,
      end_date: work_range.end,
      include_archived: false,
    }),
    latest_sync_cursor(db, current_user_id),
  ]);

  return {
    server_time: new Date().toISOString(),
    ...cursor,
    cache_schema_version: 7,
    snapshots: {
      journal: journal_entries.filter((entry) => entry.status !== 'cancelled'),
      calendar: {
        range: calendar_range,
        days: calendar_days,
        finance_balances: calendar_balances.balances || [],
      },
      finances: {
        range: {
          start_date: finance_range.start,
          end_date: finance_range.end,
        },
        accounts,
        entries,
        recurring,
        balances: balances.balances || [],
        overview,
      },
      work: {
        range: {
          start_date: work_range.start,
          end_date: work_range.end,
        },
        employers,
        templates: work_templates,
        occurrences: work_occurrences,
      },
    },
  };
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Storage is not configured.', 503);

  const url = new URL(context.request.url);
  const current_user = current_user_id(context);
  try {
    if (url.searchParams.get('bootstrap') === '1') {
      return json_response({ success: true, data: await bootstrap_payload(context.env.DB, current_user, url, context.env), error: null });
    }

    const since_id = Number(url.searchParams.get('since_id') || 0);
    const since_at = url.searchParams.get('since_at');
    const changes = await list_sync_changes(context.env.DB, {
      user_id: current_user,
      since_id,
      since_at,
      limit: SYNC_LIMIT + 1,
    });
    const cursor = await latest_sync_cursor(context.env.DB, current_user);
    const requires_full_resync = changes.length > SYNC_LIMIT;

    return json_response({
      success: true,
      data: {
        server_time: new Date().toISOString(),
        ...cursor,
        changes: requires_full_resync ? [] : changes,
        requires_full_resync,
      },
      error: null,
    });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
