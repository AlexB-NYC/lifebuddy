import { get_tags_for_entities, set_entity_tags } from './tag_repository.mjs';
import { record_sync_change } from './sync_repository.mjs';

const TODO_FIELDS = `
  id, user_id, title, notes, status, priority, due_date, due_time, timezone, source, raw_input,
  created_at, updated_at, completed_at, name, description, due_at, do_at, project, completed,
  time_abstraction_id, time_abstraction_name, due_start_time, due_duration_minutes, entry_type
`;

export function has_db(env = {}) {
  return !!env.DB;
}

export function normalize_entry_type(value) {
  const entry_type = String(value || 'todo').trim().toLowerCase();
  if (entry_type === 'event' || entry_type === 'todo') return entry_type;
  throw new Error('Entry type must be event or todo.');
}

export function normalize_todo(row) {
  if (!row) return null;
  const title = row.title || row.name || '';
  const status = row.status || (row.completed ? 'done' : 'open');
  const due_date = row.due_date || (row.due_at ? String(row.due_at).slice(0, 10) : null);
  const entry_type = normalize_entry_type(row.entry_type || 'todo');

  return {
    ...row,
    user_id: row.user_id || 'default',
    title,
    notes: row.notes ?? row.description ?? null,
    status,
    priority: row.priority || 'normal',
    due_date,
    due_time: row.due_time || null,
    timezone: row.timezone || 'America/Los_Angeles',
    source: row.source || 'web',
    raw_input: row.raw_input || null,
    name: row.name || title,
    description: row.description ?? row.notes ?? null,
    completed: row.completed ?? (status === 'done' ? 1 : 0),
    time_abstraction_id: row.time_abstraction_id || null,
    time_abstraction_name: row.time_abstraction_name || null,
    due_start_time: row.due_start_time || null,
    due_duration_minutes: row.due_duration_minutes == null ? null : Number(row.due_duration_minutes),
    entry_type,
    tags: row.tags || [],
  };
}

function todo_date_values(todo = {}) {
  return [todo.due_date, todo.due_at && String(todo.due_at).slice(0, 10), todo.do_at && String(todo.do_at).slice(0, 10)]
    .filter(Boolean);
}

function todo_sync_scope(...todos) {
  return {
    modules: ['todos', 'calendar'],
    dates: [...new Set(todos.flatMap(todo_date_values))],
  };
}

export async function create_todo(db, todo) {
  const entry_type = normalize_entry_type(todo.entry_type || 'todo');
  if (entry_type === 'event' && (todo.status === 'done' || todo.completed || todo.completed_at)) {
    throw new Error('Regular events cannot be completed.');
  }
  const completed = todo.status === 'done' ? 1 : 0;
  const name = todo.name || todo.title;
  const description = todo.description ?? todo.notes ?? null;
  const due_at = todo.due_at ?? null;
  const do_at = todo.do_at ?? null;

  await db.prepare(`
    INSERT INTO todos (
      id, user_id, title, notes, status, priority, due_date, due_time, timezone, source, raw_input,
      created_at, updated_at, completed_at, name, description, due_at, do_at, project, completed,
      time_abstraction_id, time_abstraction_name, due_start_time, due_duration_minutes, entry_type
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25)
  `).bind(
    todo.id,
    todo.user_id,
    todo.title,
    todo.notes ?? null,
    todo.status || 'open',
    todo.priority || 'normal',
    todo.due_date ?? null,
    todo.due_time ?? null,
    todo.timezone || 'America/Los_Angeles',
    todo.source || 'api',
    todo.raw_input ?? null,
    todo.created_at,
    todo.updated_at,
    todo.completed_at ?? null,
    name,
    description,
    due_at,
    do_at,
    todo.project ?? null,
    completed,
    todo.time_abstraction_id ?? null,
    todo.time_abstraction_name ?? null,
    todo.due_start_time ?? null,
    todo.due_duration_minutes ?? null,
    entry_type,
  ).run();

  const created = normalize_todo({ ...todo, entry_type });
  if (todo.tags !== undefined || todo.tag_names !== undefined) {
    created.tags = await set_entity_tags(db, created.user_id, 'todo', created.id, todo.tags ?? todo.tag_names);
  }

  await record_sync_change(db, {
    user_id: created.user_id,
    entity_type: 'todo',
    entity_id: created.id,
    operation: 'create',
    record_json: created,
    scope_json: todo_sync_scope(created),
    source: created.source || 'api',
  });

  return created;
}

async function attach_tags_to_todos(db, todos) {
  const normalized = todos.map(normalize_todo).filter(Boolean);
  if (!normalized.length) return normalized;

  const by_user = new Map();
  for (const todo of normalized) {
    if (!by_user.has(todo.user_id)) by_user.set(todo.user_id, []);
    by_user.get(todo.user_id).push(todo.id);
  }

  const tag_maps = new Map();
  for (const [user_id, ids] of by_user.entries()) {
    tag_maps.set(user_id, await get_tags_for_entities(db, user_id, 'todo', ids));
  }

  return normalized.map((todo) => ({
    ...todo,
    tags: tag_maps.get(todo.user_id)?.[todo.id] || [],
  }));
}

