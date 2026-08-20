import { add_days_to_date_string, compare_date_strings, get_app_timezone, to_local_date_string } from './date_utils.mjs';
import { record_sync_change } from './sync_repository.mjs';
import { apply_default_reminders, recalculate_entity_reminders, cancel_entity_reminders } from './reminder_service.mjs';

const EMPLOYER_FIELDS = 'id, user_id, name, job_title, location, notes, is_archived, created_at, updated_at';
const SHIFT_FIELDS = `
  id, user_id, employer_id, title, start_date, end_date, start_time, end_time,
  weekdays_json, notes, is_archived, created_at, updated_at, job_title_override
`;
const SHIFT_SELECT = `
  t.id, t.user_id, t.employer_id, t.title, t.start_date, t.end_date, t.start_time, t.end_time,
  t.weekdays_json, t.notes, t.is_archived, t.created_at, t.updated_at, t.job_title_override,
  e.name AS employer_name, e.job_title AS employer_job_title, e.location AS employer_location
`;
const MAX_OCCURRENCES = 2000;

const WEEKDAY_NAMES = new Map([
  ['sun', 0],
  ['sunday', 0],
  ['mon', 1],
  ['monday', 1],
  ['tue', 2],
  ['tues', 2],
  ['tuesday', 2],
  ['wed', 3],
  ['wednesday', 3],
  ['thu', 4],
  ['thur', 4],
  ['thurs', 4],
  ['thursday', 4],
  ['fri', 5],
  ['friday', 5],
  ['sat', 6],
  ['saturday', 6],
]);

function clean_text(value) {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ');
  return text || null;
}

function clean_limited_text(value, label, max_length = 160) {
  const text = clean_text(value);
  if (text && text.length > max_length) throw new Error(`${label} must be ${max_length} characters or fewer.`);
  return text;
}

function now_iso(now = new Date()) {
  return now.toISOString();
}

