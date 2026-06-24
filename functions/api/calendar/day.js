import { get_calendar_day_detail, upsert_calendar_day } from '../../_lib/calendar_repository.mjs';
import { clean_optional_text, is_calendar_date } from '../../_lib/calendar_validation.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';
import { get_app_timezone } from '../../_lib/date_utils.mjs';

function date_from_request(request) {
  return new URL(request.url).searchParams.get('date');
}

function has_own(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Calendar storage is not configured.', 503);

  const date = date_from_request(context.request);
  if (!is_calendar_date(date)) return error_response('date must be a YYYY-MM-DD date.', 400);

  const day = await get_calendar_day_detail(context.env.DB, {
    user_id: current_user_id(context),
    date,
    app_timezone: get_app_timezone(context.env),
  });

  return json_response({ success: true, data: day, error: null });
}

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Calendar storage is not configured.', 503);

  const date = date_from_request(context.request);
  if (!is_calendar_date(date)) return error_response('date must be a YYYY-MM-DD date.', 400);

  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  const user_id = current_user_id(context);
  const app_timezone = get_app_timezone(context.env);
  const current = await get_calendar_day_detail(context.env.DB, { user_id, date, app_timezone });
  const now = new Date().toISOString();

  const day = await upsert_calendar_day(context.env.DB, {
    id: current.id || crypto.randomUUID(),
    user_id,
    date,
    location: has_own(body, 'location') ? clean_optional_text(body.location) : current.explicit_location,
    lodging_name: has_own(body, 'lodging_name') || body.lodging
      ? clean_optional_text(body.lodging_name ?? body.lodging?.name)
      : current.lodging?.name ?? null,
    lodging_type: has_own(body, 'lodging_type') || body.lodging
      ? clean_optional_text(body.lodging_type ?? body.lodging?.type)
      : current.lodging?.type ?? null,
    notes: has_own(body, 'notes') ? clean_optional_text(body.notes) : current.notes,
    created_at: current.id ? now : now,
    updated_at: now,
  }, { app_timezone });

  return json_response({ success: true, data: day, error: null });
}
