async function request_json(path, options = {}) {
  const _response = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const _payload = await _response.json().catch(() => ({ success: false, error: 'Invalid response JSON' }));
  if (!_response.ok || !_payload.success) {
    throw new Error(_payload.error || `Request failed: ${_response.status}`);
  }
  return _payload.data;
}

export const todo_api = {
  list: () => request_json('/api/todos'),
  create: (todo_data) => request_json('/api/todos', { method: 'POST', body: JSON.stringify(todo_data) }),
  update: (id, updates) => request_json(`/api/todos/${id}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  delete: (id) => request_json(`/api/todos/${id}`, { method: 'DELETE' }),
};

export const calendar_api = {
  list_range: (start_date, end_date) => request_json(`/api/calendar?start=${encodeURIComponent(start_date)}&end=${encodeURIComponent(end_date)}`),
  get_day: (date) => request_json(`/api/calendar/day?date=${encodeURIComponent(date)}`),
  update_day: (date, updates) => request_json(`/api/calendar/day?date=${encodeURIComponent(date)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  create_entry: (entry) => request_json('/api/calendar/entries', { method: 'POST', body: JSON.stringify(entry) }),
};
