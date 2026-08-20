import { zoned_local_datetime_to_utc } from './date_utils.mjs';

export const DEFAULT_JOURNAL_SNOOZE = Object.freeze({
  mode: 'for',
  unit: 'days',
  amount: 1,
});

const SNOOZE_ENTITY_TYPE = 'journal_entry';
const JOURNAL_SNOOZE_QUERY_BATCH_SIZE = 50;
const SNOOZE_MODES = new Set(['for', 'until']);
const SNOOZE_UNITS = new Set(['hours', 'days']);
const SNOOZE_LIMITS = Object.freeze({
  hours: 8760,
  days: 365,
});

function valid_hhmm(value) {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(value || ''));
}

function unit_label(unit, amount) {
  const base = unit === 'hours' ? 'hour' : 'day';
  return `${amount} ${base}${amount === 1 ? '' : 's'}`;
}

export function normalize_snooze_mode(value) {
  const mode = String(value || DEFAULT_JOURNAL_SNOOZE.mode).trim().toLowerCase();
  if (!SNOOZE_MODES.has(mode)) throw new Error('Snooze mode must be for or until.');
  return mode;
}

export function normalize_snooze_unit(value) {
  const unit = String(value || DEFAULT_JOURNAL_SNOOZE.unit).trim().toLowerCase();
  if (!SNOOZE_UNITS.has(unit)) throw new Error('Snooze unit must be hours or days.');
  return unit;
}

export function normalize_snooze_amount(value, unit = DEFAULT_JOURNAL_SNOOZE.unit) {
  const amount = Number(value ?? DEFAULT_JOURNAL_SNOOZE.amount);
  if (!Number.isInteger(amount) || amount < 1) throw new Error('Snooze amount must be a positive integer.');
  const max = SNOOZE_LIMITS[unit] || 365;
  if (amount > max) throw new Error(`Snooze amount must be ${max} or less for ${unit}.`);
  return amount;
}

export function normalize_snooze_settings(input = {}, base = DEFAULT_JOURNAL_SNOOZE) {
  const unit = normalize_snooze_unit(input.unit ?? base.unit);
  return {
    mode: normalize_snooze_mode(input.mode ?? base.mode),
    unit,
    amount: normalize_snooze_amount(input.amount ?? base.amount, unit),
  };
}

export function is_active_snooze(entry = {}, now = new Date()) {
  const parsed = Date.parse(entry.snoozed_until || entry.snooze?.snoozed_until || '');
  const current = now instanceof Date ? now : new Date(now);
  return Number.isFinite(parsed) && Number.isFinite(current.getTime()) && parsed > current.getTime();
}

function snooze_from_row(row = null) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    snoozed_until: row.snoozed_until,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function with_snooze(entry, row = null) {
  const snooze = snooze_from_row(row);
  return {
    ...entry,
    snooze,
    snoozed_until: snooze?.snoozed_until || null,
  };
}

export async function attach_snoozes_to_journal_entries(db, entries = []) {
  const normalized = entries || [];
  if (!normalized.length) return normalized;

  const by_user = new Map();
  for (const entry of normalized) {
    if (!entry?.user_id || !entry?.id) continue;
    if (!by_user.has(entry.user_id)) by_user.set(entry.user_id, []);
    by_user.get(entry.user_id).push(String(entry.id));
  }

  const snoozes = new Map();
  for (const [user_id, ids] of by_user.entries()) {
    const unique_ids = [...new Set(ids)];
    if (!unique_ids.length) continue;
    for (let offset = 0; offset < unique_ids.length; offset += JOURNAL_SNOOZE_QUERY_BATCH_SIZE) {
      const batch = unique_ids.slice(offset, offset + JOURNAL_SNOOZE_QUERY_BATCH_SIZE);
      const placeholders = batch.map((_, index) => `?${index + 3}`).join(', ');
      const result = await db.prepare(`
        SELECT id, user_id, entity_type, entity_id, snoozed_until, created_at, updated_at
        FROM entry_snoozes
        WHERE user_id = ?1
          AND entity_type = ?2
          AND entity_id IN (${placeholders})
      `).bind(user_id, SNOOZE_ENTITY_TYPE, ...batch).all();
      for (const row of result.results || []) {
        snoozes.set(`${row.user_id}:${row.entity_id}`, row);
      }
    }
  }

  return normalized.map((entry) => with_snooze(entry, snoozes.get(`${entry.user_id}:${entry.id}`)));
}

