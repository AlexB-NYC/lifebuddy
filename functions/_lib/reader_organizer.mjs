import { get_effective_location, list_calendar_days, list_calendar_entries } from './calendar_repository.mjs';
import { get_app_timezone, to_local_date_string } from './date_utils.mjs';
import { finance_day_detail } from './finance_repository.mjs';
import { is_valid_journal_date, list_journal_entries_for_calendar } from './journal_repository.mjs';
import { load_user_settings } from './settings_repository.mjs';
import { BUILTIN_TIME_ABSTRACTIONS, list_time_abstractions } from './time_abstractions_repository.mjs';
import { list_work_shift_occurrences } from './work_repository.mjs';

function owned(label, from, fields, order) {
  return { label, from, fields, order, where: 'user_id = ?1' };
}

// Only known scalar fields leave schemaless calendar details and historical snapshots.
function pick_fields(record, fields) {
  const result = {};
  for (const key of fields) {
    const value = record?.[key];
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) result[key] = value;
  }
  return result;
}

function parse_json(text, fallback) {
  try { return JSON.parse(text) ?? fallback; } catch { return fallback; }
}

function travel_details(details) {
  if (!details?.travel) return null;
  const { travel } = details;
  return {
    ...pick_fields(travel, ['departure_date', 'arrival_date', 'origin_airport_code', 'destination_airport_code']),
    layovers: Array.isArray(travel.layovers) ? travel.layovers.map((stop) => pick_fields(stop, [
      'airport_label', 'airport_code', 'arrival_date', 'arrival_time', 'departure_date', 'departure_time',
    ])) : [],
  };
}

const SNAPSHOT_FIELDS = ['entry_key', 'id', 'entry_date', 'description', 'entry_kind', 'amount_cents',
  'bank_account_id', 'offset_account_id', 'from_account_id', 'to_account_id', 'recurring_template_id', 'occurrence_date'];

function finance_snapshot(text) {
  const snapshot = parse_json(text, null);
  if (!snapshot) return null;
  return {
    ...pick_fields(snapshot, SNAPSHOT_FIELDS),
    tags: Array.isArray(snapshot.tags) ? snapshot.tags.map((tag) =>
      typeof tag === 'string' ? tag : pick_fields(tag, ['id', 'name', 'slug'])) : [],
  };
}

function page_rows(rows, page) {
  const start = (page - 1) * 50;
  return rows.slice(start, start + 51);
}

function requested_date(url, env) {
  const date = url.searchParams.get('date') ?? to_local_date_string(new Date(), get_app_timezone(env));
  if (!is_valid_journal_date(date)) throw new Error('Use a valid YYYY-MM-DD date.');
  return date;
}

async function agenda(db, user_id, url, page, env) {
  const date = requested_date(url, env);
  const range = { user_id, start_date: date, end_date: date };
  const [[day], location, entries, journal, shifts, workouts] = await Promise.all([
    list_calendar_days(db, range),
    get_effective_location(db, { user_id, date }),
    list_calendar_entries(db, range),
    list_journal_entries_for_calendar(db, { ...range, include_notes: true }),
    list_work_shift_occurrences(db, { ...range, include_archived: true }),
    db.prepare(`SELECT s.id, w.name AS title, s.start_time, s.duration_minutes, s.notes, s.completed_at
      FROM fitness_scheduled_workouts s JOIN fitness_workouts w ON w.id = s.workout_id AND w.user_id = s.user_id
      WHERE s.user_id = ?1 AND s.scheduled_date = ?2 ORDER BY s.start_time, s.id`).bind(user_id, date).all(),
  ]);
  const items = [
    ...entries.map((entry) => ({ ...pick_fields(entry, ['id', 'kind', 'title', 'start_time', 'end_time',
      'origin', 'destination', 'mode']), travel: travel_details(entry.details) })),
    ...journal.map((entry) => ({
      kind: entry.kind === 'note' ? 'note' : entry.entry_type,
      ...pick_fields(entry, ['id', 'title', 'body', 'start_time', 'end_time', 'entry_date', 'end_date',
        'calendar_anchor_time', 'status', 'priority']),
      tags: entry.tags.map((tag) => tag.name),
    })),
    ...shifts.map((shift) => ({ kind: 'shift', ...pick_fields(shift, ['id', 'employer_name', 'job_title',
      'occurrence_date', 'date', 'start_time', 'end_time', 'notes', 'is_override']) })),
    ...workouts.results.map((row) => ({ kind: 'workout', ...row })),
  ];
  items.sort((a, b) => String(a.calendar_anchor_time || a.start_time || '99:99')
    .localeCompare(String(b.calendar_anchor_time || b.start_time || '99:99')) || String(a.id).localeCompare(String(b.id)));
  return page_rows([{ date, location, lodging: day?.lodging ?? null, notes: day?.notes ?? null }, ...items], page);
}

