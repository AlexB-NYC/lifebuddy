import { calendar_api, finance_api, fitness_api, journal_api, nutrition_api, work_api } from './api.js';
import { hide_section_loading, show_section_loading } from './section_loading.js';
import { calendar_background_for_day, normalize_user_settings } from './settings.js';
import { format_hhmm_for_user, parse_time_input_to_hhmm } from './date_utils.js';
import { airport_code_from_label, attach_airport_autocomplete } from './airport_autocomplete.js';
import { format_currency_cents, format_savings_balance_cents, format_signed_currency_cents, format_signed_savings_balance_cents } from './finance_format.js';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const DEFAULT_CALENDAR_LOCATION = 'Home';
const DAY_TIMELINE_VISIBLE_HEIGHT = 104;
const DAY_TIMELINE_ITEM_HEIGHT = 18;
const DAY_TIMELINE_RANGE_HEIGHT = 30;
const DAY_TIMELINE_ITEM_GAP = 4;
const DAY_TIMELINE_ANCHOR_RATIO = 0.12;
const DAY_TIMELINE_PREVIEW_START_MINUTE = 6 * 60;
const DAY_TIMELINE_PREVIEW_END_MINUTE = 18 * 60;
const DATE_ONLY_TODO_PLACEMENT_TIME = '18:00';
const MULTI_DAY_EVENT_PLACEMENT_TIME = '08:00';
const MAX_DAY_CARD_PREVIEW_ITEMS = 24;
const MAX_DAY_CARD_UNTIMED_ITEMS = 2;
export const CALENDAR_ZOOM_STOPS = Object.freeze({ week: 0, month: 35, three_month: 65, year: 100 });
const CALENDAR_SNAP_DISTANCE = 3;
const CALENDAR_TOP_EXTENSION_THRESHOLD = 0.5;
const CALENDAR_BOTTOM_EXTENSION_THRESHOLD = 1;
let calendar_settings = normalize_user_settings();

const CALENDAR_TIME_ABSTRACTION_STARTS = {
  morning: '08:00',
  afternoon: '12:00',
  evening: '17:00',
  night: '21:00',
  tonight: '21:00',
  lunch: '12:00',
  lunchtime: '12:00',
  'lunch time': '12:00',
};

function calendar_finance_debug_enabled() {
  try {
    if (new URLSearchParams(window.location.search).get('debug_finances') === '1') return true;
  } catch {
    // Ignore URL parsing errors.
  }
  try {
    return window.localStorage?.getItem('lifebuddy.debug.finances') === '1';
  } catch {
    return false;
  }
}

function debug_calendar_finances(message, facts = {}) {
  if (!calendar_finance_debug_enabled()) return;
  console.info('[lifebuddy:calendar-finances]', message, facts);
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function month_key(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function add_months(month, offset) {
  return new Date(month.getFullYear(), month.getMonth() + offset, 1);
}

function date_string(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parse_date_string(value) {
  const [year, month, day] = String(value || '').split('-').map(Number);
  return new Date(year, month - 1, day);
}

function add_days(date, offset) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

function replace_leading_date(value, target_date) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return value ?? null;
  const text = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? `${target_date}${text.slice(10)}` : text;
}

export function calendar_journal_move_updates(entry = {}, target_date) {
  const updates = { entry_date: target_date };
  if (entry.end_date && entry.end_date === entry.entry_date) {
    updates.end_date = target_date;
  }
  ['start_at', 'end_at'].forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(entry, field)) {
      updates[field] = replace_leading_date(entry[field], target_date);
    }
  });
  ['start_time', 'end_time', 'duration_minutes', 'time_abstraction_id', 'time_abstraction_name'].forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(entry, field)) updates[field] = entry[field] ?? null;
  });
  return updates;
}

function today_date_string() {
  return date_string(new Date());
}

export function calendar_day_relation(date, today = today_date_string()) {
  const value = String(date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return 'unknown';
  if (value < today) return 'past';
  if (value === today) return 'today';
  return 'future';
}

function first_day_of_month(month) {
  return date_string(new Date(month.getFullYear(), month.getMonth(), 1));
}

function last_day_of_month(month) {
  return date_string(new Date(month.getFullYear(), month.getMonth() + 1, 0));
}

export function weekday_short_label(date) {
  return ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][date.getDay()];
}

function clean_location(location) {
  return String(location || '').trim();
}

function hex_to_rgb(value) {
  const match = String(value || '').trim().match(/^#([0-9a-fA-F]{6})$/);
  if (!match) return null;
  const raw = match[1];
  return {
    r: parseInt(raw.slice(0, 2), 16),
    g: parseInt(raw.slice(2, 4), 16),
    b: parseInt(raw.slice(4, 6), 16),
  };
}

function color_luminance({ r, g, b }) {
  const channel = (value) => {
    const next = value / 255;
    return next <= 0.03928 ? next / 12.92 : ((next + 0.055) / 1.055) ** 2.4;
  };
  return (0.2126 * channel(r)) + (0.7152 * channel(g)) + (0.0722 * channel(b));
}

function darken_channel(value, amount = 0.58) {
  return Math.max(0, Math.round(value * amount));
}

function lighten_channel(value, amount = 0.38) {
  return Math.min(255, Math.round(value + ((255 - value) * amount)));
}

function rgba({ r, g, b }, alpha) {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function darken_rgb(rgb, amount = 0.58) {
  return {
    r: darken_channel(rgb.r, amount),
    g: darken_channel(rgb.g, amount),
    b: darken_channel(rgb.b, amount),
  };
}

function lighten_rgb(rgb, amount = 0.38) {
  return {
    r: lighten_channel(rgb.r, amount),
    g: lighten_channel(rgb.g, amount),
    b: lighten_channel(rgb.b, amount),
  };
}

export function calendar_day_colors(day = {}, settings = null) {
  const normalized_settings = normalize_user_settings(settings || {});
  const background = calendar_background_for_day(day, normalized_settings).color;
  const rgb = hex_to_rgb(background);
  if (!rgb) {
    return {
      background: 'var(--calendar-normal-day-bg)',
      border: 'var(--color-border)',
      accent: 'var(--color-muted)',
      foreground: 'var(--color-text)',
    };
  }
  const border = normalized_settings.appearance === 'light' ? darken_rgb(rgb) : lighten_rgb(rgb);
  const is_light = color_luminance(rgb) > 0.48;
  return {
    background: rgba(rgb, is_light ? 0.34 : 0.48),
    border: rgba(border, 0.92),
    accent: 'var(--color-text)',
    foreground: 'var(--color-text)',
  };
}

export function calendar_range_for_months(first_month, last_month) {
  return {
    start: first_day_of_month(first_month),
    end: last_day_of_month(last_month),
  };
}

export function explicit_location_for_day(day) {
  return clean_location(day?.explicit_location ?? day?.location);
}

export function display_location_for_day(day) {
  return clean_location(day?.effective_location) || explicit_location_for_day(day) || DEFAULT_CALENDAR_LOCATION;
}

export function location_source_for_day(day) {
  if (day?.location_source) return day.location_source;
  if (explicit_location_for_day(day)) return 'explicit';
  return display_location_for_day(day) === DEFAULT_CALENDAR_LOCATION ? 'default' : 'inherited';
}

export function calendar_cell_location(day) {
  const source = location_source_for_day(day);
  return source === 'explicit' || source === 'inherited' ? display_location_for_day(day) : null;
}

export function calendar_card_location(day, settings = {}) {
  const normalized_settings = normalize_user_settings(settings || {});
  return normalized_settings.calendar.display_location ? calendar_cell_location(day) : null;
}

export function finance_balance_for_day(store, date) {
  return store?.finance_balances_by_date?.get(date) || null;
}

function finance_cents(finance, cents_key, total_key) {
  if (Number.isFinite(Number(finance?.[cents_key]))) return Number(finance[cents_key]);
  if (Number.isFinite(Number(finance?.[total_key]))) return Math.round(Number(finance[total_key]) * 100);
  return 0;
}

export function calendar_daily_finance_badges(day = {}) {
  const finance = day?.finance || day || {};
  const debits_cents = finance_cents(finance, 'debits_cents', 'debits_total');
  const credits_cents = finance_cents(finance, 'credits_cents', 'credits_total');
  const badges = [];
  if (debits_cents > 0) {
    badges.push({
      side: 'debits',
      className: 'calendar-day__finance-amount calendar-day__finance--debits',
      label: finance.debits_label || `-${format_currency_cents(debits_cents)}`,
    });
  }
  if (credits_cents > 0) {
    badges.push({
      side: 'credits',
      className: 'calendar-day__finance-amount calendar-day__finance--credits',
      label: finance.credits_label || `+${format_currency_cents(credits_cents)}`,
    });
  }
  return badges;
}

export function has_finance_activity(day = {}) {
  const finance = day?.finance || day || {};
  if (!finance || finance.available === false) return false;
  if (Array.isArray(finance.entries) && finance.entries.length > 0) return true;
  return calendar_daily_finance_badges(finance).length > 0;
}

export function normalize_calendar_time(value) {
  const parsed_user_time = parse_time_input_to_hhmm(value);
  if (parsed_user_time) return parsed_user_time;
  const raw = String(value || '').trim();
  if (!raw) return null;
  const clean = raw.replace(/\s+/g, ' ');
  const lower = clean.toLowerCase();
  if (['morning', 'afternoon', 'evening', 'tonight'].includes(lower)) return null;

  const meridiem_match = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])(?:\s*\.?\s*m\.?)?(?=\s|$)/i);
  if (meridiem_match) {
    let hour = Number(meridiem_match[1]);
    const minute = meridiem_match[2] === undefined ? 0 : Number(meridiem_match[2]);
    const meridiem = meridiem_match[3].toLowerCase();
    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
    if (meridiem === 'a' && hour === 12) hour = 0;
    if (meridiem === 'p' && hour < 12) hour += 12;
    return `${pad2(hour)}:${pad2(minute)}`;
  }

  const time_match = clean.match(/^(\d{1,2}):(\d{2})(?=\s|$|\+)/);
  if (!time_match) return null;
  const hour = Number(time_match[1]);
  const minute = Number(time_match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return `${pad2(hour)}:${pad2(minute)}`;
}

function datetime_time(value) {
  const match = String(value || '').match(/[T\s](\d{1,2}:\d{2})/);
  return match ? normalize_calendar_time(match[1]) : null;
}

function minute_of_day(time) {
  const normalized = normalize_calendar_time(time) || calendar_time_abstraction_start_time(time);
  if (!normalized) return null;
  const [hour, minute] = normalized.split(':').map(Number);
  return (hour * 60) + minute;
}

function calendar_time_abstraction_start_time(value) {
  const key = String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return CALENDAR_TIME_ABSTRACTION_STARTS[key] || null;
}

function current_minute_of_day(now = new Date()) {
  const value = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(value.getTime())) return 0;
  return (value.getHours() * 60) + value.getMinutes();
}

export function calendar_item_time(item = {}) {
  if (item.kind === 'workout' || item.type === 'workout' || (item.workout_id && item.start_time)) {
    return normalize_calendar_time(item.start_time);
  }
  if (item.kind === 'work' || item.type === 'work' || item.shift_template_id || (item.employer_name && item.end_time)) {
    return normalize_calendar_time(item.start_time);
  }
  if (item.kind === 'activity' || item.kind === 'transport' || item.kind === 'lodging') {
    return normalize_calendar_time(item.start_time);
  }
  return normalize_calendar_time(item.start_time) || datetime_time(item.start_at);
}

export function calendar_item_time_range(item = {}) {
  const start_time = calendar_item_time(item);
  if (!start_time) return { start_time: null, end_time: null };
  const can_have_end = item.kind === 'work'
    || item.type === 'work'
    || item.shift_template_id
    || item.kind === 'activity'
    || item.kind === 'transport'
    || item.kind === 'lodging';
  const end_time = can_have_end ? normalize_calendar_time(item.end_time) : null;
  return { start_time, end_time };
}

function current_time_format() { return calendar_settings.time_format || 'ampm'; }
function display_time(time) { return format_hhmm_for_user(time, current_time_format()) || time; }
function display_range(start, end) { return [display_time(start), display_time(end)].filter(Boolean).join('-'); }
function with_time_prefix(time, title) {
  return [display_time(time), title].filter(Boolean).join(' ');
}

export function get_scroll_container() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('calendar-view');
}

export function should_extend_scroll_bottom({ scroll_top, client_height, scroll_height }) {
  return scroll_top + client_height > scroll_height - (client_height * CALENDAR_BOTTOM_EXTENSION_THRESHOLD);
}

export function should_extend_scroll_top({ scroll_top, client_height }) {
  return scroll_top < client_height * CALENDAR_TOP_EXTENSION_THRESHOLD;
}

function entries_by_kind(day, kind) {
  return (day?.entries || []).filter((entry) => entry.kind === kind);
}

export function lodging_items_for_day(day = {}) {
  const lodging_entries = entries_by_kind(day, 'lodging');
  return day.lodging ? [day.lodging, ...lodging_entries] : lodging_entries;
}

function meal_label(meal) {
  if (meal.status === 'skipped') return `Skipped · ${meal.title}`;
  return meal.kind === 'log' ? `${meal.title} · logged` : meal.title;
}

export function whats_going_on_items(day = {}) {
  const activities = entries_by_kind(day, 'activity').map((entry, index) => ({
    type: 'activity',
    time: calendar_item_time(entry),
    label: entry_snippet(entry),
    completed: false,
    order: index,
  }));
  const work_shifts = (day.work_shifts || []).map((shift, index) => ({
    id: shift.id,
    type: 'work',
    time: calendar_item_time(shift),
    label: work_shift_snippet(shift),
    completed: false,
    is_work_shift: true,
    shift_template_id: shift.shift_template_id,
    occurrence_date: shift.occurrence_date || shift.date,
    shift,
    order: activities.length + index,
  }));
  const workouts = (day.workouts || []).map((workout, index) => ({
    type: 'workout',
    time: calendar_item_time(workout),
    label: workout_snippet(workout),
    completed: !!workout.completed_at,
    order: activities.length + work_shifts.length + index,
  }));
  const meals = (day.meals || []).map((meal, index) => {
    const time = calendar_item_time(meal);
    return {
      type: 'meal',
      meal,
      time,
      label: with_time_prefix(time, meal_label(meal)),
      order: activities.length + work_shifts.length + workouts.length + index,
    };
  });
  const journal_items = [...(day.journal_entries || []), ...(day.journal_notes || [])].map((entry, index) => ({
    id: entry.id,
    type: entry.kind === 'note' ? 'note' : calendar_activity_type(entry, 'journal'),
    time: journal_sort_time(entry),
    label: journal_snippet(entry),
    completed: entry.entry_type === 'todo' && entry.status === 'done',
    is_todo: entry.kind !== 'note' && entry.entry_type === 'todo',
    order: activities.length + work_shifts.length + workouts.length + meals.length + index,
  }));
  const type_order = { activity: 0, work: 1, workout: 2, meal: 3, journal: 4, note: 5 };

  return [...activities, ...work_shifts, ...workouts, ...meals, ...journal_items].sort((left, right) => {
    if (left.time && right.time) return left.time.localeCompare(right.time);
    if (left.time) return -1;
    if (right.time) return 1;
    if (left.type !== right.type) return (type_order[left.type] ?? 99) - (type_order[right.type] ?? 99);
    return left.order - right.order || left.label.localeCompare(right.label);
  });
}

export function day_detail_sections(day = {}) {
  const travel_items = [...entries_by_kind(day, 'transport'), ...lodging_items_for_day(day)];
  const note_items = [
    ...(day.notes ? [day.notes] : []),
    ...(day.journal_notes || []).map((note) => note.title || note.body || 'Note'),
  ];
  return [
    { id: 'whats-going-on', title: "What's going on?", items: whats_going_on_items(day), empty_text: 'Nothing yet' },
    { id: 'travel', title: 'Travel', items: travel_items, empty_text: 'No travel yet', collapsed: true },
    { id: 'notes', title: 'Notes', items: note_items, empty_text: 'No notes yet' },
    { id: 'finance', title: 'Finance / Budget', items: [], empty_text: 'No finance activity scheduled for this day.' },
  ];
}

