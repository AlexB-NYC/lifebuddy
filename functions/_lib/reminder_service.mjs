import { get_app_timezone, to_local_date_string, to_local_time_string, zoned_local_datetime_to_utc } from './date_utils.mjs';
import { send_telegram_message } from './telegram_client.mjs';

export const REMINDER_STATES = Object.freeze({
  PENDING: 'pending', SENDING: 'sending', SENT: 'sent', FAILED: 'failed', CANCELLED: 'cancelled', EXPIRED: 'expired',
});

const MAX_ATTEMPTS = 5;
const STALE_CLAIM_MINUTES = 10;
const DEFAULT_BATCH_SIZE = 50;

function now_iso(now = new Date()) { return now.toISOString(); }
function as_id(value) { return String(value ?? '').trim(); }
function is_hhmm(value) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '')); }
function normalize_bool(value) { return value === true || value === 1 || value === '1' ? 1 : 0; }

export function validate_lead_minutes(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) throw new Error('lead_minutes must be a non-negative integer.');
  return number;
}

export function lead_from_custom(value, unit = 'minutes') {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) throw new Error('Reminder lead value must be a non-negative integer.');
  const normalized_unit = String(unit || 'minutes').toLowerCase();
  if (['minute', 'minutes'].includes(normalized_unit)) return number;
  if (['hour', 'hours'].includes(normalized_unit)) return number * 60;
  if (['day', 'days'].includes(normalized_unit)) return number * 1440;
  throw new Error('Reminder unit must be minutes, hours, or days.');
}

function exact_anchor_from_date_time({ date, time, timezone }) {
  if (!date || !is_hhmm(time)) return null;
  const utc = zoned_local_datetime_to_utc({ date, time, timezone });
  return utc.toISOString();
}

export const REMINDABLE_ENTITY_ADAPTERS = Object.freeze({
  journal_entry: {
    default_leads: (entity) => entity?.kind === 'entry' && entity?.entry_type === 'todo' ? [0] : (entity?.kind === 'entry' && entity?.entry_type === 'event' ? [0] : []),
    get: async (db, user_id, entity_id) => db.prepare(`SELECT id, user_id, kind, entry_type, title, entry_date, start_time, timezone, start_at, status FROM journal_entries WHERE user_id = ?1 AND id = ?2`).bind(user_id, entity_id).first(),
    anchor: (entity, env = {}) => entity?.start_at || exact_anchor_from_date_time({ date: entity?.entry_date, time: entity?.start_time, timezone: entity?.timezone || get_app_timezone(env) }),
    title: (entity) => entity?.title || 'Untitled entry',
    type_label: (entity) => entity?.entry_type === 'todo' ? 'Todo' : 'Event',
    time_word: (entity) => entity?.entry_type === 'todo' ? 'Due' : 'Starts',
  },
  calendar_entry: {
    default_leads: () => [0],
    get: async (db, user_id, entity_id) => db.prepare(`SELECT id, user_id, title, date, start_time, kind FROM calendar_entries WHERE user_id = ?1 AND id = ?2`).bind(user_id, entity_id).first(),
    anchor: (entity, env = {}) => exact_anchor_from_date_time({ date: entity?.date, time: entity?.start_time, timezone: get_app_timezone(env) }),
    title: (entity) => entity?.title || 'Calendar entry',
    type_label: () => 'Event',
    time_word: () => 'Starts',
  },
  fitness_scheduled_workout: {
    default_leads: () => [30],
    get: async (db, user_id, entity_id) => db.prepare(`SELECT s.id, s.user_id, s.scheduled_date, s.start_time, w.name AS title FROM fitness_scheduled_workouts s LEFT JOIN fitness_workouts w ON w.id = s.workout_id AND w.user_id = s.user_id WHERE s.user_id = ?1 AND s.id = ?2`).bind(user_id, Number(entity_id)).first(),
    anchor: (entity, env = {}) => exact_anchor_from_date_time({ date: entity?.scheduled_date, time: entity?.start_time, timezone: get_app_timezone(env) }),
    title: (entity) => entity?.title || 'Workout',
    type_label: () => 'Workout',
    time_word: () => 'Starts',
  },
  work_shift_template: {
    default_leads: () => [60],
    get: async (db, user_id, entity_id) => db.prepare(`SELECT t.id, t.user_id, t.title, t.start_date, t.start_time, e.name AS employer_name FROM work_shift_templates t LEFT JOIN work_employers e ON e.id = t.employer_id AND e.user_id = t.user_id WHERE t.user_id = ?1 AND t.id = ?2 AND t.is_archived = 0`).bind(user_id, entity_id).first(),
    anchor: (entity, env = {}) => exact_anchor_from_date_time({ date: entity?.start_date, time: entity?.start_time, timezone: get_app_timezone(env) }),
    title: (entity) => entity?.title || entity?.employer_name || 'Work shift',
    type_label: () => 'Work shift',
    time_word: () => 'Starts',
  },
});

