export const DEFAULT_VIEW_ID = 'calendar-view';
export const ACTIVE_VIEW_STORAGE_KEY = 'lifebuddy.active_view';

function valid_view_set(valid_view_ids = []) {
  return new Set([...valid_view_ids].filter(Boolean).map(String));
}

export function resolve_view_id(view_id, { valid_view_ids = [], default_view_id = DEFAULT_VIEW_ID } = {}) {
  const valid = valid_view_set(valid_view_ids);
  const candidate = String(view_id || '');
  if (valid.has(candidate)) return candidate;
  if (valid.has(default_view_id)) return default_view_id;
  return valid.values().next().value || default_view_id;
}

export function resolve_initial_view_id({
  storage,
  valid_view_ids = [],
  default_view_id = DEFAULT_VIEW_ID,
  storage_key = ACTIVE_VIEW_STORAGE_KEY,
} = {}) {
  let stored = null;
  try {
    stored = storage?.getItem?.(storage_key) || null;
  } catch {
    stored = null;
  }
  return resolve_view_id(stored, { valid_view_ids, default_view_id });
}

export function persist_active_view_id(view_id, {
  storage,
  valid_view_ids = [],
  storage_key = ACTIVE_VIEW_STORAGE_KEY,
} = {}) {
  const valid = valid_view_set(valid_view_ids);
  if (!valid.has(String(view_id || ''))) return false;
  try {
    storage?.setItem?.(storage_key, view_id);
    return true;
  } catch {
    return false;
  }
}
