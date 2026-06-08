export function get_app_timezone(env = {}) {
  return env.APP_TIMEZONE || 'America/Los_Angeles';
}

export function to_local_date_string(date = new Date(), timezone = 'America/Los_Angeles') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function add_days_to_date_string(date_string, days) {
  const [year, month, day] = date_string.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days, 12, 0, 0));
  return date.toISOString().slice(0, 10);
}

export function get_local_weekday(date = new Date(), timezone = 'America/Los_Angeles') {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'long',
  }).format(date).toLowerCase();
  return WEEKDAYS.indexOf(weekday);
}

export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function next_weekday_date(weekday, options = {}) {
  const timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const target = WEEKDAYS.indexOf(String(weekday).toLowerCase());
  if (target < 0) return null;

  const today = to_local_date_string(now, timezone);
  const current = get_local_weekday(now, timezone);
  let offset = (target - current + 7) % 7;
  if (offset === 0 || options.force_next_week) offset += 7;
  return add_days_to_date_string(today, offset);
}
