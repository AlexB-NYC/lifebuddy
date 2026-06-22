const POLL_INTERVAL_MS = 2000;
const LOG_LIMIT = 200;

export const open_log_detail_ids = new Set();

export function log_detail_id(log_id) {
  return `platform-log-details-${String(log_id || '').replace(/[^A-Za-z0-9_-]/g, '-')}`;
}

export function is_log_detail_open(log_id) {
  return open_log_detail_ids.has(String(log_id));
}

export function toggle_log_detail(log_id) {
  const id = String(log_id);
  if (open_log_detail_ids.has(id)) {
    open_log_detail_ids.delete(id);
    return false;
  }
  open_log_detail_ids.add(id);
  return true;
}

export function clear_log_detail_state() {
  open_log_detail_ids.clear();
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

function log_row(log, { on_toggle, on_request_filter }) {
  const log_id = String(log.id);
  const detail_id = log_detail_id(log_id);
  const detail_open = is_log_detail_open(log_id);
  const row = document.createElement('article');
  row.className = `platform-log platform-log--${log.level || 'info'} ${detail_open ? 'is-open' : ''}`;
  row.dataset.logId = log_id;

  const details = document.createElement('details');
  details.open = detail_open;
  const summary = document.createElement('summary');
  summary.setAttribute('aria-expanded', detail_open ? 'true' : 'false');
  summary.setAttribute('aria-controls', detail_id);
  summary.addEventListener('click', (event) => {
    if (event.target.closest('.platform-log__request')) return;
    event.preventDefault();
    on_toggle(log_id);
  });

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
  request.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (request.disabled) return;
    on_request_filter(log.request_id);
  });

  summary.append(time, level, source, operation, message, request);
  details.append(summary);

  const pre = document.createElement('pre');
  pre.className = 'platform-log__details';
  pre.id = detail_id;
  pre.textContent = details_text(log) || '{}';
  details.append(pre);

  row.append(details);
  return row;
}

export function init_platform_logs_viewer() {
  const list = document.getElementById('platform-logs-list');
  const status = document.getElementById('platform-logs-status');
  const live_toggle = document.getElementById('logs-live-toggle');
  const refresh_button = document.getElementById('logs-refresh');
  const clear_button = document.getElementById('logs-clear-view');
  const level_filter = document.getElementById('logs-level-filter');
  const source_filter = document.getElementById('logs-source-filter');
  const request_filter = document.getElementById('logs-request-filter');
  const search_input = document.getElementById('logs-search');

  if (!list || !status || !live_toggle || !refresh_button || !clear_button || !level_filter || !source_filter || !request_filter || !search_input) return null;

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

  function filter_to_request(request_id) {
    request_filter.value = request_id;
    navigator.clipboard?.writeText(request_id).catch(() => {});
    fetch_logs({ reset: true });
  }

  function render() {
    const should_scroll = near_bottom();
    const fragment = document.createDocumentFragment();
    const logs = [...state.logs.values()].sort((left, right) => Number(left.id) - Number(right.id));
    for (const log of logs) {
      fragment.append(log_row(log, {
        on_toggle: (log_id) => {
          toggle_log_detail(log_id);
          render();
        },
        on_request_filter: filter_to_request,
      }));
    }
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
    clear_log_detail_state();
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

  fetch_logs({ reset: true });
  start_live();

  return { fetch_logs, render, start_live, stop_live, state };
}

if (typeof document !== 'undefined') init_platform_logs_viewer();
