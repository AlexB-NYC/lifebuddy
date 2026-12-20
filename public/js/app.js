import {
  calendar_range_for_months,
  create_calendar_store,
  initialize_calendar_view,
  month_key,
  reload_calendar_data,
  refresh_calendar_days,
  refresh_calendar_view,
  restore_calendar_scroll_position,
  save_calendar_scroll_position,
  set_calendar_settings,
} from './calendar.js';
import { create_files_store, load_my_files_data, refresh_my_files, render_my_files, wire_files_controls } from './files.js';
import { create_finance_store, load_finance_data, render_finances, wire_finance_controls } from './finances.js';
import { create_health_store, health_load_error_message, load_health_data, render_health, set_health_settings, wire_health_controls } from './health.js';
import { refresh_nutrition, render_nutrition, wire_nutrition_controls } from './nutrition.js';
import { create_knowledge_store, initialize_knowledge, render_knowledge, wire_knowledge_controls } from './knowledge.js';
import { apply_user_settings, create_settings_store, load_settings, render_settings, wire_settings_controls } from './settings.js';
import { show_section_loading } from './section_loading.js';
import { create_journal_store, load_journal, render_journal, set_journal_settings, wire_journal_controls } from './journal.js';
import { create_work_store, load_work_data, render_work, set_work_settings, wire_work_controls } from './work.js';
import { sync_api } from './api.js';
import {
  apply_sync_changes,
  cache_from_bootstrap,
  cache_from_stores,
  read_lifebuddy_cache,
  write_lifebuddy_cache,
} from './sync_cache.js';
import { DEFAULT_VIEW_ID, persist_active_view_id, resolve_initial_view_id, resolve_view_id } from './view_state.js';

const journal_store = create_journal_store();
const calendar_store = create_calendar_store();
const finance_store = create_finance_store();
const work_store = create_work_store();
const files_store = create_files_store();
const health_store = create_health_store();
const knowledge_store = create_knowledge_store();
const settings_store = create_settings_store();
const mobile_nav_query = window.matchMedia('(max-width: 779px)');
const DESKTOP_NAV_CLOSE_DELAY_MS = 140;
let cache_storage = null;
let cache_meta = null;
let desktop_nav_close_timer = null;

function finance_debug_enabled() {
  try {
    if (new URLSearchParams(window.location.search).get('debug_finances') === '1') return true;
  } catch {
    // Ignore URL parsing errors.
  }
  try {
    return window.localStorage?.getItem('lifebuddy.debug.finances') === '1';
  } catch {
    return false;
  }
}

function debug_finances(message, facts = {}) {
  if (!finance_debug_enabled()) return;
  console.info('[lifebuddy:finances]', message, facts);
}

function valid_cache_range(range) {
  return !!(range?.start_date && range?.end_date);
}

function finance_cache_counts(finances = {}) {
  return {
    initialized: finances.initialized === true,
    range: finances.range || null,
    account_count: finances.accounts?.length || 0,
    entry_count: finances.entries?.length || 0,
    recurring_count: finances.recurring?.length || 0,
    balance_count: finances.balances?.length || 0,
  };
}

function render_current() {
  render_journal(journal_store, refresh);
  render_settings(settings_store);
  if (finance_store.initialized) render_finances(finance_store);
  if (work_store.initialized) render_work(work_store);
  if (files_store.initialized) render_my_files(files_store);
  if (health_store.initialized) render_health(health_store);
  if (knowledge_store.initialized) render_knowledge(knowledge_store);
}

async function refresh({ reload_initialized_views = true } = {}) {
  try {
    await load_journal(journal_store);
    render_current();
    if (reload_initialized_views && calendar_store.initialized) await reload_calendar_data(calendar_store);
    if (finance_store.initialized) {
      if (reload_initialized_views) await load_finance_data(finance_store);
      render_finances(finance_store);
    }
    if (work_store.initialized) {
      if (reload_initialized_views) await load_work_data(work_store);
      render_work(work_store);
    }
    if (files_store.initialized) {
      if (reload_initialized_views) await load_my_files_data(files_store);
      render_my_files(files_store);
    }
    if (health_store.initialized) {
      if (reload_initialized_views) await load_health_data(health_store);
      render_health(health_store);
    }
    persist_current_cache();
  } catch (_error) {
    document.getElementById('journal-status').textContent = `Unable to load Journal: ${_error.message}`;
  }
}

