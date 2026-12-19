import { list_journal_entries_for_calendar } from './journal_repository.mjs';
import { daily_finance_totals, finance_day_detail } from './finance_repository.mjs';
import { list_scheduled_workouts_for_calendar } from './fitness_repository.mjs';
import { record_sync_change } from './sync_repository.mjs';
import { list_work_shift_occurrences } from './work_repository.mjs';
import { apply_default_reminders } from './reminder_service.mjs';

export const DEFAULT_CALENDAR_LOCATION = 'Home';
const CALENDAR_FIELDS = 'id, user_id, date, location, lodging_name, lodging_type, notes, created_at, updated_at';
const ENTRY_FIELDS = 'id, user_id, date, kind, title, start_time, end_time, origin, destination, mode, sort_order, details_json, created_at, updated_at';

function normalize_calendar_day(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id || 'default',
    date: row.date,
    location: row.location || null,
    explicit_location: row.location || null,
    effective_location: row.effective_location || row.location || null,
    location_source: row.location ? 'explicit' : null,
    inherited_from_date: null,
    lodging: row.lodging_name || row.lodging_type ? {
      name: row.lodging_name || null,
      type: row.lodging_type || null,
    } : null,
    notes: row.notes || null,
    finance: null,
    entries: [],
    journal_entries: [],
    journal_notes: [],
    work_shifts: [],
    workouts: [],
    meals: [],
  };
}

function normalize_calendar_entry(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id || 'default',
    date: row.date,
    kind: row.kind,
    title: row.title,
    start_time: row.start_time || null,
    end_time: row.end_time || null,
    origin: row.origin || null,
    destination: row.destination || null,
    mode: row.mode || null,
    sort_order: row.sort_order || 0,
    details: row.details_json ? JSON.parse(row.details_json) : null,
  };
}

export async function list_calendar_days(db, { user_id, start_date, end_date }) {
  const result = await db.prepare(`
    SELECT ${CALENDAR_FIELDS}
    FROM calendar_days
    WHERE user_id = ?1 AND date >= ?2 AND date <= ?3
    ORDER BY date ASC
  `).bind(user_id, start_date, end_date).all();

  return (result.results || []).map(normalize_calendar_day).filter(Boolean);
}

export async function list_calendar_entries(db, { user_id, start_date, end_date }) {
  const result = await db.prepare(`
    SELECT ${ENTRY_FIELDS}
    FROM calendar_entries
    WHERE user_id = ?1 AND date >= ?2 AND date <= ?3
    ORDER BY date ASC, sort_order ASC, start_time ASC, created_at ASC
  `).bind(user_id, start_date, end_date).all();

  return (result.results || []).map(normalize_calendar_entry).filter(Boolean);
}

function ensure_day(map, date, user_id) {
  if (!map.has(date)) {
    map.set(date, {
      id: null,
      user_id,
      date,
      location: null,
      explicit_location: null,
      effective_location: null,
      location_source: null,
      inherited_from_date: null,
      lodging: null,
      notes: null,
      finance: null,
      entries: [],
      journal_entries: [],
      journal_notes: [],
      work_shifts: [],
      workouts: [],
      meals: [],
    });
  }
  return map.get(date);
}

export async function get_effective_location(db, { user_id, date }) {
  const row = await db.prepare(`
    SELECT date, location
    FROM calendar_days
    WHERE user_id = ?1
      AND date <= ?2
      AND location IS NOT NULL
      AND trim(location) != ''
    ORDER BY date DESC
    LIMIT 1
  `).bind(user_id, date).first();

  return row?.location || DEFAULT_CALENDAR_LOCATION;
}

async function get_effective_location_detail(db, { user_id, date }) {
  const row = await db.prepare(`
    SELECT date, location
    FROM calendar_days
    WHERE user_id = ?1
      AND date <= ?2
      AND location IS NOT NULL
      AND trim(location) != ''
    ORDER BY date DESC
    LIMIT 1
  `).bind(user_id, date).first();

  if (!row?.location) {
    return {
      effective_location: DEFAULT_CALENDAR_LOCATION,
      location_source: 'default',
      inherited_from_date: null,
    };
  }

  return {
    effective_location: row.location,
    location_source: row.date === date ? 'explicit' : 'inherited',
    inherited_from_date: row.date === date ? null : row.date,
  };
}

