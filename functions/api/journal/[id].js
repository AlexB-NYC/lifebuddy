import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { get_journal_entry, has_db, normalize_entry_type, update_journal_entry } from '../../_lib/journal_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';
import { load_user_settings } from '../../_lib/settings_repository.mjs';
import { clear_journal_entry_snooze } from '../../_lib/journal_snooze_repository.mjs';
import { normalize_hhmm } from '../../_lib/time_format.mjs';

function clean_optional_text(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const next = String(value).trim();
  return next ? next : null;
}

function normalize_updates(body) {
  const updates = {};
  const field_map = {
    kind: 'kind',
    entry_type: 'entry_type',
    title: 'title',
    name: 'title',
    body: 'body',
    notes: 'body',
    description: 'body',
    status: 'status',
    priority: 'priority',
    entry_date: 'entry_date',
    end_date: 'end_date',
    start_time: 'start_time',
    end_time: 'end_time',
    duration_minutes: 'duration_minutes',
    timezone: 'timezone',
    source: 'source',
    raw_input: 'raw_input',
    source_timezone: 'source_timezone',
    start_at: 'start_at',
    end_at: 'end_at',
    time_abstraction_id: 'time_abstraction_id',
    time_abstraction_name: 'time_abstraction_name',
  };

  for (const [source, target] of Object.entries(field_map)) {
    if (!Object.prototype.hasOwnProperty.call(body, source)) continue;
    updates[target] = source === 'duration_minutes' ? body[source] : clean_optional_text(body[source]);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'completed')) {
    updates.status = body.completed ? 'done' : 'open';
  }

  if (Object.prototype.hasOwnProperty.call(body, 'tags')) updates.tags = body.tags;
  if (Object.prototype.hasOwnProperty.call(body, 'tag_names')) updates.tag_names = body.tag_names;

  for (const field of ['start_time', 'end_time']) {
    if (updates[field] !== undefined) updates[field] = normalize_hhmm(updates[field]);
  }

  if (updates.title !== undefined && !updates.title) return null;
  return updates;
}

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);

  const entry_id = context.params.id;
  const user_id = current_user_id(context);
  const current = await get_journal_entry(context.env.DB, entry_id, user_id);
  if (!current) return error_response('Journal entry not found.', 404);

  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  const settings = await load_user_settings(context.env.DB, user_id);
  if (current.kind === 'note' && settings.journal?.notes_immutable) {
    return error_response('Notes are immutable in settings.', 403);
  }

  const updates = normalize_updates(body);
  if (!updates) return error_response('Title cannot be empty.', 400);
  if (updates.kind !== undefined && !['entry', 'note'].includes(updates.kind)) return error_response('Journal kind must be entry or note.', 400);
  const effective = { ...current, ...updates };
  if (updates.entry_type !== undefined) {
    try {
      updates.entry_type = normalize_entry_type(updates.entry_type, effective);
      effective.entry_type = updates.entry_type;
    } catch (error) {
      return error_response(error.message, 400);
    }
  }
  if (updates.status === 'done' && effective.entry_type !== 'todo') return error_response('Only To-Dos can be completed.', 400);

  let updated;
  try {
    updated = await update_journal_entry(context.env.DB, entry_id, updates, user_id);
  } catch (error) {
    return error_response(error.message, 400);
  }
  return json_response({ success: true, data: updated, error: null });
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);

  const entry = await get_journal_entry(context.env.DB, context.params.id, current_user_id(context));
  if (!entry) return error_response('Journal entry not found.', 404);
  return json_response({ success: true, data: entry, error: null });
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);

  const entry_id = context.params.id;
  const user_id = current_user_id(context);
  const existing = await get_journal_entry(context.env.DB, entry_id, user_id);
  if (!existing) return error_response('Journal entry not found.', 404);

  const updated = await update_journal_entry(context.env.DB, entry_id, { status: 'cancelled' }, user_id);
  await clear_journal_entry_snooze(context.env.DB, user_id, entry_id);
  return json_response({ success: true, data: updated, error: null });
}
