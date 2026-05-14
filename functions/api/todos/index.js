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

export async function onRequestGet(context) {
  const _stmt = context.env.DB.prepare(`
    SELECT * FROM todos
    ORDER BY
      completed ASC,
      do_at IS NULL ASC,
      do_at ASC,
      due_at IS NULL ASC,
      due_at ASC,
      created_at DESC
  `);
  const _result = await _stmt.all();
  return json_response({ success: true, data: _result.results || [], error: null });
}

export async function onRequestPost(context) {
  try {
    const _body = await context.request.json();
    const _name = String(_body?.name || '').trim();
    if (!_name) return json_response({ success: false, data: null, error: 'Name is required.' }, { status: 400 });

    const _todo = {
      id: crypto.randomUUID(),
      name: _name,
      description: clean_optional_text(_body.description) ?? null,
      due_at: clean_optional_text(_body.due_at) ?? null,
      do_at: clean_optional_text(_body.do_at) ?? null,
      project: clean_optional_text(_body.project) ?? null,
      completed: 0,
      completed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await context.env.DB.prepare(`
      INSERT INTO todos (id, name, description, due_at, do_at, project, completed, completed_at, created_at, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
    `).bind(
      _todo.id,
      _todo.name,
      _todo.description,
      _todo.due_at,
      _todo.do_at,
      _todo.project,
      _todo.completed,
      _todo.completed_at,
      _todo.created_at,
      _todo.updated_at,
    ).run();

    return json_response({ success: true, data: _todo, error: null }, { status: 201 });
  } catch (_error) {
    return json_response({ success: false, data: null, error: 'Invalid request payload.' }, { status: 400 });
  }
}
