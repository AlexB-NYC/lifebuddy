export function to_iso_or_null(local_value) {
  if (!local_value) return null;
  const _date = new Date(local_value);
  if (Number.isNaN(_date.getTime())) return null;
  return _date.toISOString();
}

export function to_local_input_value(iso_value) {
  if (!iso_value) return '';
  const _date = new Date(iso_value);
  if (Number.isNaN(_date.getTime())) return '';
  const _offset_ms = _date.getTimezoneOffset() * 60000;
  return new Date(_date.getTime() - _offset_ms).toISOString().slice(0, 16);
}

export function format_datetime(iso_value) {
  if (!iso_value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(iso_value))) return format_date_only(iso_value);
  const _date = new Date(iso_value);
  if (Number.isNaN(_date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(_date);
}

export function parse_date_only(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function format_date_only(value) {
  const date = parse_date_only(value);
  if (!date) return null;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function parse_hhmm(value) {
  const match = String(value || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function format_hhmm(value) {
  const time = parse_hhmm(value);
  if (!time) return null;
  const date = new Date(2000, 0, 1, time.hour, time.minute, 0, 0);
  return new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(date);
}

function add_minutes(date, minutes) {
  return new Date(date.getTime() + (Number(minutes || 0) * 60000));
}

function start_of_local_day(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
}

function relative_date_only_label(value, now = new Date()) {
  const date = parse_date_only(value);
  const current = now instanceof Date ? now : new Date(now);
  if (!date || Number.isNaN(current.getTime())) return null;
  const current_day = start_of_local_day(current);
  const diff_days = Math.round((date.getTime() - current_day.getTime()) / 86400000);
  if (diff_days === 0) return 'Today';
  if (diff_days === -1) return 'Yesterday';
  if (diff_days === 1) return 'Tomorrow';
  if (diff_days < 0) return `${Math.abs(diff_days)} days ago`;
  return `in ${diff_days} days`;
}

function journal_window(entry = {}) {
  const time = parse_hhmm(entry.due_start_time);
  const date = parse_date_only(entry.due_date);
  const duration = Number(entry.due_duration_minutes || 0);
  if (!time || !date || !Number.isFinite(duration) || duration < 1) return null;
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.hour, time.minute, 0, 0);
  return { start, end: add_minutes(start, duration) };
}

export function format_journal_entry_date_label(entry = {}, now = new Date()) {
  if (entry.time_abstraction_name && entry.due_date) {
    const date = relative_date_only_label(entry.due_date, now) || format_date_only(entry.due_date) || entry.due_date;
    return `${date}, ${entry.time_abstraction_name}`;
  }

  if (entry.due_at) return format_datetime(entry.due_at);
  if (entry.due_date && entry.due_time) {
    const date = format_date_only(entry.due_date) || entry.due_date;
    const time = format_hhmm(entry.due_time) || entry.due_time;
    return `${date}, ${time}`;
  }
  if (entry.due_date) return relative_date_only_label(entry.due_date, now) || format_date_only(entry.due_date) || entry.due_date;
  return null;
}

export function format_journal_entry_absolute_label(entry = {}) {
  if (entry.time_abstraction_name && entry.due_date) {
    const date = format_date_only(entry.due_date) || entry.due_date;
    return `${date}, ${entry.time_abstraction_name}`;
  }

  if (entry.due_at) return format_datetime(entry.due_at);
  if (entry.due_date && entry.due_time) {
    const date = format_date_only(entry.due_date) || entry.due_date;
    const time = format_hhmm(entry.due_time) || entry.due_time;
    return `${date}, ${time}`;
  }
  if (entry.due_date) return format_date_only(entry.due_date) || entry.due_date;
  return null;
}

export function is_due_soon(iso_value, hours = 48) {
  if (!iso_value) return false;
  const _date = new Date(iso_value);
  if (Number.isNaN(_date.getTime())) return false;
  const _diff = _date.getTime() - Date.now();
  return _diff >= 0 && _diff <= hours * 3600000;
}

function format_unit(value, label) {
  return `${value} ${label}${value === 1 ? '' : 's'}`;
}

function format_duration_parts(total_minutes) {
  const _units = [
    ['year', 365 * 24 * 60],
    ['month', 30 * 24 * 60],
    ['day', 24 * 60],
    ['hour', 60],
    ['minute', 1],
  ];
  const _parts = [];
  let _remaining = total_minutes;

  _units.forEach(([_label, _minutes]) => {
    const _value = Math.floor(_remaining / _minutes);
    if (_value > 0) _parts.push(format_unit(_value, _label));
    _remaining %= _minutes;
  });

  return _parts.join(', ');
}

export function format_time_remaining(iso_value, now = new Date()) {
  if (!iso_value) return null;
  const _date = new Date(iso_value);
  const _now = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(_date.getTime()) || Number.isNaN(_now.getTime())) return null;

  const _diff_ms = _date.getTime() - _now.getTime();
  const _abs_ms = Math.abs(_diff_ms);
  if (_abs_ms < 60000) return 'Due now';

  const _minutes = Math.floor(_abs_ms / 60000);
  const _duration = format_duration_parts(_minutes);
  return _diff_ms < 0 ? `Overdue by ${_duration}` : _duration;
}

function format_time_until_or_ago(iso_value, now = new Date()) {
  if (!iso_value) return null;
  const _date = new Date(iso_value);
  const _now = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(_date.getTime()) || Number.isNaN(_now.getTime())) return null;

  const _diff_ms = _date.getTime() - _now.getTime();
  const _abs_ms = Math.abs(_diff_ms);
  if (_abs_ms < 60000) return 'Due now';

  const _minutes = Math.floor(_abs_ms / 60000);
  const _duration = format_duration_parts(_minutes);
  return _diff_ms < 0 ? `${_duration} ago` : _duration;
}

function format_time_until_or_ago_with_prefix(value, now = new Date()) {
  if (!value) return null;
  const _date = value instanceof Date ? value : new Date(value);
  const _now = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(_date.getTime()) || Number.isNaN(_now.getTime())) return null;

  const _diff_ms = _date.getTime() - _now.getTime();
  const _abs_ms = Math.abs(_diff_ms);
  if (_abs_ms < 60000) return 'Due now';

  const _minutes = Math.max(1, Math.floor(_abs_ms / 60000));
  const _duration = format_duration_parts(_minutes);
  return _diff_ms < 0 ? `${_duration} ago` : `in ${_duration}`;
}

function local_datetime_from_date_time(date_value, time_value) {
  const date = parse_date_only(date_value);
  const time = parse_hhmm(time_value);
  if (!date || !time) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.hour, time.minute, 0, 0);
}

