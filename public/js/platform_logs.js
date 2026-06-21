const POLL_INTERVAL_MS = 2000;
const LOG_LIMIT = 200;

const list = document.getElementById('platform-logs-list');
const status = document.getElementById('platform-logs-status');
const live_toggle = document.getElementById('logs-live-toggle');
const refresh_button = document.getElementById('logs-refresh');
const clear_button = document.getElementById('logs-clear-view');
const level_filter = document.getElementById('logs-level-filter');
const source_filter = document.getElementById('logs-source-filter');
const request_filter = document.getElementById('logs-request-filter');
const search_input = document.getElementById('logs-search');

const state = {
  logs: new Map(),
  latest_id: 0,
  timer: null,
  filter_key: '',
};

function filters() {
  return {
    level: level_filter.value,
    source: source_filter.value,
    request_id: request_filter.value.trim(),
    q: search_input.value.trim(),
  };
}

function filter_key() {
  return JSON.stringify(filters());
}

function set_status(message, is_error = false) {
  status.textContent = message || '';
  status.classList.toggle('is-error', Boolean(is_error));
}

function near_bottom() {
  return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 120;
}

function format_time(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || '';
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
  }).format(date);
}

function details_text(log) {
  if (log.details !== null && log.details !== undefined) return JSON.stringify(log.details, null, 2);
  if (log.details_text) return log.details_text;
  return '';
}

function log_row(log) {
  const row = document.createElement('article');
  row.className = `platform-log platform-log--${log.level || 'info'}`;
  row.dataset.logId = String(log.id);

  const details = document.createElement('details');
  const summary = document.createElement('summary');

  const time = document.createElement('span');
  time.className = 'platform-log__time';
  time.textContent = format_time(log.created_at);

  const level = document.createElement('span');
  level.className = `platform-log__badge platform-log__badge--${log.level || 'info'}`;
  level.textContent = log.level || 'info';

  const source = document.createElement('span');
  source.className = 'platform-log__badge';
  source.textContent = log.source || 'api';

  const operation = document.createElement('span');
  operation.className = 'platform-log__operation';
  operation.textContent = log.operation || '';

  const message = document.createElement('span');
  message.className = 'platform-log__message';
  message.textContent = log.message || '';

  const request = document.createElement('button');
  request.type = 'button';
  request.className = 'platform-log__request';
  request.textContent = log.request_id || 'no request';
  request.disabled = !log.request_id;
  request.title = log.request_id ? 'Filter to this request ID' : '';

  summary.append(time, level, source, operation, message, request);
  details.append(summary);

  const pre = document.createElement('pre');
  pre.className = 'platform-log__details';
  pre.textContent = details_text(log) || '{}';
  details.append(pre);

  row.append(details);
  return row;
}

function render() {
  const should_scroll = near_bottom();
  const fragment = document.createDocumentFragment();
  const logs = [...state.logs.values()].sort((left, right) => Number(left.id) - Number(right.id));
  for (const log of logs) fragment.append(log_row(log));
  list.replaceChildren(fragment);
  if (should_scroll) window.scrollTo({ top: document.documentElement.scrollHeight });
}

async function fetch_logs({ reset = false } = {}) {
  const next_filter_key = filter_key();
  const filters_changed = next_filter_key !== state.filter_key;
  if (reset || filters_changed) {
    state.logs.clear();
    state.latest_id = 0;
    state.filter_key = next_filter_key;
  }

  const params = new URLSearchParams({ limit: String(LOG_LIMIT) });
  if (state.latest_id > 0) params.set('after_id', String(state.latest_id));
  const current_filters = filters();
  for (const [key, value] of Object.entries(current_filters)) {
    if (value) params.set(key, value);
  }

  try {
    const response = await fetch(`/api/platform-logs?${params.toString()}`);
    const payload = await response.json();
    if (!response.ok || !payload.ok) throw new Error(payload.error || `Request failed: ${response.status}`);
    for (const log of payload.logs || []) {
      state.logs.set(Number(log.id), log);
      state.latest_id = Math.max(state.latest_id, Number(log.id || 0));
    }
    render();
    set_status(`${state.logs.size} log${state.logs.size === 1 ? '' : 's'} loaded`);
  } catch (error) {
    set_status(error.message || 'Could not load logs.', true);
  }
}

function start_live() {
  stop_live();
  state.timer = setInterval(() => fetch_logs(), POLL_INTERVAL_MS);
}

function stop_live() {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function schedule_filter_refresh() {
  clearTimeout(schedule_filter_refresh.timer);
  schedule_filter_refresh.timer = setTimeout(() => fetch_logs({ reset: true }), 250);
}

refresh_button.addEventListener('click', () => fetch_logs({ reset: true }));
clear_button.addEventListener('click', () => {
  state.logs.clear();
  render();
  set_status('View cleared');
});
live_toggle.addEventListener('change', () => {
  if (live_toggle.checked) {
    fetch_logs();
    start_live();
  } else {
    stop_live();
  }
});
level_filter.addEventListener('change', () => fetch_logs({ reset: true }));
source_filter.addEventListener('change', () => fetch_logs({ reset: true }));
request_filter.addEventListener('input', schedule_filter_refresh);
search_input.addEventListener('input', schedule_filter_refresh);
list.addEventListener('click', (event) => {
  const button = event.target.closest('.platform-log__request');
  if (!button || button.disabled) return;
  request_filter.value = button.textContent;
  navigator.clipboard?.writeText(button.textContent).catch(() => {});
  fetch_logs({ reset: true });
});

fetch_logs({ reset: true });
start_live();