async function refresh_work() {
  try {
    await load_work_data(work_store);
    render_work(work_store);
    if (calendar_store.initialized) await reload_calendar_data(calendar_store);
    persist_current_cache();
  } catch (error) {
    document.getElementById('work-status').textContent = `Unable to load work: ${error.message}`;
  }
}

async function refresh_health({ refresh_calendar = false } = {}) {
  try {
    await load_health_data(health_store);
    render_health(health_store);
    if (refresh_calendar && calendar_store.initialized) await reload_calendar_data(calendar_store);
    persist_current_cache();
  } catch (error) {
    console.error('[lifebuddy:health]', error);
    document.getElementById('health-status').textContent = health_load_error_message(error);
  }
}

async function refresh_settings(settings) {
  set_journal_settings(journal_store, settings);
  apply_user_settings(settings);
  set_calendar_settings(calendar_store, settings);
  set_work_settings(settings);
  set_health_settings(settings);
  health_store.weight.configure(settings.weight_unit, settings_store.app_timezone);
  health_store.nutrition.timezone = settings_store.app_timezone;
  health_store.nutrition.time_format = settings.time_format;
  if (health_store.initialized) render_nutrition(health_store.nutrition);
  render_settings(settings_store);
  render_journal(journal_store, refresh);
  if (calendar_store.initialized) refresh_calendar_view(calendar_store);
}

async function refresh_finances() {
  try {
    await load_finance_data(finance_store);
    render_finances(finance_store);
    if (calendar_store.initialized) await reload_calendar_data(calendar_store);
    persist_current_cache();
  } catch (error) {
    finance_store.is_loading = false;
    finance_store.load_error = error.message || 'Could not load finances.';
    finance_store.overview_error = finance_store.overview ? null : finance_store.load_error;
    render_finances(finance_store);
    document.getElementById('finance-status').textContent = finance_store.load_error;
  }
}

function active_view_storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function writable_cache_storage() {
  try {
    const storage = window.localStorage;
    const probe_key = 'lifebuddy.cache.probe';
    storage.setItem(probe_key, '1');
    storage.removeItem(probe_key);
    return storage;
  } catch {
    return null;
  }
}

