import { error_response, json_response, read_json } from '../../../_lib/http.mjs';
import { has_db } from '../../../_lib/journal_repository.mjs';
import {
  create_work_shift_template,
  list_work_shift_occurrences,
  list_work_shift_templates,
} from '../../../_lib/work_repository.mjs';
import { current_user_id } from '../../../_lib/auth_repository.mjs';

function is_date_string(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function range_days(start, end) {
  const [start_year, start_month, start_day] = start.split('-').map(Number);
  const [end_year, end_month, end_day] = end.split('-').map(Number);
  return Math.round((Date.UTC(end_year, end_month - 1, end_day) - Date.UTC(start_year, start_month - 1, start_day)) / 86400000) + 1;
}

function include_archived_param(url) {
  return url.searchParams.get('include_archived') === '1';
}

function validate_range(url) {
  const start = url.searchParams.get('start');
  const end = url.searchParams.get('end');
  if (!is_date_string(start) || !is_date_string(end)) throw new Error('start and end must be YYYY-MM-DD dates.');
  if (start > end) throw new Error('end must be on or after start.');
  if (range_days(start, end) > 370) throw new Error('Work range is too large.');
  return { start, end };
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Work storage is not configured.', 503);
  try {
    const url = new URL(context.request.url);
    const range = validate_range(url);
    const include_archived = include_archived_param(url);
    const current_user = current_user_id(context);
    const [templates, occurrences] = await Promise.all([
      list_work_shift_templates(context.env.DB, current_user, { include_archived }),
      list_work_shift_occurrences(context.env.DB, {
        user_id: current_user,
        start_date: range.start,
        end_date: range.end,
        include_archived,
      }),
    ]);
    return json_response({
      success: true,
      data: {
        range: { start_date: range.start, end_date: range.end },
        templates,
        occurrences,
      },
      error: null,
    });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Work storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const template = await create_work_shift_template(context.env.DB, current_user_id(context), body, new Date(), { env: context.env });
    return json_response({ success: true, data: template, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