export function filter_journal_entries_by_snooze(entries = [], filter = 'visible', now = new Date()) {
  if (filter === 'all') return entries;
  if (filter === 'active') return entries.filter((entry) => is_active_snooze(entry, now));
  return entries.filter((entry) => !is_active_snooze(entry, now));
}

function entry_occurrence_date(entry = {}, timezone = 'America/Los_Angeles') {
  if (entry.start_at) {
    const parsed = new Date(entry.start_at);
    if (Number.isFinite(parsed.getTime())) return parsed;
  }
  if (!entry.entry_date) return null;

  const time = valid_hhmm(entry.start_time) ? entry.start_time : '06:00';
  return zoned_local_datetime_to_utc({
    date: entry.entry_date,
    time,
    timezone: entry.timezone || timezone,
  });
}

export function calculate_snoozed_until({
  entry,
  mode = DEFAULT_JOURNAL_SNOOZE.mode,
  unit = DEFAULT_JOURNAL_SNOOZE.unit,
  amount = DEFAULT_JOURNAL_SNOOZE.amount,
  now = new Date(),
  timezone = 'America/Los_Angeles',
} = {}) {
  const normalized_unit = normalize_snooze_unit(unit);
  const normalized = {
    mode: normalize_snooze_mode(mode),
    unit: normalized_unit,
    amount: normalize_snooze_amount(amount, normalized_unit),
  };
  const current = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(current.getTime())) throw new Error('Current time is invalid.');
  const offset_ms = normalized.amount * (normalized.unit === 'hours' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000);

  if (normalized.mode === 'for') {
    return new Date(current.getTime() + offset_ms).toISOString();
  }

  const occurrence = entry_occurrence_date(entry, timezone);
  if (!occurrence) throw new Error('Until snooze requires a dated entry.');
  const snoozed_until = new Date(occurrence.getTime() - offset_ms);
  if (snoozed_until.getTime() <= current.getTime()) {
    throw new Error(`This entry is already within ${unit_label(normalized.unit, normalized.amount)}.`);
  }
  return snoozed_until.toISOString();
}

export async function get_journal_entry_snooze(db, user_id, entry_id) {
  return snooze_from_row(await db.prepare(`
    SELECT id, user_id, entity_type, entity_id, snoozed_until, created_at, updated_at
    FROM entry_snoozes
    WHERE user_id = ?1 AND entity_type = ?2 AND entity_id = ?3
  `).bind(user_id, SNOOZE_ENTITY_TYPE, String(entry_id)).first());
}

export async function upsert_journal_entry_snooze(db, {
  user_id,
  entry_id,
  snoozed_until,
  now = new Date(),
}) {
  const timestamp = (now instanceof Date ? now : new Date(now)).toISOString();
  await db.prepare(`
    INSERT INTO entry_snoozes (user_id, entity_type, entity_id, snoozed_until, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT(user_id, entity_type, entity_id) DO UPDATE SET
      snoozed_until = excluded.snoozed_until,
      updated_at = excluded.updated_at
  `).bind(user_id, SNOOZE_ENTITY_TYPE, String(entry_id), snoozed_until, timestamp, timestamp).run();
  return get_journal_entry_snooze(db, user_id, entry_id);
}

export async function clear_journal_entry_snooze(db, user_id, entry_id) {
  await db.prepare(`
    DELETE FROM entry_snoozes
    WHERE user_id = ?1 AND entity_type = ?2 AND entity_id = ?3
  `).bind(user_id, SNOOZE_ENTITY_TYPE, String(entry_id)).run();
  return null;
}