export function normalize_travel_details(entry = {}) {
  const travel = entry?.details?.travel && typeof entry.details.travel === 'object' ? entry.details.travel : {};
  return {
    departure_date: travel.departure_date || entry.date || null,
    arrival_date: travel.arrival_date || entry.date || null,
    origin_airport_code: travel.origin_airport_code || null,
    destination_airport_code: travel.destination_airport_code || null,
    layovers: Array.isArray(travel.layovers) ? travel.layovers : [],
  };
}

export function format_calendar_date_short(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value || '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function transport_route_parts(entry = {}) {
  const travel = normalize_travel_details(entry);
  return [entry.origin, ...travel.layovers.map((layover) => layover.airport_label).filter(Boolean), entry.destination].filter(Boolean);
}

function compact_airport_label(label) {
  const match = String(label || '').match(/^([A-Z]{3})\s+-/);
  return match ? match[1] : String(label || '').trim();
}

export function transport_route_label(entry = {}, compact = false) {
  const parts = transport_route_parts(entry);
  const mapped = parts.map((part) => compact ? compact_airport_label(part) : part);
  const use_arrow = mapped.some((part, index) => part !== parts[index]) || !compact;
  return mapped.join(use_arrow ? ' → ' : ' -> ');
}

export function transport_itinerary_detail(entry = {}) {
  const travel = normalize_travel_details(entry);
  const bits = [];
  if (entry.start_time) bits.push(`Depart ${format_calendar_date_short(travel.departure_date)} ${display_time(entry.start_time)}`);
  travel.layovers.forEach((layover) => {
    const code = layover.airport_code || compact_airport_label(layover.airport_label);
    bits.push(`${code} arrive ${format_calendar_date_short(layover.arrival_date)} ${display_time(layover.arrival_time)} / depart ${format_calendar_date_short(layover.departure_date)} ${display_time(layover.departure_time)}`);
  });
  if (entry.end_time) bits.push(`Arrive ${format_calendar_date_short(travel.arrival_date)} ${display_time(entry.end_time)}`);
  return bits.join(' · ');
}

function transport_label(entry) {
  const mode = String(entry.mode || entry.kind || 'transport').toLowerCase();
  if (mode === 'flight') return 'Flight';
  if (mode === 'train') return 'Train';
  if (mode === 'bus') return 'Bus';
  if (mode === 'ferry') return 'Ferry';
  if (mode === 'car') return 'Drive';
  return 'Transport';
}

function entry_label(entry) {
  if (entry.kind === 'transport') {
    const route = transport_route_label(entry, true) || [entry.origin, entry.destination].filter(Boolean).join(' -> ');
    return [transport_label(entry), route || entry.title].filter(Boolean).join(' ');
  }
  if (entry.kind === 'lodging') return `Stay: ${entry.title}`;
  return entry.title;
}

function entry_snippet(entry) {
  if (entry.kind === 'transport') {
    const route = transport_route_label(entry, false) || [entry.origin, entry.destination].filter(Boolean).join(' -> ') || entry.title;
    const detail = transport_itinerary_detail(entry);
    return [transport_label(entry), route, detail].filter(Boolean).join(' · ');
  }
  if (entry.kind === 'lodging') return `Stay: ${entry.title}`;
  return with_time_prefix(calendar_item_time(entry), entry.title);
}

function journal_snippet(entry) {
  return with_time_prefix(journal_display_time(entry), entry.title || (entry.kind === 'note' ? 'Note' : 'Journal entry'));
}