export function format_journal_relative_timeline_label(entry = {}, now = new Date()) {
  const window = journal_window(entry);
  const _now = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(_now.getTime())) return null;

  if (window) {
    if (_now.getTime() < window.start.getTime()) return format_time_until_or_ago_with_prefix(window.start, _now);
    if (_now.getTime() <= window.end.getTime()) return 'Due now';
    return format_time_until_or_ago_with_prefix(window.end, _now);
  }

  const local_start = local_datetime_from_date_time(entry.due_date, entry.due_start_time || entry.due_time);
  if (local_start) return format_time_until_or_ago_with_prefix(local_start, _now);

  if (entry.due_at) return format_time_until_or_ago_with_prefix(entry.due_at, _now);
  if (entry.due_date) return relative_date_only_label(entry.due_date, _now);
  return null;
}

export function format_journal_time_remaining(entry = {}, now = new Date()) {
  const is_event = entry.entry_type !== 'todo';
  const window = journal_window(entry);
  if (!window) return is_event ? format_time_until_or_ago(entry.due_at, now) : format_time_remaining(entry.due_at, now);
  const _now = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(_now.getTime())) return null;

  if (_now.getTime() < window.start.getTime()) {
    const _minutes = Math.max(1, Math.floor((window.start.getTime() - _now.getTime()) / 60000));
    return format_duration_parts(_minutes);
  }
  if (_now.getTime() <= window.end.getTime()) return 'Due now';

  const _minutes = Math.max(1, Math.floor((_now.getTime() - window.end.getTime()) / 60000));
  const duration = format_duration_parts(_minutes);
  return is_event ? `${duration} ago` : `Overdue by ${duration}`;
}
