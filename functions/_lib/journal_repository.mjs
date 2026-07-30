import { get_tags_for_entities, set_entity_tags } from './tag_repository.mjs';
import { record_sync_change } from './sync_repository.mjs';
import { attach_snoozes_to_journal_entries, filter_journal_entries_by_snooze } from './journal_snooze_repository.mjs';
import { apply_default_reminders, recalculate_entity_reminders, cancel_entity_reminders } from './reminder_service.mjs';
import { add_days_to_date_string } from './date_utils.mjs';

const JOURNAL_FIELDS = `
  id, user_id, kind, title, body, status, priority, entry_date, start_time, end_time,
  duration_minutes, timezone, source, raw_input, source_timezone,
  start_at, end_at, time_abstraction_id, time_abstraction_name, created_at, updated_at,
  completed_at, migrated_from_todo_id, entry_type, end_date
`;
const ENTRY_TYPES = new Set(['event', 'todo']);
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function has_db(env = {}) {
  return !!env.DB;
}

export function normalize_entry_type(value, entry = {}) {
  const fallback = entry.migrated_from_todo_id ? 'todo' : 'event';
  const next = String(value || fallback).trim().toLowerCase();
  if (!ENTRY_TYPES.has(next)) throw new Error('Journal entry type must be event or todo.');
  return entry.kind === 'note' ? 'event' : next;
}