async function attach_effective_locations(db, user_id, days) {
  for (const day of days) {
    day.explicit_location = day.location || null;
    Object.assign(day, await get_effective_location_detail(db, { user_id, date: day.date }));
  }
  return days;
}

function add_days(date, offset) {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + offset));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}

async function inherited_location_at_range_start(db, { user_id, start_date }) {
  const detail = await get_effective_location_detail(db, { user_id, date: start_date });
  return detail.location_source === 'default' ? null : detail;
}

// The old "mark eaten" action already created log entries for those plans.
// Only load the fields the calendar needs, regardless of the number of foods.
async function list_calendar_meals(db, user_id, start_date, end_date) {
  const { results } = await db.prepare(`
    SELECT id, 'plan' AS kind, title, plan_date AS date, plan_time AS start_time, status
    FROM nutrition_meal_plans
    WHERE user_id = ?1 AND plan_date BETWEEN ?2 AND ?3 AND status != 'eaten'
    UNION ALL
    SELECT id, 'log', food_name, entry_date, entry_time, 'logged'
    FROM nutrition_log_entries
    WHERE user_id = ?1 AND entry_date BETWEEN ?2 AND ?3
  `).bind(user_id, start_date, end_date).all();
  return results || [];
}

export async function list_calendar_range(db, { user_id, start_date, end_date, include_notes_on_grid = false } = {}) {
  const [days, entries, journal_items, work_shifts, workouts, meals, finance_totals] = await Promise.all([
    list_calendar_days(db, { user_id, start_date, end_date }),
    list_calendar_entries(db, { user_id, start_date, end_date }),
    list_journal_entries_for_calendar(db, { user_id, start_date, end_date, include_notes: true }),
    list_work_shift_occurrences(db, { user_id, start_date, end_date, include_archived: true }),
    list_scheduled_workouts_for_calendar(db, { user_id, start_date, end_date }),
    list_calendar_meals(db, user_id, start_date, end_date).catch((error) => {
      // A preview can start before migration 0042 reaches the shared database.
      if (/no such column: (plan_time|entry_time)\b/i.test(error.message)) return [];
      throw error;
    }),
    daily_finance_totals(db, { user_id, start_date, end_date }).catch(() => new Map()),
  ]);

  const by_date = new Map(days.map((day) => [day.date, day]));
  for (const entry of entries) ensure_day(by_date, entry.date, user_id).entries.push(entry);
  for (const journal_item of journal_items) {
    const day = ensure_day(by_date, journal_item.calendar_date, user_id);
    if (journal_item.kind === 'note') {
      if (include_notes_on_grid) day.journal_notes.push(journal_item);
    } else {
      day.journal_entries.push(journal_item);
    }
  }
  for (const shift of work_shifts) ensure_day(by_date, shift.date, user_id).work_shifts.push(shift);
  for (const workout of workouts) ensure_day(by_date, workout.scheduled_date, user_id).workouts.push(workout);
  for (const meal of meals) ensure_day(by_date, meal.date, user_id).meals.push(meal);
  for (const [date, finance] of finance_totals.entries()) ensure_day(by_date, date, user_id).finance = finance;

  let current_location = await inherited_location_at_range_start(db, { user_id, start_date });
  for (let date = start_date; date <= end_date; date = add_days(date, 1)) {
    const day = by_date.get(date);
    if (day?.location) {
      current_location = {
        effective_location: day.location,
        location_source: 'explicit',
        inherited_from_date: null,
      };
    }
    if (current_location && current_location.location_source !== 'default') {
      const next_day = ensure_day(by_date, date, user_id);
      next_day.effective_location = current_location.effective_location;
      next_day.location_source = day?.location ? 'explicit' : 'inherited';
      next_day.inherited_from_date = day?.location ? null : (current_location.inherited_from_date || start_date);
    }
  }

  const sorted = [...by_date.values()].sort((left, right) => left.date.localeCompare(right.date));
  return attach_effective_locations(db, user_id, sorted);
}

