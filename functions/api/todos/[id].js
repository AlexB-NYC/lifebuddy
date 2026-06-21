import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { get_todo, has_db, update_todo } from '../../_lib/todo_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';

function clean_optional_text(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const next = String(value).trim();
  return next ? next : null;
}

function normalize_updates(body) {
  const updates = {};
  const field_map = {
    title: 'title',
    name: 'title',
    notes: 'notes',
    description: 'notes',
    status: 'status',
    priority: 'priority',
    due_date: 'due_date',
    due_time: 'due_time',
    timezone: 'timezone',
    source: 'source',
    raw_input: 'raw_input',
    due_at: 'due_at',
    do_at: 'do_at',
    project: 'project',
    time_abstraction_id: 'time_abstraction_id',
    time_abstraction_name: 'time_abstraction_name',
    due_start_time: 'due_start_time',
    due_duration_minutes: 'due_duration_minutes',
    entry_type: 'entry_type',
    type: 'entry_type',
  };

  for (const [source, target] of Object.entries(field_map)) {
    if (!Object.prototype.hasOwnProperty.call(body, source)) continue;
    updates[target] = source === 'due_duration_minutes' ? body[source] : clean_optional_text(body[source]);
  }

  if (Object.prototype.hasOwnProperty.call(body, 'completed')) {
    updates.status = body.completed ? 'done' : 'open';
  }

  if (Object.prototype.hasOwnProperty.call(body, 'tags')) updates.tags = body.tags;
  if (Object.prototype.hasOwnProperty.call(body, 'tag_names')) updates.tag_names = body.tag_names;

  if (updates.title !== undefined && !updates.title) return null;
  return updates;
}

export async function onRequestPatch(context) {
  if (!has_db(context.env)) return error_response('Todo storage is not configured.', 503);

  const todo_id = context.params.id;
  const user_id = current_user_id(context);
  const current = await get_todo(context.env.DB, todo_id, user_id);
  if (!current) return error_response('To-do not found.', 404);

  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  const updates = normalize_updates(body);
  if (!updates) return error_response('Title cannot be empty.', 400);

  try {
    const updated = await update_todo(context.env.DB, todo_id, updates, user_id);
    return json_response({ success: true, data: updated, error: null });
  } catch (error) {
    return error_response(error.message, 400);
  }
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Todo storage is not configured.', 503);

  const todo = await get_todo(context.env.DB, context.params.id, current_user_id(context));
  if (!todo) return error_response('To-do not found.', 404);
  return json_response({ success: true, data: todo, error: null });
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('Todo storage is not configured.', 503);

  const todo_id = context.params.id;
  const user_id = current_user_id(context);
  const existing = await get_todo(context.env.DB, todo_id, user_id);
  if (!existing) return error_response('To-do not found.', 404);

  const updated = await update_todo(context.env.DB, todo_id, { status: 'cancelled' }, user_id);
  return json_response({ success: true, data: updated, error: null });
}