export async function get_todo(db, todo_id, user_id = null) {
  const sql = user_id
    ? `SELECT ${TODO_FIELDS} FROM todos WHERE id = ?1 AND user_id = ?2`
    : `SELECT ${TODO_FIELDS} FROM todos WHERE id = ?1`;
  const stmt = user_id ? db.prepare(sql).bind(todo_id, user_id) : db.prepare(sql).bind(todo_id);
  const todo = normalize_todo(await stmt.first());
  if (!todo) return null;
  const [with_tags] = await attach_tags_to_todos(db, [todo]);
  return with_tags;
}

export async function list_todos(db, filters = {}) {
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
  if (filters.due_date) {
    clauses.push(`due_date = ?${binds.length + 1}`);
    binds.push(filters.due_date);
  }
  if (filters.entry_type) {
    clauses.push(`entry_type = ?${binds.length + 1}`);
    binds.push(normalize_entry_type(filters.entry_type));
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await db.prepare(`
    SELECT ${TODO_FIELDS}
    FROM todos
    ${where}
    ORDER BY
      due_date IS NULL ASC,
      due_date ASC,
      COALESCE(due_start_time, due_time) IS NULL ASC,
      COALESCE(due_start_time, due_time) ASC,
      created_at ASC
    LIMIT 100
  `).bind(...binds).all();

  return attach_tags_to_todos(db, result.results || []);
}

function todo_calendar_date(todo) {
  if (todo.due_date) return todo.due_date;
  if (todo.due_at) return String(todo.due_at).slice(0, 10);
  if (todo.do_at) return String(todo.do_at).slice(0, 10);
  return null;
}

export async function list_todos_for_calendar(db, { user_id, start_date, end_date }) {
  const result = await db.prepare(`
    SELECT ${TODO_FIELDS}
    FROM todos
    WHERE user_id = ?1
      AND status != 'cancelled'
      AND (
        due_date BETWEEN ?2 AND ?3
        OR substr(due_at, 1, 10) BETWEEN ?2 AND ?3
        OR substr(do_at, 1, 10) BETWEEN ?2 AND ?3
      )
    ORDER BY
      COALESCE(due_date, substr(due_at, 1, 10), substr(do_at, 1, 10)) ASC,
      COALESCE(due_start_time, due_time) IS NULL ASC,
      COALESCE(due_start_time, due_time) ASC,
      created_at ASC
  `).bind(user_id, start_date, end_date).all();

  const todos = await attach_tags_to_todos(db, result.results || []);
  return todos
    .map((todo) => ({ ...todo, calendar_date: todo_calendar_date(todo) }))
    .filter((todo) => todo.calendar_date >= start_date && todo.calendar_date <= end_date);
}

export async function update_todo(db, todo_id, updates, user_id = null) {
  const current = await get_todo(db, todo_id, user_id);
  if (!current) return null;

  const next = normalize_todo({ ...current, ...updates });
  if (Object.prototype.hasOwnProperty.call(updates, 'entry_type')) {
    next.entry_type = normalize_entry_type(updates.entry_type);
  }
  if (next.entry_type === 'event' && Object.prototype.hasOwnProperty.call(updates, 'status') && next.status === 'done') {
    throw new Error('Regular events cannot be completed.');
  }
  if (Object.prototype.hasOwnProperty.call(updates, 'status')) {
    next.completed = next.status === 'done' ? 1 : 0;
    if (next.status === 'done' && !next.completed_at) next.completed_at = new Date().toISOString();
    if (next.status !== 'done') next.completed_at = null;
  }
  next.updated_at = updates.updated_at || new Date().toISOString();

  await db.prepare(`
    UPDATE todos
    SET title = ?2, notes = ?3, status = ?4, priority = ?5, due_date = ?6, due_time = ?7,
        timezone = ?8, source = ?9, raw_input = ?10, updated_at = ?11, completed_at = ?12,
        name = ?13, description = ?14, due_at = ?15, do_at = ?16, project = ?17, completed = ?18,
        time_abstraction_id = ?19, time_abstraction_name = ?20, due_start_time = ?21, due_duration_minutes = ?22,
        entry_type = ?23
    WHERE id = ?1
  `).bind(
    todo_id,
    next.title,
    next.notes ?? null,
    next.status,
    next.priority,
    next.due_date ?? null,
    next.due_time ?? null,
    next.timezone,
    next.source,
    next.raw_input ?? null,
    next.updated_at,
    next.completed_at ?? null,
    next.name || next.title,
    next.description ?? next.notes ?? null,
    next.due_at ?? null,
    next.do_at ?? null,
    next.project ?? null,
    next.completed ? 1 : 0,
    next.time_abstraction_id ?? null,
    next.time_abstraction_name ?? null,
    next.due_start_time ?? null,
    next.due_duration_minutes ?? null,
    next.entry_type,
  ).run();

  if (updates.tags !== undefined || updates.tag_names !== undefined) {
    await set_entity_tags(db, next.user_id, 'todo', todo_id, updates.tags ?? updates.tag_names);
  }

  const updated = await get_todo(db, todo_id, user_id);
  await record_sync_change(db, {
    user_id: updated.user_id,
    entity_type: 'todo',
    entity_id: updated.id,
    operation: updated.status === 'cancelled' ? 'delete' : 'update',
    record_json: updated.status === 'cancelled' ? null : updated,
    scope_json: todo_sync_scope(current, updated),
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
