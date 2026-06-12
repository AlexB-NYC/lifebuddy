import { create_calendar_store, initialize_calendar_view, reload_calendar_data, refresh_calendar_view } from './calendar.js';
import { create_finance_store, load_finance_data, render_finances, wire_finance_controls } from './finances.js';
import { create_todo_store, load_todos, render_todos, wire_todo_controls } from './todos.js';
import { DEFAULT_VIEW_ID, persist_active_view_id, resolve_initial_view_id, resolve_view_id } from './view_state.js';

const todo_store = create_todo_store();
const calendar_store = create_calendar_store();
const finance_store = create_finance_store();
const mobile_nav_query = window.matchMedia('(max-width: 779px)');

function render_current() {
  render_todos(todo_store, refresh);
  refresh_calendar_view(calendar_store);
  if (finance_store.initialized) render_finances(finance_store);
}

async function refresh({ reload_initialized_views = true } = {}) {
  try {
    await load_todos(todo_store);
    render_current();
    if (reload_initialized_views && calendar_store.initialized) await reload_calendar_data(calendar_store);
    if (finance_store.initialized) {
      if (reload_initialized_views) await load_finance_data(finance_store);
      render_finances(finance_store);
    }
  } catch (_error) {
    document.getElementById('todo-status').textContent = `Unable to load to-dos: ${_error.message}`;
  }
}

async function refresh_finances() {
  try {
    await load_finance_data(finance_store);
    render_finances(finance_store);
    if (calendar_store.initialized) await reload_calendar_data(calendar_store);
  } catch (error) {
    document.getElementById('finance-status').textContent = `Unable to load finances: ${error.message}`;
  }
}

function active_view_storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function app_view_ids() {
  return [...document.querySelectorAll('[data-view-target]')]
    .filter((button) => !button.disabled)
    .map((button) => button.dataset.viewTarget)
    .filter((view_id) => {
      const view = document.getElementById(view_id);
      return view?.classList.contains('app-view');
    });
}

async function show_view(view_id, { persist = true } = {}) {
  const valid_view_ids = app_view_ids();
  const resolved_view_id = resolve_view_id(view_id, { valid_view_ids, default_view_id: DEFAULT_VIEW_ID });
  if (persist) {
    persist_active_view_id(resolved_view_id, {
      storage: active_view_storage(),
      valid_view_ids,
    });
  }

  document.body.classList.toggle('is-calendar-view', resolved_view_id === 'calendar-view');
  document.querySelectorAll('.app-view').forEach((view) => {
    view.hidden = view.id !== resolved_view_id;
  });
  document.querySelectorAll('[data-view-target]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.viewTarget === resolved_view_id);
  });

  if (resolved_view_id === 'calendar-view') {
    await initialize_calendar_view(calendar_store);
    refresh_calendar_view(calendar_store);
  }
  if (resolved_view_id === 'finances-view' && !finance_store.initialized) {
    await refresh_finances();
  }
}

function nav_elements() {
  return {
    toggle: document.getElementById('mobile-nav-toggle'),
    close: document.getElementById('mobile-nav-close'),
    overlay: document.getElementById('mobile-nav-overlay'),
    sidebar: document.getElementById('primary-sidebar'),
  };
}

function sync_nav_accessibility() {
  const { toggle, overlay, sidebar } = nav_elements();
  const is_open = document.body.classList.contains('is-nav-open');
  const is_mobile = mobile_nav_query.matches;
  toggle?.setAttribute('aria-expanded', is_open ? 'true' : 'false');
  overlay?.setAttribute('aria-hidden', is_open ? 'false' : 'true');
  if (sidebar) {
    sidebar.setAttribute('aria-hidden', is_mobile && !is_open ? 'true' : 'false');
    sidebar.inert = is_mobile && !is_open;
  }
}

function open_nav_drawer() {
  const { close, sidebar } = nav_elements();
  if (!mobile_nav_query.matches) return;
  document.body.classList.add('is-nav-open');
  sync_nav_accessibility();
  window.setTimeout(() => {
    (close || sidebar?.querySelector('.nav__item:not(:disabled)'))?.focus();
  }, 0);
}

function close_nav_drawer({ return_focus = true } = {}) {
  const { toggle } = nav_elements();
  const was_open = document.body.classList.contains('is-nav-open');
  document.body.classList.remove('is-nav-open');
  sync_nav_accessibility();
  if (was_open && return_focus && mobile_nav_query.matches) toggle?.focus();
}

function wire_mobile_nav() {
  const { toggle, close, overlay } = nav_elements();
  sync_nav_accessibility();
  toggle?.addEventListener('click', open_nav_drawer);
  close?.addEventListener('click', () => close_nav_drawer());
  overlay?.addEventListener('click', () => close_nav_drawer());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('is-nav-open')) close_nav_drawer();
  });
  mobile_nav_query.addEventListener('change', () => {
    if (!mobile_nav_query.matches) document.body.classList.remove('is-nav-open');
    sync_nav_accessibility();
  });
}

document.querySelectorAll('[data-view-target]').forEach((button) => {
  button.addEventListener('click', () => {
    show_view(button.dataset.viewTarget);
    close_nav_drawer({ return_focus: false });
  });
});

async function initialize_app() {
  wire_mobile_nav();
  wire_todo_controls(todo_store, refresh, render_current);
  wire_finance_controls(finance_store, refresh_finances);
  await show_view(resolve_initial_view_id({
    storage: active_view_storage(),
    valid_view_ids: app_view_ids(),
    default_view_id: DEFAULT_VIEW_ID,
  }), { persist: false });
  await refresh({ reload_initialized_views: false });
}

initialize_app();
