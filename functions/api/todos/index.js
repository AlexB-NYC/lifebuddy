import { get_app_timezone, add_days_to_date_string, to_local_date_string } from '../../_lib/date_utils.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { parse_todo_input } from '../../_lib/todo_parser.mjs';
import { create_todo, has_db, list_todos, normalize_entry_type } from '../../_lib/todo_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';
import { list_time_abstractions } from '../../_lib/time_abstractions_repository.mjs';

function clean_optional_text(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const next = String(value).trim();
  return next ? next : null;
}

function map_query_filters(url, context) {
  const params = url.searchParams;
  const timezone = get_app_timezone(context.env);
  const today = to_local_date_string(new Date(), timezone);
  const filters = { user_id: current_user_id(context) };

  if (params.get('status')) filters.status = params.get('status');
  if (params.get('due_date')) filters.due_date = params.get('due_date');
  if (params.get('entry_type')) filters.entry_type = params.get('entry_type');
  if (params.get('today') === '1' || params.get('today') === 'true') filters.due_date = today;
  if (params.get('tomorrow') === '1' || params.get('tomorrow') === 'true') {
    filters.due_date = add_days_to_date_string(today, 1);
  }

  return filters;
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Todo storage is not configured.', 503);
  const url = new URL(context.request.url);
  const filters = map_query_filters(url, context);
  let todos = await list_todos(context.env.DB, filters);
  if (!url.searchParams.get('status')) todos = todos.filter((todo) => todo.status !== 'cancelled');
  return json_response({ success: true, data: todos, error: null });
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Todo storage is not configured.', 503);

  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  const timezone = get_app_timezone(context.env);
  const raw_text = clean_optional_text(body.text || body.raw_text);
  const time_abstractions = await list_time_abstractions(context.env.DB, current_user_id(context), { include_disabled: false });
  const parsed = raw_text ? parse_todo_input(raw_text, { timezone, time_abstractions }) : null;
  const title = clean_optional_text(body.title || body.name || parsed?.title);
  if (!title) return error_response('Title is required.', 400);

  let entry_type;
  try {
    entry_type = normalize_entry_type(body.entry_type ?? body.type ?? parsed?.entry_type ?? 'todo');
  } catch (error) {
    return error_response(error.message, 400);
  }

  const created_at = new Date().toISOString();
  const todo = {
    id: crypto.randomUUID(),
    user_id: current_user_id(context),
    title,
    notes: clean_optional_text(body.notes ?? body.description ?? parsed?.notes) ?? null,
    status: clean_optional_text(body.status) || 'open',
    priority: clean_optional_text(body.priority ?? parsed?.priority) || 'normal',
    due_date: clean_optional_text(body.due_date ?? parsed?.due_date) ?? null,
    due_time: clean_optional_text(body.due_time ?? parsed?.due_time ?? parsed?.due_time_label) ?? null,
    timezone,
    source: clean_optional_text(body.source) || (raw_text ? 'api' : 'web'),
    raw_input: raw_text,
    created_at,
    updated_at: created_at,
    completed_at: null,
    name: title,
    description: clean_optional_text(body.description ?? body.notes) ?? null,
    due_at: clean_optional_text(body.due_at ?? parsed?.due_at) ?? null,
    do_at: clean_optional_text(body.do_at) ?? null,
    project: clean_optional_text(body.project) ?? null,
    time_abstraction_id: clean_optional_text(body.time_abstraction_id ?? parsed?.time_abstraction_id) ?? null,
    time_abstraction_name: clean_optional_text(body.time_abstraction_name ?? parsed?.time_abstraction_name) ?? null,
    due_start_time: clean_optional_text(body.due_start_time ?? parsed?.due_start_time) ?? null,
    due_duration_minutes: body.due_duration_minutes ?? parsed?.due_duration_minutes ?? null,
    entry_type,
    tags: body.tags ?? body.tag_names ?? parsed?.tags,
  };

  try {
    const created = await create_todo(context.env.DB, todo);
    return json_response({ success: true, data: created, error: null }, { status: 201 });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