export async function get_calendar_day_detail(db, { user_id, date, app_timezone = null, as_of_date = null, now = new Date() }) {
  const [day] = await list_calendar_range(db, { user_id, start_date: date, end_date: date, include_notes_on_grid: true });
  const location_detail = await get_effective_location_detail(db, { user_id, date });
  const detail = day || {
    id: null,
    user_id,
    date,
    location: null,
    explicit_location: null,
    effective_location: location_detail.effective_location,
    location_source: location_detail.location_source,
    inherited_from_date: location_detail.inherited_from_date,
    lodging: null,
    notes: null,
    finance: null,
    entries: [],
    journal_entries: [],
    journal_notes: [],
    work_shifts: [],
    workouts: [],
    meals: [],
  };
  try {
    detail.finance = await finance_day_detail(db, { user_id, date, app_timezone, as_of_date, now });
  } catch {
    detail.finance = {
      date,
      available: false,
      error: 'Finance data could not be loaded.',
      accounts: [],
      entries: [],
    };
  }
  return detail;
}

export async function upsert_calendar_day(db, day, options = {}) {
  const current = await db.prepare(`
    SELECT ${CALENDAR_FIELDS}
    FROM calendar_days
    WHERE user_id = ?1 AND date = ?2
  `).bind(day.user_id, day.date).first();

  await db.prepare(`
    INSERT INTO calendar_days (id, user_id, date, location, lodging_name, lodging_type, notes, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
    ON CONFLICT(user_id, date) DO UPDATE SET
      location = excluded.location,
      lodging_name = excluded.lodging_name,
      lodging_type = excluded.lodging_type,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).bind(
    day.id,
    day.user_id,
    day.date,
    day.location ?? null,
    day.lodging_name ?? null,
    day.lodging_type ?? null,
    day.notes ?? null,
    day.created_at,
    day.updated_at,
  ).run();

  const updated = await get_calendar_day_detail(db, { user_id: day.user_id, date: day.date, ...options });
  await record_sync_change(db, {
    user_id: day.user_id,
    entity_type: 'calendar_day',
    entity_id: updated.id || day.id,
    operation: current ? 'update' : 'create',
    record_json: updated,
    scope_json: { modules: ['calendar'], dates: [day.date], dirty_from: day.date },
    source: 'api',
  });
  return updated;
}

export async function create_calendar_entry(db, entry, options = {}) {
  await db.prepare(`
    INSERT INTO calendar_entries (
      id, user_id, date, kind, title, start_time, end_time, origin, destination, mode,
      sort_order, details_json, created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
  `).bind(
    entry.id,
    entry.user_id,
    entry.date,
    entry.kind,
    entry.title,
    entry.start_time ?? null,
    entry.end_time ?? null,
    entry.origin ?? null,
    entry.destination ?? null,
    entry.mode ?? null,
    entry.sort_order ?? 0,
    entry.details_json ?? null,
    entry.created_at,
    entry.updated_at,
  ).run();

  await apply_default_reminders(db, options.env || {}, entry.user_id, 'calendar_entry', entry.id, { reminders: entry.reminders, now: options.now || new Date(), entity: entry });

  const day = await get_calendar_day_detail(db, { user_id: entry.user_id, date: entry.date, ...options });
  const created_entry = day.entries.find((candidate) => candidate.id === entry.id) || null;
  await record_sync_change(db, {
    user_id: entry.user_id,
    entity_type: 'calendar_entry',
    entity_id: entry.id,
    operation: 'create',
    record_json: created_entry || {
      id: entry.id,
      user_id: entry.user_id,
      date: entry.date,
      kind: entry.kind,
      title: entry.title,
      start_time: entry.start_time ?? null,
      end_time: entry.end_time ?? null,
      origin: entry.origin ?? null,
      destination: entry.destination ?? null,
      mode: entry.mode ?? null,
      sort_order: entry.sort_order ?? 0,
      details: null,
    },
    scope_json: { modules: ['calendar'], dates: [entry.date] },
    source: 'api',
  });
  return day;
}