function calendar_loaded_months() {
  const months = [];
  let cursor = new Date(calendar_store.first_month);
  while (cursor <= calendar_store.last_month) {
    months.push(month_key(cursor));
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return months;
}

function hydrate_stores_from_cache(cache) {
  if (!cache) return;
  cache_meta = cache.meta || cache_meta;
  journal_store.items = cache.journal?.items || [];
  calendar_store.day_data_by_date = new Map(Object.entries(cache.calendar?.days_by_date || {}));
  calendar_store.finance_balances_by_date = new Map(Object.entries(cache.calendar?.finance_balances_by_date || {}));
  calendar_store.loaded_months = new Set(cache.calendar?.loaded_months || []);
  const finances = cache.finances || {};
  const finances_initialized = finances.initialized === true && valid_cache_range(finances.range);
  finance_store.accounts = finances_initialized ? finances.accounts || [] : [];
  finance_store.entries = finances_initialized ? finances.entries || [] : [];
  finance_store.recurring = finances_initialized ? finances.recurring || [] : [];
  finance_store.balances = finances_initialized ? finances.balances || [] : [];
  finance_store.overview = finances_initialized ? finances.overview || null : null;
  if (finances_initialized) {
    finance_store.start_date = finances.range.start_date;
    finance_store.end_date = finances.range.end_date;
  }
  finance_store.initialized = finances_initialized;
  debug_finances('cache hydrate', {
    ...finance_cache_counts(finances),
    hydrated_initialized: finances_initialized,
  });
  const work = cache.work || {};
  const work_initialized = work.initialized === true && valid_cache_range(work.range);
  work_store.employers = work_initialized ? work.employers || [] : [];
  work_store.templates = work_initialized ? work.templates || [] : [];
  work_store.occurrences = work_initialized ? work.occurrences || [] : [];
  if (work_initialized) {
    work_store.start_date = work.range.start_date;
    work_store.end_date = work.range.end_date;
  }
  work_store.initialized = work_initialized;
}

function current_cache() {
  return cache_from_stores({
    journal_store,
    calendar_store,
    finance_store,
    work_store,
    meta: cache_meta || {},
  });
}

function persist_current_cache(meta = {}) {
  if (!cache_storage) return false;
  cache_meta = {
    ...(cache_meta || {}),
    ...meta,
  };
  return write_lifebuddy_cache(current_cache(), cache_storage);
}

function is_view_visible(view_id) {
  const view = document.getElementById(view_id);
  return !!view && !view.hidden;
}

async function bootstrap_cache_from_server() {
  const calendar_range = calendar_range_for_months(calendar_store.first_month, calendar_store.last_month);
  const data = await sync_api.bootstrap({
    calendar_start: calendar_range.start,
    calendar_end: calendar_range.end,
    finance_start: finance_store.start_date,
    finance_end: finance_store.end_date,
    work_start: work_store.start_date,
    work_end: work_store.end_date,
  });
  debug_finances('bootstrap ranges', {
    calendar_range,
    finance_range: { start_date: finance_store.start_date, end_date: finance_store.end_date },
    calendar_balance_count: data?.snapshots?.calendar?.finance_balances?.length || 0,
    finance_balance_count: data?.snapshots?.finances?.balances?.length || 0,
  });
  const cache = cache_from_bootstrap(data, { calendar_loaded_months: calendar_loaded_months() });
  write_lifebuddy_cache(cache, cache_storage);
  hydrate_stores_from_cache(cache);
  return cache;
}

function clear_sync_error() {
  const status = document.getElementById('journal-status');
  if (status?.textContent?.startsWith('Unable to sync local cache:')) status.textContent = '';
}

async function sync_incremental_cache() {
  if (!cache_storage) return;
  const last_change_id = cache_meta?.last_change_id || 0;
  let sync_phase = 'fetch_changes';
  try {
    const sync_data = await sync_api.changes(last_change_id);
    if (sync_data.requires_full_resync) {
      sync_phase = 'bootstrap_cache';
      await bootstrap_cache_from_server();
      if (calendar_store.initialized) {
        sync_phase = 'refresh_calendar_after_bootstrap';
        await reload_calendar_data(calendar_store);
      }
      sync_phase = 'render';
      render_current();
      clear_sync_error();
      return;
    }

    sync_phase = 'apply_changes';
    const { cache, dirty } = apply_sync_changes(current_cache(), sync_data.changes || [], sync_data);
    write_lifebuddy_cache(cache, cache_storage);
    hydrate_stores_from_cache(cache);

    if (dirty.calendar) {
      sync_phase = 'refresh_calendar';
      if (calendar_store.initialized) await reload_calendar_data(calendar_store);
      else {
        calendar_store.loaded_months.clear();
        calendar_store.day_data_by_date.clear();
        calendar_store.finance_balances_by_date.clear();
      }
    }
    if (dirty.finances && finance_store.initialized && is_view_visible('finances-view')) {
      sync_phase = 'refresh_finances';
      debug_finances('sync dirty handling', {
        action: 'refresh-visible',
        range: { start_date: finance_store.start_date, end_date: finance_store.end_date },
      });
      await load_finance_data(finance_store);
      render_finances(finance_store);
    } else if (dirty.finances) {
      debug_finances('sync dirty handling', {
        action: 'invalidate',
        was_initialized: finance_store.initialized,
        view_visible: is_view_visible('finances-view'),
      });
      finance_store.initialized = false;
    }
    if (dirty.work && work_store.initialized && is_view_visible('work-view')) {
      sync_phase = 'refresh_work';
      await load_work_data(work_store);
      render_work(work_store);
    } else if (dirty.work) {
      work_store.initialized = false;
    }
    sync_phase = 'render';
    render_current();
    sync_phase = 'persist_cache';
    persist_current_cache({
      last_change_id: sync_data.latest_change_id,
      last_sync_at: sync_data.server_time,
      latest_changed_at: sync_data.latest_changed_at,
    });
    clear_sync_error();
  } catch (error) {
    console.error('[lifebuddy:sync]', 'Local cache sync failed', {
      phase: sync_phase,
      last_change_id,
      request_method: error.request_method || null,
      request_path: error.request_path || null,
      status: error.status ?? null,
      message: error.message,
    });
    const status = document.getElementById('journal-status');
    if (status) status.textContent = `Unable to sync local cache: ${error.message}`;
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
  const leaving_calendar = is_view_visible('calendar-view') && resolved_view_id !== 'calendar-view';
  if (leaving_calendar) save_calendar_scroll_position(calendar_store);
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
    const was_initialized = calendar_store.initialized;
    await initialize_calendar_view(calendar_store);
    if (was_initialized) restore_calendar_scroll_position(calendar_store);
  }
  if (resolved_view_id === 'finances-view') {
    debug_finances('finance view open', {
      initialized: finance_store.initialized,
      range: { start_date: finance_store.start_date, end_date: finance_store.end_date },
      action: finance_store.initialized ? 'skip-refresh' : 'refresh',
    });
    if (!finance_store.initialized) await refresh_finances();
  }
  if (resolved_view_id === 'work-view' && !work_store.initialized) {
    await refresh_work();
  }
  if (resolved_view_id === 'my-files-view' && !files_store.initialized) {
    await refresh_my_files(files_store);
  }
  if (resolved_view_id === 'knowledge-view' && !knowledge_store.initialized) {
    initialize_knowledge(knowledge_store);
  }
  if (resolved_view_id === 'health-view') {
    if (!health_store.initialized) await refresh_health();
    else if (health_store.active_tab === 'weight') await health_store.weight.open();
  }
}

function nav_elements() {
  return {
    toggle: document.getElementById('mobile-nav-toggle'),
    close: document.getElementById('mobile-nav-close'),
    edge: document.getElementById('desktop-nav-edge'),
    overlay: document.getElementById('mobile-nav-overlay'),
    sidebar: document.getElementById('primary-sidebar'),
  };
}

function sync_nav_accessibility() {
  const { toggle, overlay, sidebar } = nav_elements();
  const is_mobile = mobile_nav_query.matches;
  const is_open = document.body.classList.contains(is_mobile ? 'is-nav-open' : 'is-desktop-nav-open');
  toggle?.setAttribute('aria-expanded', is_open ? 'true' : 'false');
  if (toggle) toggle.tabIndex = is_open ? -1 : 0;
  overlay?.setAttribute('aria-hidden', is_mobile && is_open ? 'false' : 'true');
  if (sidebar) {
    sidebar.setAttribute('aria-hidden', is_open ? 'false' : 'true');
    sidebar.inert = !is_open;
  }
}

function cancel_desktop_nav_close() {
  if (desktop_nav_close_timer === null) return;
  window.clearTimeout(desktop_nav_close_timer);
  desktop_nav_close_timer = null;
}

function open_desktop_nav({ focus_sidebar = false } = {}) {
  if (mobile_nav_query.matches) return;
  cancel_desktop_nav_close();
  document.body.classList.add('is-desktop-nav-open');
  sync_nav_accessibility();
  if (focus_sidebar) {
    window.setTimeout(() => {
      nav_elements().sidebar?.querySelector('.nav__item:not(:disabled)')?.focus();
    }, 0);
  }
}

function close_desktop_nav({ return_focus = false } = {}) {
  const { sidebar, toggle } = nav_elements();
  const was_open = document.body.classList.contains('is-desktop-nav-open');
  const focus_was_inside = sidebar?.contains(document.activeElement);
  cancel_desktop_nav_close();
  document.body.classList.remove('is-desktop-nav-open');
  sync_nav_accessibility();
  if (was_open && return_focus && focus_was_inside) toggle?.focus();
}

function schedule_desktop_nav_close() {
  if (mobile_nav_query.matches) return;
  cancel_desktop_nav_close();
  desktop_nav_close_timer = window.setTimeout(() => {
    desktop_nav_close_timer = null;
    const { sidebar } = nav_elements();
    if (!sidebar?.contains(document.activeElement)) close_desktop_nav();
  }, DESKTOP_NAV_CLOSE_DELAY_MS);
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

function wire_navigation() {
  const { toggle, close, edge, overlay, sidebar } = nav_elements();
  sync_nav_accessibility();
  toggle?.addEventListener('click', () => {
    if (mobile_nav_query.matches) open_nav_drawer();
    else open_desktop_nav({ focus_sidebar: true });
  });
  close?.addEventListener('click', () => {
    if (mobile_nav_query.matches) close_nav_drawer();
    else close_desktop_nav({ return_focus: true });
  });
  overlay?.addEventListener('click', () => close_nav_drawer());
  edge?.addEventListener('pointerenter', () => open_desktop_nav());
  edge?.addEventListener('pointerleave', schedule_desktop_nav_close);
  sidebar?.addEventListener('pointerenter', cancel_desktop_nav_close);
  sidebar?.addEventListener('pointerleave', schedule_desktop_nav_close);
  sidebar?.addEventListener('focusin', cancel_desktop_nav_close);
  sidebar?.addEventListener('focusout', schedule_desktop_nav_close);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (document.body.classList.contains('is-nav-open')) close_nav_drawer();
    if (document.body.classList.contains('is-desktop-nav-open')) close_desktop_nav({ return_focus: true });
  });
  mobile_nav_query.addEventListener('change', () => {
    cancel_desktop_nav_close();
    document.body.classList.remove('is-nav-open', 'is-desktop-nav-open');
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
  wire_navigation();
  wire_journal_controls(journal_store, refresh, render_current);
  wire_finance_controls(finance_store, refresh_finances);
  wire_work_controls(work_store, refresh_work);
  wire_files_controls(files_store);
  wire_knowledge_controls(knowledge_store);
  wire_health_controls(health_store, refresh_health);
  const nutrition = health_store.nutrition;
  calendar_store.on_nutrition = wire_nutrition_controls(nutrition, (dates) => refresh_calendar_days(calendar_store, dates));
  calendar_store.on_nutrition_move = (dates) => {
    if (dates.includes(nutrition.selected_date)) refresh_nutrition(nutrition);
  };
  apply_user_settings(settings_store.settings);
  set_calendar_settings(calendar_store, settings_store.settings);
  render_settings(settings_store);
  wire_settings_controls(settings_store, refresh_settings);
  calendar_store.on_cache_update = () => persist_current_cache();

  const initial_view_id = resolve_initial_view_id({
    storage: active_view_storage(),
    valid_view_ids: app_view_ids(),
    default_view_id: DEFAULT_VIEW_ID,
  });
  if (initial_view_id === 'calendar-view') {
    show_section_loading('calendar-view', { text: 'Loading calendar...' });
  }
  cache_storage = writable_cache_storage();
  await load_settings(settings_store);
  set_journal_settings(journal_store, settings_store.settings);
  set_work_settings(settings_store.settings);
  set_health_settings(settings_store.settings);
  await refresh_settings(settings_store.settings);

  if (!cache_storage) {
    await show_view(initial_view_id, { persist: false });
    await refresh({ reload_initialized_views: false });
    return;
  }

  let cache = read_lifebuddy_cache(cache_storage);
  if (!cache) {
    try {
      cache = await bootstrap_cache_from_server();
    } catch (error) {
      await show_view(initial_view_id, { persist: false });
      await refresh({ reload_initialized_views: false });
      const status = document.getElementById('journal-status');
      if (status) status.textContent = `Loaded without cache: ${error.message}`;
      return;
    }
  } else {
    hydrate_stores_from_cache(cache);
  }

  await show_view(initial_view_id, { persist: false });
  render_current();
  await sync_incremental_cache();
}

initialize_app();
