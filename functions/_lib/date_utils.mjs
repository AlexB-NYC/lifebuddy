export function get_app_timezone(env = {}) {
  return env.APP_TIMEZONE || 'America/Los_Angeles';
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function normalize_time_zone_alias(input) {
  const value = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s+time$/, '');

  const aliases = new Map([
    ['alaska', 'America/Anchorage'],
    ['ak', 'America/Anchorage'],
    ['akst', 'America/Anchorage'],
    ['akdt', 'America/Anchorage'],
    ['anchorage', 'America/Anchorage'],
    ['ny', 'America/New_York'],
    ['nyc', 'America/New_York'],
    ['new york', 'America/New_York'],
    ['eastern', 'America/New_York'],
    ['et', 'America/New_York'],
    ['est', 'America/New_York'],
    ['edt', 'America/New_York'],
    ['pacific', 'America/Los_Angeles'],
    ['pt', 'America/Los_Angeles'],
    ['pst', 'America/Los_Angeles'],
    ['pdt', 'America/Los_Angeles'],
    ['la', 'America/Los_Angeles'],
    ['los angeles', 'America/Los_Angeles'],
    ['central', 'America/Chicago'],
    ['ct', 'America/Chicago'],
    ['mountain', 'America/Denver'],
    ['mt', 'America/Denver'],
    ['utc', 'UTC'],
    ['gmt', 'UTC'],
  ]);

  return aliases.get(value) || null;
}

export function format_local_date_parts(date = new Date(), timezone = 'America/Los_Angeles') {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

export function to_local_date_string(date = new Date(), timezone = 'America/Los_Angeles') {
  const parts = format_local_date_parts(date, timezone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function to_local_time_string(date = new Date(), timezone = 'America/Los_Angeles') {
  const parts = format_local_date_parts(date, timezone);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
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

export function weekday_date(weekday, options = {}) {
  const timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const target = WEEKDAYS.indexOf(String(weekday).toLowerCase());
  if (target < 0) return null;

  const today = to_local_date_string(now, timezone);
  const current = get_local_weekday(now, timezone);
  let offset = (target - current + 7) % 7;
  if (options.force_next_week) offset += offset === 0 ? 7 : 0;
  if (offset === 0 && !options.allow_today) offset = 7;
  return add_days_to_date_string(today, offset);
}

export function compare_date_strings(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function zoned_local_datetime_to_utc({ date, time, timezone }) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const desired_as_utc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = new Date(desired_as_utc);

  for (let index = 0; index < 6; index += 1) {
    const actual = format_local_date_parts(guess, timezone);
    const actual_as_utc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, 0, 0);
    const correction = desired_as_utc - actual_as_utc;
    if (correction === 0) return guess;
    guess = new Date(guess.getTime() + correction);
  }

  return guess;
}

export function convert_zoned_datetime_to_app_timezone({ date, time, source_timezone, app_timezone }) {
  const due_at_utc_date = zoned_local_datetime_to_utc({
    date,
    time,
    timezone: source_timezone || app_timezone,
  });

  const due_date = to_local_date_string(due_at_utc_date, app_timezone);
  const due_time = to_local_time_string(due_at_utc_date, app_timezone);

  return {
    due_date,
    due_time,
    due_at: `${due_date}T${due_time}`,
    due_at_utc: due_at_utc_date.toISOString(),
  };
}
