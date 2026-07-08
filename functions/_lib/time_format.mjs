export function normalize_hhmm(value, { allow_null = true } = {}) {
  if (value === undefined) return undefined;
  if (value === null || String(value).trim() === '') {
    if (allow_null) return null;
    throw new Error('Time is required.');
  }
  const match = String(value).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) throw new Error('Time must be HH:MM.');
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error('Time must be HH:MM.');
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function is_normalized_hhmm(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '').trim());
}