function is_strict_date_only(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function is_multi_day_journal_event(entry = {}) {
  return entry.kind !== 'note'
    && (entry.entry_type || 'event') === 'event'
    && is_strict_date_only(entry.entry_date)
    && is_strict_date_only(entry.end_date)
    && entry.end_date > entry.entry_date;
}

function journal_calendar_anchor_time(entry = {}) {
  return normalize_calendar_time(entry.calendar_anchor_time)
    || (is_multi_day_journal_event(entry) ? MULTI_DAY_EVENT_PLACEMENT_TIME : null);
}

function journal_display_time(entry = {}) {
  if (journal_calendar_anchor_time(entry)) return null;
  return entry.time_abstraction_name || calendar_item_time(entry);
}

function journal_card_display_time(entry = {}) {
  if (journal_calendar_anchor_time(entry)) return null;
  if (entry.time_abstraction_name || calendar_time_abstraction_start_time(entry.start_time)) return null;
  return calendar_item_time(entry);
}

function is_date_only_todo(entry = {}) {
  return entry.entry_type === 'todo'
    && Boolean(entry.entry_date || entry.calendar_date)
    && !normalize_calendar_time(entry.start_time)
    && !datetime_time(entry.start_at)
    && !entry.time_abstraction_name
    && !calendar_time_abstraction_start_time(entry.start_time);
}

function journal_card_placement_time(entry = {}) {
  const calendar_anchor_time = journal_calendar_anchor_time(entry);
  if (calendar_anchor_time) return calendar_anchor_time;
  if (entry.time_abstraction_name || calendar_time_abstraction_start_time(entry.start_time)) {
    return calendar_time_abstraction_start_time(entry.time_abstraction_name || entry.start_time)
      || normalize_calendar_time(entry.start_time);
  }
  if (is_date_only_todo(entry)) return DATE_ONLY_TODO_PLACEMENT_TIME;
  return normalize_calendar_time(entry.start_time)
    || calendar_item_time(entry)
    || (entry.entry_date ? '06:00' : null);
}

function journal_sort_time(entry = {}) {
  return journal_card_placement_time(entry);
}

function work_shift_label(shift) {
  const employer = shift.employer_name || shift.employer?.name || 'Work';
  const job_title = shift.effective_job_title || shift.job_title || shift.job_title_override || shift.title;
  return [employer, job_title].filter(Boolean).join(' - ');
}

function work_shift_snippet(shift) {
  const start = normalize_calendar_time(shift.start_time);
  const end = normalize_calendar_time(shift.end_time);
  const time_range = display_range(start, end);
  return [time_range, work_shift_label(shift)].filter(Boolean).join(' ');
}

export function calendar_item_display_label(item = {}) {
  const raw = String(item.title || item.label || item.name || item.workout_name || 'Workout').trim() || 'Workout';
  if ((item.kind === 'workout' || item.type === 'workout' || item.workout_name || item.name) && /^Workout:\s*/i.test(raw)) {
    return raw.replace(/^Workout:\s*/i, '').trim() || 'Workout';
  }
  return raw;
}

function workout_label(workout) {
  return calendar_item_display_label({ ...workout, kind: 'workout' });
}

function workout_snippet(workout) {
  const start = normalize_calendar_time(workout.start_time);
  return with_time_prefix(start, workout_label(workout));
}

function snippet_text(snippet) {
  return snippet.text || with_time_prefix(snippet.display_time || snippet.start_time, snippet.label);
}

function clamp_number(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function timeline_item_height(item = {}, options = {}) {
  if (Number.isFinite(Number(item.height))) return Number(item.height);
  if (Number.isFinite(Number(item.end_minute)) && Number(item.end_minute) > Number(item.start_minute)) {
    return Number(options.range_height || DAY_TIMELINE_RANGE_HEIGHT);
  }
  return Number(options.item_height || DAY_TIMELINE_ITEM_HEIGHT);
}

function timeline_top_for_minute(minute, {
  track_height,
  start_minute = DAY_TIMELINE_PREVIEW_START_MINUTE,
  end_minute = DAY_TIMELINE_PREVIEW_END_MINUTE,
  reserved_height = 0,
} = {}) {
  const safe_track_height = Math.max(1, Number(track_height || 1));
  const safe_start = clamp_number(Number(start_minute), 0, 1439);
  const safe_end = clamp_number(Number(end_minute), safe_start + 1, 1440);
  const safe_minute = clamp_number(Number(minute), safe_start, safe_end);
  const usable_height = Math.max(0, safe_track_height - Math.max(0, Number(reserved_height || 0)));
  return Math.round(((safe_minute - safe_start) / (safe_end - safe_start)) * usable_height);
}

function compact_timeline_whitespace(items, visible_height, item_gap) {
  let remaining_overflow = items.reduce((max, item) => Math.max(max, item.bottom), 0) - visible_height;
  if (remaining_overflow <= 0) return items;

  for (let index = 1; index < items.length && remaining_overflow > 0; index += 1) {
    const previous = items[index - 1];
    const current = items[index];
    const extra_gap = Math.max(0, current.top - previous.bottom - item_gap);
    if (!extra_gap) continue;

    const reduction = Math.min(extra_gap, remaining_overflow);
    for (let move_index = index; move_index < items.length; move_index += 1) {
      items[move_index].top -= reduction;
      items[move_index].bottom -= reduction;
    }
    remaining_overflow -= reduction;
  }

  return items;
}

export function layoutDayTimelineItems(items = [], options = {}) {
  const visible_height = Math.max(1, Number(options.visible_height || DAY_TIMELINE_VISIBLE_HEIGHT));
  const item_gap = Math.max(0, Number(options.item_gap ?? DAY_TIMELINE_ITEM_GAP));
  const time_scale_height = Math.max(1, Number(options.time_scale_height || visible_height));
  const anchor_ratio = clamp_number(Number(options.anchor_ratio ?? DAY_TIMELINE_ANCHOR_RATIO), 0, 0.5);
  const current_minute = clamp_number(Number(options.current_minute ?? current_minute_of_day()), 0, 1439);
  const preview_start_minute = Number.isFinite(Number(options.preview_start_minute))
    ? clamp_number(Number(options.preview_start_minute), 0, 1438)
    : DAY_TIMELINE_PREVIEW_START_MINUTE;
  const preview_end_minute = Number.isFinite(Number(options.preview_end_minute))
    ? clamp_number(Number(options.preview_end_minute), preview_start_minute + 1, 1440)
    : DAY_TIMELINE_PREVIEW_END_MINUTE;
  const anchor_reserved_height = Math.max(
    Number(options.item_height || DAY_TIMELINE_ITEM_HEIGHT),
    Number(options.range_height || DAY_TIMELINE_RANGE_HEIGHT),
  );

  const normalized = (items || []).map((item, index) => ({
    ...item,
    order: Number.isFinite(Number(item.order)) ? Number(item.order) : index,
    start_minute: Number.isFinite(Number(item.start_minute)) ? clamp_number(Number(item.start_minute), 0, 1439) : minute_of_day(item.start_time || item.sort_time || item.display_time),
    end_minute: Number.isFinite(Number(item.end_minute)) ? clamp_number(Number(item.end_minute), 0, 1439) : minute_of_day(item.end_time),
  }));
  const timed = normalized
    .filter((item) => Number.isFinite(item.start_minute))
    .sort((left, right) => (
      left.start_minute - right.start_minute
      || (left.end_minute ?? left.start_minute) - (right.end_minute ?? right.start_minute)
      || left.order - right.order
      || String(left.title || left.label || '').localeCompare(String(right.title || right.label || ''))
    ));
  const untimed = normalized
    .filter((item) => !Number.isFinite(item.start_minute))
    .sort((left, right) => left.order - right.order || String(left.title || left.label || '').localeCompare(String(right.title || right.label || '')));

  let cursor = 0;
  const laid_out_items = timed.map((item) => {
    const height = timeline_item_height(item, options);
    const natural_top = timeline_top_for_minute(item.start_minute, {
      track_height: time_scale_height,
      start_minute: preview_start_minute,
      end_minute: preview_end_minute,
      reserved_height: anchor_reserved_height,
    });
    const top = Math.max(natural_top, cursor);
    cursor = top + height + item_gap;
    return {
      ...item,
      top,
      height,
      bottom: top + height,
    };
  });
  compact_timeline_whitespace(laid_out_items, visible_height, item_gap);

  const content_bottom = laid_out_items.reduce((max, item) => Math.max(max, item.bottom), 0);
  const virtual_height = Math.max(visible_height, time_scale_height, content_bottom);
  const content_fits = laid_out_items.every((item) => item.bottom <= visible_height) && virtual_height <= visible_height;
  const max_offset = Math.max(0, virtual_height - visible_height);
  const current_y = timeline_top_for_minute(current_minute, {
    track_height: content_fits ? time_scale_height : virtual_height,
    start_minute: preview_start_minute,
    end_minute: preview_end_minute,
  });
  const viewport_offset = content_fits
    ? 0
    : Math.round(clamp_number(current_y - (visible_height * anchor_ratio), 0, max_offset));
  const viewport_bottom = viewport_offset + visible_height;
  const overflow_above = laid_out_items.some((item) => item.top < viewport_offset);
  const overflow_below = laid_out_items.some((item) => item.bottom > viewport_bottom);
  const current_marker_y = Math.round(current_y - viewport_offset);

  return {
    items: laid_out_items,
    untimed_items: untimed,
    visible_height,
    virtual_height,
    viewport_offset,
    viewport_bottom,
    overflow_above,
    overflow_below,
    overflow: overflow_above || overflow_below,
    current_marker_y: current_marker_y >= 0 && current_marker_y <= visible_height ? current_marker_y : null,
  };
}

export function is_fitness_tagged_activity(activity = {}) {
  return (activity.tags || []).some((tag) => String(tag?.name || tag).trim().toLowerCase() === 'fitness');
}

function calendar_activity_type(item = {}, fallback_type = 'journal') {
  return fallback_type === 'journal' && is_fitness_tagged_activity(item) ? 'workout' : fallback_type;
}

function snippet_class(type, { completed = false, is_timed_range = false } = {}) {
  return [
    'calendar-line',
    `calendar-line--${type}`,
    completed ? 'calendar-line--completed' : '',
    is_timed_range ? 'calendar-line--timed-range' : '',
  ].filter(Boolean).join(' ');
}

function calendar_card_snippet({
  type,
  item,
  label,
  completed = false,
  order = 0,
  display_time = null,
  sort_time = null,
  drag_type = null,
  drag_id = null,
  drag_source_date = null,
}) {
  const { start_time, end_time } = calendar_item_time_range(item);
  const is_timed_range = !!(start_time && end_time);
  const resolved_display_time = display_time || start_time;
  const resolved_sort_time = sort_time || start_time;
  const placement_time = calendar_time_abstraction_start_time(resolved_display_time) || resolved_sort_time;
  const start_minute = minute_of_day(placement_time);
  const end_minute = minute_of_day(end_time);
  return {
    type,
    start_time,
    end_time,
    display_time: resolved_display_time,
    sort_time: resolved_sort_time,
    start_minute,
    end_minute,
    label,
    text: is_timed_range ? label : with_time_prefix(resolved_display_time, label),
    className: snippet_class(type, { completed, is_timed_range }),
    completed,
    order,
    drag_type,
    drag_id,
    drag_source_date,
  };
}

export function day_has_work_shifts(day = {}) {
  return !!day?.work_shifts?.length;
}

export function calendar_card_snippets(day = {}) {
  const entries = (day.entries || []).map((entry, index) => calendar_card_snippet({
    type: entry.kind || 'entry',
    item: entry,
    label: entry_label(entry),
    order: index,
  }));
  const work_shifts = (day.work_shifts || []).map((shift, index) => calendar_card_snippet({
    type: 'work',
    item: { ...shift, kind: 'work' },
    label: work_shift_label(shift),
    order: entries.length + index,
  }));
  const workouts = (day.workouts || []).map((workout, index) => calendar_card_snippet({
    type: 'workout',
    item: { ...workout, kind: 'workout' },
    label: workout_label(workout),
    completed: !!workout.completed_at,
    order: entries.length + work_shifts.length + index,
    drag_type: 'workout',
    drag_id: workout.id,
    drag_source_date: workout.scheduled_date || day.date,
  }));
  const meals = (day.meals || []).map((meal, index) => calendar_card_snippet({
    type: 'meal',
    item: meal,
    label: meal_label(meal),
    order: entries.length + work_shifts.length + workouts.length + index,
    drag_type: meal.kind,
    drag_id: meal.id,
    drag_source_date: day.date,
  }));
  const journal_items = [...(day.journal_entries || []), ...(day.journal_notes || [])].map((entry, index) => {
    const display_time = journal_card_display_time(entry);
    const placement_time = journal_card_placement_time(entry);
    const is_note = entry.kind === 'note';
    const is_calendar_anchored = Boolean(journal_calendar_anchor_time(entry));
    const hide_semantic_time = display_time === null && (
      entry.time_abstraction_name
      || calendar_time_abstraction_start_time(entry.start_time)
      || is_calendar_anchored
    );
    const can_drag = !is_note && !is_calendar_anchored;
    return calendar_card_snippet({
      type: is_note ? 'note' : calendar_activity_type(entry, 'journal'),
      item: hide_semantic_time
        ? { ...entry, start_time: null, end_time: null, start_at: null, end_at: null }
        : entry,
      label: entry.title || (is_note ? 'Note' : 'Journal entry'),
      completed: entry.entry_type === 'todo' && entry.status === 'done',
      order: entries.length + work_shifts.length + workouts.length + meals.length + index,
      display_time,
      sort_time: placement_time,
      drag_type: can_drag ? 'journal' : null,
      drag_id: can_drag ? entry.id : null,
      drag_source_date: can_drag ? (entry.calendar_date || entry.entry_date || day.date) : null,
    });
  });
  const type_order = { activity: 0, work: 1, workout: 2, meal: 3, journal: 4, note: 5, transport: 6, lodging: 7 };
  return [...entries, ...work_shifts, ...workouts, ...meals, ...journal_items].sort((left, right) => {
    const left_time = left.sort_time || left.start_time;
    const right_time = right.sort_time || right.start_time;
    if (left_time && right_time) {
      if (left_time !== right_time) return left_time.localeCompare(right_time);
    } else if (left_time) return -1;
    else if (right_time) return 1;
    if (left.type !== right.type) return (type_order[left.type] ?? 99) - (type_order[right.type] ?? 99);
    return left.order - right.order || snippet_text(left).localeCompare(snippet_text(right));
  });
}

function create_calendar_line(snippet) {
  const line = document.createElement('span');
  line.className = snippet.className;
  if (snippet.type === 'meal') line.title = `Edit ${snippet.text}`;
  if (snippet.drag_type && snippet.drag_id != null && snippet.drag_source_date) {
    line.classList.add('calendar-line--draggable');
    line.dataset.calendarDragType = snippet.drag_type;
    line.dataset.calendarDragId = String(snippet.drag_id);
    line.dataset.calendarDragSourceDate = snippet.drag_source_date;
  }
  if (snippet.start_time && snippet.end_time) {
    const times = document.createElement('span');
    times.className = 'calendar-line__times';
    [snippet.start_time, snippet.end_time].forEach((time) => {
      const value = document.createElement('span');
      value.className = 'calendar-line__time';
      value.textContent = display_time(time);
      times.appendChild(value);
    });
    const label = document.createElement('span');
    label.className = 'calendar-line__label';
    label.textContent = snippet.label;
    line.append(times, label);
    return line;
  }
  line.textContent = snippet_text(snippet);
  return line;
}

function create_calendar_timeline_line(snippet) {
  const line = create_calendar_line(snippet);
  line.classList.add('calendar-line--timeline');
  return line;
}

function month_title(month) {
  return `${MONTH_NAMES[month.getMonth()]} ${month.getFullYear()}`;
}


export function start_of_week(date) {
  const anchor = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return add_days(anchor, -anchor.getDay());
}

export function end_of_week(date) {
  return add_days(start_of_week(date), 6);
}

export function start_of_month(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function end_of_month(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

export function start_of_year(date) {
  return new Date(date.getFullYear(), 0, 1);
}

export function end_of_year(date) {
  return new Date(date.getFullYear(), 11, 31);
}

export function calendar_snap_zoom_value(value, snap_distance = CALENDAR_SNAP_DISTANCE) {
  const numeric = clamp_number(Math.round(Number(value || 0)), 0, 100);
  const nearest = Object.values(CALENDAR_ZOOM_STOPS).find((stop) => Math.abs(stop - numeric) <= snap_distance);
  return nearest ?? numeric;
}

export function calendar_view_for_zoom(value) {
  const numeric = calendar_snap_zoom_value(value, 0);
  if (numeric === CALENDAR_ZOOM_STOPS.week) return 'week';
  if (numeric === CALENDAR_ZOOM_STOPS.month) return 'month';
  if (numeric === CALENDAR_ZOOM_STOPS.three_month) return 'three_month';
  if (numeric === CALENDAR_ZOOM_STOPS.year) return 'year';
  return 'range';
}

export function calendar_days_for_zoom(value) {
  const zoom = clamp_number(Number(value || 0), 0, 100);
  if (zoom <= CALENDAR_ZOOM_STOPS.month) {
    const pct = zoom / CALENDAR_ZOOM_STOPS.month;
    return Math.round(7 + ((31 - 7) * pct));
  }
  if (zoom <= CALENDAR_ZOOM_STOPS.three_month) {
    const pct = (zoom - CALENDAR_ZOOM_STOPS.month) / (CALENDAR_ZOOM_STOPS.three_month - CALENDAR_ZOOM_STOPS.month);
    return Math.round(31 + ((92 - 31) * pct));
  }
  const pct = (zoom - CALENDAR_ZOOM_STOPS.three_month) / (CALENDAR_ZOOM_STOPS.year - CALENDAR_ZOOM_STOPS.three_month);
  return Math.round(92 + ((365 - 92) * pct));
}

export function calendar_density_for_range(range = {}) {
  const days = Number(range.days || 0) || Math.max(1, Math.round((parse_date_string(range.end) - parse_date_string(range.start)) / 86400000) + 1);
  if (days <= 14) return 'roomy';
  if (days <= 45) return 'standard';
  if (days <= 140) return 'compact';
  return 'symbolic';
}

export function calendar_range_for_zoom(anchor_date = new Date(), zoom_value = CALENDAR_ZOOM_STOPS.month) {
  const zoom = calendar_snap_zoom_value(zoom_value, 0);
  const sticky_view = calendar_view_for_zoom(zoom);
  if (sticky_view !== 'range') {
    return { ...calendar_range_for_view(sticky_view, anchor_date), zoom_value: zoom, view: sticky_view, days: calendar_days_for_zoom(zoom), density: calendar_density_for_range({ days: calendar_days_for_zoom(zoom) }) };
  }
  const anchor = new Date(anchor_date.getFullYear(), anchor_date.getMonth(), anchor_date.getDate());
  const days = calendar_days_for_zoom(zoom);
  const before = Math.floor((days - 1) / 2);
  const start = add_days(anchor, -before);
  const end = add_days(start, days - 1);
  const first_month = start_of_month(start);
  const last_month = start_of_month(end);
  return { start: date_string(start), end: date_string(end), first_month, last_month, zoom_value: zoom, view: 'range', days, density: calendar_density_for_range({ days }) };
}


export function calendar_range_step(range = {}, zoom_value = range.zoom_value ?? CALENDAR_ZOOM_STOPS.month) {
  const view = calendar_view_for_zoom(zoom_value);
  if (view === 'week') return { unit: 'day', amount: 7 };
  if (view === 'month') return { unit: 'month', amount: 1 };
  if (view === 'three_month') return { unit: 'month', amount: 3 };
  if (view === 'year') return { unit: 'year', amount: 1 };
  const days = Number(range.days || calendar_days_for_zoom(zoom_value));
  return { unit: 'day', amount: Math.max(7, Math.round(days / 7) * 7) };
}

export function calendar_adjacent_anchor_date(anchor_date, direction, zoom_value = CALENDAR_ZOOM_STOPS.month) {
  const range = calendar_range_for_zoom(anchor_date, zoom_value);
  const step = calendar_range_step(range, zoom_value);
  if (step.unit === 'month') return add_months(anchor_date, direction * step.amount);
  if (step.unit === 'year') return new Date(anchor_date.getFullYear() + direction * step.amount, 0, 1);
  return add_days(anchor_date, direction * step.amount);
}

export function get_adjacent_calendar_range(range = {}, direction = 1, zoom_value = range.zoom_value ?? CALENDAR_ZOOM_STOPS.month) {
  const view = calendar_view_for_zoom(zoom_value);
  const first_month = range.first_month || start_of_month(parse_date_string(range.start));
  if (view === 'week') {
    return calendar_range_for_zoom(add_days(parse_date_string(range.start), direction * 7), zoom_value);
  }
  if (view === 'month') {
    return calendar_range_for_zoom(add_months(first_month, direction), zoom_value);
  }
  if (view === 'three_month') {
    return calendar_range_for_zoom(add_months(first_month, direction * 3), zoom_value);
  }
  if (view === 'year') {
    return calendar_range_for_zoom(new Date(first_month.getFullYear() + direction, 0, 1), zoom_value);
  }

  const days = Number(range.days || calendar_days_for_zoom(zoom_value));
  const start = direction < 0
    ? add_days(parse_date_string(range.start), -days)
    : add_days(parse_date_string(range.end), 1);
  const end = add_days(start, days - 1);
  return {
    start: date_string(start),
    end: date_string(end),
    first_month: start_of_month(start),
    last_month: start_of_month(end),
    zoom_value,
    view: 'range',
    days,
    density: calendar_density_for_range({ days }),
  };
}

export function calendar_section_key(range = {}, zoom_value = range.zoom_value ?? CALENDAR_ZOOM_STOPS.month) {
  return `${calendar_view_for_zoom(zoom_value)}:${zoom_value}:${range.start}:${range.end}`;
}

export function format_calendar_range_title(range = {}) {
  if (range.view === 'month') return month_title(range.first_month);
  if (range.view === 'year') return String(range.first_month.getFullYear());
  if (range.view === 'three_month') return `${MONTH_NAMES[range.first_month.getMonth()]} – ${MONTH_NAMES[range.last_month.getMonth()]} ${range.last_month.getFullYear()}`;
  const start = parse_date_string(range.start);
  const end = parse_date_string(range.end);
  const fmt = (date, opts = {}) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...opts });
  return `${fmt(start)} – ${fmt(end, { year: 'numeric' })}`;
}

export function calendar_zoom_label(value, range = calendar_range_for_zoom(new Date(), value)) {
  const view = calendar_view_for_zoom(value);
  if (view === 'week') return 'Week';
  if (view === 'month') return 'Month';
  if (view === 'three_month') return '3 months';
  if (view === 'year') return 'Year';
  const days = Number(range.days || calendar_days_for_zoom(value));
  if (days < 55) return `${Math.max(2, Math.round(days / 7))} weeks`;
  return `${Math.max(2, Math.round(days / 30))} months`;
}

export function calendar_range_for_view(view, anchor_date = new Date()) {
  const anchor = new Date(anchor_date.getFullYear(), anchor_date.getMonth(), anchor_date.getDate());
  if (view === 'week') {
    const start = add_days(anchor, -anchor.getDay());
    return { start: date_string(start), end: date_string(add_days(start, 6)), first_month: new Date(start.getFullYear(), start.getMonth(), 1), last_month: new Date(add_days(start, 6).getFullYear(), add_days(start, 6).getMonth(), 1) };
  }
  if (view === 'three_month') {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const last = add_months(first, 2);
    return { ...calendar_range_for_months(first, last), first_month: first, last_month: last };
  }
  if (view === 'year') {
    const first = new Date(anchor.getFullYear(), 0, 1);
    const last = new Date(anchor.getFullYear(), 11, 1);
    return { ...calendar_range_for_months(first, last), first_month: first, last_month: last };
  }
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  return { ...calendar_range_for_months(first, first), first_month: first, last_month: first };
}

export function calendar_range_title(view, anchor_date = new Date()) {
  return format_calendar_range_title({ ...calendar_range_for_view(view, anchor_date), view });
}


function compact_calendar_label(label, max = 18) {
  const clean = String(label || '').replace(/^Workout:\s*/i, '').replace(/\b(Organization|Company|Corporation|Incorporated|Limited)\b/gi, '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, Math.max(1, max - 1)).trim()}…` : clean;
}

function set_status(message) {
  const status = document.getElementById('calendar-status');
  if (status) status.textContent = message || '';
}

export function set_calendar_section_loading(is_loading, text = 'Loading calendar...', { hide_content = true } = {}) {
  const container = document.getElementById('calendar-container');
  if (is_loading) show_section_loading('calendar-view', { text });
  else hide_section_loading('calendar-view');
  if (container && (hide_content || !is_loading)) container.hidden = !!is_loading && hide_content;
}

export function create_calendar_store() {
  const today = new Date();
  const current = new Date(today.getFullYear(), today.getMonth(), 1);
  return {
    first_month: add_months(current, -1),
    last_month: add_months(current, 1),
    day_data_by_date: new Map(),
    finance_balances_by_date: new Map(),
    loaded_months: new Set(),
    loaded_sections: [],
    loaded_section_keys: new Set(),
    extension_request: null,
    extension_failure_key: null,
    extension_failure_message: null,
    structure_generation: 0,
    data_refresh_generation: 0,
    active_section_key: null,
    active_month_key: null,
    scroll_check_frame: null,
    is_loading: false,
    saved_scroll_top: null,
    saved_scroll_anchor: null,
    initial_positioning_done: false,
    controller_started: false,
    last_scroll_top: 0,
    initialized: false,
    selected_day: null,
    selected_day_request: null,
    view: 'month',
    calendar_zoom_value: CALENDAR_ZOOM_STOPS.month,
    anchor_date: current,
    settings: normalize_user_settings(),
    on_cache_update: null,
    on_nutrition: null,
    on_nutrition_move: null,
  };
}

export function set_calendar_settings(store, settings) {
  if (!store) return;
  store.settings = normalize_user_settings(settings);
  calendar_settings = store.settings;
}

function create_day_cell(day, month) {
  const cell_date = new Date(month.getFullYear(), month.getMonth(), day);
  const iso = date_string(cell_date);
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.className = 'calendar-day';
  cell.dataset.date = iso;
  cell.dataset.weekdayShort = weekday_short_label(cell_date);
  cell.setAttribute('aria-label', `Open calendar details for ${iso}`);
  const relation = calendar_day_relation(iso);
  if (relation === 'today') cell.classList.add('calendar-day--today');
  if (relation === 'past') cell.classList.add('calendar-day--past');
  cell.innerHTML = `<div class="calendar-day__top"><span class="calendar-day__number">${day}</span></div><div class="calendar-day__body" aria-hidden="true"></div>`;
  return cell;
}

function has_day_content(day) {
  return !!(
    calendar_cell_location(day)
    || day?.lodging
    || day?.notes
    || day?.entries?.length
    || day?.work_shifts?.length
    || day?.workouts?.length
    || day?.meals?.length
    || day?.journal_entries?.length
    || day?.journal_notes?.length
    || calendar_daily_finance_badges(day).length
  );
}

function render_month(month) {
  const block = document.createElement('section');
  block.className = 'calendar-month';
  block.dataset.month = month_key(month);

  const title = document.createElement('h4');
  title.className = 'calendar-month__title';
  title.textContent = month_title(month);
  block.appendChild(title);

  const grid = document.createElement('div');
  grid.className = 'calendar-grid';

  const first_weekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  for (let index = 0; index < first_weekday; index += 1) {
    const empty = document.createElement('div');
    empty.className = 'calendar-day calendar-day--empty';
    grid.appendChild(empty);
  }

  const last_day = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let day = 1; day <= last_day; day += 1) grid.appendChild(create_day_cell(day, month));

  block.appendChild(grid);
  return block;
}

function create_day_cell_for_date(date, class_name = '') {
  const cell = create_day_cell(date.getDate(), new Date(date.getFullYear(), date.getMonth(), 1));
  if (class_name) cell.classList.add(...class_name.split(/\s+/).filter(Boolean));
  return cell;
}

function render_week_view(anchor_date) {
  const range = calendar_range_for_view('week', anchor_date);
  const start = parse_date_string(range.start);
  const block = document.createElement('section');
  block.className = 'calendar-week-view';
  for (let index = 0; index < 7; index += 1) {
    const date = add_days(start, index);
    const cell = create_day_cell_for_date(date, 'calendar-day--week');
    cell.querySelector('.calendar-day__number').textContent = `${weekday_short_label(date)} ${date.getDate()}`;
    block.appendChild(cell);
  }
  return block;
}

function render_three_month_view(anchor_date) {
  const range = calendar_range_for_view('three_month', anchor_date);
  const block = document.createElement('section');
  block.className = 'calendar-three-month-view';
  let cursor = new Date(range.first_month);
  while (cursor <= range.last_month) {
    const month = render_month(cursor);
    month.classList.add('calendar-month--compact');
    block.appendChild(month);
    cursor = add_months(cursor, 1);
  }
  return block;
}

function render_year_view(anchor_date) {
  const block = document.createElement('section');
  block.className = 'calendar-year-view';
  for (let month_index = 0; month_index < 12; month_index += 1) {
    const month = new Date(anchor_date.getFullYear(), month_index, 1);
    const month_block = render_month(month);
    month_block.classList.add('calendar-month--year');
    block.appendChild(month_block);
  }
  return block;
}

function render_range_months(range, density) {
  const block = document.createElement('section');
  block.className = `calendar-range-view calendar-range-view--${density}`;
  let cursor = new Date(range.first_month);
  while (cursor <= range.last_month) {
    const month = render_month(cursor);
    if (density === 'compact') month.classList.add('calendar-month--compact');
    if (density === 'symbolic') month.classList.add('calendar-month--year');
    block.appendChild(month);
    cursor = add_months(cursor, 1);
  }
  return block;
}

function render_calendar_section(range, density) {
  const section = document.createElement('section');
  section.className = `calendar-range-section calendar-range-section--${density}`;
  section.dataset.calendarSection = calendar_section_key(range, range.zoom_value);
  section.dataset.rangeStart = range.start;
  section.dataset.rangeEnd = range.end;

  if (range.view === 'week') section.appendChild(render_week_view(parse_date_string(range.start)));
  else if (range.view === 'month') section.appendChild(render_range_months(range, density));
  else if (range.view === 'three_month') section.appendChild(render_range_months(range, density));
  else if (range.view === 'year') section.appendChild(render_range_months(range, density));
  else section.appendChild(render_range_months(range, density));
  return section;
}

function set_calendar_density_classes(container, density) {
  container.classList.toggle('calendar-container--week', density === 'roomy');
  container.classList.toggle('calendar-container--three-month', density === 'compact');
  container.classList.toggle('calendar-container--year', density === 'symbolic');
  container.dataset.calendarDensity = density;
}

function render_calendar_view(container, store, range = calendar_range_for_zoom(store.anchor_date, store.calendar_zoom_value)) {
  container.innerHTML = '';
  store.loaded_sections = [range];
  store.loaded_section_keys = new Set([calendar_section_key(range, store.calendar_zoom_value)]);
  store.active_section_key = calendar_section_key(range, store.calendar_zoom_value);
  store.active_month_key = null;
  const density = range.density;
  store.view = range.view === 'range' ? (density === 'roomy' ? 'week' : density === 'compact' ? 'three_month' : density === 'symbolic' ? 'year' : 'month') : range.view;
  set_calendar_density_classes(container, density);
  container.appendChild(render_calendar_section(range, density));
  apply_day_data(container, store);
}


export function calendar_day_indicator_categories(day = {}, balance = null) {
  const categories = [];
  if (day_has_work_shifts(day)) categories.push('work');
  if (day?.entries?.length || day?.journal_entries?.some((entry) => entry.entry_type !== 'todo')) categories.push('activity');
  if (day?.workouts?.length) categories.push('workout');
  if (day?.meals?.length) categories.push('meal');
  if (day?.journal_entries?.some((entry) => entry.entry_type === 'todo')) categories.push('todo');
  if (has_finance_activity(day)) categories.push('finance');
  if (day?.notes || day?.journal_notes?.length) categories.push('note');
  return [...new Set(categories)];
}

export function calendar_buffer_plan({
  geometry = null,
  active_section_index = 0,
  loaded_ranges = [],
  loaded_keys = new Set(),
  loading_keys = new Set(),
  active_range = null,
  zoom_value = CALENDAR_ZOOM_STOPS.month,
  extension_request = null,
} = {}) {
  if (extension_request) return null;
  const ranges = loaded_ranges.length ? loaded_ranges : (active_range ? [active_range] : []);
  if (!ranges.length) return null;
  const active_index = Math.max(0, Math.min(Number(active_section_index || 0), ranges.length - 1));
  const current_range = active_range || ranges[active_index];
  const has_geometry = geometry
    && Number.isFinite(Number(geometry.scroll_top))
    && Number.isFinite(Number(geometry.client_height))
    && Number.isFinite(Number(geometry.scroll_height));
  const is_short = has_geometry && Number(geometry.scroll_height) <= Number(geometry.client_height);
  const near_top = has_geometry && should_extend_scroll_top(geometry);
  const near_bottom = has_geometry && should_extend_scroll_bottom(geometry);
  let direction = 0;
  let base = null;

  if (is_short) {
    direction = 1;
    base = ranges[ranges.length - 1];
  } else if (near_top) {
    direction = -1;
    base = ranges[0];
  } else if (near_bottom) {
    direction = 1;
    base = ranges[ranges.length - 1];
  } else if (active_index === ranges.length - 1) {
    direction = 1;
    base = current_range;
  } else {
    return null;
  }

  const range = get_adjacent_calendar_range(base, direction, zoom_value);
  const key = calendar_section_key(range, zoom_value);
  if (loaded_keys.has(key) || loading_keys.has(key) || extension_request?.key === key) return null;
  return { direction, range, key };
}

export function render_calendar_day_cell(cell, store) {
  if (!cell || !store) return;
  const data = store.day_data_by_date.get(cell.dataset.date);
  const balance = finance_balance_for_day(store, cell.dataset.date);
  const top = cell.querySelector('.calendar-day__top');
  const body = cell.querySelector('.calendar-day__body');
  if (!top || !body) return;
  cell.removeAttribute('title');
  cell.setAttribute('aria-label', `Open calendar details for ${cell.dataset.date}`);
  top.querySelector('.calendar-day__location')?.remove();
  top.querySelectorAll('.day-card-finance-balance').forEach((node) => node.remove());
  cell.querySelector('.calendar-day__finance')?.remove();
  body.innerHTML = '';
  const cell_location = calendar_card_location(data, store.settings);
  const colors = calendar_day_colors(data || {}, store.settings);
  cell.style.setProperty('--calendar-day-bg', colors.background);
  cell.style.setProperty('--calendar-day-border', colors.border);
  cell.style.setProperty('--calendar-day-accent', colors.accent);
  cell.style.setProperty('--calendar-day-foreground', colors.foreground);
  cell.classList.toggle('calendar-day--has-location', !!cell_location);
  cell.classList.toggle('calendar-day--inherited-location', location_source_for_day(data) === 'inherited');
  cell.classList.toggle('calendar-day--has-data', !!data);
  cell.classList.toggle('calendar-day--has-work', day_has_work_shifts(data));
  cell.classList.toggle('calendar-day--has-workout', !!data?.workouts?.length);
  cell.classList.remove('calendar-day--has-finance');

  if (cell_location) {
    const location = document.createElement('span');
    location.className = 'calendar-day__location';
    location.textContent = cell_location;
    top.appendChild(location);
  }

  if (balance) {
    if (Number(balance.savings_balance_cents || 0) !== 0 || balance.savings_balance) {
      const savings_node = document.createElement('span');
      savings_node.className = 'day-card-finance-balance day-card-finance-balance--savings';
      savings_node.textContent = format_savings_balance_cents(balance.savings_balance_cents ?? balance.savings_balance);
      savings_node.title = balance.savings_balance || format_currency_cents(balance.savings_balance_cents);
      top.appendChild(savings_node);
    }
    const balance_node = document.createElement('span');
    balance_node.className = 'day-card-finance-balance';
    balance_node.textContent = balance.checking_balance || balance.balance;
    top.appendChild(balance_node);
  }

  if (!data) return;

  if (cell.closest('.calendar-container--year') || cell.closest('.calendar-range-section--symbolic')) {
    body.innerHTML = '';
    const categories = calendar_day_indicator_categories(data, balance);
    if (categories.length) {
      const dots = document.createElement('span');
      dots.className = 'calendar-year-dots';
      dots.setAttribute('aria-hidden', 'true');
      categories.slice(0, 5).forEach((category) => {
        const dot = document.createElement('span');
        dot.className = `calendar-year-dot calendar-year-dot--${category}`;
        dots.appendChild(dot);
      });
      body.appendChild(dots);
      const label = `${cell.dataset.date}: ${categories.join(', ')}`;
      cell.title = label;
      cell.setAttribute('aria-label', `Open calendar details for ${label}`);
    }
    return;
  }

  const finance_badges = calendar_daily_finance_badges(data);
  if (finance_badges.length) {
    const finance = document.createElement('div');
    finance.className = 'calendar-day__finance';
    finance_badges.forEach((badge) => {
      const amount = document.createElement('span');
      amount.className = badge.className;
      amount.dataset.financeSide = badge.side;
      amount.textContent = badge.label;
      finance.appendChild(amount);
    });
    cell.classList.add('calendar-day--has-finance');
    cell.appendChild(finance);
  }

  const is_week_view = !!(cell.closest('.calendar-container--week') || cell.closest('.calendar-range-section--roomy'));
  const is_compact_view = !!(cell.closest('.calendar-container--three-month') || cell.closest('.calendar-range-section--compact'));
  const max_items = is_week_view ? 40 : (is_compact_view ? 4 : MAX_DAY_CARD_PREVIEW_ITEMS);
  const snippets = calendar_card_snippets(data).map((snippet) => is_compact_view ? { ...snippet, label: compact_calendar_label(snippet.label, 14), text: compact_calendar_label(snippet_text(snippet), 18) } : snippet);
  const preview_snippets = snippets.slice(0, max_items);
  const hidden_count = Math.max(0, snippets.length - preview_snippets.length);
  const untimed_snippets = preview_snippets.filter((snippet) => !Number.isFinite(snippet.start_minute));
  const timed_snippets = preview_snippets.filter((snippet) => Number.isFinite(snippet.start_minute));

  if (untimed_snippets.length) {
    const untimed = document.createElement('div');
    untimed.className = 'calendar-day__untimed';
    untimed_snippets.slice(0, is_week_view ? 6 : MAX_DAY_CARD_UNTIMED_ITEMS).forEach((snippet) => {
      untimed.appendChild(create_calendar_line(snippet));
    });
    if (untimed_snippets.length > (is_week_view ? 6 : MAX_DAY_CARD_UNTIMED_ITEMS)) {
      const more_untimed = document.createElement('span');
      more_untimed.className = 'calendar-line calendar-line--more';
      more_untimed.textContent = `+${untimed_snippets.length - (is_week_view ? 6 : MAX_DAY_CARD_UNTIMED_ITEMS)} untimed`;
      untimed.appendChild(more_untimed);
    }
    body.appendChild(untimed);
  }

  if (timed_snippets.length) {
    const layout = layoutDayTimelineItems(timed_snippets, {
      visible_height: DAY_TIMELINE_VISIBLE_HEIGHT,
      current_minute: current_minute_of_day(),
    });
    const timeline = document.createElement('div');
    timeline.className = 'calendar-day__timeline';
    timeline.classList.toggle('calendar-day__timeline--overflow-above', layout.overflow_above);
    timeline.classList.toggle('calendar-day__timeline--overflow-below', layout.overflow_below);
    timeline.style.setProperty('--calendar-day-timeline-height', `${layout.visible_height}px`);
    timeline.setAttribute('aria-label', 'Timed calendar preview');

    const track = document.createElement('div');
    track.className = 'calendar-day__timeline-track';
    track.style.height = `${layout.virtual_height}px`;
    track.style.transform = `translateY(-${layout.viewport_offset}px)`;
    layout.items.forEach((snippet) => {
      const line = create_calendar_timeline_line(snippet);
      line.style.top = `${snippet.top}px`;
      line.style.minHeight = `${snippet.height}px`;
      track.appendChild(line);
    });
    timeline.appendChild(track);

    body.appendChild(timeline);
  }

  if (hidden_count > 0) {
    const more = document.createElement('span');
    more.className = 'calendar-line calendar-line--more';
    more.textContent = `+${hidden_count} more`;
    body.appendChild(more);
  }
}

function apply_day_data(container, store, dates = null) {
  const requested_dates = dates ? new Set(dates) : null;
  container.querySelectorAll('.calendar-day[data-date]').forEach((cell) => {
    if (!requested_dates || requested_dates.has(cell.dataset.date)) render_calendar_day_cell(cell, store);
  });
}

function calendar_month_keys(first_month, last_month) {
  const keys = [];
  let cursor = new Date(first_month.getFullYear(), first_month.getMonth(), 1);
  const end = new Date(last_month.getFullYear(), last_month.getMonth(), 1);
  while (cursor <= end) {
    keys.push(month_key(cursor));
    cursor = add_months(cursor, 1);
  }
  return keys;
}

export async function fetch_calendar_data_result(start, end, {
  covered_month_keys = [],
  calendar_client = calendar_api,
  finance_client = finance_api,
} = {}) {
  const optional_failures = [];
  const [payload, balances] = await Promise.all([
    calendar_client.list_range(start, end),
    finance_client.balances(start, end).catch((error) => {
      optional_failures.push({ source: 'finance_balances', message: error?.message || String(error) });
      debug_calendar_finances('balance fetch failed', { range: { start, end }, message: error?.message || String(error) });
      return null;
    }),
  ]);
  const finance_succeeded = Array.isArray(balances?.balances);
  debug_calendar_finances('balance fetch complete', {
    range: { start, end },
    returned_balance_count: balances?.balances?.length || 0,
    balance_fetch_succeeded: finance_succeeded,
    loaded_months: covered_month_keys,
  });
  return {
    start,
    end,
    days: payload?.days || [],
    balances: finance_succeeded ? balances.balances : [],
    covered_month_keys: [...covered_month_keys],
    finance_succeeded,
    optional_failures,
  };
}

async function fetch_month_range_result(store, first_month, last_month, {
  force = false,
  calendar_client = calendar_api,
  finance_client = finance_api,
} = {}) {
  const requested_month_keys = calendar_month_keys(first_month, last_month);
  const covered_month_keys = force
    ? requested_month_keys
    : requested_month_keys.filter((key) => !store.loaded_months.has(key));
  if (!covered_month_keys.length) {
    const range = calendar_range_for_months(first_month, last_month);
    return {
      start: range.start,
      end: range.end,
      days: [],
      balances: [],
      covered_month_keys: [],
      finance_succeeded: true,
      optional_failures: [],
      skipped: true,
    };
  }
  const first_key = covered_month_keys[0].split('-').map(Number);
  const last_key = covered_month_keys[covered_month_keys.length - 1].split('-').map(Number);
  const range = calendar_range_for_months(
    new Date(first_key[0], first_key[1] - 1, 1),
    new Date(last_key[0], last_key[1] - 1, 1),
  );
  return fetch_calendar_data_result(range.start, range.end, {
    covered_month_keys,
    calendar_client,
    finance_client,
  });
}

export function commit_calendar_fetch_result(store, result, { replace = false, notify = true } = {}) {
  if (!store || !result || result.skipped) return false;
  if (replace) {
    for (const date of store.day_data_by_date.keys()) {
      if (date >= result.start && date <= result.end) store.day_data_by_date.delete(date);
    }
    if (result.finance_succeeded) {
      for (const date of store.finance_balances_by_date.keys()) {
        if (date >= result.start && date <= result.end) store.finance_balances_by_date.delete(date);
      }
    }
  }
  (result.days || []).forEach((day) => store.day_data_by_date.set(day.date, day));
  if (result.finance_succeeded) {
    (result.balances || []).forEach((balance) => store.finance_balances_by_date.set(balance.date, balance));
  }
  (result.covered_month_keys || []).forEach((key) => store.loaded_months.add(key));
  if (notify) store.on_cache_update?.(store);
  return true;
}

function store_refreshed_day(store, day, { select = true } = {}) {
  if (has_day_content(day)) store.day_data_by_date.set(day.date, day);
  else store.day_data_by_date.delete(day.date);
  if (select) store.selected_day = day;
}

function repaint_calendar_dates(store, dates = null) {
  const container = document.getElementById('calendar-container');
  if (!container || !store?.initialized) return false;
  const scroll_container = get_scroll_container();
  preserve_calendar_viewport(container, scroll_container, () => apply_day_data(container, store, dates));
  if (store.selected_day && dates?.includes(store.selected_day.date)) {
    const schedule = document.querySelector('#calendar-day-modal:not([hidden]) [data-section="activity"] .calendar-detail-section__body');
    if (schedule) render_day_schedule(schedule, store.selected_day);
  }
  update_current_month(container, scroll_container, store);
  schedule_calendar_viewport_evaluation(store);
  return true;
}

export async function refresh_calendar_days(store, dates, {
  get_day = (date) => calendar_api.get_day(date),
  repaint = repaint_calendar_dates,
} = {}) {
  const unique_dates = [...new Set((dates || []).filter(Boolean))];
  if (!store || !unique_dates.length) return [];
  const generation = (store.data_refresh_generation || 0) + 1;
  store.data_refresh_generation = generation;
  const days = await Promise.all(unique_dates.map((date) => get_day(date)));
  if (store.data_refresh_generation !== generation) return [];
  days.forEach((day) => store_refreshed_day(store, day, {
    select: store.selected_day?.date === day.date,
  }));
  store.on_cache_update?.(store);
  repaint(store, unique_dates);
  return days;
}

function scroll_to_container_position(scroll_container, top) {
  if (!scroll_container) return;
  if (typeof scroll_container.scrollTo === 'function') {
    scroll_container.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    return;
  }
  scroll_container.scrollTop = Math.max(0, top);
}

function max_scroll_top(scroll_container) {
  if (!scroll_container) return 0;
  return Math.max(0, Number(scroll_container.scrollHeight || 0) - Number(scroll_container.clientHeight || 0));
}

function is_calendar_view_visible() {
  if (typeof document === 'undefined') return false;
  const calendar_view = document.getElementById('calendar-view');
  return !!calendar_view && !calendar_view.hidden;
}

function on_next_frame(callback) {
  const request_frame = globalThis.window?.requestAnimationFrame || globalThis.requestAnimationFrame;
  if (typeof request_frame === 'function') {
    request_frame(callback);
    return;
  }
  callback();
}

export function capture_calendar_scroll_anchor(container = document.getElementById('calendar-container'), scroll_container = get_scroll_container()) {
  if (!container || !scroll_container || !is_calendar_view_visible()) return null;
  const scroll_container_top = scroll_container.getBoundingClientRect?.().top || 0;
  const sticky_height = document.querySelector('.calendar-panel__sticky')?.getBoundingClientRect?.().height || 0;
  const target_top = scroll_container_top + sticky_height + 8;
  let best = null;
  container.querySelectorAll?.('.calendar-day[data-date]')?.forEach((day) => {
    const rect = day.getBoundingClientRect?.();
    if (!rect) return;
    const distance = Math.abs(rect.top - target_top);
    if (!best || distance < best.distance) {
      best = {
        date: day.dataset.date,
        offset: rect.top - scroll_container_top,
        scroll_top: Math.max(0, Number(scroll_container.scrollTop || 0)),
        distance,
      };
    }
  });
  return best ? { date: best.date, offset: best.offset, scroll_top: best.scroll_top } : {
    date: null,
    offset: 0,
    scroll_top: Math.max(0, Number(scroll_container.scrollTop || 0)),
  };
}

export function restore_calendar_scroll_anchor(anchor, container = document.getElementById('calendar-container'), scroll_container = get_scroll_container()) {
  if (!anchor || !container || !scroll_container || !is_calendar_view_visible()) return false;
  const safe_scroll_top = Math.min(Math.max(0, Number(anchor.scroll_top || 0)), max_scroll_top(scroll_container));
  let top = safe_scroll_top;
  if (anchor.date) {
    const day = container.querySelector?.(`.calendar-day[data-date="${anchor.date}"]`);
    if (day) {
      const scroll_container_top = scroll_container.getBoundingClientRect?.().top || 0;
      top = Number(scroll_container.scrollTop || 0) + day.getBoundingClientRect().top - scroll_container_top - Number(anchor.offset || 0);
    }
  }
  scroll_to_container_position(scroll_container, Math.min(Math.max(0, top), max_scroll_top(scroll_container)));
  return true;
}

export function preserve_calendar_viewport(container, scroll_container, mutate) {
  if (!container || !scroll_container || typeof mutate !== 'function') return mutate?.();
  const anchor = capture_calendar_scroll_anchor(container, scroll_container);
  const anchor_node = anchor?.date ? container.querySelector?.(`.calendar-day[data-date="${anchor.date}"]`) : null;
  const before_offset = anchor_node
    ? anchor_node.getBoundingClientRect().top - (scroll_container.getBoundingClientRect?.().top || 0)
    : null;
  scroll_container.classList?.add('is-calendar-scroll-transaction');
  try {
    const result = mutate();
    if (anchor_node && before_offset !== null) {
      const after_offset = anchor_node.getBoundingClientRect().top - (scroll_container.getBoundingClientRect?.().top || 0);
      const offset_delta = after_offset - before_offset;
      if (offset_delta) scroll_container.scrollTop = Number(scroll_container.scrollTop || 0) + offset_delta;
    }
    return result;
  } finally {
    on_next_frame(() => scroll_container.classList?.remove('is-calendar-scroll-transaction'));
  }
}

export function save_calendar_scroll_position(store, scroll_container = get_scroll_container(), container = document.getElementById('calendar-container')) {
  if (!store || !scroll_container || !is_calendar_view_visible()) return store?.saved_scroll_top ?? null;
  store.controller_started = false;
  store.saved_scroll_top = Math.max(0, Number(scroll_container.scrollTop || 0));
  store.saved_scroll_anchor = capture_calendar_scroll_anchor(container, scroll_container);
  return store.saved_scroll_top;
}

export function restore_calendar_scroll_position(store, container = document.getElementById('calendar-container'), scroll_container = get_scroll_container()) {
  if (!store || !scroll_container || !container || !Number.isFinite(Number(store.saved_scroll_top))) return false;
  if (!is_calendar_view_visible()) return false;
  const anchor = store.saved_scroll_anchor?.date ? store.saved_scroll_anchor : { scroll_top: store.saved_scroll_top };
  store.controller_started = false;
  clear_calendar_extension_error(store);
  restore_calendar_scroll_anchor(anchor, container, scroll_container);
  update_current_month(container, scroll_container, store);
  store.controller_started = true;
  schedule_calendar_viewport_evaluation(store);
  return true;
}

function sticky_calendar_height() {
  if (typeof document === 'undefined') return 0;
  return document.querySelector('.calendar-panel__sticky')?.getBoundingClientRect?.().height || 0;
}

export function detect_active_calendar_section({
  container,
  scroll_container,
  loaded_sections = [],
  zoom_value = CALENDAR_ZOOM_STOPS.month,
  sticky_height = sticky_calendar_height(),
} = {}) {
  if (!container || !scroll_container || !loaded_sections.length) return null;
  const viewport = scroll_container.getBoundingClientRect?.() || { top: 0, bottom: Number(scroll_container.clientHeight || 0) };
  const target_top = Number(viewport.top || 0) + Number(sticky_height || 0) + 8;
  const sections = [...(container.querySelectorAll?.('.calendar-range-section') || [])];
  let best = null;
  sections.forEach((element, dom_index) => {
    const rect = element.getBoundingClientRect?.();
    if (!rect) return;
    const bottom = Number.isFinite(Number(rect.bottom)) ? Number(rect.bottom) : Number(rect.top || 0) + Number(rect.height || 0);
    const contains_target = Number(rect.top || 0) <= target_top && bottom > target_top;
    const distance = contains_target
      ? 0
      : Math.min(Math.abs(Number(rect.top || 0) - target_top), Math.abs(bottom - target_top));
    if (!best || distance < best.distance) best = { element, dom_index, distance };
  });
  if (!best) return null;
  const key = best.element.dataset?.calendarSection || null;
  let index = loaded_sections.findIndex((range) => calendar_section_key(range, zoom_value) === key);
  if (index < 0) index = Math.min(best.dom_index, loaded_sections.length - 1);
  return {
    element: best.element,
    index,
    key: calendar_section_key(loaded_sections[index], zoom_value),
    range: loaded_sections[index],
  };
}

function active_calendar_month(container, scroll_container = get_scroll_container(), section = null) {
  if (!container) return { key: null, element: null, title: '' };
  const scroll_container_top = scroll_container?.getBoundingClientRect?.().top || 0;
  const sticky_height = sticky_calendar_height();
  const header_offset = scroll_container_top + sticky_height + 8;
  let active = null;
  let best_top = -Infinity;
  const month_container = section || container;
  month_container.querySelectorAll('.calendar-month').forEach((month) => {
    const rect = month.getBoundingClientRect();
    const top = rect.top;
    const bottom = Number.isFinite(Number(rect.bottom)) ? Number(rect.bottom) : top + Number(rect.height || 0);
    if (top <= header_offset && bottom > header_offset) {
      active = month;
      best_top = top;
      return;
    }
    if (top <= header_offset && top > best_top) {
      best_top = top;
      active = month;
    }
  });
  if (!active) active = month_container.querySelector('.calendar-month');
  return {
    key: active?.dataset?.month || null,
    element: active,
    title: active?.querySelector('.calendar-month__title')?.textContent || '',
  };
}

function range_contains_month(range, key) {
  if (!range || !key) return false;
  return month_key(range.first_month) <= key && key <= month_key(range.last_month);
}

export function update_current_month(container, scroll_container = get_scroll_container(), store = null) {
  const display = document.getElementById('calendar-current-month');
  const calendar_view = document.getElementById('calendar-view');
  if (!display || !container || calendar_view?.hidden) return null;
  const active_section = store ? detect_active_calendar_section({
    container,
    scroll_container,
    loaded_sections: store.loaded_sections,
    zoom_value: store.calendar_zoom_value,
  }) : null;
  if (store && calendar_view_for_zoom(store.calendar_zoom_value) !== 'month') {
    const active = active_section?.range || store.loaded_sections[0] || null;
    if (active) store.active_section_key = calendar_section_key(active, store.calendar_zoom_value);
    display.textContent = format_calendar_range_title(active || calendar_range_for_zoom(store.anchor_date, store.calendar_zoom_value));
    return active;
  }

  const active = active_calendar_month(container, scroll_container, active_section?.element);
  if (store) {
    store.active_month_key = active.key;
    const range = active_section?.range || store.loaded_sections.find((section) => range_contains_month(section, active.key));
    store.active_section_key = range ? calendar_section_key(range, store.calendar_zoom_value) : null;
  }
  display.textContent = active.title;
  return active;
}

function scroll_to_today(container, scroll_container = get_scroll_container(), store = null) {
  if (store && calendar_view_for_zoom(store.calendar_zoom_value) !== 'month') return;
  const today = container.querySelector('.calendar-day--today');
  if (!today || !scroll_container) return;
  const scroll_container_top = scroll_container.getBoundingClientRect?.().top || 0;
  const top = scroll_container.scrollTop + today.getBoundingClientRect().top - scroll_container_top - 150;
  scroll_to_container_position(scroll_container, top);
  update_current_month(container, scroll_container, store);
}

function section_shell(id, title, action_label = null, options = {}) {
  const section = document.createElement('section');
  section.className = 'calendar-detail-section';
  section.dataset.section = id;
  if (options.collapsible) section.classList.add('calendar-detail-section--collapsible');
  if (options.collapsed) section.classList.add('is-collapsed');

  const header = document.createElement('div');
  header.className = 'calendar-detail-section__head';
  let body_id = null;
  if (options.collapsible) {
    body_id = `calendar-section-${id}`;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'calendar-detail-toggle';
    toggle.dataset.calendarToggle = id;
    toggle.setAttribute('aria-expanded', options.collapsed ? 'false' : 'true');
    toggle.setAttribute('aria-controls', body_id);
    toggle.innerHTML = `<span>${title}</span><span class="calendar-detail-toggle__meta">${options.count || 0} ${options.count === 1 ? 'item' : 'items'}</span><span class="calendar-detail-toggle__icon" aria-hidden="true">v</span>`;
    header.appendChild(toggle);
  } else {
    const heading = document.createElement('h4');
    heading.textContent = title;
    header.appendChild(heading);
  }
  if (action_label && !options.collapsible) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-detail-action';
    button.dataset.calendarAction = id;
    button.textContent = action_label;
    header.appendChild(button);
  }
  section.appendChild(header);

  const body = document.createElement('div');
  body.className = 'calendar-detail-section__body';
  if (body_id) body.id = body_id;
  if (options.collapsed) body.hidden = true;
  if (action_label && options.collapsible) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-detail-action';
    button.dataset.calendarAction = id;
    button.textContent = action_label;
    body.appendChild(button);
  }
  section.appendChild(body);
  return { section, header, body };
}

