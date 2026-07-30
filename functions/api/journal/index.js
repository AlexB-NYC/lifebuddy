import { get_app_timezone, add_days_to_date_string, to_local_date_string } from '../../_lib/date_utils.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { parse_journal_input } from '../../_lib/journal_parser.mjs';
import { create_journal_entry, has_db, list_journal_entries, normalize_entry_type } from '../../_lib/journal_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';
import { list_time_abstractions } from '../../_lib/time_abstractions_repository.mjs';
import { normalize_hhmm } from '../../_lib/time_format.mjs';

function clean_optional_text(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const next = String(value).trim();
  return next ? next : null;
}

function map_query_filters(url, context) {
  const params = url.searchParams;
  const timezone = get_app_timezone(context.env);
  const today = to_local_date_string(new Date(), timezone);
  const filters = { user_id: current_user_id(context), order: 'feed' };

  if (params.get('status')) filters.status = params.get('status');
  if (params.get('kind')) filters.kind = params.get('kind');
  if (params.get('entry_type')) filters.entry_type = params.get('entry_type');
  if (params.get('entry_date')) filters.entry_date = params.get('entry_date');
  if (['all', 'active', 'visible'].includes(params.get('snoozed'))) filters.snoozed = params.get('snoozed');
  if (params.get('today') === '1' || params.get('today') === 'true') filters.entry_date = today;
  if (params.get('tomorrow') === '1' || params.get('tomorrow') === 'true') {
    filters.entry_date = add_days_to_date_string(today, 1);
  }

  return filters;
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);
  const url = new URL(context.request.url);
  const filters = map_query_filters(url, context);
  let entries = await list_journal_entries(context.env.DB, filters);
  if (!url.searchParams.get('status')) entries = entries.filter((entry) => entry.status !== 'cancelled');
  return json_response({ success: true, data: entries, error: null });
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);

  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  const timezone = get_app_timezone(context.env);
  const raw_text = clean_optional_text(body.text || body.raw_text);
  const time_abstractions = await list_time_abstractions(context.env.DB, current_user_id(context), { include_disabled: false });
  let parsed = null;
  try {
    parsed = raw_text ? parse_journal_input(raw_text, { timezone, time_abstractions }) : null;
  } catch (error) {
    return error_response(error.message || 'Journal input could not be parsed.', 400);
  }
  const title = clean_optional_text(body.title || body.name || parsed?.title);
  if (!title) return error_response('Title is required.', 400);

  const created_at = new Date().toISOString();
  const parsed_entry_date = clean_optional_text(parsed?.entry_date ?? parsed?.due_date);
  const resolved_entry_date = clean_optional_text(body.entry_date ?? parsed_entry_date);
  const resolved_end_date = clean_optional_text(body.end_date ?? parsed?.end_date);
  if (resolved_end_date && !resolved_entry_date) {
    return error_response('A start date is required when an end date is provided.', 400);
  }
  const requested_entry_type = clean_optional_text(body.entry_type ?? parsed?.entry_type) || 'event';
  const has_temporal_input = Boolean(
    resolved_entry_date
    || resolved_end_date
    || clean_optional_text(body.start_time ?? parsed?.start_time ?? parsed?.due_start_time ?? parsed?.due_time)
    || clean_optional_text(body.end_time ?? parsed?.end_time)
    || body.duration_minutes
    || parsed?.duration_minutes
    || parsed?.due_duration_minutes
    || clean_optional_text(body.start_at ?? parsed?.start_at ?? parsed?.due_at)
    || clean_optional_text(body.end_at ?? parsed?.end_at)
    || clean_optional_text(body.time_abstraction_id ?? parsed?.time_abstraction_id)
    || clean_optional_text(body.time_abstraction_name ?? parsed?.time_abstraction_name)
  );
  const has_entry_time = Boolean(
    body.entry_date
    || body.end_date
    || body.start_time
    || body.end_time
    || body.duration_minutes
    || body.entry_type === 'todo'
    || parsed?.kind === 'entry',
  );
  const requested_kind = clean_optional_text(body.kind ?? parsed?.kind) || (has_entry_time ? 'entry' : 'note');
  const is_dateless_todo = requested_kind === 'entry' && requested_entry_type === 'todo' && !has_temporal_input;
  const entry = {
    id: crypto.randomUUID(),
    user_id: current_user_id(context),
    kind: requested_kind,
    entry_type: requested_entry_type,
    title,
    body: clean_optional_text(body.body ?? body.notes ?? body.description ?? parsed?.body ?? parsed?.notes) ?? null,
    status: clean_optional_text(body.status) || 'open',
    priority: clean_optional_text(body.priority ?? parsed?.priority) || 'normal',
    entry_date: resolved_entry_date || (is_dateless_todo ? null : to_local_date_string(new Date(), timezone)),
    end_date: resolved_end_date ?? null,
    start_time: normalize_hhmm(clean_optional_text(body.start_time ?? parsed?.start_time) ?? null),
    end_time: normalize_hhmm(clean_optional_text(body.end_time ?? parsed?.end_time) ?? null),
    duration_minutes: body.duration_minutes ?? parsed?.duration_minutes ?? null,
    timezone,
    source: clean_optional_text(body.source) || (raw_text ? 'api' : 'web'),
    raw_input: raw_text,
    source_timezone: clean_optional_text(body.source_timezone ?? parsed?.source_timezone) ?? null,
    start_at: clean_optional_text(body.start_at ?? parsed?.start_at) ?? null,
    end_at: clean_optional_text(body.end_at ?? parsed?.end_at) ?? null,
    created_at,
    updated_at: created_at,
    completed_at: null,
    time_abstraction_id: clean_optional_text(body.time_abstraction_id ?? parsed?.time_abstraction_id) ?? null,
    time_abstraction_name: clean_optional_text(body.time_abstraction_name ?? parsed?.time_abstraction_name) ?? null,
    tags: body.tags ?? body.tag_names ?? parsed?.tags,
  };

  if (!['entry', 'note'].includes(entry.kind)) return error_response('Journal kind must be entry or note.', 400);
  try {
    entry.entry_type = normalize_entry_type(entry.entry_type, entry);
  } catch (error) {
    return error_response(error.message, 400);
  }
  if (entry.status === 'done' && entry.entry_type !== 'todo') return error_response('Only To-Dos can be completed.', 400);

  let created;
  try {
    created = await create_journal_entry(context.env.DB, { ...entry, reminders: body.reminders }, { env: context.env });
  } catch (error) {
    return error_response(error.message, 400);
  }
  return json_response({ success: true, data: created, error: null }, { status: 201 });
}
