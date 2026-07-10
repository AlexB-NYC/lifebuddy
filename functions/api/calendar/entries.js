import { create_calendar_entry, get_calendar_day_detail, upsert_calendar_day } from '../../_lib/calendar_repository.mjs';
import {
  auto_transport_title,
  clean_optional_text,
  clean_time,
  is_calendar_date,
  is_valid_entry_kind,
  sanitize_transport_details,
} from '../../_lib/calendar_validation.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';
import { get_app_timezone } from '../../_lib/date_utils.mjs';

function validate_time_field(body, field) {
  if (body[field] === undefined || body[field] === null || String(body[field]).trim() === '') return undefined;
  return clean_time(body[field]);
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Calendar storage is not configured.', 503);

  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  const date = clean_optional_text(body.date);
  if (!is_calendar_date(date)) return error_response('date must be a YYYY-MM-DD date.', 400);

  const kind = String(body.kind || '').trim().toLowerCase();
  if (!is_valid_entry_kind(kind)) return error_response('Invalid calendar entry kind.', 400);

  const start_time = validate_time_field(body, 'start_time');
  const end_time = validate_time_field(body, 'end_time');
  if (start_time === null || end_time === null) return error_response('Times must use HH:mm format.', 400);

  const mode = clean_optional_text(body.mode) ?? null;
  const origin = clean_optional_text(body.origin) ?? null;
  const destination = clean_optional_text(body.destination) ?? null;
  const title = clean_optional_text(body.title)
    || (kind === 'transport' ? auto_transport_title({ mode, origin, destination }) : null);
  if (!title) return error_response('Title is required.', 400);

  const clean_details = kind === 'transport' ? sanitize_transport_details(body.details, { date, start_time, end_time }) : { details: body.details || null, error: null };
  if (clean_details.error) return error_response(clean_details.error, 400);

  const user_id = current_user_id(context);
  const app_timezone = get_app_timezone(context.env);
  const now = new Date().toISOString();
  const day = await create_calendar_entry(context.env.DB, {
    id: crypto.randomUUID(),
    user_id,
    date,
    kind,
    title,
    start_time: start_time ?? null,
    end_time: end_time ?? null,
    origin,
    destination,
    mode,
    sort_order: Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0,
    details_json: clean_details.details ? JSON.stringify(clean_details.details) : null,
    created_at: now,
    updated_at: now,
    reminders: body.reminders,
  }, { app_timezone, env: context.env });

  if (kind === 'lodging') {
    const refreshed = await upsert_calendar_day(context.env.DB, {
      id: day.id || crypto.randomUUID(),
      user_id,
      date,
      location: day.location,
      lodging_name: title,
      lodging_type: mode || clean_optional_text(body.lodging_type) || day.lodging?.type || null,
      notes: day.notes,
      created_at: now,
      updated_at: now,
    }, { app_timezone });
    return json_response({ success: true, data: refreshed, error: null }, { status: 201 });
  }

  return json_response({ success: true, data: await get_calendar_day_detail(context.env.DB, { user_id, date, app_timezone }), error: null }, { status: 201 });
}