function add_empty(body, text) {
  const empty = document.createElement('p');
  empty.className = 'calendar-detail-empty';
  empty.textContent = text;
  body.appendChild(empty);
}

function add_lines(body, items, formatter) {
  if (!items.length) return;
  const list = document.createElement('ul');
  list.className = 'calendar-detail-list';
  items.forEach((item) => {
    const line = document.createElement('li');
    line.textContent = formatter(item);
    list.appendChild(line);
  });
  body.appendChild(list);
}

function add_detail_items(body, items) {
  if (!items.length) return;
  const list = document.createElement('ul');
  list.className = 'calendar-detail-list';
  items.forEach((item) => {
    const line = document.createElement('li');
    line.className = `calendar-detail-list__item calendar-detail-list__item--${item.type}`;
    if (item.completed) line.classList.add('calendar-detail-list__item--completed');
    if (item.meal || (item.is_work_shift && item.shift_template_id && item.occurrence_date)) {
      const row = document.createElement('div');
      row.className = 'calendar-detail-list__row';
      const label = document.createElement('span');
      label.textContent = item.label;
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'calendar-detail-item-edit';
      if (item.meal) {
        edit.dataset.mealKind = item.meal.kind;
        edit.dataset.mealId = item.meal.id;
      } else {
        edit.dataset.calendarShiftEdit = String(item.shift_template_id);
        edit.dataset.occurrenceDate = String(item.occurrence_date);
      }
      edit.textContent = 'Edit';
      edit.setAttribute('aria-label', `Edit ${item.label} for this day only`);
      row.append(label, edit);
      line.appendChild(row);
    } else if (item.is_todo && item.id && !item.completed) {
      const complete = document.createElement('button');
      complete.type = 'button';
      complete.className = 'calendar-todo-complete';
      complete.dataset.calendarTodoComplete = String(item.id);
      complete.title = 'Mark todo complete';
      complete.setAttribute('aria-label', 'Mark todo complete');
      complete.textContent = '✓';
      const label = document.createElement('span');
      label.textContent = item.label;
      line.append(complete, label);
    } else {
      line.textContent = item.label;
    }
    list.appendChild(line);
  });
  body.appendChild(list);
}

