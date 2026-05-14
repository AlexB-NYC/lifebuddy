function json_response(data, init = {}) {
  return new Response(JSON.stringify(data), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
    ...init,
  });
}

function clean_optional_text(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const _next = String(value).trim();
  return _next ? _next : null;
}

async function get_todo(context, todo_id) {
  const _result = await context.env.DB.prepare('SELECT * FROM todos WHERE id = ?1').bind(todo_id).first();
  return _result || null;
}

export async function onRequestPatch(context) {
  const todo_id = context.params.id;
  const _current = await get_todo(context, todo_id);
  if (!_current) return json_response({ success: false, data: null, error: 'To-do not found.' }, { status: 404 });

  let _body;
  try {
    _body = await context.request.json();
  } catch {
    return json_response({ success: false, data: null, error: 'Invalid request payload.' }, { status: 400 });
  }

  const _allowed = ['name', 'description', 'due_at', 'do_at', 'project', 'completed'];
  const _next = { ..._current };

  for (const _key of _allowed) {
    if (!Object.prototype.hasOwnProperty.call(_body, _key)) continue;

    if (_key === 'name') {
      const _name = String(_body.name || '').trim();
      if (!_name) return json_response({ success: false, data: null, error: 'Name cannot be empty.' }, { status: 400 });
      _next.name = _name;
      continue;
    }

    if (_key === 'completed') {
      _next.completed = _body.completed ? 1 : 0;
      continue;
    }

    _next[_key] = clean_optional_text(_body[_key]);
  }

  if (!_current.completed && _next.completed) _next.completed_at = new Date().toISOString();
  if (_current.completed && !_next.completed) _next.completed_at = null;
  _next.updated_at = new Date().toISOString();

  await context.env.DB.prepare(`
    UPDATE todos
    SET name = ?2, description = ?3, due_at = ?4, do_at = ?5, project = ?6, completed = ?7, completed_at = ?8, updated_at = ?9
    WHERE id = ?1
  `).bind(
    todo_id,
    _next.name,
    _next.description,
    _next.due_at,
    _next.do_at,
    _next.project,
    _next.completed,
    _next.completed_at,
    _next.updated_at,
  ).run();

  const _updated = await get_todo(context, todo_id);
  return json_response({ success: true, data: _updated, error: null });
}

export async function onRequestDelete(context) {
  const todo_id = context.params.id;
  const _existing = await get_todo(context, todo_id);
  if (!_existing) return json_response({ success: false, data: null, error: 'To-do not found.' }, { status: 404 });

  await context.env.DB.prepare('DELETE FROM todos WHERE id = ?1').bind(todo_id).run();
  return json_response({ success: true, data: { id: todo_id }, error: null });
}
