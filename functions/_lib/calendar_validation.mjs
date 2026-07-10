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


const MAX_LAYOVERS = 10;
const AIRPORT_CODE_RE = /^[A-Z]{3}$/;

function clean_airport_code(value) {
  const text = clean_optional_text(value);
  if (text === undefined || text === null) return null;
  const code = String(text).trim().toUpperCase();
  return AIRPORT_CODE_RE.test(code) ? code : null;
}

function date_time_key(date, time) {
  return `${date}T${time}`;
}

export function sanitize_transport_details(details, { date, start_time = null, end_time = null } = {}) {
  if (details === undefined || details === null) {
    return { details: null, error: null };
  }
  if (typeof details !== 'object' || Array.isArray(details)) return { details: null, error: 'details must be an object.' };
  if (details.travel === undefined || details.travel === null) return { details, error: null };
  if (typeof details.travel !== 'object' || Array.isArray(details.travel)) return { details: null, error: 'details.travel must be an object.' };
  const travel = details.travel;
  const departure_date = clean_optional_text(travel.departure_date) || date;
  const arrival_date = clean_optional_text(travel.arrival_date) || date;
  if (!is_calendar_date(departure_date) || !is_calendar_date(arrival_date)) return { details: null, error: 'Travel dates must be YYYY-MM-DD dates.' };
  const origin_airport_code = travel.origin_airport_code == null || travel.origin_airport_code === '' ? null : clean_airport_code(travel.origin_airport_code);
  const destination_airport_code = travel.destination_airport_code == null || travel.destination_airport_code === '' ? null : clean_airport_code(travel.destination_airport_code);
  if ((travel.origin_airport_code && !origin_airport_code) || (travel.destination_airport_code && !destination_airport_code)) return { details: null, error: 'Airport codes must be uppercase three-letter IATA codes.' };
  const raw_layovers = travel.layovers === undefined ? [] : travel.layovers;
  if (!Array.isArray(raw_layovers)) return { details: null, error: 'Travel layovers must be an array.' };
  if (raw_layovers.length > MAX_LAYOVERS) return { details: null, error: 'Travel may include at most 10 layovers.' };
  const layovers = [];
  for (const raw of raw_layovers) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { details: null, error: 'Each layover must be an object.' };
    const airport_label = clean_optional_text(raw.airport_label);
    const arrival_date_l = clean_optional_text(raw.arrival_date);
    const departure_date_l = clean_optional_text(raw.departure_date);
    const arrival_time = clean_time(raw.arrival_time);
    const departure_time = clean_time(raw.departure_time);
    if (!airport_label || !arrival_date_l || !departure_date_l || !arrival_time || !departure_time) return { details: null, error: 'Each layover requires airport, landing date/time, and takeoff date/time.' };
    if (!is_calendar_date(arrival_date_l) || !is_calendar_date(departure_date_l)) return { details: null, error: 'Layover dates must be YYYY-MM-DD dates.' };
    if (date_time_key(departure_date_l, departure_time) < date_time_key(arrival_date_l, arrival_time)) return { details: null, error: 'Layover takeoff cannot be before landing.' };
    const airport_code = raw.airport_code == null || raw.airport_code === '' ? null : clean_airport_code(raw.airport_code);
    if (raw.airport_code && !airport_code) return { details: null, error: 'Airport codes must be uppercase three-letter IATA codes.' };
    layovers.push({ airport_code, airport_label: airport_label.slice(0, 120), arrival_date: arrival_date_l, arrival_time, departure_date: departure_date_l, departure_time });
  }
  return { details: { ...details, travel: { departure_date, arrival_date, origin_airport_code, destination_airport_code, layovers } }, error: null };
}
