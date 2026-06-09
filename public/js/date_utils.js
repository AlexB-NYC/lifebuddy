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
  const _date = new Date(iso_value);
  if (Number.isNaN(_date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(_date);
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
