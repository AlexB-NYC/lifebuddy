export const CALENDAR_ENTRY_KINDS = new Set(['activity', 'transport', 'lodging', 'note']);

export function default_user_id(env = {}) {
  return env.DEFAULT_USER_ID || 'default';
}

export function is_calendar_date(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

export function clean_optional_text(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const next = String(value).trim();
  return next ? next : null;
}

export function clean_time(value) {
  const text = clean_optional_text(value);
  if (text === undefined) return undefined;
  if (text === null) return null;
  const match = text.match(/^(\d{1,2}):(\d{2})(?:\s*\+1)?$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function is_valid_entry_kind(kind) {
  return CALENDAR_ENTRY_KINDS.has(String(kind || '').trim().toLowerCase());
}

export function auto_transport_title({ mode, origin, destination }) {
  const clean_mode = clean_optional_text(mode) || 'Travel';
  const route = [clean_optional_text(origin), clean_optional_text(destination)].filter(Boolean).join(' -> ');
  return route ? `${clean_mode[0].toUpperCase()}${clean_mode.slice(1)}: ${route}` : `${clean_mode[0].toUpperCase()}${clean_mode.slice(1)}`;
}