export function reminder_adapter(entity_type) {
  const adapter = REMINDABLE_ENTITY_ADAPTERS[String(entity_type || '')];
  if (!adapter) throw new Error('Unsupported reminder entity_type.');
  return adapter;
}

export async function resolve_reminder_entity(db, env, user_id, entity_type, entity_id) {
  const adapter = reminder_adapter(entity_type);
  const entity = await adapter.get(db, user_id, as_id(entity_id));
  if (!entity) throw new Error('Reminder entity not found.');
  const anchor_at = adapter.anchor(entity, env);
  return { adapter, entity, anchor_at };
}

export function calculate_scheduled_at(anchor_at, lead_minutes) {
  if (!anchor_at) return null;
  return new Date(new Date(anchor_at).getTime() - validate_lead_minutes(lead_minutes) * 60000).toISOString();
}

export function normalize_reminder(row) {
  if (!row) return null;
  return { ...row, lead_minutes: Number(row.lead_minutes), enabled: Number(row.enabled) ? 1 : 0, attempt_count: Number(row.attempt_count || 0) };
}

export async function list_reminders_for_entity(db, user_id, entity_type, entity_id) {
  reminder_adapter(entity_type);
  const result = await db.prepare(`SELECT * FROM telegram_reminders WHERE user_id = ?1 AND entity_type = ?2 AND entity_id = ?3 ORDER BY lead_minutes ASC, created_at ASC`).bind(user_id, entity_type, as_id(entity_id)).all();
  return (result.results || []).map(normalize_reminder);
}

