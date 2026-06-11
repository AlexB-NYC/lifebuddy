import { list_todos_for_calendar } from './todo_repository.mjs';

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
    lodging: row.lodging_name || row.lodging_type ? {
      name: row.lodging_name || null,
      type: row.lodging_type || null,
    } : null,
    notes: row.notes || null,
    entries: [],
    todos: [],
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
      lodging: null,
      notes: null,
      entries: [],
      todos: [],
    });
  }
  return map.get(date);
}

export async function get_effective_location(db, { user_id, date }) {
  const row = await db.prepare(`
    SELECT location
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

async function attach_effective_locations(db, user_id, days) {
  for (const day of days) {
    day.explicit_location = day.location || null;
    day.effective_location = await get_effective_location(db, { user_id, date: day.date });
  }
  return days;
}

export async function list_calendar_range(db, { user_id, start_date, end_date }) {
  const [days, entries, todos] = await Promise.all([
    list_calendar_days(db, { user_id, start_date, end_date }),
    list_calendar_entries(db, { user_id, start_date, end_date }),
    list_todos_for_calendar(db, { user_id, start_date, end_date }),
  ]);

  const by_date = new Map(days.map((day) => [day.date, day]));
  for (const entry of entries) ensure_day(by_date, entry.date, user_id).entries.push(entry);
  for (const todo of todos) ensure_day(by_date, todo.calendar_date, user_id).todos.push(todo);

  const sorted = [...by_date.values()].sort((left, right) => left.date.localeCompare(right.date));
  return attach_effective_locations(db, user_id, sorted);
}

export async function get_calendar_day_detail(db, { user_id, date }) {
  const [day] = await list_calendar_range(db, { user_id, start_date: date, end_date: date });
  return day || {
    id: null,
    user_id,
    date,
    location: null,
    explicit_location: null,
    effective_location: await get_effective_location(db, { user_id, date }),
    lodging: null,
    notes: null,
    entries: [],
    todos: [],
  };
}

export async function upsert_calendar_day(db, day) {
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

  return get_calendar_day_detail(db, { user_id: day.user_id, date: day.date });
}

export async function create_calendar_entry(db, entry) {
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

  return get_calendar_day_detail(db, { user_id: entry.user_id, date: entry.date });
}
