import { list_todos_for_calendar } from './todo_repository.mjs';

function normalize_calendar_day(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id || 'default',
    date: row.date,
    location: row.location || null,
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
    SELECT id, user_id, date, location, lodging_name, lodging_type, notes, created_at, updated_at
    FROM calendar_days
    WHERE user_id = ?1 AND date >= ?2 AND date <= ?3
    ORDER BY date ASC
  `).bind(user_id, start_date, end_date).all();

  return (result.results || []).map(normalize_calendar_day).filter(Boolean);
}

export async function list_calendar_entries(db, { user_id, start_date, end_date }) {
  const result = await db.prepare(`
    SELECT id, user_id, date, kind, title, start_time, end_time, origin, destination, mode, sort_order, details_json, created_at, updated_at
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
      lodging: null,
      notes: null,
      entries: [],
      todos: [],
    });
  }
  return map.get(date);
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

  return [...by_date.values()].sort((left, right) => left.date.localeCompare(right.date));
}
