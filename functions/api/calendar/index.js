import { compare_date_strings } from '../../_lib/date_utils.mjs';
import { error_response, json_response } from '../../_lib/http.mjs';
import { list_calendar_range } from '../../_lib/calendar_repository.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';
import { load_user_settings } from '../../_lib/settings_repository.mjs';

function is_date_string(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function range_days(start, end) {
  const [start_year, start_month, start_day] = start.split('-').map(Number);
  const [end_year, end_month, end_day] = end.split('-').map(Number);
  const start_ms = Date.UTC(start_year, start_month - 1, start_day);
  const end_ms = Date.UTC(end_year, end_month - 1, end_day);
  return Math.round((end_ms - start_ms) / 86400000) + 1;
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Calendar storage is not configured.', 503);

  const url = new URL(context.request.url);
  const start = url.searchParams.get('start');
  const end = url.searchParams.get('end');
  if (!is_date_string(start) || !is_date_string(end)) {
    return error_response('start and end must be YYYY-MM-DD dates.', 400);
  }
  if (compare_date_strings(start, end) > 0) return error_response('start must be before or equal to end.', 400);
  if (range_days(start, end) > 370) return error_response('Calendar range is too large.', 400);

  const user_id = current_user_id(context);
  const settings = await load_user_settings(context.env.DB, user_id);
  const days = await list_calendar_range(context.env.DB, {
    user_id,
    start_date: start,
    end_date: end,
    include_notes_on_grid: Boolean(settings.calendar?.display_notes),
  });

  return json_response({
    success: true,
    data: { start, end, days },
    error: null,
  });
}