function work_shift_from_day(day, shift_template_id, occurrence_date) {
  return (day?.work_shifts || []).find((shift) => (
    String(shift.shift_template_id) === String(shift_template_id)
    && String(shift.occurrence_date || shift.date) === String(occurrence_date)
  )) || null;
}

export function work_shift_occurrence_form(shift = {}) {
  const form = document.createElement('form');
  form.className = 'calendar-inline-form calendar-work-shift-form';
  form.dataset.calendarForm = 'work-shift-occurrence';
  form.dataset.shiftTemplateId = String(shift.shift_template_id || '');
  form.dataset.occurrenceDate = String(shift.occurrence_date || shift.date || '');
  form.innerHTML = `
    <p class="calendar-detail-hint">Changes apply only to this occurrence. Moving it removes it from this day and places it on the selected date.</p>
    <div class="app-form__row"><label>Date <input type="date" name="date" required></label><label>Employer / workplace <input name="employer_name" required maxlength="160"></label></div>
    <label>Position <input name="job_title" maxlength="160"></label>
    <div class="app-form__row"><label>Start <input name="start_time" required placeholder="09:00"></label><label>End <input name="end_time" required placeholder="17:00"></label></div>
    <label>Notes <textarea name="notes" rows="2" maxlength="1000"></textarea></label>
    <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Save this shift</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
  `;
  const set_value = (name, value) => {
    const field = form.elements?.[name] || form.querySelector(`[name="${name}"]`);
    if (field) field.value = value ?? '';
  };
  set_value('date', shift.date || shift.occurrence_date);
  set_value('employer_name', shift.employer_name || shift.employer?.name || 'Work');
  set_value('job_title', shift.effective_job_title || shift.job_title || shift.job_title_override || shift.title || '');
  set_value('start_time', display_time(shift.start_time));
  set_value('end_time', display_time(shift.end_time));
  set_value('notes', shift.notes || '');
  return form;
}