async function insert_reminder(db, env, user_id, entity_type, entity_id, lead_minutes, { enabled = 1, now = new Date(), allow_past = false, entity: supplied_entity = null } = {}) {
  lead_minutes = validate_lead_minutes(lead_minutes);
  const adapter = reminder_adapter(entity_type);
  const entity = supplied_entity || (await adapter.get(db, user_id, as_id(entity_id)));
  if (!entity) throw new Error('Reminder entity not found.');
  const anchor_at = adapter.anchor(entity, env);
  if (!anchor_at) throw new Error('Reminder entity must have an exact date and time.');
  const scheduled_at = calculate_scheduled_at(anchor_at, lead_minutes);
  const timestamp = now_iso(now);
  const state = scheduled_at <= timestamp && !allow_past ? REMINDER_STATES.EXPIRED : REMINDER_STATES.PENDING;
  const existing = await db.prepare(`SELECT id FROM telegram_reminders WHERE user_id = ?1 AND entity_type = ?2 AND entity_id = ?3 AND lead_minutes = ?4 AND delivery_state != 'cancelled'`).bind(user_id, entity_type, as_id(entity_id), lead_minutes).first();
  if (existing) throw new Error('A reminder with this lead time already exists for this entry.');
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO telegram_reminders (id, user_id, entity_type, entity_id, lead_minutes, anchor_at, scheduled_at, enabled, delivery_state, attempt_count, claimed_at, next_retry_at, sent_at, last_error, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, NULL, NULL, NULL, NULL, ?10, ?11)`).bind(id, user_id, entity_type, as_id(entity_id), lead_minutes, anchor_at, scheduled_at, normalize_bool(enabled), state, timestamp, timestamp).run();
  return normalize_reminder(await db.prepare(`SELECT * FROM telegram_reminders WHERE id = ?1`).bind(id).first());
}

export async function create_reminder(db, env, user_id, input, options = {}) {
  return insert_reminder(db, env, user_id, input.entity_type, input.entity_id, input.lead_minutes, options);
}

export async function apply_default_reminders(db, env, user_id, entity_type, entity_id, { reminders, now = new Date(), entity: supplied_entity = null } = {}) {
  const adapter = reminder_adapter(entity_type);
  const entity = supplied_entity || (await adapter.get(db, user_id, as_id(entity_id)));
  if (!entity) throw new Error('Reminder entity not found.');
  const anchor_at = adapter.anchor(entity, env);
  const leads = Array.isArray(reminders) ? reminders.map((item) => validate_lead_minutes(item.lead_minutes ?? item)) : adapter.default_leads(entity);
  if (!anchor_at || !leads.length) return [];
  const created = [];
  for (const lead of [...new Set(leads)]) {
    const scheduled_at = calculate_scheduled_at(anchor_at, lead);
    if (scheduled_at <= now_iso(now)) continue;
    try {
      created.push(await insert_reminder(db, env, user_id, entity_type, entity_id, lead, { now, entity }));
    } catch (error) {
      if (!/telegram_reminders|Unsupported/.test(String(error?.message || error))) throw error;
    }
  }
  return created;
}

export async function update_reminder(db, env, user_id, reminder_id, updates = {}, now = new Date()) {
  const current = normalize_reminder(await db.prepare(`SELECT * FROM telegram_reminders WHERE user_id = ?1 AND id = ?2`).bind(user_id, reminder_id).first());
  if (!current) throw new Error('Reminder not found.');
  const lead = updates.lead_minutes === undefined ? current.lead_minutes : validate_lead_minutes(updates.lead_minutes);
  const enabled = updates.enabled === undefined ? current.enabled : normalize_bool(updates.enabled);
  const { anchor_at } = await resolve_reminder_entity(db, env, user_id, current.entity_type, current.entity_id);
  if (!anchor_at) throw new Error('Reminder entity must have an exact date and time.');
  const scheduled_at = calculate_scheduled_at(anchor_at, lead);
  const state = scheduled_at <= now_iso(now) ? REMINDER_STATES.EXPIRED : REMINDER_STATES.PENDING;
  await db.prepare(`UPDATE telegram_reminders SET lead_minutes = ?1, anchor_at = ?2, scheduled_at = ?3, enabled = ?4, delivery_state = ?5, claimed_at = NULL, next_retry_at = NULL, sent_at = NULL, last_error = NULL, updated_at = ?6 WHERE user_id = ?7 AND id = ?8`).bind(lead, anchor_at, scheduled_at, enabled, state, now_iso(now), user_id, reminder_id).run();
  return normalize_reminder(await db.prepare(`SELECT * FROM telegram_reminders WHERE id = ?1`).bind(reminder_id).first());
}

export async function delete_reminder(db, user_id, reminder_id, now = new Date()) {
  await db.prepare(`UPDATE telegram_reminders SET delivery_state = 'cancelled', updated_at = ?1 WHERE user_id = ?2 AND id = ?3`).bind(now_iso(now), user_id, reminder_id).run();
  return { ok: true, id: reminder_id };
}

export async function recalculate_entity_reminders(db, env, user_id, entity_type, entity_id, now = new Date()) {
  let anchor_at = null;
  try { ({ anchor_at } = await resolve_reminder_entity(db, env, user_id, entity_type, entity_id)); } catch { anchor_at = null; }
  let reminders = [];
  try { reminders = await list_reminders_for_entity(db, user_id, entity_type, entity_id); } catch (error) { if (/telegram_reminders|Unsupported/.test(String(error?.message || error))) return; throw error; }
  for (const reminder of reminders.filter((item) => item.delivery_state !== REMINDER_STATES.CANCELLED && item.delivery_state !== REMINDER_STATES.SENT)) {
    const scheduled_at = calculate_scheduled_at(anchor_at, reminder.lead_minutes);
    const state = !anchor_at || !scheduled_at || scheduled_at <= now_iso(now) ? REMINDER_STATES.EXPIRED : REMINDER_STATES.PENDING;
    await db.prepare(`UPDATE telegram_reminders SET anchor_at = ?1, scheduled_at = ?2, delivery_state = ?3, claimed_at = NULL, next_retry_at = NULL, updated_at = ?4 WHERE id = ?5`).bind(anchor_at, scheduled_at, state, now_iso(now), reminder.id).run();
  }
}

export async function cancel_entity_reminders(db, user_id, entity_type, entity_id, now = new Date()) {
  reminder_adapter(entity_type);
  try {
    await db.prepare(`UPDATE telegram_reminders SET delivery_state = 'cancelled', updated_at = ?1 WHERE user_id = ?2 AND entity_type = ?3 AND entity_id = ?4 AND delivery_state IN ('pending','sending','failed','expired')`).bind(now_iso(now), user_id, entity_type, as_id(entity_id)).run();
  } catch (error) {
    if (!/telegram_reminders|Unsupported/.test(String(error?.message || error))) throw error;
  }
}

export async function due_reminders(db, now = new Date(), limit = DEFAULT_BATCH_SIZE) {
  const cutoff = now_iso(now);
  const stale = new Date(now.getTime() - STALE_CLAIM_MINUTES * 60000).toISOString();
  const result = await db.prepare(`SELECT * FROM telegram_reminders WHERE enabled = 1 AND scheduled_at <= ?1 AND (delivery_state = 'pending' OR (delivery_state = 'failed' AND (next_retry_at IS NULL OR next_retry_at <= ?1)) OR (delivery_state = 'sending' AND claimed_at <= ?2)) ORDER BY scheduled_at ASC LIMIT ?3`).bind(cutoff, stale, limit).all();
  return (result.results || []).map(normalize_reminder);
}

export async function claim_reminder(db, reminder_id, now = new Date()) {
  const claimed_at = now_iso(now);
  const stale = new Date(now.getTime() - STALE_CLAIM_MINUTES * 60000).toISOString();
  const result = await db.prepare(`UPDATE telegram_reminders SET delivery_state = 'sending', claimed_at = ?1, updated_at = ?1 WHERE id = ?2 AND enabled = 1 AND (delivery_state IN ('pending','failed') OR (delivery_state = 'sending' AND claimed_at <= ?3))`).bind(claimed_at, reminder_id, stale).run();
  return Number(result.meta?.changes ?? result.changes ?? 0) > 0;
}

export async function mark_reminder_sent(db, reminder_id, now = new Date()) {
  await db.prepare(`UPDATE telegram_reminders SET delivery_state = 'sent', sent_at = ?1, claimed_at = NULL, updated_at = ?1, last_error = NULL WHERE id = ?2`).bind(now_iso(now), reminder_id).run();
}

export async function mark_reminder_failed(db, reminder_id, error, { permanent = false, now = new Date() } = {}) {
  const current = normalize_reminder(await db.prepare(`SELECT * FROM telegram_reminders WHERE id = ?1`).bind(reminder_id).first());
  if (!current) return;
  const attempts = current.attempt_count + 1;
  const final = permanent || attempts >= MAX_ATTEMPTS;
  const delay_minutes = Math.min(60, 2 ** Math.max(0, attempts - 1));
  const next_retry_at = final ? null : new Date(now.getTime() + delay_minutes * 60000).toISOString();
  await db.prepare(`UPDATE telegram_reminders SET delivery_state = ?1, attempt_count = ?2, claimed_at = NULL, next_retry_at = ?3, last_error = ?4, updated_at = ?5 WHERE id = ?6`).bind(final ? REMINDER_STATES.FAILED : REMINDER_STATES.FAILED, attempts, next_retry_at, String(error?.message || error || 'Telegram delivery failed.').slice(0, 500), now_iso(now), reminder_id).run();
}

export async function telegram_chat_for_user(db, user_id) {
  const row = await db.prepare(`SELECT external_user_id FROM user_identities WHERE user_id = ?1 AND provider = 'telegram' ORDER BY updated_at DESC LIMIT 1`).bind(user_id).first();
  return row?.external_user_id || null;
}

export function format_reminder_message({ entity, adapter, anchor_at, timezone }) {
  const date = new Date(anchor_at);
  const local_date = to_local_date_string(date, timezone);
  const local_time = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(date);
  const today = to_local_date_string(new Date(), timezone);
  const day_text = local_date === today ? 'today' : local_date;
  return `Reminder — ${adapter.type_label(entity)}: ${adapter.title(entity)}. ${adapter.time_word(entity)} ${day_text} at ${local_time}.`;
}

export async function dispatch_due_reminders(db, env, { now = new Date(), limit = DEFAULT_BATCH_SIZE, fetch_impl = fetch } = {}) {
  const reminders = await due_reminders(db, now, limit);
  const results = [];
  for (const reminder of reminders) {
    if (!(await claim_reminder(db, reminder.id, now))) continue;
    try {
      const { adapter, entity, anchor_at } = await resolve_reminder_entity(db, env, reminder.user_id, reminder.entity_type, reminder.entity_id);
      if (!anchor_at) { await mark_reminder_failed(db, reminder.id, 'Reminder entity no longer has an exact date and time.', { permanent: true, now }); continue; }
      const chat_id = await telegram_chat_for_user(db, reminder.user_id);
      if (!chat_id) { await mark_reminder_failed(db, reminder.id, 'No Telegram chat is linked for this user.', { permanent: true, now }); continue; }
      if (!env.TELEGRAM_BOT_TOKEN) { await mark_reminder_failed(db, reminder.id, 'TELEGRAM_BOT_TOKEN is not configured.', { permanent: true, now }); continue; }
      const timezone = entity.timezone || get_app_timezone(env);
      const message = format_reminder_message({ entity, adapter, anchor_at, timezone });
      const response = await send_telegram_message(env, chat_id, message, fetch_impl);
      if (!response?.ok) throw new Error(response?.skipped ? 'Telegram token is not configured.' : 'Telegram sendMessage failed.');
      await mark_reminder_sent(db, reminder.id, now);
      results.push({ id: reminder.id, state: 'sent' });
    } catch (error) {
      await mark_reminder_failed(db, reminder.id, error, { permanent: false, now });
      results.push({ id: reminder.id, state: 'failed', error: String(error?.message || error) });
    }
  }
  return results;
}