async function balances(db, user_id, url, page, env) {
  const date = requested_date(url, env);
  const { accounts, entries, ...summary } = await finance_day_detail(db, {
    user_id, date, app_timezone: get_app_timezone(env), ensure_accounts: false,
  });
  return page_rows([summary, ...accounts, ...entries], page);
}

export const organizer_sections = {
  'calendar-agenda': { label: 'Calendar · daily agenda', date: true, read: agenda },
  'calendar-days': owned('Calendar · days and notes', 'calendar_days',
    'id, date, location, lodging_name, lodging_type, notes, created_at, updated_at', 'date DESC, id'),
  'calendar-entries': {
    ...owned('Calendar · events, travel and lodging', 'calendar_entries',
      'id, date, kind, title, start_time, end_time, origin, destination, mode, sort_order, details_json, created_at, updated_at',
      'date DESC, sort_order, id'),
    map_rows: (rows) => rows.map(({ details_json, ...row }) => ({ ...row, travel: travel_details(parse_json(details_json, null)) })),
  },
  journal: {
    label: 'Journal · events, notes and todos',
    from: `journal_entries j LEFT JOIN entry_snoozes s ON s.user_id = j.user_id
      AND s.entity_id = j.id AND s.entity_type = 'journal_entry'`,
    fields: `j.id, j.entry_type, j.kind, j.title, j.body, j.status, j.priority, j.entry_date, j.end_date, j.start_time, j.end_time,
      j.duration_minutes, j.timezone, j.source_timezone, j.start_at, j.end_at, j.time_abstraction_name,
      j.completed_at, j.created_at, j.updated_at, j.source, s.snoozed_until`,
    where: 'j.user_id = ?1', order: 'j.created_at DESC, j.id',
  },
  tags: owned('Tags', 'tags', 'id, name, slug, created_at, updated_at', 'name COLLATE NOCASE, id'),
  'tag-assignments': {
    label: 'Tags · assignments', from: 'taggings g JOIN tags t ON t.id = g.tag_id AND t.user_id = g.user_id',
    fields: 't.id AS tag_id, t.name, g.entity_type, g.entity_id, g.created_at',
    where: `g.user_id = ?1 AND (
      (g.entity_type = 'journal_entry' AND EXISTS (SELECT 1 FROM journal_entries j WHERE j.id = g.entity_id AND j.user_id = g.user_id))
      OR (g.entity_type = 'finance_entry' AND EXISTS (SELECT 1 FROM finance_journal_entries e WHERE e.id = g.entity_id AND e.user_id = g.user_id))
      OR (g.entity_type = 'finance_recurring_template' AND EXISTS (SELECT 1 FROM finance_recurring_templates r WHERE r.id = g.entity_id AND r.user_id = g.user_id))
    )`,
    order: 'g.entity_type, g.entity_id, t.id',
  },
  reminders: owned('Reminders · schedule and delivery history', 'telegram_reminders',
    'id, entity_type, entity_id, lead_minutes, anchor_at, scheduled_at, enabled, delivery_state, attempt_count, sent_at, next_retry_at, created_at, updated_at',
    'scheduled_at DESC, id'),
  'finance-balances': { label: 'Finances · daily balances and occurrences', date: true, read: balances },
  'finance-accounts': owned('Finances · accounts', 'finance_accounts',
    'id, name, account_type, bank_account_type, currency, initial_balance_cents, is_bank_account, is_default_bank_account, is_archived, is_system, created_at, updated_at',
    'name COLLATE NOCASE, id'),
  'finance-entries': owned('Finances · ledger', 'finance_journal_entries',
    'id, entry_date, description, source, recurring_template_id, occurrence_date, created_at, updated_at', 'entry_date DESC, id'),
  'finance-lines': {
    label: 'Finances · debits and credits',
    from: `finance_journal_lines l JOIN finance_journal_entries e ON e.id = l.entry_id
      JOIN finance_accounts a ON a.id = l.account_id AND a.user_id = e.user_id`,
    fields: 'l.id, l.entry_id, e.entry_date, e.description, l.account_id, a.name AS account, l.debit_cents, l.credit_cents, l.memo, l.created_at',
    where: 'e.user_id = ?1', order: 'e.entry_date DESC, l.entry_id, l.id',
  },
  'finance-recurring': owned('Finances · recurring rules', 'finance_recurring_templates',
    `id, description, start_date, end_date, frequency, interval, monthly_days, bank_account_id, offset_account_id,
    amount_cents, entry_kind, source, is_archived, created_at, updated_at`, 'start_date DESC, id'),
  'finance-skips': {
    label: 'Finances · skipped occurrences',
    from: 'finance_recurring_skips s JOIN finance_recurring_templates t ON t.id = s.recurring_template_id',
    fields: 's.id, s.recurring_template_id, t.description, s.occurrence_date, s.created_at',
    where: 't.user_id = ?1', order: 's.occurrence_date DESC, s.id',
  },
  'finance-overrides': {
    label: 'Finances · occurrence overrides',
    from: `finance_recurring_occurrence_overrides o
      JOIN finance_recurring_templates t ON t.id = o.recurring_entry_id AND t.user_id = o.user_id
      JOIN finance_journal_entries e ON e.id = o.journal_entry_id AND e.user_id = o.user_id`,
    fields: 'o.id, o.recurring_entry_id, t.description, o.occurrence_date, o.journal_entry_id, o.created_at, o.updated_at',
    where: 'o.user_id = ?1', order: 'o.occurrence_date DESC, o.id',
  },
  'finance-history': {
    ...owned('Finances · edit history', 'finance_entry_edit_history',
      `id, target_type, journal_entry_id, recurring_entry_id, occurrence_date, edited_at, note,
      before_snapshot_json, after_snapshot_json, changed_fields_json`, 'edited_at DESC, id'),
    map_rows: (rows) => rows.map(({ before_snapshot_json, after_snapshot_json, changed_fields_json, ...row }) => {
      const changed = parse_json(changed_fields_json, []);
      return { ...row, before: finance_snapshot(before_snapshot_json), after: finance_snapshot(after_snapshot_json),
        changes: Array.isArray(changed) ? changed.filter((key) => SNAPSHOT_FIELDS.includes(key)) : [] };
    }),
  },
  employers: owned('Work · employers', 'work_employers',
    'id, name, job_title, location, notes, is_archived, created_at, updated_at', 'name COLLATE NOCASE, id'),
  shifts: {
    label: 'Work · shift schedules',
    from: 'work_shift_templates s LEFT JOIN work_employers e ON e.id = s.employer_id AND e.user_id = s.user_id',
    fields: `s.id, e.id AS employer_id, e.name AS employer, s.title, s.job_title_override, s.start_date, s.end_date, s.start_time,
      s.end_time, s.weekdays_json, s.notes, s.is_archived, s.created_at, s.updated_at`,
    where: 's.user_id = ?1', order: 's.start_date DESC, s.id',
  },
  'shift-skips': owned('Work · skipped shifts', 'work_shift_skips',
    'id, shift_template_id, occurrence_date, created_at, updated_at', 'occurrence_date DESC, id'),
  'shift-overrides': owned('Work · edited shifts', 'work_shift_occurrence_overrides',
    'id, shift_template_id, occurrence_date, effective_date, employer_name, job_title, start_time, end_time, notes, created_at, updated_at',
    'effective_date DESC, id'),
  settings: {
    label: 'Settings · preferences',
    read: async (db, user_id, url, page) => page === 1 ? [await load_user_settings(db, user_id)] : [],
  },
  'time-abstractions': {
    label: 'Settings · named times',
    async read(db, user_id, url, page) {
      const rows = await list_time_abstractions(db, user_id, { ensure_builtins: false });
      const names = new Set(rows.map((row) => row.name));
      const defaults = BUILTIN_TIME_ABSTRACTIONS.filter((item) => !names.has(item.name))
        .map((entry) => ({ ...entry, is_builtin: true, is_enabled: true }));
      return page_rows([...rows, ...defaults].sort((a, b) =>
        a.sort_order - b.sort_order || a.name.localeCompare(b.name)), page);
    },
  },
};