function add_travel_subsection(body, title, action, items, empty_text, formatter) {
  const subsection = document.createElement('div');
  subsection.className = 'calendar-travel-subsection';
  const header = document.createElement('div');
  header.className = 'calendar-travel-subsection__head';
  const heading = document.createElement('h5');
  heading.textContent = title;
  header.appendChild(heading);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'calendar-detail-action';
  button.dataset.calendarAction = action;
  button.textContent = action === 'transport' ? 'Add travel' : 'Add stay';
  header.appendChild(button);
  subsection.appendChild(header);
  add_lines(subsection, items, formatter);
  if (!items.length) add_empty(subsection, empty_text);
  body.appendChild(subsection);
}

function finance_entry_display_amount_cents(entry = {}) {
  if (Number.isFinite(Number(entry.display_amount_cents))) return Number(entry.display_amount_cents);
  if (entry.entry_kind === 'transfer') {
    if (Number.isFinite(Number(entry.transfer_amount_cents))) return Number(entry.transfer_amount_cents);
    if (Number.isFinite(Number(entry.amount_cents)) && Number(entry.amount_cents) !== 0) return Math.abs(Number(entry.amount_cents));
  }
  return Number(entry.amount_cents) || 0;
}

function finance_amount_class(cents, entry = {}) {
  if (entry.entry_kind === 'transfer') return 'day-finance-amount day-finance-amount--neutral';
  const amount = Number(cents) || 0;
  if (amount > 0) return 'day-finance-amount day-finance-amount--positive';
  if (amount < 0) return 'day-finance-amount day-finance-amount--negative';
  return 'day-finance-amount day-finance-amount--neutral';
}

function finance_entry_status(entry = {}) {
  return entry.display_status || entry.kind || 'posted';
}

function finance_status_label(status) {
  return status === 'scheduled' ? 'Scheduled' : 'Posted';
}

function finance_net_label(finance = {}) {
  if (finance.date_relation === 'future') return `Scheduled net: ${format_signed_currency_cents(finance.scheduled_day_delta_cents ?? finance.day_delta_cents)}`;
  if (finance.date_relation === 'past') return `Net: ${format_signed_currency_cents(finance.day_delta_cents)}`;
  return `Net today: ${format_signed_currency_cents(finance.day_delta_cents)}`;
}

function add_day_finance_summary(body, finance) {
  const summary = document.createElement('div');
  summary.className = 'day-finance-summary';

  const balance = document.createElement('div');
  balance.className = 'day-finance-balance';
  const label = document.createElement('span');
  label.textContent = 'Projected balance (checking)';
  const value = document.createElement('strong');
  value.textContent = finance.checking_projected_balance || finance.projected_total_balance || format_signed_currency_cents(finance.projected_total_balance_cents);
  const meta = document.createElement('small');
  meta.textContent = `Savings: ${format_signed_savings_balance_cents(finance.savings_projected_balance_cents ?? 0)} · ${finance_net_label(finance)}`;
  balance.append(label, value, meta);

  const totals = document.createElement('div');
  totals.className = 'day-finance-totals';
  const in_label = finance.date_relation === 'future' ? 'Scheduled in' : 'Money in';
  const out_label = finance.date_relation === 'future' ? 'Scheduled out' : 'Money out';
  [
    [in_label, finance.money_in_cents],
    [out_label, -Number(finance.money_out_cents || 0)],
  ].forEach(([name, amount]) => {
    const item = document.createElement('span');
    item.className = finance_amount_class(amount);
    item.textContent = `${name}: ${format_signed_currency_cents(amount)}`;
    totals.appendChild(item);
  });

  summary.append(balance, totals);
  body.appendChild(summary);
}

function add_day_finance_accounts(body, accounts = []) {
  if (accounts.length < 2) return;
  const list = document.createElement('div');
  list.className = 'day-finance-accounts';
  accounts.forEach((account) => {
    const row = document.createElement('div');
    row.className = 'day-finance-account';
    const main = document.createElement('span');
    main.textContent = account.name || 'Account';
    const meta = document.createElement('small');
    meta.textContent = `${finance_net_label({ ...account, date_relation: body.dataset.financeDateRelation })}`;
    const amount = document.createElement('strong');
    amount.textContent = account.bank_account_type === 'savings' || account.id === 'savings'
      ? format_signed_savings_balance_cents(account.projected_balance_cents)
      : account.projected_balance || format_signed_currency_cents(account.projected_balance_cents);
    row.append(main, meta, amount);
    list.appendChild(row);
  });
  body.appendChild(list);
}

function add_day_finance_entries(body, entries = []) {
  if (!entries.length) {
    add_empty(body, 'No finance activity scheduled for this day.');
    return;
  }

  const list = document.createElement('div');
  list.className = 'day-finance-entries';

  let current_group = null;
  entries.forEach((entry) => {
    const status = finance_entry_status(entry);
    if (status !== current_group) {
      current_group = status;
      const group = document.createElement('h5');
      group.textContent = finance_status_label(current_group);
      list.appendChild(group);
    }

    const row = document.createElement('div');
    row.className = `day-finance-entry day-finance-entry--${status}`;
    const main = document.createElement('div');
    const description = document.createElement('strong');
    description.textContent = entry.description || 'Finance entry';
    const detail = document.createElement('span');
    detail.className = 'day-finance-entry-status';
    const kind_label = {
      expense: 'Checking activity',
      income: 'Checking activity',
      savings_deposit: 'Savings deposit',
      savings_withdrawal: 'Savings withdrawal',
      transfer: 'Checking/Savings transfer',
    }[entry.entry_kind] || entry.entry_kind || null;
    detail.textContent = [kind_label, entry.account_name, finance_status_label(status)].filter(Boolean).join(' - ');
    main.append(description, detail);

    const amount = document.createElement('span');
    const display_amount_cents = finance_entry_display_amount_cents(entry);
    amount.className = finance_amount_class(display_amount_cents, entry);
    amount.textContent = entry.entry_kind === 'transfer'
      ? format_currency_cents(Math.abs(display_amount_cents))
      : format_signed_currency_cents(display_amount_cents);
    row.append(main, amount);
    list.appendChild(row);
  });

  body.appendChild(list);
}

export function render_day_finance(body, finance = null) {
  if (!finance) {
    add_empty(body, 'No finance activity scheduled for this day.');
    return;
  }
  if (finance.available === false) {
    const error = document.createElement('p');
    error.className = 'calendar-detail-empty calendar-detail-empty--error';
    error.textContent = finance.error || 'Unable to load finance data.';
    body.appendChild(error);
    return;
  }

  const entries = Array.isArray(finance.entries) ? finance.entries : [];
  const accounts = Array.isArray(finance.accounts) ? finance.accounts : [];
  if (finance.has_accounts === false) {
    add_empty(body, 'No finance accounts yet.');
    return;
  }

  body.dataset.financeDateRelation = finance.date_relation || 'today';
  const show_balance = finance.has_accounts || finance.has_meaningful_balance || entries.length > 0;

  if (show_balance) {
    add_day_finance_summary(body, finance);
    add_day_finance_accounts(body, accounts);
  }
  add_day_finance_entries(body, entries);
}

function render_day_schedule(body, day) {
  const items = whats_going_on_items(day);
  body.replaceChildren();
  if (items.length) add_detail_items(body, items);
  else add_empty(body, 'Nothing yet');
}