export function is_work_date(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

export function is_work_time(value) {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

function require_date(value, label = 'date') {
  if (!is_work_date(value)) throw new Error(`${label} must be YYYY-MM-DD.`);
  return value;
}

function require_range(start_date, end_date) {
  require_date(start_date, 'start');
  require_date(end_date, 'end');
  if (compare_date_strings(start_date, end_date) > 0) throw new Error('end must be on or after start.');
}

function require_time(value, label = 'time') {
  if (!is_work_time(value)) throw new Error(`${label} must be HH:MM.`);
  const [hour, minute] = String(value).split(':').map(Number);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function weekday_from_value(value) {
  if (typeof value === 'string' && WEEKDAY_NAMES.has(value.trim().toLowerCase())) {
    return WEEKDAY_NAMES.get(value.trim().toLowerCase());
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 6) {
    throw new Error('weekdays must contain values from 0 through 6.');
  }
  return number;
}

export function normalize_work_weekdays(value) {
  let raw = value;
  if (typeof value === 'string') {
    try {
      raw = JSON.parse(value);
    } catch {
      raw = value.split(',');
    }
  }
  if (!Array.isArray(raw)) throw new Error('weekdays must be an array.');
  const weekdays = [...new Set(raw.map(weekday_from_value))].sort((left, right) => left - right);
  if (!weekdays.length) throw new Error('At least one weekday is required.');
  return weekdays;
}

function parse_weekdays_json(value) {
  try {
    return normalize_work_weekdays(value);
  } catch {
    return [];
  }
}

function serialize_weekdays(weekdays) {
  return JSON.stringify(normalize_work_weekdays(weekdays));
}

function weekday_for_date(date) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function work_sync_scope({ date = null, start_date = null } = {}) {
  const dirty_from = date || start_date || null;
  return {
    modules: ['work', 'calendar'],
    dates: date ? [date] : [],
    dirty_from,
  };
}

export function normalize_work_employer(row) {
  if (!row) return null;
  return {
    ...row,
    user_id: row.user_id || 'default',
    job_title: row.job_title || null,
    location: row.location || null,
    notes: row.notes || null,
    is_archived: Number(row.is_archived || 0) ? 1 : 0,
  };
}

export function normalize_work_shift_template(row) {
  if (!row) return null;
  const employer = row.employer_id ? {
    id: row.employer_id,
    name: row.employer_name || null,
    job_title: row.employer_job_title || null,
    location: row.employer_location || null,
  } : null;
  const job_title_override = row.job_title_override || row.title || null;
  const employer_job_title = row.employer_job_title || null;
  const effective_job_title = job_title_override || employer_job_title || null;
  return {
    ...row,
    user_id: row.user_id || 'default',
    title: row.title || job_title_override || null,
    job_title: effective_job_title,
    job_title_override,
    employer_job_title,
    effective_job_title,
    end_date: row.end_date || null,
    start_time: row.start_time || null,
    end_time: row.end_time || null,
    weekdays: parse_weekdays_json(row.weekdays_json),
    notes: row.notes || null,
    is_archived: Number(row.is_archived || 0) ? 1 : 0,
    employer,
  };
}

export async function get_work_employer(db, user_id, employer_id) {
  return normalize_work_employer(await db.prepare(`
    SELECT ${EMPLOYER_FIELDS}
    FROM work_employers
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, employer_id).first());
}

export async function list_work_employers(db, user_id, options = {}) {
  const result = await db.prepare(`
    SELECT ${EMPLOYER_FIELDS}
    FROM work_employers
    WHERE user_id = ?1
      AND (?2 = 1 OR is_archived = 0)
    ORDER BY is_archived ASC, lower(name) ASC, name ASC
  `).bind(user_id, options.include_archived ? 1 : 0).all();

  return (result.results || []).map(normalize_work_employer).filter(Boolean);
}

export async function create_work_employer(db, user_id, input, now = new Date()) {
  const name = clean_text(input.name);
  if (!name) throw new Error('Employer name is required.');
  const timestamp = now_iso(now);
  const employer = {
    id: input.id || crypto.randomUUID(),
    user_id,
    name,
    job_title: clean_limited_text(input.job_title, 'job_title'),
    location: clean_text(input.location),
    notes: clean_text(input.notes),
    is_archived: 0,
    created_at: timestamp,
    updated_at: timestamp,
  };

  await db.prepare(`
    INSERT INTO work_employers (id, user_id, name, job_title, location, notes, is_archived, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
  `).bind(
    employer.id,
    employer.user_id,
    employer.name,
    employer.job_title,
    employer.location,
    employer.notes,
    employer.is_archived,
    employer.created_at,
    employer.updated_at,
  ).run();

  const created = await get_work_employer(db, user_id, employer.id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'work_employer',
    entity_id: created.id,
    operation: 'create',
    record_json: created,
    scope_json: { modules: ['work'], dates: [] },
    source: 'api',
  });
  return created;
}

export async function update_work_employer(db, user_id, employer_id, updates, now = new Date()) {
  const current = await get_work_employer(db, user_id, employer_id);
  if (!current) throw new Error('Employer not found.');
  const next = {
    ...current,
    name: Object.prototype.hasOwnProperty.call(updates, 'name') ? clean_text(updates.name) : current.name,
    job_title: Object.prototype.hasOwnProperty.call(updates, 'job_title') ? clean_limited_text(updates.job_title, 'job_title') : current.job_title,
    location: Object.prototype.hasOwnProperty.call(updates, 'location') ? clean_text(updates.location) : current.location,
    notes: Object.prototype.hasOwnProperty.call(updates, 'notes') ? clean_text(updates.notes) : current.notes,
    updated_at: now_iso(now),
  };
  if (!next.name) throw new Error('Employer name is required.');

  await db.prepare(`
    UPDATE work_employers
    SET name = ?1, job_title = ?2, location = ?3, notes = ?4, updated_at = ?5
    WHERE user_id = ?6 AND id = ?7
  `).bind(next.name, next.job_title, next.location, next.notes, next.updated_at, user_id, employer_id).run();

  const updated = await get_work_employer(db, user_id, employer_id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'work_employer',
    entity_id: updated.id,
    operation: 'update',
    record_json: updated,
    scope_json: { modules: ['work', 'calendar'], dates: [] },
    source: 'api',
  });
  return updated;
}

export async function archive_work_employer(db, user_id, employer_id, now = new Date()) {
  const current = await get_work_employer(db, user_id, employer_id);
  if (!current) throw new Error('Employer not found.');
  await db.prepare(`
    UPDATE work_employers
    SET is_archived = 1, updated_at = ?1
    WHERE user_id = ?2 AND id = ?3
  `).bind(now_iso(now), user_id, employer_id).run();

  const archived = await get_work_employer(db, user_id, employer_id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'work_employer',
    entity_id: archived.id,
    operation: 'archive',
    record_json: archived,
    scope_json: { modules: ['work', 'calendar'], dates: [] },
    source: 'api',
  });
  return archived;
}

export async function get_work_shift_template(db, user_id, shift_id) {
  return normalize_work_shift_template(await db.prepare(`
    SELECT ${SHIFT_SELECT}
    FROM work_shift_templates t
    LEFT JOIN work_employers e ON e.user_id = t.user_id AND e.id = t.employer_id
    WHERE t.user_id = ?1 AND t.id = ?2
  `).bind(user_id, shift_id).first());
}

export async function list_work_shift_templates(db, user_id, options = {}) {
  const result = await db.prepare(`
    SELECT ${SHIFT_SELECT}
    FROM work_shift_templates t
    LEFT JOIN work_employers e ON e.user_id = t.user_id AND e.id = t.employer_id
    WHERE t.user_id = ?1
      AND (?2 = 1 OR t.is_archived = 0)
    ORDER BY t.is_archived ASC, t.start_date ASC, t.start_time ASC, lower(e.name) ASC
  `).bind(user_id, options.include_archived ? 1 : 0).all();
  const templates = (result.results || []).map(normalize_work_shift_template).filter(Boolean);
  if (!templates.length) return templates;
  const skips = await list_work_shift_skips(db, user_id, templates.map((template) => template.id));
  return templates.map((template) => ({ ...template, skips: [...(skips.get(template.id) || new Set())] }));
}

async function require_active_employer(db, user_id, employer_id) {
  const employer = await get_work_employer(db, user_id, employer_id);
  if (!employer || employer.is_archived) throw new Error('A valid employer is required.');
  return employer;
}

function shift_job_title_override(input, current, employer) {
  let value;
  if (Object.prototype.hasOwnProperty.call(input, 'job_title_override')) value = input.job_title_override;
  else if (Object.prototype.hasOwnProperty.call(input, 'job_title')) value = input.job_title;
  else if (Object.prototype.hasOwnProperty.call(input, 'title')) value = input.title;
  else value = current?.job_title_override || current?.title || null;

  const override = clean_limited_text(value, 'job_title');
  const employer_default = clean_limited_text(employer?.job_title, 'job_title');
  if (!override || override === employer_default) return null;
  return override;
}

function normalize_shift_input(input, current = null, now = new Date(), employer = null) {
  const start_date = Object.prototype.hasOwnProperty.call(input, 'start_date') ? require_date(input.start_date, 'start_date') : current?.start_date;
  const end_date = Object.prototype.hasOwnProperty.call(input, 'end_date')
    ? input.end_date ? require_date(input.end_date, 'end_date') : null
    : current?.end_date || null;
  if (end_date && compare_date_strings(start_date, end_date) > 0) throw new Error('end_date must be on or after start_date.');
  const start_time = Object.prototype.hasOwnProperty.call(input, 'start_time') ? require_time(input.start_time, 'start_time') : current?.start_time;
  const end_time = Object.prototype.hasOwnProperty.call(input, 'end_time') ? require_time(input.end_time, 'end_time') : current?.end_time;
  const weekdays = Object.prototype.hasOwnProperty.call(input, 'weekdays') ? normalize_work_weekdays(input.weekdays) : current?.weekdays;
  if (!start_date) throw new Error('start_date is required.');
  if (!start_time) throw new Error('start_time is required.');
  if (!end_time) throw new Error('end_time is required.');
  if (!weekdays?.length) throw new Error('At least one weekday is required.');
  return {
    start_date,
    end_date,
    start_time,
    end_time,
    weekdays,
    title: null,
    job_title_override: shift_job_title_override(input, current, employer),
    notes: Object.prototype.hasOwnProperty.call(input, 'notes') ? clean_text(input.notes) : current?.notes || null,
    updated_at: now_iso(now),
  };
}

export async function create_work_shift_template(db, user_id, input, now = new Date(), options = {}) {
  const employer = await require_active_employer(db, user_id, input.employer_id);
  const normalized = normalize_shift_input(input, null, now, employer);
  const timestamp = normalized.updated_at;
  const template = {
    id: input.id || crypto.randomUUID(),
    user_id,
    employer_id: employer.id,
    title: normalized.title,
    job_title_override: normalized.job_title_override,
    start_date: normalized.start_date,
    end_date: normalized.end_date,
    start_time: normalized.start_time,
    end_time: normalized.end_time,
    weekdays_json: serialize_weekdays(normalized.weekdays),
    notes: normalized.notes,
    is_archived: 0,
    created_at: timestamp,
    updated_at: timestamp,
  };

  await db.prepare(`
    INSERT INTO work_shift_templates (
      id, user_id, employer_id, title, job_title_override, start_date, end_date, start_time, end_time,
      weekdays_json, notes, is_archived, created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
  `).bind(
    template.id,
    template.user_id,
    template.employer_id,
    template.title,
    template.job_title_override,
    template.start_date,
    template.end_date,
    template.start_time,
    template.end_time,
    template.weekdays_json,
    template.notes,
    template.is_archived,
    template.created_at,
    template.updated_at,
  ).run();

  const created = await get_work_shift_template(db, user_id, template.id);
  await apply_default_reminders(db, options.env || {}, user_id, 'work_shift_template', created.id, { reminders: input.reminders, now, entity: created });

  await record_sync_change(db, {
    user_id,
    entity_type: 'work_shift_template',
    entity_id: created.id,
    operation: 'create',
    record_json: created,
    scope_json: work_sync_scope({ start_date: created.start_date }),
    source: 'api',
  });
  return created;
}

export async function update_work_shift_template(db, user_id, shift_id, updates, now = new Date(), options = {}) {
  const current = await get_work_shift_template(db, user_id, shift_id);
  if (!current) throw new Error('Work shift not found.');
  const employer_id = Object.prototype.hasOwnProperty.call(updates, 'employer_id') ? updates.employer_id : current.employer_id;
  const employer = await require_active_employer(db, user_id, employer_id);
  const next = normalize_shift_input(updates, current, now, employer);

  await db.prepare(`
    UPDATE work_shift_templates
    SET employer_id = ?1, title = ?2, job_title_override = ?3, start_date = ?4, end_date = ?5, start_time = ?6,
      end_time = ?7, weekdays_json = ?8, notes = ?9, updated_at = ?10
    WHERE user_id = ?11 AND id = ?12
  `).bind(
    employer.id,
    next.title,
    next.job_title_override,
    next.start_date,
    next.end_date,
    next.start_time,
    next.end_time,
    serialize_weekdays(next.weekdays),
    next.notes,
    next.updated_at,
    user_id,
    shift_id,
  ).run();

  const updated = await get_work_shift_template(db, user_id, shift_id);
  const time_changed = ['start_date', 'start_time'].some((field) => Object.prototype.hasOwnProperty.call(updates, field) && current[field] !== updated[field]);
  if (time_changed) await recalculate_entity_reminders(db, options.env || {}, user_id, 'work_shift_template', updated.id, now);
  const dirty_from = [current.start_date, updated.start_date].filter(Boolean).sort()[0];
  await record_sync_change(db, {
    user_id,
    entity_type: 'work_shift_template',
    entity_id: updated.id,
    operation: 'update',
    record_json: updated,
    scope_json: work_sync_scope({ start_date: dirty_from }),
    source: 'api',
  });
  return updated;
}

export async function archive_work_shift_template(db, user_id, shift_id, now = new Date(), options = {}) {
  const current = await get_work_shift_template(db, user_id, shift_id);
  if (!current) throw new Error('Work shift not found.');
  const timestamp = now_iso(now);
  const archive_date = to_local_date_string(now, get_app_timezone(options.env || {}));
  const next_end_date = current.end_date && compare_date_strings(current.end_date, archive_date) <= 0 ? current.end_date : archive_date;
  await db.prepare(`
    UPDATE work_shift_templates
    SET is_archived = 1, end_date = ?1, updated_at = ?2
    WHERE user_id = ?3 AND id = ?4
  `).bind(next_end_date, timestamp, user_id, shift_id).run();

  const archived = await get_work_shift_template(db, user_id, shift_id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'work_shift_template',
    entity_id: archived.id,
    operation: 'archive',
    record_json: archived,
    scope_json: work_sync_scope({ start_date: [current.start_date, current.end_date, archived.end_date].filter(Boolean).sort()[0] }),
    source: 'api',
  });
  return archived;
}

export function expand_work_shift_template(template, { start_date, end_date, skips = new Set(), include_skipped = false }) {
  require_range(start_date, end_date);
  const normalized = normalize_work_shift_template(template);
  if (!normalized) return [];
  const weekdays = new Set(normalized.weekdays || []);
  if (!weekdays.size) return [];

  const rows = [];
  const range_start = compare_date_strings(start_date, normalized.start_date) > 0 ? start_date : normalized.start_date;
  const effective_end_date = archived_effective_end_date(normalized);
  const range_end = effective_end_date && compare_date_strings(effective_end_date, end_date) < 0 ? effective_end_date : end_date;
  if (compare_date_strings(range_start, range_end) > 0) return rows;

  for (let date = range_start; compare_date_strings(date, range_end) <= 0 && rows.length < MAX_OCCURRENCES; date = add_days_to_date_string(date, 1)) {
    if (!weekdays.has(weekday_for_date(date))) continue;
    const skipped = skips.has(date);
    if (skipped && !include_skipped) continue;
    rows.push(work_shift_occurrence(normalized, date, skipped));
  }
  return rows;
}

function archived_effective_end_date(template) {
  if (!template?.is_archived) return template?.end_date || null;
  const updated_date = is_work_date(String(template.updated_at || '').slice(0, 10)) ? String(template.updated_at).slice(0, 10) : null;
  if (!updated_date) return template.end_date || null;
  if (!template.end_date || compare_date_strings(template.end_date, updated_date) > 0) return updated_date;
  return template.end_date;
}

function work_shift_occurrence(template, occurrence_date, skipped = false) {
  return work_shift_occurrence_with_override(template, occurrence_date, skipped, null);
}

function normalize_work_shift_occurrence_override(row) {
  if (!row) return null;
  return {
    ...row,
    user_id: row.user_id || 'default',
    job_title: row.job_title || null,
    notes: row.notes || null,
  };
}

function work_shift_occurrence_with_override(template, occurrence_date, skipped = false, override = null) {
  const employer_name = override?.employer_name || template.employer?.name || template.employer_name || 'Work';
  const employer_job_title = template.employer?.job_title || template.employer_job_title || null;
  const job_title_override = override ? override.job_title : (template.job_title_override || template.title || null);
  const effective_job_title = override ? override.job_title : (job_title_override || employer_job_title || null);
  const effective_date = override?.effective_date || occurrence_date;
  return {
    id: `${template.id}:${occurrence_date}`,
    user_id: template.user_id,
    kind: 'work',
    type: 'work',
    date: effective_date,
    occurrence_date,
    original_date: occurrence_date,
    shift_template_id: template.id,
    employer_id: template.employer_id,
    employer_name,
    employer_job_title,
    employer: {
      ...(template.employer || {}),
      id: template.employer?.id || template.employer_id,
      name: employer_name,
      job_title: employer_job_title,
    },
    title: job_title_override,
    job_title: effective_job_title,
    job_title_override,
    effective_job_title,
    start_time: override?.start_time || template.start_time,
    end_time: override?.end_time || template.end_time,
    notes: override ? override.notes : (template.notes || null),
    skipped,
    is_override: !!override,
    override_id: override?.id || null,
    is_virtual: true,
  };
}

export async function get_work_shift_occurrence_override(db, user_id, shift_id, occurrence_date) {
  return normalize_work_shift_occurrence_override(await db.prepare(`
    SELECT id, user_id, shift_template_id, occurrence_date, effective_date, employer_name,
      job_title, start_time, end_time, notes, created_at, updated_at
    FROM work_shift_occurrence_overrides
    WHERE user_id = ?1 AND shift_template_id = ?2 AND occurrence_date = ?3
  `).bind(user_id, shift_id, occurrence_date).first());
}

// D1 accepts numbered variables ?1 through ?100; user_id consumes the first slot.
const WORK_SHIFT_TEMPLATE_QUERY_BATCH_SIZE = 99;

function work_shift_template_id_batches(template_ids) {
  const batches = [];
  for (let offset = 0; offset < template_ids.length; offset += WORK_SHIFT_TEMPLATE_QUERY_BATCH_SIZE) {
    batches.push(template_ids.slice(offset, offset + WORK_SHIFT_TEMPLATE_QUERY_BATCH_SIZE));
  }
  return batches;
}

export async function list_work_shift_occurrence_overrides(db, user_id, template_ids = []) {
  if (!template_ids.length) return new Map();
  const map = new Map();
  for (const batch of work_shift_template_id_batches(template_ids)) {
    const placeholders = batch.map((_, index) => `?${index + 2}`).join(', ');
    const result = await db.prepare(`
      SELECT id, user_id, shift_template_id, occurrence_date, effective_date, employer_name,
        job_title, start_time, end_time, notes, created_at, updated_at
      FROM work_shift_occurrence_overrides
      WHERE user_id = ?1 AND shift_template_id IN (${placeholders})
      ORDER BY effective_date ASC, start_time ASC
    `).bind(user_id, ...batch).all();
    for (const raw of result.results || []) {
      const row = normalize_work_shift_occurrence_override(raw);
      if (!map.has(row.shift_template_id)) map.set(row.shift_template_id, new Map());
      map.get(row.shift_template_id).set(row.occurrence_date, row);
    }
  }
  return map;
}

function work_shift_override_sync_scope(...dates) {
  const affected_dates = [...new Set(dates.filter(is_work_date))].sort();
  return {
    modules: ['work', 'calendar'],
    dates: affected_dates,
    dirty_from: affected_dates[0] || null,
  };
}

export async function upsert_work_shift_occurrence_override(db, user_id, shift_id, occurrence_date, input, now = new Date()) {
  require_date(occurrence_date, 'occurrence_date');
  const template = await get_work_shift_template(db, user_id, shift_id);
  if (!template) throw new Error('Work shift not found.');
  const current = await get_work_shift_occurrence_override(db, user_id, shift_id, occurrence_date);
  const base_occurrence = current
    ? work_shift_occurrence_with_override(template, occurrence_date, false, current)
    : expand_work_shift_template(template, {
      start_date: occurrence_date,
      end_date: occurrence_date,
      include_skipped: true,
    })[0];
  if (!base_occurrence) throw new Error('Work shift occurrence not found.');

  const effective_date = Object.prototype.hasOwnProperty.call(input, 'date')
    ? require_date(input.date, 'date')
    : base_occurrence.date;
  const employer_name = Object.prototype.hasOwnProperty.call(input, 'employer_name')
    ? clean_limited_text(input.employer_name, 'employer_name')
    : base_occurrence.employer_name;
  if (!employer_name) throw new Error('employer_name is required.');
  const job_title = Object.prototype.hasOwnProperty.call(input, 'job_title')
    ? clean_limited_text(input.job_title, 'job_title')
    : base_occurrence.effective_job_title;
  const start_time = Object.prototype.hasOwnProperty.call(input, 'start_time')
    ? require_time(input.start_time, 'start_time')
    : base_occurrence.start_time;
  const end_time = Object.prototype.hasOwnProperty.call(input, 'end_time')
    ? require_time(input.end_time, 'end_time')
    : base_occurrence.end_time;
  const notes = Object.prototype.hasOwnProperty.call(input, 'notes')
    ? clean_text(input.notes)
    : base_occurrence.notes;
  const timestamp = now_iso(now);
  const override_id = current?.id || crypto.randomUUID();

  await db.prepare(`
    INSERT INTO work_shift_occurrence_overrides (
      id, user_id, shift_template_id, occurrence_date, effective_date, employer_name,
      job_title, start_time, end_time, notes, created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
    ON CONFLICT(user_id, shift_template_id, occurrence_date) DO UPDATE SET
      effective_date = excluded.effective_date,
      employer_name = excluded.employer_name,
      job_title = excluded.job_title,
      start_time = excluded.start_time,
      end_time = excluded.end_time,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).bind(
    override_id,
    user_id,
    shift_id,
    occurrence_date,
    effective_date,
    employer_name,
    job_title,
    start_time,
    end_time,
    notes,
    current?.created_at || timestamp,
    timestamp,
  ).run();

  const saved = await get_work_shift_occurrence_override(db, user_id, shift_id, occurrence_date);
  const occurrence = work_shift_occurrence_with_override(template, occurrence_date, false, saved);
  await record_sync_change(db, {
    user_id,
    entity_type: 'work_shift_occurrence_override',
    entity_id: saved.id,
    operation: current ? 'update' : 'create',
    record_json: occurrence,
    scope_json: work_shift_override_sync_scope(occurrence_date, current?.effective_date, effective_date),
    source: 'api',
  });
  return occurrence;
}

export async function list_work_shift_skips(db, user_id, template_ids = []) {
  if (!template_ids.length) return new Map();
  const map = new Map();
  for (const batch of work_shift_template_id_batches(template_ids)) {
    const placeholders = batch.map((_, index) => `?${index + 2}`).join(', ');
    const result = await db.prepare(`
      SELECT shift_template_id, occurrence_date
      FROM work_shift_skips
      WHERE user_id = ?1 AND shift_template_id IN (${placeholders})
      ORDER BY occurrence_date ASC
    `).bind(user_id, ...batch).all();
    for (const row of result.results || []) {
      if (!map.has(row.shift_template_id)) map.set(row.shift_template_id, new Set());
      map.get(row.shift_template_id).add(row.occurrence_date);
    }
  }
  return map;
}

export async function set_work_shift_skip(db, user_id, shift_id, occurrence_date, skipped, now = new Date()) {
  const template = await get_work_shift_template(db, user_id, shift_id);
  if (!template) throw new Error('Work shift not found.');
  require_date(occurrence_date, 'occurrence_date');
  const timestamp = now_iso(now);
  if (skipped) {
    await db.prepare(`
      INSERT OR IGNORE INTO work_shift_skips (id, user_id, shift_template_id, occurrence_date, created_at, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    `).bind(crypto.randomUUID(), user_id, shift_id, occurrence_date, timestamp, timestamp).run();
  } else {
    await db.prepare(`
      DELETE FROM work_shift_skips
      WHERE user_id = ?1 AND shift_template_id = ?2 AND occurrence_date = ?3
    `).bind(user_id, shift_id, occurrence_date).run();
  }
  await record_sync_change(db, {
    user_id,
    entity_type: 'work_shift_skip',
    entity_id: `${shift_id}:${occurrence_date}`,
    operation: skipped ? 'create' : 'delete',
    record_json: skipped ? { shift_template_id: shift_id, occurrence_date, skipped: true } : null,
    scope_json: work_sync_scope({ date: occurrence_date }),
    source: 'api',
  });
  return template;
}

export async function list_work_shift_occurrences(db, {
  user_id,
  start_date,
  end_date,
  include_skipped = false,
  include_archived = false,
}) {
  require_range(start_date, end_date);
  const templates = await list_work_shift_templates(db, user_id, { include_archived });
  const template_ids = templates.map((template) => template.id);
  const [skips, overrides] = await Promise.all([
    list_work_shift_skips(db, user_id, template_ids),
    list_work_shift_occurrence_overrides(db, user_id, template_ids),
  ]);
  const occurrences = templates.flatMap((template) => {
    const template_skips = skips.get(template.id) || new Set();
    const template_overrides = overrides.get(template.id) || new Map();
    const generated = expand_work_shift_template(template, {
      start_date,
      end_date,
      skips: template_skips,
      include_skipped,
    }).filter((occurrence) => !template_overrides.has(occurrence.occurrence_date));
    const edited = [...template_overrides.values()]
      .filter((override) => override.effective_date >= start_date && override.effective_date <= end_date)
      .filter((override) => include_skipped || !template_skips.has(override.occurrence_date))
      .map((override) => work_shift_occurrence_with_override(
        template,
        override.occurrence_date,
        template_skips.has(override.occurrence_date),
        override,
      ));
    return [...generated, ...edited];
  });
  return occurrences.sort((left, right) => (
      left.date.localeCompare(right.date)
      || left.start_time.localeCompare(right.start_time)
      || left.employer_name.localeCompare(right.employer_name)
    ));
}