export function is_valid_journal_date(value) {
  if (!DATE_PATTERN.test(String(value || ''))) return false;
  const [year, month, day] = String(value).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export function validate_journal_entry_dates(entry = {}) {
  if (entry.entry_date != null && !is_valid_journal_date(entry.entry_date)) {
    throw new Error('entry_date must be a valid YYYY-MM-DD date.');
  }
  if (entry.end_date == null) return;
  if (!is_valid_journal_date(entry.end_date)) {
    throw new Error('end_date must be a valid YYYY-MM-DD date.');
  }
  if (!entry.entry_date) throw new Error('A multi-day event requires a start date.');
  if (entry.kind !== 'entry' || entry.entry_type !== 'event') {
    throw new Error('Only events can have an end date.');
  }
  if (entry.end_date < entry.entry_date) {
    throw new Error('End date must be on or after start date.');
  }
  if (entry.end_date === entry.entry_date) return;

  const timed_fields = [
    entry.start_time,
    entry.end_time,
    entry.start_at,
    entry.end_at,
    entry.time_abstraction_id,
    entry.time_abstraction_name,
  ];
  if (timed_fields.some(Boolean) || entry.duration_minutes != null) {
    throw new Error('Multi-day events cannot have a time or duration.');
  }
}

export function normalize_journal_entry(row) {
  if (!row) return null;
  const status = row.status || 'open';
  const entry_date = row.entry_date || row.due_date || (row.start_at ? String(row.start_at).slice(0, 10) : null);
  const start_time = row.start_time || row.due_start_time || row.due_time || null;

  return {
    ...row,
    user_id: row.user_id || 'default',
    kind: row.kind || 'entry',
    entry_type: normalize_entry_type(row.entry_type, row),
    title: row.title || '',
    body: row.body ?? row.notes ?? row.description ?? null,
    status,
    priority: row.priority || 'normal',
    entry_date,
    end_date: row.end_date || null,
    start_time,
    end_time: row.end_time || null,
    duration_minutes: row.duration_minutes == null ? null : Number(row.duration_minutes),
    timezone: row.timezone || 'America/Los_Angeles',
    source: row.source || 'web',
    raw_input: row.raw_input || null,
    source_timezone: row.source_timezone || null,
    start_at: row.start_at || row.due_at || row.do_at || null,
    end_at: row.end_at || null,
    completed: row.completed ?? (status === 'done' ? 1 : 0),
    time_abstraction_id: row.time_abstraction_id || null,
    time_abstraction_name: row.time_abstraction_name || null,
    completed_at: row.completed_at || null,
    migrated_from_todo_id: row.migrated_from_todo_id || null,
    tags: row.tags || [],
    snooze: row.snooze || null,
    snoozed_until: row.snoozed_until || null,
  };
}

function journal_date_values(entry = {}) {
  return [
    entry.entry_date,
    entry.end_date,
    entry.start_at && String(entry.start_at).slice(0, 10),
    entry.end_at && String(entry.end_at).slice(0, 10),
  ]
    .filter(Boolean);
}

function journal_sync_scope(...entries) {
  const dates = [...new Set(entries.flatMap(journal_date_values))].sort();
  return {
    modules: ['journal', 'calendar'],
    dates,
    dirty_from: dates[0] || null,
    dirty_through: dates.at(-1) || null,
  };
}

export async function create_journal_entry(db, entry, options = {}) {
  const normalized_entry_type = normalize_entry_type(entry.entry_type, entry);
  const candidate = normalize_journal_entry({
    ...entry,
    entry_type: normalized_entry_type,
  });
  if (candidate.end_date && !entry.entry_date) {
    throw new Error('A multi-day event requires a start date.');
  }
  validate_journal_entry_dates(candidate);
  if ((entry.status || 'open') === 'done' && normalized_entry_type !== 'todo') {
    throw new Error('Only To-Dos can be completed.');
  }

  await db.prepare(`
    INSERT INTO journal_entries (
      id, user_id, kind, title, body, status, priority, entry_date, start_time, end_time,
      duration_minutes, timezone, source, raw_input, source_timezone,
      start_at, end_at, time_abstraction_id, time_abstraction_name, created_at, updated_at,
      completed_at, migrated_from_todo_id, entry_type, end_date
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25)
  `).bind(
    entry.id,
    entry.user_id,
    entry.kind || 'entry',
    entry.title,
    entry.body ?? null,
    entry.status || 'open',
    entry.priority || 'normal',
    entry.entry_date,
    entry.start_time ?? null,
    entry.end_time ?? null,
    entry.duration_minutes ?? null,
    entry.timezone || 'America/Los_Angeles',
    entry.source || 'api',
    entry.raw_input ?? null,
    entry.source_timezone ?? null,
    entry.start_at ?? null,
    entry.end_at ?? null,
    entry.time_abstraction_id ?? null,
    entry.time_abstraction_name ?? null,
    entry.created_at,
    entry.updated_at,
    entry.completed_at ?? null,
    entry.migrated_from_todo_id ?? null,
    normalized_entry_type,
    candidate.end_date,
  ).run();

  const created = candidate;
  if (entry.tags !== undefined || entry.tag_names !== undefined) {
    created.tags = await set_entity_tags(db, created.user_id, 'journal_entry', created.id, entry.tags ?? entry.tag_names);
  }

  await apply_default_reminders(db, options.env || {}, created.user_id, 'journal_entry', created.id, { reminders: entry.reminders, now: options.now || new Date(), entity: created });

  await record_sync_change(db, {
    user_id: created.user_id,
    entity_type: 'journal_entry',
    entity_id: created.id,
    operation: 'create',
    record_json: created,
    scope_json: journal_sync_scope(created),
    source: created.source || 'api',
  });

  return created;
}

async function attach_tags_to_journal_entries(db, entries) {
  const normalized = entries.map(normalize_journal_entry).filter(Boolean);
  if (!normalized.length) return normalized;

  const by_user = new Map();
  for (const entry of normalized) {
    if (!by_user.has(entry.user_id)) by_user.set(entry.user_id, []);
    by_user.get(entry.user_id).push(entry.id);
  }

  const tag_maps = new Map();
  for (const [user_id, ids] of by_user.entries()) {
    tag_maps.set(user_id, await get_tags_for_entities(db, user_id, 'journal_entry', ids));
  }

  return normalized.map((entry) => ({
    ...entry,
    tags: tag_maps.get(entry.user_id)?.[entry.id] || [],
  }));
}

export async function get_journal_entry(db, entry_id, user_id = null) {
  const sql = user_id
    ? `SELECT ${JOURNAL_FIELDS} FROM journal_entries WHERE id = ?1 AND user_id = ?2`
    : `SELECT ${JOURNAL_FIELDS} FROM journal_entries WHERE id = ?1`;
  const stmt = user_id ? db.prepare(sql).bind(entry_id, user_id) : db.prepare(sql).bind(entry_id);
  const entry = normalize_journal_entry(await stmt.first());
  if (!entry) return null;
  const [with_tags] = await attach_tags_to_journal_entries(db, [entry]);
  const [with_snooze] = await attach_snoozes_to_journal_entries(db, [with_tags]);
  return with_snooze;
}

export async function list_journal_entries(db, filters = {}) {
  const clauses = [];
  const binds = [];

  if (filters.user_id) {
    clauses.push(`user_id = ?${binds.length + 1}`);
    binds.push(filters.user_id);
  }
  if (filters.status) {
    clauses.push(`status = ?${binds.length + 1}`);
    binds.push(filters.status);
  }
  if (filters.kind) {
    clauses.push(`kind = ?${binds.length + 1}`);
    binds.push(filters.kind);
  }
  if (filters.entry_type) {
    clauses.push(`entry_type = ?${binds.length + 1}`);
    binds.push(normalize_entry_type(filters.entry_type, { kind: filters.kind || 'entry' }));
  }
  const overlap_start = filters.start_date || filters.entry_date || filters.end_date;
  const overlap_end = filters.end_date || filters.entry_date || filters.start_date;
  if (overlap_start && overlap_end) {
    const end_bind = binds.length + 1;
    const start_bind = binds.length + 2;
    clauses.push(`(
      entry_date IS NOT NULL
      AND entry_date <= ?${end_bind}
      AND COALESCE(end_date, entry_date) >= ?${start_bind}
    )`);
    binds.push(overlap_end, overlap_start);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const general_todo_order = `CASE WHEN kind = 'entry' AND entry_type = 'todo' AND entry_date IS NULL THEN 0 ELSE 1 END ASC,
      CASE WHEN kind = 'entry' AND entry_type = 'todo' AND entry_date IS NULL THEN created_at ELSE NULL END ASC`;
  const order_by = filters.order === 'feed'
    ? `${general_todo_order},
      CASE WHEN entry_date IS NULL THEN 1 ELSE 0 END ASC,
      entry_date DESC,
      CASE
        WHEN start_time IS NOT NULL
          AND length(start_time) = 5
          AND start_time BETWEEN '00:00' AND '23:59'
        THEN start_time
        WHEN entry_date IS NOT NULL THEN '06:00'
        ELSE NULL
      END DESC,
      updated_at DESC,
      created_at DESC,
      id DESC`
    : `${general_todo_order},
      entry_date ASC,
      COALESCE(start_time, '99:99') ASC,
      created_at ASC`;
  const result = await db.prepare(`
    SELECT ${JOURNAL_FIELDS}
    FROM journal_entries
    ${where}
    ORDER BY
      ${order_by}
    LIMIT 100
  `).bind(...binds).all();

  const entries = await attach_tags_to_journal_entries(db, result.results || []);
  const with_snoozes = await attach_snoozes_to_journal_entries(db, entries);
  return filter_journal_entries_by_snooze(with_snoozes, filters.snoozed || 'visible', filters.now || new Date());
}

export async function list_journal_entries_for_calendar(db, { user_id, start_date, end_date, include_notes = false }) {
  const kind_clause = include_notes ? '' : "AND kind != 'note'";
  const result = await db.prepare(`
    SELECT ${JOURNAL_FIELDS}
    FROM journal_entries
    WHERE user_id = ?1
      AND status != 'cancelled'
      ${kind_clause}
      AND entry_date IS NOT NULL
      AND (
        (end_date IS NULL AND entry_date BETWEEN ?2 AND ?3)
        OR
        (end_date IS NOT NULL AND entry_date <= ?3 AND end_date >= ?2)
      )
    ORDER BY
      entry_date ASC,
      COALESCE(start_time, '99:99') ASC,
      created_at ASC
  `).bind(user_id, start_date, end_date).all();

  const entries = await attach_tags_to_journal_entries(db, result.results || []);
  const occurrences = [];
  for (const entry of entries) {
    if (!is_valid_journal_date(entry.entry_date)) continue;
    const effective_end_date = entry.end_date || entry.entry_date;
    if (!is_valid_journal_date(effective_end_date) || effective_end_date < entry.entry_date) continue;
    const first_date = entry.entry_date > start_date ? entry.entry_date : start_date;
    const last_date = effective_end_date < end_date ? effective_end_date : end_date;
    const is_multi_day = effective_end_date > entry.entry_date;
    for (let calendar_date = first_date; calendar_date <= last_date; calendar_date = add_days_to_date_string(calendar_date, 1)) {
      occurrences.push({
        ...entry,
        calendar_date,
        calendar_anchor_time: is_multi_day ? '08:00' : null,
      });
    }
  }
  return occurrences.sort((left, right) => (
    left.calendar_date.localeCompare(right.calendar_date)
    || String(left.calendar_anchor_time || left.start_time || '99:99')
      .localeCompare(String(right.calendar_anchor_time || right.start_time || '99:99'))
    || String(left.created_at || '').localeCompare(String(right.created_at || ''))
    || String(left.id || '').localeCompare(String(right.id || ''))
  ));
}

export async function update_journal_entry(db, entry_id, updates, user_id = null, options = {}) {
  const current = await get_journal_entry(db, entry_id, user_id);
  if (!current) return null;

  const next = normalize_journal_entry({ ...current, ...updates });
  if (updates.entry_type !== undefined) next.entry_type = normalize_entry_type(updates.entry_type, next);
  validate_journal_entry_dates(next);
  if (
    Object.prototype.hasOwnProperty.call(updates, 'status')
    && updates.status === 'done'
    && next.entry_type !== 'todo'
  ) {
    throw new Error('Only To-Dos can be completed.');
  }
  if (Object.prototype.hasOwnProperty.call(updates, 'status')) {
    next.completed = next.status === 'done' ? 1 : 0;
    if (next.status === 'done' && !next.completed_at) next.completed_at = new Date().toISOString();
    if (next.status !== 'done') next.completed_at = null;
  }
  next.updated_at = updates.updated_at || new Date().toISOString();

  await db.prepare(`
    UPDATE journal_entries
    SET kind = ?2, title = ?3, body = ?4, status = ?5, priority = ?6, entry_date = ?7,
        start_time = ?8, end_time = ?9, duration_minutes = ?10, timezone = ?11,
        source = ?12, raw_input = ?13, source_timezone = ?14,
        start_at = ?15, end_at = ?16, time_abstraction_id = ?17, time_abstraction_name = ?18,
        updated_at = ?19, completed_at = ?20, migrated_from_todo_id = ?21, entry_type = ?22,
        end_date = ?23
    WHERE id = ?1
  `).bind(
    entry_id,
    next.kind,
    next.title,
    next.body ?? null,
    next.status,
    next.priority,
    next.entry_date,
    next.start_time ?? null,
    next.end_time ?? null,
    next.duration_minutes ?? null,
    next.timezone,
    next.source,
    next.raw_input ?? null,
    next.source_timezone ?? null,
    next.start_at ?? null,
    next.end_at ?? null,
    next.time_abstraction_id ?? null,
    next.time_abstraction_name ?? null,
    next.updated_at,
    next.completed_at ?? null,
    next.migrated_from_todo_id ?? null,
    next.entry_type,
    next.end_date ?? null,
  ).run();

  if (updates.tags !== undefined || updates.tag_names !== undefined) {
    await set_entity_tags(db, next.user_id, 'journal_entry', entry_id, updates.tags ?? updates.tag_names);
  }

  const updated = await get_journal_entry(db, entry_id, user_id);
  const time_changed = ['entry_date', 'start_time', 'start_at', 'timezone'].some((field) => Object.prototype.hasOwnProperty.call(updates, field) && current[field] !== updated[field]);
  if (updated.status === 'cancelled') await cancel_entity_reminders(db, updated.user_id, 'journal_entry', updated.id, options.now || new Date());
  else if (time_changed) await recalculate_entity_reminders(db, options.env || {}, updated.user_id, 'journal_entry', updated.id, options.now || new Date());
  await record_sync_change(db, {
    user_id: updated.user_id,
    entity_type: 'journal_entry',
    entity_id: updated.id,
    operation: updated.status === 'cancelled' ? 'delete' : 'update',
    record_json: updated.status === 'cancelled' ? null : updated,
    scope_json: journal_sync_scope(current, updated),
    source: updated.source || 'api',
  });
  return updated;
}

export async function upsert_user_identity(db, identity) {
  await db.prepare(`
    INSERT INTO user_identities (id, user_id, provider, external_user_id, display_name, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    ON CONFLICT(provider, external_user_id) DO UPDATE SET
      user_id = excluded.user_id,
      display_name = excluded.display_name,
      updated_at = excluded.updated_at
  `).bind(
    identity.id,
    identity.user_id,
    identity.provider,
    identity.external_user_id,
    identity.display_name ?? null,
    identity.created_at,
    identity.updated_at,
  ).run();
}

export async function has_processed_message(db, provider, external_message_id) {
  if (!external_message_id) return false;
  const row = await db.prepare(`
    SELECT id FROM processed_messages
    WHERE provider = ?1 AND external_message_id = ?2
  `).bind(provider, external_message_id).first();
  return !!row;
}

export async function mark_processed_message(db, message) {
  if (!message.external_message_id) return;
  await db.prepare(`
    INSERT OR IGNORE INTO processed_messages (id, provider, external_message_id, processed_at)
    VALUES (?1, ?2, ?3, ?4)
  `).bind(
    crypto.randomUUID(),
    message.channel,
    message.external_message_id,
    new Date().toISOString(),
  ).run();
}

export async function get_pending_message(db, { provider, external_user_id, kind }) {
  return db.prepare(`
    SELECT id, user_id, provider, external_user_id, kind, payload, created_at, updated_at
    FROM pending_messages
    WHERE provider = ?1 AND external_user_id = ?2 AND kind = ?3
  `).bind(provider, String(external_user_id), kind).first();
}

export async function upsert_pending_message(db, pending) {
  await db.prepare(`
    INSERT INTO pending_messages (id, user_id, provider, external_user_id, kind, payload, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
    ON CONFLICT(provider, external_user_id, kind) DO UPDATE SET
      user_id = excluded.user_id,
      payload = excluded.payload,
      updated_at = excluded.updated_at
  `).bind(
    pending.id,
    pending.user_id,
    pending.provider,
    String(pending.external_user_id),
    pending.kind,
    pending.payload,
    pending.created_at,
    pending.updated_at,
  ).run();
}

export async function delete_pending_message(db, { provider, external_user_id, kind }) {
  await db.prepare(`
    DELETE FROM pending_messages
    WHERE provider = ?1 AND external_user_id = ?2 AND kind = ?3
  `).bind(provider, String(external_user_id), kind).run();
}
