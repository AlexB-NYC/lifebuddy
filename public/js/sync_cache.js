export const CACHE_SCHEMA_VERSION = 6;
export const CACHE_KEYS = {
  meta: 'lifebuddy.cache.v6.meta',
  journal: 'lifebuddy.cache.v6.journal',
  calendar: 'lifebuddy.cache.v6.calendar',
  finances: 'lifebuddy.cache.v6.finances',
  work: 'lifebuddy.cache.v6.work',
};

function safe_parse(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function safe_get(storage, key) {
  try {
    return storage?.getItem?.(key) || null;
  } catch {
    return null;
  }
}

function safe_set(storage, key, value) {
  try {
    storage?.setItem?.(key, value);
    return true;
  } catch {
    return false;
  }
}

function safe_remove(storage, key) {
  try {
    storage?.removeItem?.(key);
  } catch {
    // Ignore unavailable storage.
  }
}

function empty_cache(meta = {}) {
  return {
    meta: {
      cache_schema_version: CACHE_SCHEMA_VERSION,
      last_change_id: Number(meta.last_change_id || 0),
      last_sync_at: meta.last_sync_at || null,
      latest_changed_at: meta.latest_changed_at || null,
    },
    journal: { items: [] },
    calendar: { days_by_date: {}, finance_balances_by_date: {}, loaded_months: [] },
    finances: { initialized: false, range: null, accounts: [], entries: [], recurring: [], balances: [], overview: null },
    work: { initialized: false, range: null, employers: [], templates: [], occurrences: [] },
  };
}

function valid_range(range) {
  return !!(range?.start_date && range?.end_date);
}

export function read_lifebuddy_cache(storage = globalThis.localStorage) {
  const meta = safe_parse(safe_get(storage, CACHE_KEYS.meta));
  if (!meta || meta.cache_schema_version !== CACHE_SCHEMA_VERSION) return null;
  const journal = safe_parse(safe_get(storage, CACHE_KEYS.journal));
  const calendar = safe_parse(safe_get(storage, CACHE_KEYS.calendar));
  const finances = safe_parse(safe_get(storage, CACHE_KEYS.finances));
  const work = safe_parse(safe_get(storage, CACHE_KEYS.work));
  if (!journal || !calendar || !finances || !work) return null;
  return {
    meta,
    journal,
    calendar,
    finances,
    work,
  };
}

export function write_lifebuddy_cache(cache, storage = globalThis.localStorage) {
  if (!cache) return false;
  const defaults = empty_cache(cache.meta);
  const normalized = {
    ...defaults,
    ...cache,
    meta: {
      ...defaults.meta,
      ...(cache.meta || {}),
      cache_schema_version: CACHE_SCHEMA_VERSION,
    },
    journal: { ...defaults.journal, ...(cache.journal || {}) },
    calendar: { ...defaults.calendar, ...(cache.calendar || {}) },
    finances: { ...defaults.finances, ...(cache.finances || {}) },
    work: { ...defaults.work, ...(cache.work || {}) },
  };
  const writes = [
    safe_set(storage, CACHE_KEYS.meta, JSON.stringify(normalized.meta)),
    safe_set(storage, CACHE_KEYS.journal, JSON.stringify(normalized.journal || { items: [] })),
    safe_set(storage, CACHE_KEYS.calendar, JSON.stringify(normalized.calendar || empty_cache().calendar)),
    safe_set(storage, CACHE_KEYS.finances, JSON.stringify(normalized.finances || empty_cache().finances)),
    safe_set(storage, CACHE_KEYS.work, JSON.stringify(normalized.work || empty_cache().work)),
  ];
  return writes.every(Boolean);
}

export function clear_lifebuddy_cache(storage = globalThis.localStorage) {
  Object.values(CACHE_KEYS).forEach((key) => safe_remove(storage, key));
}

export function cache_from_bootstrap(data, { calendar_loaded_months = [] } = {}) {
  const cache = empty_cache({
    last_change_id: data?.latest_change_id || 0,
    last_sync_at: data?.server_time || new Date().toISOString(),
    latest_changed_at: data?.latest_changed_at || null,
  });
  const snapshots = data?.snapshots || {};
  cache.journal.items = snapshots.journal || [];
  cache.calendar.days_by_date = Object.fromEntries((snapshots.calendar?.days || []).map((day) => [day.date, day]));
  cache.calendar.finance_balances_by_date = {};
  cache.calendar.loaded_months = calendar_loaded_months;
  cache.finances = {
    initialized: valid_range(snapshots.finances?.range),
    range: snapshots.finances?.range || null,
    accounts: snapshots.finances?.accounts || [],
    entries: snapshots.finances?.entries || [],
    recurring: snapshots.finances?.recurring || [],
    balances: snapshots.finances?.balances || [],
    overview: snapshots.finances?.overview || null,
  };
  cache.work = {
    initialized: valid_range(snapshots.work?.range),
    range: snapshots.work?.range || null,
    employers: snapshots.work?.employers || [],
    templates: snapshots.work?.templates || [],
    occurrences: snapshots.work?.occurrences || [],
  };
  cache.calendar.finance_balances_by_date = Object.fromEntries(cache.finances.balances.map((balance) => [balance.date, balance]));
  return cache;
}

export function cache_from_stores({ journal_store, calendar_store, finance_store, work_store, meta = {} }) {
  const cache = empty_cache(meta);
  cache.journal.items = journal_store?.items || [];
  cache.calendar.days_by_date = Object.fromEntries(calendar_store?.day_data_by_date || []);
  cache.calendar.finance_balances_by_date = Object.fromEntries(calendar_store?.finance_balances_by_date || []);
  cache.calendar.loaded_months = [...(calendar_store?.loaded_months || [])];
  const finance_initialized = !!finance_store?.initialized && valid_range({
    start_date: finance_store?.start_date,
    end_date: finance_store?.end_date,
  });
  const work_initialized = !!work_store?.initialized && valid_range({
    start_date: work_store?.start_date,
    end_date: work_store?.end_date,
  });
  cache.finances = {
    initialized: finance_initialized,
    range: finance_initialized ? {
      start_date: finance_store?.start_date || null,
      end_date: finance_store?.end_date || null,
    } : null,
    accounts: finance_initialized ? finance_store?.accounts || [] : [],
    entries: finance_initialized ? finance_store?.entries || [] : [],
    recurring: finance_initialized ? finance_store?.recurring || [] : [],
    balances: finance_initialized ? finance_store?.balances || [] : [],
    overview: finance_initialized ? finance_store?.overview || null : null,
  };
  cache.work = {
    initialized: work_initialized,
    range: work_initialized ? {
      start_date: work_store?.start_date || null,
      end_date: work_store?.end_date || null,
    } : null,
    employers: work_initialized ? work_store?.employers || [] : [],
    templates: work_initialized ? work_store?.templates || [] : [],
    occurrences: work_initialized ? work_store?.occurrences || [] : [],
  };
  return cache;
}

function upsert_by_id(items, record) {
  if (!record?.id) return items;
  const index = items.findIndex((item) => item.id === record.id);
  if (index === -1) return [...items, record];
  const next = [...items];
  next[index] = record;
  return next;
}

function remove_by_id(items, id) {
  return items.filter((item) => item.id !== id);
}

function scope_modules(change) {
  return new Set(change?.scope?.modules || []);
}

export function apply_sync_changes(cache, changes = [], sync_meta = {}) {
  const next = cache ? structuredClone(cache) : empty_cache();
  const dirty = { journal: false, calendar: false, finances: false, work: false, full_resync: false };
  if (sync_meta.requires_full_resync) {
    dirty.full_resync = true;
    return { cache: next, dirty };
  }

  for (const change of changes) {
    const modules = scope_modules(change);
    if (modules.has('journal')) dirty.journal = true;
    if (modules.has('calendar')) dirty.calendar = true;
    if (modules.has('finances')) dirty.finances = true;
    if (modules.has('work')) dirty.work = true;

    if (change.entity_type === 'journal_entry') {
      if (change.operation === 'delete' || change.operation === 'archive') {
        next.journal.items = remove_by_id(next.journal.items, change.entity_id);
      } else if (change.record) {
        next.journal.items = upsert_by_id(next.journal.items, change.record);
      }
    } else if (change.entity_type === 'calendar_day' && change.record?.date) {
      next.calendar.days_by_date[change.record.date] = change.record;
    } else if (change.entity_type === 'calendar_entry') {
      dirty.calendar = true;
    } else if (change.entity_type?.startsWith('finance_')) {
      dirty.finances = true;
      dirty.calendar = true;
    } else if (change.entity_type === 'work_employer') {
      dirty.work = true;
      if (change.operation === 'delete' || change.operation === 'archive') {
        next.work.employers = remove_by_id(next.work.employers, change.entity_id);
      } else if (change.record) {
        next.work.employers = upsert_by_id(next.work.employers, change.record);
      }
    } else if (change.entity_type === 'work_shift_template') {
      dirty.work = true;
      dirty.calendar = true;
      if (change.operation === 'delete' || change.operation === 'archive') {
        next.work.templates = remove_by_id(next.work.templates, change.entity_id);
      } else if (change.record) {
        next.work.templates = upsert_by_id(next.work.templates, change.record);
      }
    } else if (change.entity_type === 'work_shift_skip') {
      dirty.work = true;
      dirty.calendar = true;
    }
    next.meta.last_change_id = Math.max(Number(next.meta.last_change_id || 0), Number(change.id || 0));
    next.meta.latest_changed_at = change.changed_at || next.meta.latest_changed_at || null;
  }

  if (sync_meta.latest_change_id !== undefined) next.meta.last_change_id = Number(sync_meta.latest_change_id || next.meta.last_change_id || 0);
  next.meta.last_sync_at = sync_meta.server_time || new Date().toISOString();
  next.meta.latest_changed_at = sync_meta.latest_changed_at || next.meta.latest_changed_at || null;
  return { cache: next, dirty };
}
