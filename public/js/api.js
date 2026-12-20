function report_request_failure(error, { path, method }) {
  const request_error = error instanceof Error ? error : new Error(String(error || 'Request failed'));
  request_error.request_path = path;
  request_error.request_method = method;
  console.error('[lifebuddy:api]', 'Request failed', {
    method,
    path,
    status: request_error.status ?? null,
    message: request_error.message,
  });
  return request_error;
}

async function request_json(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  try {
    const _response = await fetch(path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const _payload = await _response.json().catch(() => ({ success: false, error: 'Invalid response JSON' }));
    if (!_response.ok || !_payload.success) {
      const error = new Error(_payload.message || _payload.error || `Request failed: ${_response.status}`);
      error.status = _response.status;
      error.payload = _payload;
      throw error;
    }
    return _payload.data;
  } catch (error) {
    throw report_request_failure(error, { path, method });
  }
}

async function request_form(path, form_data, options = {}) {
  const method = String(options.method || 'POST').toUpperCase();
  try {
    const _response = await fetch(path, {
      ...options,
      method,
      body: form_data,
    });
    const _payload = await _response.json().catch(() => ({ success: false, error: 'Invalid response JSON' }));
    if (!_response.ok || !_payload.success) {
      const error = new Error(_payload.message || _payload.error || `Request failed: ${_response.status}`);
      error.status = _response.status;
      error.payload = _payload;
      throw error;
    }
    return _payload.data;
  } catch (error) {
    throw report_request_failure(error, { path, method });
  }
}

export const auth_api = {
  me: () => request_json('/api/auth/me'),
  login: (credentials) => request_json('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  signup: (credentials) => request_json('/api/auth/signup', { method: 'POST', body: JSON.stringify(credentials) }),
  logout: () => request_json('/api/auth/logout', { method: 'POST' }),
  telegram_link_code: () => request_json('/api/auth/telegram-link-code', { method: 'POST' }),
};

export const journal_api = {
  list: ({ snoozed = 'all' } = {}) => {
    const params = new URLSearchParams();
    if (snoozed) params.set('snoozed', snoozed);
    const query = params.toString();
    return request_json(`/api/journal${query ? `?${query}` : ''}`);
  },
  create: (entry_data) => request_json('/api/journal', { method: 'POST', body: JSON.stringify(entry_data) }),
  update: (id, updates) => request_json(`/api/journal/${id}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  delete: (id) => request_json(`/api/journal/${id}`, { method: 'DELETE' }),
  snooze: (id, payload) => request_json(`/api/journal/${id}/snooze`, { method: 'POST', body: JSON.stringify(payload || {}) }),
  unsnooze: (id) => request_json(`/api/journal/${id}/snooze`, { method: 'DELETE' }),
};

export const calendar_api = {
  list_range: (start_date, end_date) => request_json(`/api/calendar?start=${encodeURIComponent(start_date)}&end=${encodeURIComponent(end_date)}`),
  get_day: (date) => request_json(`/api/calendar/day?date=${encodeURIComponent(date)}`),
  update_day: (date, updates) => request_json(`/api/calendar/day?date=${encodeURIComponent(date)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  create_entry: (entry) => request_json('/api/calendar/entries', { method: 'POST', body: JSON.stringify(entry) }),
};

export const finance_api = {
  accounts: {
    list: () => request_json('/api/finance/accounts'),
    create: (account) => request_json('/api/finance/accounts', { method: 'POST', body: JSON.stringify(account) }),
    update: (id, updates) => request_json(`/api/finance/accounts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
    delete: (id) => request_json(`/api/finance/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  entries: {
    list: (start_date, end_date) => request_json(`/api/finance/entries?start=${encodeURIComponent(start_date)}&end=${encodeURIComponent(end_date)}`),
    create: (entry) => request_json('/api/finance/entries', { method: 'POST', body: JSON.stringify(entry) }),
    update: (id, updates) => request_json(`/api/finance/entries/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
    detail: (id) => request_json(`/api/finance/entries/${encodeURIComponent(id)}`),
    history: (id) => request_json(`/api/finance/entries/${encodeURIComponent(id)}/history`),
    delete: (id) => request_json(`/api/finance/entries/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  recurring: {
    list: () => request_json('/api/finance/recurring'),
    create: (template) => request_json('/api/finance/recurring', { method: 'POST', body: JSON.stringify(template) }),
    update: (id, updates) => request_json(`/api/finance/recurring/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
    delete: (id) => request_json(`/api/finance/recurring/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    set_skip: (id, occurrence_date, skipped) => request_json(`/api/finance/recurring/${encodeURIComponent(id)}/skips`, {
      method: 'POST',
      body: JSON.stringify({ occurrence_date, skipped }),
    }),
  },
  balances: (start_date, end_date, account_id = null) => {
    const params = new URLSearchParams({ start: start_date, end: end_date });
    if (account_id) params.set('account_id', account_id);
    return request_json(`/api/finance/balances?${params.toString()}`);
  },
  overview: (days = 30, account_id = null) => {
    const params = new URLSearchParams({ days: String(days) });
    if (account_id) params.set('account_id', account_id);
    return request_json(`/api/finance/overview?${params.toString()}`);
  },
};

export const work_api = {
  employers: {
    list: () => request_json('/api/work/employers'),
    create: (employer) => request_json('/api/work/employers', { method: 'POST', body: JSON.stringify(employer) }),
    update: (id, updates) => request_json(`/api/work/employers/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
    delete: (id) => request_json(`/api/work/employers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  shifts: {
    list: (start_date, end_date, { include_archived = false } = {}) => {
      const params = new URLSearchParams({ start: start_date, end: end_date });
      if (include_archived) params.set('include_archived', '1');
      return request_json(`/api/work/shifts?${params.toString()}`);
    },
    create: (shift) => request_json('/api/work/shifts', { method: 'POST', body: JSON.stringify(shift) }),
    update: (id, updates) => request_json(`/api/work/shifts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
    update_occurrence: (id, occurrence_date, updates) => request_json(
      `/api/work/shifts/${encodeURIComponent(id)}/occurrences/${encodeURIComponent(occurrence_date)}`,
      { method: 'PATCH', body: JSON.stringify(updates) },
    ),
    delete: (id) => request_json(`/api/work/shifts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    set_skip: (id, occurrence_date, skipped) => request_json(`/api/work/shifts/${encodeURIComponent(id)}/skips`, {
      method: 'POST',
      body: JSON.stringify({ occurrence_date, skipped }),
    }),
  },
};

export const list_fitness_exercises = () => request_json('/api/fitness/exercises');
export const create_fitness_exercise = (exercise) => request_json('/api/fitness/exercises', { method: 'POST', body: JSON.stringify(exercise) });
export const update_fitness_exercise = (id, exercise) => request_json(`/api/fitness/exercises/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(exercise) });
export const list_fitness_workouts = () => request_json('/api/fitness/workouts');
export const create_fitness_workout = (workout) => request_json('/api/fitness/workouts', { method: 'POST', body: JSON.stringify(workout) });
export const update_fitness_workout = (id, workout) => request_json(`/api/fitness/workouts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(workout) });
export const delete_fitness_workout = (id) => request_json(`/api/fitness/workouts/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const delete_fitness_workout_with_action = (id, reference_action) => request_json(`/api/fitness/workouts/${encodeURIComponent(id)}/delete`, {
  method: 'POST',
  body: JSON.stringify({ reference_action }),
});
export const list_scheduled_workouts = (start_date, end_date) => request_json(`/api/fitness/scheduled-workouts?start_date=${encodeURIComponent(start_date)}&end_date=${encodeURIComponent(end_date)}`);
export const schedule_workout = (workout) => request_json('/api/fitness/scheduled-workouts', { method: 'POST', body: JSON.stringify(workout) });
export const update_scheduled_workout = (id, updates) => request_json(`/api/fitness/scheduled-workouts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) });
export const delete_scheduled_workout = (id) => request_json(`/api/fitness/scheduled-workouts/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const fitness_api = {
  list_fitness_exercises,
  create_fitness_exercise,
  update_fitness_exercise,
  list_fitness_workouts,
  create_fitness_workout,
  update_fitness_workout,
  delete_fitness_workout,
  delete_fitness_workout_with_action,
  list_scheduled_workouts,
  schedule_workout,
  update_scheduled_workout,
  delete_scheduled_workout,
};

export const weight_api = {
  list: () => request_json('/api/weight'),
  create: (entry) => request_json('/api/weight', { method: 'POST', body: JSON.stringify(entry) }),
  delete: (id) => request_json(`/api/weight/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const nutrition_api = {
  templates: {
    list: () => request_json('/api/nutrition/templates'),
    create: (meal) => request_json('/api/nutrition/templates', { method: 'POST', body: JSON.stringify(meal) }),
    update: (id, meal) => request_json(`/api/nutrition/templates/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(meal) }),
    delete: (id) => request_json(`/api/nutrition/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  foods: {
    list: ({ include_archived = false, q = '' } = {}) => {
      const params = new URLSearchParams();
      if (include_archived) params.set('include_archived', '1');
      if (q) params.set('q', q);
      const query = params.toString();
      return request_json(`/api/nutrition/foods${query ? `?${query}` : ''}`);
    },
    create: (food) => request_json('/api/nutrition/foods', { method: 'POST', body: JSON.stringify(food) }),
    update: (id, food) => request_json(`/api/nutrition/foods/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(food) }),
    delete: (id) => request_json(`/api/nutrition/foods/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  logs: {
    list: ({ date, start, end }) => {
      const params = new URLSearchParams();
      if (date) {
        params.set('date', date);
      } else {
        if (start) params.set('start', start);
        if (end) params.set('end', end);
      }
      return request_json(`/api/nutrition/logs?${params.toString()}`);
    },
    create: (entry) => request_json('/api/nutrition/logs', { method: 'POST', body: JSON.stringify(entry) }),
    update: (id, entry) => request_json(`/api/nutrition/logs/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(entry) }),
    delete: (id) => request_json(`/api/nutrition/logs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  plans: {
    list: ({ date, start, end }) => {
      const params = new URLSearchParams();
      if (date) {
        params.set('date', date);
      } else {
        if (start) params.set('start', start);
        if (end) params.set('end', end);
      }
      return request_json(`/api/nutrition/plans?${params.toString()}`);
    },
    create: (plan) => request_json('/api/nutrition/plans', { method: 'POST', body: JSON.stringify(plan) }),
    update: (id, plan) => request_json(`/api/nutrition/plans/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(plan) }),
    delete: (id) => request_json(`/api/nutrition/plans/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    eat: (id) => request_json(`/api/nutrition/plans/${encodeURIComponent(id)}/eat`, { method: 'POST' }),
  },
};

export const my_files_api = {
  list: () => request_json('/api/my-files'),
  upload: (form_data) => request_form('/api/my-files', form_data),
  delete: (id) => request_json(`/api/my-files/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  open_url: (id) => `/api/my-files/${encodeURIComponent(id)}?disposition=inline`,
  download_url: (id) => `/api/my-files/${encodeURIComponent(id)}`,
};

export const knowledge_api = {
  mathematics: {
    progress: (subject = 'algebra') => request_json(`/api/knowledge/mathematics?subject=${encodeURIComponent(subject)}`),
    result: (attempt) => request_json('/api/knowledge/mathematics/result', {
      method: 'POST', body: JSON.stringify(attempt),
    }),
  },
  flash_cards: {
    list: (subject, category = null, direction = 'normal') => {
      const params = new URLSearchParams({ subject });
      if (category) params.set('category', category);
      if (direction !== 'normal') params.set('direction', direction);
      return request_json(`/api/knowledge/flash-cards?${params.toString()}`);
    },
    snooze: (id, option = 'next', direction = 'normal') => request_json(
      `/api/knowledge/flash-cards/${encodeURIComponent(id)}/snooze`,
      { method: 'POST', body: JSON.stringify({ option, ...(direction === 'normal' ? {} : { direction }) }) },
    ),
  },
};

export const settings_api = {
  get: () => request_json('/api/settings'),
  update: (settings) => request_json('/api/settings', { method: 'PATCH', body: JSON.stringify(settings) }),
};

export const time_abstractions_api = {
  list: () => request_json('/api/time-abstractions'),
  create: (abstraction) => request_json('/api/time-abstractions', { method: 'POST', body: JSON.stringify(abstraction) }),
  update: (id, updates) => request_json(`/api/time-abstractions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  delete: (id) => request_json(`/api/time-abstractions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const sync_api = {
  changes: (since_id = 0) => request_json(`/api/sync?since_id=${encodeURIComponent(since_id || 0)}`),
  bootstrap: ({
    calendar_start,
    calendar_end,
    finance_start,
    finance_end,
    work_start,
    work_end,
  } = {}) => {
    const params = new URLSearchParams({ bootstrap: '1' });
    if (calendar_start) params.set('calendar_start', calendar_start);
    if (calendar_end) params.set('calendar_end', calendar_end);
    if (finance_start) params.set('finance_start', finance_start);
    if (finance_end) params.set('finance_end', finance_end);
    if (work_start) params.set('work_start', work_start);
    if (work_end) params.set('work_end', work_end);
    return request_json(`/api/sync?${params.toString()}`);
  },
};

export const reminders_api = {
  list: (entity_type, entity_id) => request_json(`/api/reminders?entity_type=${encodeURIComponent(entity_type)}&entity_id=${encodeURIComponent(entity_id)}`),
  create: (reminder) => request_json('/api/reminders', { method: 'POST', body: JSON.stringify(reminder) }),
  update: (id, updates) => request_json(`/api/reminders/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  delete: (id) => request_json(`/api/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
