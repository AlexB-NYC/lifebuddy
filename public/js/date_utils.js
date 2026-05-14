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