function render_day_detail_body(day) {
  const fragment = document.createDocumentFragment();
  const title = document.getElementById('calendar-day-modal-title');
  if (title) title.textContent = day.date;

  const location_source = location_source_for_day(day);
  const summary = document.createElement('div');
  summary.className = 'calendar-day-summary';
  const location_button = document.createElement('button');
  location_button.type = 'button';
  location_button.className = `calendar-location-button calendar-location-button--${location_source}`;
  location_button.dataset.calendarLocationEdit = 'true';
  location_button.textContent = display_location_for_day(day);
  summary.appendChild(location_button);
  if (location_source !== 'explicit') {
    const hint = document.createElement('span');
    hint.className = 'calendar-location-hint';
    hint.textContent = location_source === 'inherited' ? 'inherited' : 'default';
    summary.appendChild(hint);
  }
  fragment.appendChild(summary);

  const whats_going_on = section_shell('activity', "What's going on?", 'Add activity');
  for (const [kind, label] of [['plan', 'Plan meal'], ['log', 'Log now']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-detail-action';
    button.dataset.mealKind = kind;
    button.textContent = label;
    whats_going_on.header.appendChild(button);
  }
  render_day_schedule(whats_going_on.body, day);
  fragment.appendChild(whats_going_on.section);

  const transport_items = entries_by_kind(day, 'transport');
  const lodging_items = lodging_items_for_day(day);
  const travel_items = [...transport_items, ...lodging_items];
  const travel = section_shell('travel', 'Travel', null, {
    collapsible: true,
    collapsed: true,
    count: travel_items.length,
  });
  add_travel_subsection(travel.body, 'Transport', 'transport', transport_items, 'No transport yet', entry_snippet);
  add_travel_subsection(travel.body, 'Lodging', 'lodging', lodging_items, 'No lodging yet', (item) => item.title || [item.name, item.type].filter(Boolean).join(' - '));
  fragment.appendChild(travel.section);

  const notes = section_shell('note', 'Notes', 'Add note');
  if (day.notes) {
    const note = document.createElement('p');
    note.className = 'calendar-detail-note';
    note.textContent = day.notes;
    notes.body.appendChild(note);
  } else {
    add_empty(notes.body, 'No notes yet');
  }
  fragment.appendChild(notes.section);

  const finance = section_shell('finance', 'Finance / Budget');
  finance.section.classList.add('calendar-detail-section--finance');
  render_day_finance(finance.body, day.finance);
  fragment.appendChild(finance.section);

  return fragment;
}

function close_day_modal() {
  const modal = document.getElementById('calendar-day-modal');
  if (!modal) return;
  modal.hidden = true;
  document.body.classList.remove('has-open-modal');
}

function open_day_modal_with_day(day) {
  const modal = document.getElementById('calendar-day-modal');
  const body = document.getElementById('calendar-day-modal-body');
  if (!modal || !body) return;
  body.innerHTML = '';
  body.appendChild(render_day_detail_body(day));
  modal.hidden = false;
  document.body.classList.add('has-open-modal');
  modal.querySelector('.modal-close')?.focus();
}

async function open_day_modal(store, date) {
  set_status('Loading day...');
  store.selected_day_request = date;
  const day = await calendar_api.get_day(date);
  if (store.selected_day_request !== date) return;
  store_refreshed_day(store, day);
  store.data_refresh_generation = (store.data_refresh_generation || 0) + 1;
  store.on_cache_update?.(store);
  repaint_calendar_dates(store, [date]);
  open_day_modal_with_day(day);
  set_status('');
}

export function action_form(action, day) {
  const form = document.createElement('form');
  form.className = 'calendar-inline-form';
  form.dataset.calendarForm = action;
  form.innerHTML = {
    location: `
      <label>Location <input name="location" maxlength="120" placeholder="Home"></label>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Save</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
    activity: `
      <label>Title <input name="title" required maxlength="160" placeholder="Activity"></label>
      <div class="app-form__row"><label>Start <input name="start_time" placeholder="09:00"></label><label>End <input name="end_time" placeholder="10:30"></label></div>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Add activity</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
    transport: `
      <label>Mode <select name="mode"><option value="flight">Flight</option><option value="train">Train</option><option value="bus">Bus</option><option value="ferry">Ferry</option><option value="car">Car / Drive</option><option value="other">Other</option></select></label>
      <div class="app-form__row"><label>Origin <input name="origin" maxlength="120" data-airport-field></label><label>Destination <input name="destination" maxlength="120" data-airport-field></label></div>
      <div class="app-form__row calendar-date-time-row"><fieldset><legend>Departure</legend><label>Departure time <input name="start_time" data-travel-time-field></label><label>Departure date <input type="date" name="departure_date"></label></fieldset><fieldset><legend>Arrival</legend><label>Arrival time <input name="end_time" data-travel-time-field></label><label>Arrival date <input type="date" name="arrival_date"></label></fieldset></div>
      <div class="calendar-layovers" data-layovers></div><button type="button" class="btn-subtle calendar-add-layover" data-add-layover>+ Add layover</button><p class="airport-load-status" data-airport-status></p>
      <label>Title <input name="title" maxlength="160" placeholder="Optional"></label>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Add travel</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
    lodging: `
      <label>Stay name <input name="title" required maxlength="160" placeholder="Hotel or lodging"></label>
      <label>Type <input name="lodging_type" maxlength="80" placeholder="hotel, apartment, guest room"></label>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Add stay</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
    note: `
      <label>Note <textarea name="notes" required rows="3" maxlength="1000" placeholder="Add a note"></textarea></label>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Add note</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
  }[action];
  if (action === 'location') {
    const input = form.querySelector('[name="location"]');
    if (input) input.value = explicit_location_for_day(day);
  }
  if (action === 'transport') setup_transport_form(form, day);
  return form;
}

function form_value(form, name) {
  return String(new FormData(form).get(name) || '').trim();
}


export function renumber_layovers(container) {
  [...(container?.querySelectorAll?.('[data-layover]') || [])].forEach((row, index) => {
    const heading = row.querySelector('[data-layover-title]');
    if (heading) heading.textContent = `Layover ${index + 1}`;
  });
}

export function travel_time_placeholder() { return '00:00'; }

export function format_compact_time_input(value) {
  const raw = String(value || '').trim();
  return /^\d{4}$/.test(raw) ? `${raw.slice(0, 2)}:${raw.slice(2)}` : value;
}

function normalize_travel_time_field(input) {
  if (!input) return true;
  const raw = String(input.value || '').trim();
  if (!raw) return true;
  const parsed = parse_time_input_to_hhmm(raw);
  if (!parsed) return false;
  input.value = format_hhmm_for_user(parsed, current_time_format()) || parsed;
  return true;
}

function setup_travel_time_field(input) {
  if (!input || input.dataset.travelTimeInitialized === 'true') return;
  input.dataset.travelTimeInitialized = 'true';
  input.type = 'text';
  input.inputMode = 'text';
  input.placeholder = travel_time_placeholder();
  const format_compact = () => {
    const formatted = format_compact_time_input(input.value);
    if (formatted !== input.value) input.value = formatted;
  };
  const normalize = () => normalize_travel_time_field(input);
  input.addEventListener('input', format_compact);
  input.addEventListener('blur', normalize);
  input.addEventListener('change', normalize);
}

function add_layover_row(container, day_date) {
  const row = document.createElement('div');
  row.className = 'calendar-layover';
  row.dataset.layover = 'true';
  row.innerHTML = `
    <div class="calendar-layover__head"><strong data-layover-title>Layover</strong><button type="button" class="calendar-detail-action" data-remove-layover>Remove</button></div>
    <label>Airport <input name="layover_airport" maxlength="120" data-airport-field required></label>
    <div class="app-form__row calendar-date-time-row"><fieldset><legend>Landing</legend><label>Landing time <input name="layover_arrival_time" data-travel-time-field required></label><label>Landing date <input type="date" name="layover_arrival_date" required></label></fieldset><fieldset><legend>Takeoff</legend><label>Takeoff time <input name="layover_departure_time" data-travel-time-field required></label><label>Takeoff date <input type="date" name="layover_departure_date" required></label></fieldset></div>
  `;
  row.querySelector('[name="layover_arrival_date"]').value = day_date;
  row.querySelector('[name="layover_departure_date"]').value = day_date;
  row.querySelector('[data-remove-layover]').addEventListener('click', () => { row.remove(); renumber_layovers(container); });
  row.querySelectorAll('[data-travel-time-field]').forEach(setup_travel_time_field);
  container.appendChild(row);
  renumber_layovers(container);
  attach_airport_autocomplete(row.querySelector('[data-airport-field]'), { status: container.closest('form')?.querySelector('[data-airport-status]') });
}

export function setup_transport_form(form, day = {}) {
  if (!form) return;
  const day_date = String(day?.date || '');
  const departure = form.querySelector('[name="departure_date"]');
  const arrival = form.querySelector('[name="arrival_date"]');
  if (departure && day_date) departure.value = day_date;
  if (arrival && day_date) arrival.value = day_date;
  const mode = form.querySelector('[name="mode"]');
  if (mode && !mode.value) mode.value = 'flight';
  form.querySelectorAll('[data-travel-time-field]').forEach(setup_travel_time_field);
  const status = form.querySelector('[data-airport-status]');
  form.querySelectorAll('[data-airport-field]').forEach((input) => attach_airport_autocomplete(input, { status }));
  const layovers = form.querySelector('[data-layovers]');
  const add = form.querySelector('[data-add-layover]');
  if (add && add.dataset.layoverInitialized !== 'true') {
    add.dataset.layoverInitialized = 'true';
    add.addEventListener('click', () => add_layover_row(layovers, day_date));
  }
}

export function invalid_transport_time_label(form) {
  const labels = { start_time: 'Departure time', end_time: 'Arrival time', layover_arrival_time: 'Landing time', layover_departure_time: 'Takeoff time' };
  for (const input of [...form.querySelectorAll('[data-travel-time-field]')]) {
    const raw = String(input.value || '').trim();
    if (raw && !parse_time_input_to_hhmm(raw)) return labels[input.name] || 'Travel time';
  }
  return null;
}

export function serialize_transport_form(form, day_date) {
  const origin = form_value(form, 'origin') || null;
  const destination = form_value(form, 'destination') || null;
  const layovers = [...form.querySelectorAll('[data-layover]')].map((row) => {
    const airport = String(row.querySelector('[name="layover_airport"]')?.value || '').trim();
    const arrival_date = String(row.querySelector('[name="layover_arrival_date"]')?.value || '').trim();
    const departure_date = String(row.querySelector('[name="layover_departure_date"]')?.value || '').trim();
    const arrival_time = parse_time_input_to_hhmm(String(row.querySelector('[name="layover_arrival_time"]')?.value || '').trim()) || null;
    const departure_time = parse_time_input_to_hhmm(String(row.querySelector('[name="layover_departure_time"]')?.value || '').trim()) || null;
    return {
      airport_code: airport_code_from_label(airport) || null,
      airport_label: airport,
      arrival_date,
      arrival_time,
      departure_date,
      departure_time,
    };
  });
  return {
    date: day_date,
    kind: 'transport',
    title: form_value(form, 'title') || null,
    mode: form_value(form, 'mode') || null,
    origin,
    destination,
    start_time: parse_time_input_to_hhmm(form_value(form, 'start_time')) || null,
    end_time: parse_time_input_to_hhmm(form_value(form, 'end_time')) || null,
    details: { travel: {
      departure_date: form_value(form, 'departure_date') || day_date,
      arrival_date: form_value(form, 'arrival_date') || day_date,
      origin_airport_code: airport_code_from_label(origin) || null,
      destination_airport_code: airport_code_from_label(destination) || null,
      layovers,
    } },
  };
}

async function submit_day_form(store, form) {
  const action = form.dataset.calendarForm;
  const day = store.selected_day;
  if (!day) return;
  let updated;

  if (action === 'location') {
    updated = await calendar_api.update_day(day.date, { location: form_value(form, 'location') });
  } else if (action === 'note') {
    const next_note = [day.notes, form_value(form, 'notes')].filter(Boolean).join('\n');
    updated = await calendar_api.update_day(day.date, { notes: next_note });
  } else if (action === 'activity') {
    updated = await calendar_api.create_entry({
      date: day.date,
      kind: 'activity',
      title: form_value(form, 'title'),
      start_time: parse_time_input_to_hhmm(form_value(form, 'start_time')) || null,
      end_time: parse_time_input_to_hhmm(form_value(form, 'end_time')) || null,
    });
  } else if (action === 'transport') {
    const invalid_time = invalid_transport_time_label(form);
    if (invalid_time) throw new Error(`${invalid_time} is invalid. Use HH:mm such as 00:00, or a supported AM/PM time.`);
    form.querySelectorAll('[data-travel-time-field]').forEach(normalize_travel_time_field);
    updated = await calendar_api.create_entry(serialize_transport_form(form, day.date));
  } else if (action === 'lodging') {
    updated = await calendar_api.create_entry({
      date: day.date,
      kind: 'lodging',
      title: form_value(form, 'title'),
      lodging_type: form_value(form, 'lodging_type') || null,
    });
  }

  if (!updated) return;
  if (action === 'location') {
    await reload_calendar_data(store);
    store.selected_day = store.day_data_by_date.get(updated.date) || updated;
  } else {
    store.data_refresh_generation = (store.data_refresh_generation || 0) + 1;
    store_refreshed_day(store, updated);
    store.on_cache_update?.(store);
    repaint_calendar_dates(store, [updated.date]);
  }
  open_day_modal_with_day(store.day_data_by_date.get(updated.date) || updated);
}

export function serialize_work_shift_occurrence_form(form) {
  const start_input = form_value(form, 'start_time');
  const end_input = form_value(form, 'end_time');
  return {
    date: form_value(form, 'date'),
    employer_name: form_value(form, 'employer_name'),
    job_title: form_value(form, 'job_title') || null,
    start_time: parse_time_input_to_hhmm(start_input) || start_input,
    end_time: parse_time_input_to_hhmm(end_input) || end_input,
    notes: form_value(form, 'notes') || null,
  };
}

async function submit_work_shift_occurrence_form(store, form) {
  const previous_date = store.selected_day?.date;
  const occurrence = await work_api.shifts.update_occurrence(
    form.dataset.shiftTemplateId,
    form.dataset.occurrenceDate,
    serialize_work_shift_occurrence_form(form),
  );
  const refreshed_days = await refresh_calendar_days(store, [previous_date, occurrence.date]);
  const previous_day = refreshed_days.find((day) => day.date === previous_date)
    || store.day_data_by_date.get(previous_date)
    || store.selected_day;
  if (previous_day) {
    store.selected_day = previous_day;
    open_day_modal_with_day(previous_day);
  }
  return occurrence;
}

function calendar_drag_item_from_store(store, type, id, source_date) {
  const day = store?.day_data_by_date?.get(source_date);
  const items = type === 'journal' ? day?.journal_entries : type === 'workout' ? day?.workouts : [];
  return (items || []).find((item) => String(item.id) === String(id)) || null;
}

async function move_calendar_drag_item(store, drag_state, target_date) {
  const item = calendar_drag_item_from_store(store, drag_state.type, drag_state.id, drag_state.source_date);
  if (drag_state.type === 'journal') {
    await journal_api.update(drag_state.id, calendar_journal_move_updates(item || {}, target_date));
    return;
  }
  if (drag_state.type === 'workout') {
    await fitness_api.update_scheduled_workout(drag_state.id, { scheduled_date: target_date });
    return;
  }
  if (drag_state.type === 'plan' || drag_state.type === 'log') {
    if (drag_state.type === 'plan') await nutrition_api.plans.update(drag_state.id, { plan_date: target_date });
    else await nutrition_api.logs.update(drag_state.id, { entry_date: target_date });
    store.on_nutrition_move?.([drag_state.source_date, target_date]);
    return;
  }
  throw new Error('This calendar item cannot be moved.');
}

function calendar_day_from_point(client_x, client_y) {
  const element = document.elementFromPoint?.(client_x, client_y);
  return element?.closest?.('.calendar-day[data-date]') || null;
}

function clear_calendar_drop_target(drag_state) {
  drag_state?.target_day?.classList.remove('calendar-day--drop-target');
  if (drag_state) drag_state.target_day = null;
}

function update_calendar_drop_target(drag_state, event) {
  const next_day = calendar_day_from_point(event.clientX, event.clientY);
  if (next_day === drag_state.target_day) return;
  clear_calendar_drop_target(drag_state);
  if (next_day) {
    next_day.classList.add('calendar-day--drop-target');
    drag_state.target_day = next_day;
  }
}

function wire_calendar_drag(container, store) {
  const hold_ms = 220;
  const move_threshold = 8;
  let drag_state = null;
  let suppress_click_until = 0;

  const suppress_click = () => {
    suppress_click_until = Date.now() + 450;
  };
  const reset_drag = () => {
    if (!drag_state) return;
    clearTimeout(drag_state.hold_timer);
    clear_calendar_drop_target(drag_state);
    drag_state.line.classList.remove('calendar-line--is-dragging');
    drag_state = null;
  };
  const start_drag = (event) => {
    if (!drag_state || drag_state.dragging) return;
    drag_state.dragging = true;
    drag_state.line.classList.add('calendar-line--is-dragging');
    update_calendar_drop_target(drag_state, event);
    set_status('Drop on another day to move.');
  };

  container.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const line = event.target.closest?.('.calendar-line--draggable[data-calendar-drag-type]');
    if (!line || !container.contains(line)) return;
    const source_day = line.closest('.calendar-day[data-date]');
    if (!source_day) return;
    drag_state = {
      pointer_id: event.pointerId,
      pointer_type: event.pointerType || 'mouse',
      line,
      type: line.dataset.calendarDragType,
      id: line.dataset.calendarDragId,
      source_date: line.dataset.calendarDragSourceDate || source_day.dataset.date,
      start_x: event.clientX,
      start_y: event.clientY,
      target_day: null,
      dragging: false,
      hold_timer: null,
    };
    drag_state.hold_timer = setTimeout(() => start_drag(event), hold_ms);
    line.setPointerCapture?.(event.pointerId);
  });

  container.addEventListener('pointermove', (event) => {
    if (!drag_state || event.pointerId !== drag_state.pointer_id) return;
    const distance = Math.hypot(event.clientX - drag_state.start_x, event.clientY - drag_state.start_y);
    if (!drag_state.dragging && drag_state.pointer_type !== 'touch' && distance >= move_threshold) start_drag(event);
    if (!drag_state.dragging) return;
    event.preventDefault();
    update_calendar_drop_target(drag_state, event);
  }, { passive: false });

  container.addEventListener('pointerup', async (event) => {
    if (!drag_state || event.pointerId !== drag_state.pointer_id) return;
    const finished_drag = drag_state.dragging;
    const target_date = drag_state.target_day?.dataset.date || null;
    const source_date = drag_state.source_date;
    const completed_state = { ...drag_state };
    drag_state.line.releasePointerCapture?.(event.pointerId);
    reset_drag();
    if (!finished_drag) return;

    event.preventDefault();
    suppress_click();
    if (!target_date || target_date === source_date) {
      set_status('');
      return;
    }

    set_status('Moving calendar item...');
    try {
      await move_calendar_drag_item(store, completed_state, target_date);
    } catch (error) {
      set_status(`Unable to move calendar item: ${error.message}`);
      return;
    }
    try {
      await refresh_calendar_days(store, [source_date, target_date]);
      set_status('Calendar item moved.');
    } catch (refresh_error) {
      try {
        await reload_calendar_data(store);
        set_status('Calendar item moved.');
      } catch (fallback_error) {
        set_status(`Calendar item moved, but its updated days could not be refreshed: ${fallback_error.message || refresh_error.message}`);
      }
    }
  });

  container.addEventListener('pointercancel', (event) => {
    if (!drag_state || event.pointerId !== drag_state.pointer_id) return;
    if (drag_state.dragging) suppress_click();
    reset_drag();
    set_status('');
  });

  return {
    should_suppress_click() {
      return Date.now() < suppress_click_until;
    },
  };
}

function wire_day_modal(store) {
  const modal = document.getElementById('calendar-day-modal');
  const close = document.getElementById('close-calendar-day-modal');
  const body = document.getElementById('calendar-day-modal-body');
  close?.addEventListener('click', close_day_modal);
  modal?.addEventListener('click', (event) => {
    if (event.target === modal) close_day_modal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !modal || modal.hidden || document.querySelector('dialog[open]')) return;
    const form = body?.querySelector('.calendar-inline-form');
    if (form) {
      form.remove();
      event.preventDefault();
      return;
    }
    close_day_modal();
  });
  body?.addEventListener('click', async (event) => {
    const meal = event.target.closest('[data-meal-kind]');
    if (meal) {
      const { mealKind: kind, mealId: id } = meal.dataset;
      const request = { kind };
      if (id) request.id = Number(id);
      if (id || kind === 'plan') request.date = store.selected_day.date;
      store.on_nutrition?.(request);
      return;
    }
    const toggle = event.target.closest('[data-calendar-toggle]');
    if (toggle) {
      const section = toggle.closest('.calendar-detail-section');
      const content = document.getElementById(toggle.getAttribute('aria-controls'));
      const next_expanded = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', next_expanded ? 'true' : 'false');
      section?.classList.toggle('is-collapsed', !next_expanded);
      if (content) content.hidden = !next_expanded;
      return;
    }
    const complete_todo = event.target.closest('[data-calendar-todo-complete]');
    if (complete_todo) {
      const todo_id = complete_todo.dataset.calendarTodoComplete;
      complete_todo.disabled = true;
      set_status('Completing todo...');
      try {
        await journal_api.update(todo_id, { completed: true });
        const date = store.selected_day?.date;
        const updated_day = date ? await calendar_api.get_day(date) : null;
        if (updated_day) {
          store.data_refresh_generation = (store.data_refresh_generation || 0) + 1;
          store_refreshed_day(store, updated_day);
          store.on_cache_update?.(store);
          repaint_calendar_dates(store, [updated_day.date]);
          open_day_modal_with_day(updated_day);
        }
        set_status('Todo completed.');
      } catch (error) {
        complete_todo.disabled = false;
        set_status(error.message);
      }
      return;
    }
    const edit_shift = event.target.closest('[data-calendar-shift-edit]');
    if (edit_shift) {
      body.querySelector('.calendar-inline-form')?.remove();
      const shift = work_shift_from_day(
        store.selected_day,
        edit_shift.dataset.calendarShiftEdit,
        edit_shift.dataset.occurrenceDate,
      );
      if (!shift) {
        set_status('Work shift occurrence could not be found.');
        return;
      }
      const form = work_shift_occurrence_form(shift);
      edit_shift.closest('.calendar-detail-list__item')?.appendChild(form);
      form.querySelector('[name="date"]')?.focus();
      return;
    }
    if (event.target.closest('[data-calendar-location-edit]')) {
      body.querySelector('.calendar-inline-form')?.remove();
      const form = action_form('location', store.selected_day || {});
      event.target.closest('.calendar-day-summary')?.appendChild(form);
      form.querySelector('input')?.focus();
      return;
    }
    const action = event.target.closest('[data-calendar-action]')?.dataset.calendarAction;
    if (action) {
      const section = event.target.closest('.calendar-detail-section');
      body.querySelector('.calendar-inline-form')?.remove();
      const form = action_form(action, store.selected_day || {});
      section.appendChild(form);
      form.querySelector('input, textarea')?.focus();
      return;
    }
    if (event.target.closest('[data-calendar-cancel]')) {
      event.target.closest('.calendar-inline-form')?.remove();
    }
  });
  body?.addEventListener('submit', async (event) => {
    const form = event.target.closest('.calendar-inline-form');
    if (!form) return;
    event.preventDefault();
    const is_work_shift_occurrence = form.dataset.calendarForm === 'work-shift-occurrence';
    set_status(is_work_shift_occurrence ? 'Saving this work shift...' : 'Saving calendar day...');
    try {
      if (is_work_shift_occurrence) {
        const occurrence = await submit_work_shift_occurrence_form(store, form);
        set_status(occurrence.date === store.selected_day?.date ? 'Work shift updated.' : `Work shift moved to ${occurrence.date}.`);
      } else {
        await submit_day_form(store, form);
        set_status('');
      }
    } catch (error) {
      set_status(error.message);
    }
  });
}


function begin_calendar_structure_reset(store) {
  store.structure_generation = (store.structure_generation || 0) + 1;
  store.data_refresh_generation = (store.data_refresh_generation || 0) + 1;
  store.controller_started = false;
  store.active_section_key = null;
  store.active_month_key = null;
  store.extension_failure_key = null;
  store.extension_failure_message = null;
  store.saved_scroll_top = null;
  store.saved_scroll_anchor = null;
  const cancel_frame = globalThis.window?.cancelAnimationFrame || globalThis.cancelAnimationFrame;
  if (store.scroll_check_frame !== null && typeof cancel_frame === 'function') cancel_frame(store.scroll_check_frame);
  store.scroll_check_frame = null;
  return store.structure_generation;
}

export async function load_calendar_visible_range(store, { position = 'start' } = {}) {
  const container = document.getElementById('calendar-container');
  if (!container || !store) return false;
  const scroll_container = get_scroll_container();
  const generation = begin_calendar_structure_reset(store);
  const zoom_value = store.calendar_zoom_value;
  const range = calendar_range_for_zoom(store.anchor_date, zoom_value);
  const key = calendar_section_key(range, zoom_value);
  store.is_loading = true;
  document.getElementById('calendar-view')?.setAttribute('aria-busy', 'true');
  set_status('Loading calendar...');
  try {
    const result = await fetch_month_range_result(store, range.first_month, range.last_month);
    if (store.structure_generation !== generation
      || store.calendar_zoom_value !== zoom_value
      || calendar_section_key(range, zoom_value) !== key) return false;
    commit_calendar_fetch_result(store, result);
    render_calendar_view(container, store, range);
    if (position === 'start') scroll_to_container_position(scroll_container, 0);
    update_current_month(container, scroll_container, store);
    set_status('');
    return true;
  } catch (error) {
    if (store.structure_generation === generation) set_status(`Unable to load calendar: ${error.message}`);
    throw error;
  } finally {
    if (store.structure_generation === generation) {
      store.is_loading = false;
      document.getElementById('calendar-view')?.removeAttribute('aria-busy');
    }
  }
}

function calendar_viewport_geometry(scroll_container) {
  return {
    scroll_top: Number(scroll_container?.scrollTop || 0),
    client_height: Number(scroll_container?.clientHeight || 0),
    scroll_height: Number(scroll_container?.scrollHeight || 0),
  };
}

function extension_request_is_current(store, request) {
  if (!store || !request || store.extension_request !== request) return false;
  if (store.controller_started === false) return false;
  if (store.structure_generation !== request.structure_generation) return false;
  if (store.calendar_zoom_value !== request.zoom_value) return false;
  if (calendar_section_key(request.range, request.zoom_value) !== request.key) return false;
  if (store.loaded_section_keys?.has(request.key)) return false;
  const edge = request.direction < 0
    ? store.loaded_sections?.[0]
    : store.loaded_sections?.[store.loaded_sections.length - 1];
  if (!edge) return false;
  const adjacent = get_adjacent_calendar_range(edge, request.direction, request.zoom_value);
  return calendar_section_key(adjacent, request.zoom_value) === request.key;
}

export function insert_calendar_section_transaction({
  container,
  scroll_container,
  store,
  request,
  section,
}) {
  if (!extension_request_is_current(store, request) || !container || !section) return false;
  if (request.direction > 0) {
    container.appendChild(section);
    store.loaded_sections.push(request.range);
    store.loaded_section_keys.add(request.key);
    return true;
  }

  const current_scroll_top = Number(scroll_container?.scrollTop || 0);
  const old_scroll_height = Number(scroll_container?.scrollHeight || 0);
  scroll_container?.classList?.add('is-calendar-scroll-transaction');
  try {
    container.insertBefore(section, container.firstChild);
    store.loaded_sections.unshift(request.range);
    store.loaded_section_keys.add(request.key);
    const inserted_height = Number(scroll_container?.scrollHeight || 0) - old_scroll_height;
    if (scroll_container) scroll_container.scrollTop = current_scroll_top + inserted_height;
    return true;
  } finally {
    on_next_frame(() => scroll_container?.classList?.remove('is-calendar-scroll-transaction'));
  }
}

async function perform_calendar_extension(store, request, {
  container,
  scroll_container,
  fetch_range,
  render_section,
}) {
  const result = await fetch_range(store, request.range.first_month, request.range.last_month);
  if (!extension_request_is_current(store, request)) return false;
  commit_calendar_fetch_result(store, result);
  const section = render_section(request.range, result, store);
  if (!extension_request_is_current(store, request)) return false;
  return insert_calendar_section_transaction({
    container,
    scroll_container,
    store,
    request,
    section,
  });
}

function clear_calendar_extension_error(store) {
  if (!store?.extension_failure_message) return;
  const status = document.getElementById('calendar-status');
  if (status?.textContent === store.extension_failure_message) status.textContent = '';
  store.extension_failure_key = null;
  store.extension_failure_message = null;
}

export function start_calendar_extension(store, plan, {
  container = typeof document === 'undefined' ? null : document.getElementById('calendar-container'),
  scroll_container = get_scroll_container(),
  fetch_range = fetch_month_range_result,
  render_section = (range) => {
    const section = render_calendar_section(range, range.density);
    apply_day_data(section, store);
    return section;
  },
  schedule_evaluation = schedule_calendar_viewport_evaluation,
} = {}) {
  if (!store || !plan || !container || store.extension_request) return null;
  store.loaded_section_keys ??= new Set();
  if (store.loaded_section_keys.has(plan.key)) return null;
  const request = {
    direction: plan.direction < 0 ? -1 : 1,
    range: plan.range,
    key: plan.key,
    zoom_value: store.calendar_zoom_value,
    structure_generation: store.structure_generation || 0,
    promise: null,
  };
  store.extension_request = request;
  request.promise = perform_calendar_extension(store, request, {
    container,
    scroll_container,
    fetch_range,
    render_section,
  }).then((inserted) => {
    if (inserted) clear_calendar_extension_error(store);
    return inserted;
  }).catch((error) => {
    if (store.extension_request === request && store.structure_generation === request.structure_generation) {
      const message = `Unable to extend calendar: ${error.message}`;
      store.extension_failure_key = request.key;
      store.extension_failure_message = message;
      set_status(message);
    }
    return false;
  }).finally(() => {
    if (store.extension_request === request) store.extension_request = null;
    schedule_evaluation(store);
  });
  return request;
}

export function evaluate_calendar_viewport(store, {
  container = document.getElementById('calendar-container'),
  scroll_container = get_scroll_container(),
} = {}) {
  if (!store?.initialized || !store.controller_started || !container || !scroll_container || !is_calendar_view_visible()) return null;
  const active = detect_active_calendar_section({
    container,
    scroll_container,
    loaded_sections: store.loaded_sections,
    zoom_value: store.calendar_zoom_value,
  });
  update_current_month(container, scroll_container, store);
  const geometry = calendar_viewport_geometry(scroll_container);
  store.last_scroll_top = geometry.scroll_top;
  const plan = calendar_buffer_plan({
    geometry,
    active_section_index: active?.index || 0,
    loaded_ranges: store.loaded_sections,
    loaded_keys: store.loaded_section_keys,
    zoom_value: store.calendar_zoom_value,
    extension_request: store.extension_request,
  });
  if (plan?.key === store.extension_failure_key) return null;
  if (plan) start_calendar_extension(store, plan, { container, scroll_container });
  return plan;
}

export function schedule_calendar_viewport_evaluation(store) {
  if (!store?.initialized || !store.controller_started || typeof document === 'undefined') return false;
  if (store.scroll_check_frame !== null) return false;
  const request_frame = globalThis.window?.requestAnimationFrame || globalThis.requestAnimationFrame;
  const run = () => {
    store.scroll_check_frame = null;
    evaluate_calendar_viewport(store);
  };
  if (typeof request_frame === 'function') store.scroll_check_frame = request_frame(run);
  else run();
  return true;
}

async function set_calendar_zoom(store, value, { snap = true } = {}) {
  if (store.is_loading) return;
  const next = snap ? calendar_snap_zoom_value(value) : clamp_number(Math.round(Number(value || 0)), 0, 100);
  store.calendar_zoom_value = next;
  const exact_view = calendar_view_for_zoom(next);
  store.view = exact_view === 'range' ? store.view : exact_view;
  if (exact_view === 'month') store.anchor_date = new Date(store.anchor_date.getFullYear(), store.anchor_date.getMonth(), 1);
  const loaded = await load_calendar_visible_range(store, { position: 'start' });
  if (!loaded) return;
  sync_calendar_zoom_control(store);
  store.controller_started = true;
  schedule_calendar_viewport_evaluation(store);
}

function move_calendar_anchor(store, direction) {
  store.anchor_date = calendar_adjacent_anchor_date(store.anchor_date, direction, store.calendar_zoom_value);
}

function sync_calendar_zoom_control(store) {
  const slider = document.getElementById('calendar-zoom-slider');
  const range = calendar_range_for_zoom(store.anchor_date, store.calendar_zoom_value);
  if (slider) {
    slider.value = String(store.calendar_zoom_value);
    slider.setAttribute('aria-valuetext', calendar_zoom_label(store.calendar_zoom_value, range));
  }
  document.querySelectorAll('[data-calendar-zoom]').forEach((button) => {
    const active = Number(button.dataset.calendarZoom) === store.calendar_zoom_value;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  document.querySelector('.calendar-weekdays-sticky')?.toggleAttribute('hidden', range.density === 'symbolic');
  const container = document.getElementById('calendar-container');
  if (container) update_current_month(container, get_scroll_container(), store);
}

async function navigate_calendar(store, direction) {
  if (store.is_loading) return;
  move_calendar_anchor(store, direction);
  const loaded = await load_calendar_visible_range(store, { position: 'start' });
  if (!loaded) return;
  sync_calendar_zoom_control(store);
  store.controller_started = true;
  schedule_calendar_viewport_evaluation(store);
}

function report_calendar_action_error(error) {
  set_status(`Unable to load calendar: ${error.message}`);
}

function wire_calendar_navigation(store) {
  sync_calendar_zoom_control(store);
  document.getElementById('calendar-prev')?.addEventListener('click', () => {
    navigate_calendar(store, -1).catch(report_calendar_action_error);
  });
  document.getElementById('calendar-next')?.addEventListener('click', () => {
    navigate_calendar(store, 1).catch(report_calendar_action_error);
  });
  const slider = document.getElementById('calendar-zoom-slider');
  slider?.addEventListener('input', () => {
    const value = clamp_number(Math.round(Number(slider.value || 0)), 0, 100);
    slider.setAttribute('aria-valuetext', calendar_zoom_label(value, calendar_range_for_zoom(store.anchor_date, value)));
  });
  slider?.addEventListener('change', () => set_calendar_zoom(store, slider.value, { snap: true }).catch(report_calendar_action_error));
  document.querySelectorAll('[data-calendar-zoom]').forEach((button) => {
    button.addEventListener('click', () => set_calendar_zoom(store, button.dataset.calendarZoom, { snap: false }).catch(report_calendar_action_error));
  });
}


export async function initialize_calendar_view(store = create_calendar_store()) {
  const container = document.getElementById('calendar-container');
  if (!container || store.initialized) return store;
  const scroll_container = get_scroll_container();

  set_status('');
  set_calendar_section_loading(true, 'Loading calendar...');
  try {
    const loaded = await load_calendar_visible_range(store, { position: 'none' });
    if (!loaded) return store;
  } catch (error) {
    set_status(`Unable to load calendar: ${error.message}`);
    return store;
  } finally {
    set_calendar_section_loading(false);
  }

  store.initialized = true;
  if (!store.initial_positioning_done) {
    scroll_to_today(container, scroll_container, store);
    store.initial_positioning_done = true;
  }
  update_current_month(container, scroll_container, store);
  store.controller_started = true;
  wire_day_modal(store);
  wire_calendar_navigation(store);
  const calendar_drag = wire_calendar_drag(container, store);
  container.addEventListener('click', (event) => {
    if (calendar_drag.should_suppress_click()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const day = event.target.closest('.calendar-day[data-date]');
    if (!day) return;
    const meal = event.target.closest('.calendar-line--meal');
    if (meal) {
      const { calendarDragType: kind, calendarDragId: id } = meal.dataset;
      store.on_nutrition?.({ kind, id: Number(id), date: day.dataset.date });
      return;
    }
    open_day_modal(store, day.dataset.date).catch((error) => set_status(error.message));
  });

  scroll_container?.addEventListener('scroll', () => {
    if (document.getElementById('calendar-view')?.hidden) return;
    clear_calendar_extension_error(store);
    schedule_calendar_viewport_evaluation(store);
  }, { passive: true });
  schedule_calendar_viewport_evaluation(store);
  return store;
}

export function refresh_calendar_view(store) {
  return repaint_calendar_dates(store);
}

function mounted_calendar_range(store) {
  if (!store?.loaded_sections?.length) return null;
  return {
    start: store.loaded_sections[0].start,
    end: store.loaded_sections[store.loaded_sections.length - 1].end,
  };
}

function month_from_date_string(value) {
  const date = parse_date_string(value);
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export async function reload_calendar_data(store, {
  fetch_range = fetch_calendar_data_result,
  repaint = repaint_calendar_dates,
} = {}) {
  const container = document.getElementById('calendar-container');
  if (!container || !store?.initialized) return false;
  const represented_range = mounted_calendar_range(store);
  if (!represented_range) return false;
  const generation = (store.data_refresh_generation || 0) + 1;
  const structure_generation = store.structure_generation || 0;
  const range_identity = `${represented_range.start}:${represented_range.end}`;
  store.data_refresh_generation = generation;
  clear_calendar_extension_error(store);
  set_status('Refreshing calendar...');
  document.getElementById('calendar-view')?.setAttribute('aria-busy', 'true');
  try {
    const result = await fetch_range(represented_range.start, represented_range.end, {
      covered_month_keys: calendar_month_keys(
        month_from_date_string(represented_range.start),
        month_from_date_string(represented_range.end),
      ),
    });
    const current_range = mounted_calendar_range(store);
    if (store.data_refresh_generation !== generation
      || store.structure_generation !== structure_generation
      || `${current_range?.start}:${current_range?.end}` !== range_identity) return false;
    commit_calendar_fetch_result(store, result, { replace: true });
    repaint(store);
    set_status('');
    return true;
  } catch (error) {
    if (store.data_refresh_generation === generation) set_status(`Unable to refresh calendar: ${error.message}`);
    throw error;
  } finally {
    if (store.data_refresh_generation === generation) {
      document.getElementById('calendar-view')?.removeAttribute('aria-busy');
    }
  }
}
