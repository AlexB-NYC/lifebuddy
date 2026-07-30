import {
  add_days_to_date_string,
  compare_date_strings,
  convert_zoned_datetime_to_app_timezone,
  to_local_date_string,
  to_local_time_string,
  weekday_date,
} from './date_utils.mjs';
import { parse_tag_names } from './tag_repository.mjs';
import { find_time_zone_suffix } from './timezone_lookup.mjs';
import { BUILTIN_TIME_ABSTRACTIONS, normalize_time_abstraction_alias } from './time_abstractions_repository.mjs';

const PREFIX_PATTERNS = [
  /^please\s+remind me to\s+/i,
  /^remind me to\s+/i,
  /^reminder to\s+/i,
  /^i need to\s+/i,
  /^need to\s+/i,
  /^don['’]?t forget to\s+/i,
  /^dont forget to\s+/i,
  /^remember to\s+/i,
  /^make sure i\s+/i,
  /^make sure to\s+/i,
  /^add todo\s+/i,
  /^todo\s+/i,
  /^add\s+(?:an?\s+|the\s+)?(?:todo|to-do|reminder|task)\s+/i,
  /^create\s+(?:an?\s+|the\s+)?(?:todo|to-do|reminder|task)\s+/i,
  /^put\s+(?:an?\s+|the\s+)?(?:todo|to-do|task)\s+/i,
  /^i have an?\s+/i,
  /^i['’]ve got an?\s+/i,
  /^i got an?\s+/i,
  /^i have to\s+/i,
  /^i['’]ve got to\s+/i,
  /^i need\s+/i,
  /^schedule\s+(?:an?\s+|the\s+)?/i,
  /^add\s+(?:an?\s+|the\s+)?(?:reminder|entry|note)?\s*/i,
  /^create\s+(?:an?\s+|the\s+)?(?:reminder|entry|note)?\s*/i,
  /^put\s+(?:an?\s+|the\s+)?(?:reminder|entry|note)\s+/i,
  /^set up\s+(?:an?\s+|the\s+)(?=call|meeting|appointment|reminder|entry|note)/i,
];
const TODO_INTENT_PATTERNS = [
  /^please\s+remind me to\s+/i,
  /^remind me to\s+/i,
  /^reminder to\s+/i,
  /^i need to\s+/i,
  /^need to\s+/i,
  /^don['’]?t forget to\s+/i,
  /^dont forget to\s+/i,
  /^remember to\s+/i,
  /^make sure to\s+/i,
  /^make sure i\s+/i,
  /^add todo\s+/i,
  /^todo\s+/i,
  /^add\s+(?:an?\s+|the\s+)?(?:todo|to-do|reminder|task)\s+/i,
  /^create\s+(?:an?\s+|the\s+)?(?:todo|to-do|reminder|task)\s+/i,
  /^put\s+(?:an?\s+|the\s+)?(?:todo|to-do|task)\s+/i,
];
const DEFAULT_ENTRY_ABSTRACTION = Object.freeze({
  id: 'default-morning',
  name: 'morning',
  aliases: ['morning'],
  start_time: '08:00',
  duration_minutes: 480,
});

const NUMBER_WORDS = new Map([
  ['zero', 0], ['one', 1], ['two', 2], ['three', 3], ['four', 4], ['five', 5],
  ['six', 6], ['seven', 7], ['eight', 8], ['nine', 9], ['ten', 10],
  ['eleven', 11], ['twelve', 12], ['thirteen', 13], ['fourteen', 14],
  ['fifteen', 15], ['sixteen', 16], ['seventeen', 17], ['eighteen', 18],
  ['nineteen', 19], ['twenty', 20], ['thirty', 30], ['forty', 40],
  ['fifty', 50], ['sixty', 60], ['ninety', 90],
]);

const TIME_LABELS = ['morning', 'afternoon', 'evening', 'tonight'];
const MERIDIEM_MARKER_PATTERN = '(?:a|p)(?:\\.?\\s*m\\.?)?';
const TOMORROW_PATTERN = /\b(?:tomorrow|tmrw|tmr|tmw)\b/i;
const WEEKDAY_ALIASES = [
  { weekday: 'sunday', aliases: ['sunday', 'sun'] },
  { weekday: 'monday', aliases: ['monday', 'mon'] },
  { weekday: 'tuesday', aliases: ['tuesday', 'tues', 'tue'] },
  { weekday: 'wednesday', aliases: ['wednesday', 'weds', 'wed'] },
  { weekday: 'thursday', aliases: ['thursday', 'thurs', 'thur', 'thu'] },
  { weekday: 'friday', aliases: ['friday', 'fri'] },
  { weekday: 'saturday', aliases: ['saturday', 'sat'] },
];

const MONTHS = new Map([
  ['january', 1], ['jan', 1],
  ['february', 2], ['feb', 2],
  ['march', 3], ['mar', 3],
  ['april', 4], ['apr', 4],
  ['may', 5],
  ['june', 6], ['jun', 6],
  ['july', 7], ['jul', 7],
  ['august', 8], ['aug', 8],
  ['september', 9], ['sep', 9], ['sept', 9],
  ['october', 10], ['oct', 10],
  ['november', 11], ['nov', 11],
  ['december', 12], ['dec', 12],
]);

const MONTH_NAME_PATTERN = '(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)';
const EXPLICIT_DATE_TOKEN_PATTERN = [
  '\\d{4}-\\d{2}-\\d{2}',
  `${MONTH_NAME_PATTERN}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?`,
  '\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?',
  '\\d{1,2}-\\d{1,2}(?:-\\d{2,4})?',
].map((pattern) => `(?:${pattern})`).join('|');

const EXPLICIT_TIME_PATTERN = new RegExp([
  '\\b(noon|midnight)\\b',
  `\\b(0?[1-9]|1[0-2])(?::([0-5]\\d))?\\s*(${MERIDIEM_MARKER_PATTERN})(?=\\s|[,.!?;:]|$)`,
  '\\b(0\\d|1[3-9]|2[0-3]):([0-5]\\d)\\b',
  '\\b(0?[1-9]|1[0-2]):([0-5]\\d)\\b',
  `\\b(@|(?:due|do)\\s+at|at|by)\\s*(0?[1-9]|1[0-2])(?!\\s*(?::|${MERIDIEM_MARKER_PATTERN}))(?=\\s|[,.!?]|$)`,
].join('|'), 'gi');
const RELATIVE_QUANTITY_PATTERN = '(?:\\d+(?:\\.\\d+)?|an?|[a-z]+(?:[-\\s]+[a-z]+)*)';

function pad2(value) {
  return String(value).padStart(2, '0');
}

function clean_spaces(value) {
  return String(value || '')
    .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function strip_prefix(input) {
  let next = clean_spaces(input);
  for (let index = 0; index < 5; index += 1) {
    const before = next;
    for (const pattern of PREFIX_PATTERNS) next = next.replace(pattern, '');
    next = clean_spaces(next);
    if (next === before) break;
  }
  return next;
}

function has_action_prefix(input) {
  const text = clean_spaces(input);
  return PREFIX_PATTERNS.some((pattern) => pattern.test(text));
}

export function classify_entry_type(input) {
  const text = clean_spaces(input);
  return TODO_INTENT_PATTERNS.some((pattern) => pattern.test(text)) ? 'todo' : 'event';
}

function number_value(text) {
  const value = clean_spaces(text).toLowerCase();
  if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value);
  if (value === 'a' || value === 'an') return 1;
  if (value === 'half') return 0.5;
  if (NUMBER_WORDS.has(value)) return NUMBER_WORDS.get(value);
  const parts = value.split(/[-\s]+/).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => NUMBER_WORDS.has(part))) {
    return parts.reduce((sum, part) => sum + NUMBER_WORDS.get(part), 0);
  }
  return null;
}

function parse_duration_minutes(text) {
  const value = clean_spaces(text).toLowerCase();
  if (value === 'all day') return 24 * 60;
  if (value === 'half an hour' || value === 'half hour') return 30;

  const compact = value.match(/^(\d+(?:\.\d+)?)h(?:\s*(\d+(?:\.\d+)?)m)?$/i);
  if (compact) return Math.round((Number(compact[1]) * 60) + Number(compact[2] || 0));

  const hour_minute = value.match(/^(.+?)\s+hours?\s+(.+?)\s+(?:minutes?|mins?)$/i);
  if (hour_minute) {
    const hours = number_value(hour_minute[1]);
    const minutes = number_value(hour_minute[2]);
    if (hours != null && minutes != null) return Math.round((hours * 60) + minutes);
  }

  const hours = value.match(/^(.+?)\s*(?:hours?|hrs?)$/i);
  if (hours) {
    const parsed = number_value(hours[1]);
    if (parsed != null) return Math.round(parsed * 60);
  }

  const minutes = value.match(/^(.+?)\s*(?:minutes?|mins?|min|m)$/i);
  if (minutes) {
    const parsed = number_value(minutes[1]);
    if (parsed != null) return Math.round(parsed);
  }

  return null;
}

function extract_duration(input) {
  const text = clean_spaces(input);
  const pattern = /\bfor\s+((?:all day)|(?:half an hour)|(?:half hour)|(?:(?:\d+(?:\.\d+)?|[a-z-]+|an?)\s*(?:hours?|hrs?|h)(?:\s+(?:\d+(?:\.\d+)?|[a-z-]+)\s*(?:minutes?|mins?|min|m))?)|(?:(?:\d+(?:\.\d+)?|[a-z-]+|an?)\s*(?:minutes?|mins?|min|m)))\b/i;
  const match = text.match(pattern);
  if (!match) return { text, duration_minutes: null, fragment: null };
  const duration_minutes = parse_duration_minutes(match[1]);
  if (!duration_minutes) return { text, duration_minutes: null, fragment: null };
  return {
    text: clean_spaces(`${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`),
    duration_minutes,
    fragment: match[0],
  };
}

function time_to_minutes(time) {
  const [hour, minute] = String(time || '').split(':').map(Number);
  return (hour * 60) + minute;
}

function clock_time_from_parts(hour, minute, meridiem = null) {
  let next_hour = Number(hour);
  const next_minute = Number(minute || 0);
  if (!Number.isInteger(next_hour) || !Number.isInteger(next_minute)) return null;
  if (meridiem) {
    const marker = meridiem.toLowerCase()[0];
    if (marker === 'p' && next_hour < 12) next_hour += 12;
    if (marker === 'a' && next_hour === 12) next_hour = 0;
  }
  if (next_hour < 0 || next_hour > 23 || next_minute < 0 || next_minute > 59) return null;
  return `${pad2(next_hour)}:${pad2(next_minute)}`;
}

function parse_range_clock(text, meridiem_hint = null) {
  const value = clean_spaces(text);
  if (/^noon$/i.test(value)) return { time: '12:00', ambiguous: false };
  if (/^midnight$/i.test(value)) return { time: '00:00', ambiguous: false };
  const meridiem = value.match(/^(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*(a|p|am|pm|a\.m\.|p\.m\.)$/i);
  if (meridiem) return { time: clock_time_from_parts(meridiem[1], meridiem[2], meridiem[3]), ambiguous: false };
  const twenty_four = value.match(/^(0?\d|1\d|2[0-3]):([0-5]\d)$/);
  if (twenty_four && Number(twenty_four[1]) > 12) return { time: clock_time_from_parts(twenty_four[1], twenty_four[2]), ambiguous: false };
  const ambiguous = value.match(/^(0?[1-9]|1[0-2])(?::([0-5]\d))?$/);
  if (!ambiguous) return null;
  return {
    time: meridiem_hint ? clock_time_from_parts(ambiguous[1], ambiguous[2], meridiem_hint) : clock_time_from_parts(ambiguous[1], ambiguous[2]),
    ambiguous: !meridiem_hint,
  };
}

function range_date_fragment(input) {
  const lower = clean_spaces(input).toLowerCase();
  if (!lower) return null;
  const weekday = WEEKDAY_ALIASES.flatMap((day) => day.aliases).find((alias) => lower === alias);
  if (weekday) return lower;
  if (['today', 'tomorrow', 'tmrw', 'tmr', 'tmw', 'tonight'].includes(lower)) return lower;
  return null;
}

function extract_time_range(input) {
  const text = clean_spaces(input);
  const patterns = [
    /\b((?:today|tonight|tomorrow|tmrw|tmr|tmw|sunday|sun|monday|mon|tuesday|tues|tue|wednesday|weds|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat))\s+from\s+(.+?)\s+to\s+(.+?)(?=\s+for\b|$)/i,
    /\bfrom\s+((?:today|tonight|tomorrow|tmrw|tmr|tmw|sunday|sun|monday|mon|tuesday|tues|tue|wednesday|weds|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat))\s+(.+?)\s+to\s+(.+?)(?=\s+for\b|$)/i,
    /\bfrom\s+(.+?)\s+to\s+(.+?)(?=\s+for\b|$)/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const has_date_prefix = match.length === 4;
    const date_fragment = has_date_prefix && range_date_fragment(match[1]) ? match[1] : null;
    const start_text = has_date_prefix ? match[2] : match[1];
    const end_text = has_date_prefix ? match[3] : match[2];
    const end_meridiem = end_text.match(/\b(a|p|am|pm|a\.m\.|p\.m\.)$/i)?.[1] || null;
    const start = parse_range_clock(start_text, end_meridiem);
    const end = parse_range_clock(end_text);
    if (!start?.time || !end?.time) continue;
    const duration_minutes = Math.max(0, time_to_minutes(end.time) - time_to_minutes(start.time));
    return {
      text: clean_spaces(`${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`),
      fragment: match[0],
      date_fragment,
      start_time: start.time,
      end_time: end.time,
      duration_minutes: duration_minutes || null,
      needs_meridiem: start.ambiguous || end.ambiguous,
    };
  }

  return null;
}

function cleanup_tag_fragment(input) {
  return clean_spaces(input)
    .replace(/^[,.;:!?]+|[,.;:!?]+$/g, '')
    .replace(/^the\s+/i, '')
    .replace(/\s+project\s*$/i, '')
    .replace(/[,.;:!?]+$/g, '')
    .trim();
}

function split_trailing_due_phrase_from_tag(input) {
  const text = clean_spaces(input);
  if (!text) return { tag_text: text, due_phrase: '' };

  const meridiem_time = `(?:noon|midnight|(?:0?[1-9]|1[0-2])(?::[0-5]\\d)?\\s*${MERIDIEM_MARKER_PATTERN})`;
  const relative_date = '(?:today|tonight|tomorrow|tmrw|tmr|tmw)';
  const relative_offset = `(?:(?:the\\s+)?day\\s+after\\s+tomorrow|in\\s+${RELATIVE_QUANTITY_PATTERN}\\s+(?:days?|weeks?|hours?|hrs?|minutes?|mins?|min|m)(?:\\s+${RELATIVE_QUANTITY_PATTERN}\\s+(?:minutes?|mins?|min|m))?|${RELATIVE_QUANTITY_PATTERN}\\s+(?:days?|weeks?|hours?|hrs?|minutes?|mins?|min|m)(?:\\s+${RELATIVE_QUANTITY_PATTERN}\\s+(?:minutes?|mins?|min|m))?\\s+from\\s+now)`;
  const time_due_pattern = new RegExp(`\\s+((?:by|at|(?:due|do)\\s+at)\\s+${meridiem_time})`, 'gi');
  let time_due_match = null;
  for (const match of text.matchAll(time_due_pattern)) time_due_match = match;
  if (time_due_match) {
    const due_start_index = time_due_match.index + time_due_match[0].indexOf(time_due_match[1]);
    const due_time_end_index = due_start_index + time_due_match[1].length;
    const timezone_suffix = find_time_zone_suffix(text, due_time_end_index, {});
    const due_end_index = timezone_suffix ? timezone_suffix.end_index : due_time_end_index;
    if (!text.slice(due_end_index).trim()) {
      const tag_text = clean_spaces(text.slice(0, time_due_match.index));
      if (tag_text) {
        return {
          tag_text,
          due_phrase: clean_spaces(text.slice(due_start_index, due_end_index)),
        };
      }
    }
  }

  const patterns = [
    new RegExp(`\\s+((?:by|at|(?:due|do)\\s+at)\\s+${meridiem_time}(?:\\s+${relative_date})?)\\s*$`, 'i'),
    new RegExp(`\\s+((?:by|on)\\s+${relative_date})\\s*$`, 'i'),
    new RegExp(`\\s+(${relative_offset})\\s*$`, 'i'),
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const tag_text = clean_spaces(text.slice(0, match.index));
    if (!tag_text) continue;
    return {
      tag_text,
      due_phrase: clean_spaces(match[1]),
    };
  }

  return { tag_text: text, due_phrase: '' };
}

function extract_for_tag(input) {
  const matches = [...input.matchAll(/\bfor\b/gi)];
  if (!matches.length) return { text: input, tags: [] };

  const match = matches[matches.length - 1];
  const raw_tag = input.slice(match.index + match[0].length);
  if (!raw_tag.trim()) return { text: input, tags: [] };

  const split_tag = split_trailing_due_phrase_from_tag(raw_tag);
  const tag_names = parse_tag_names(cleanup_tag_fragment(split_tag.tag_text), { strip_trailing_project: true });
  return {
    text: clean_spaces([input.slice(0, match.index), split_tag.due_phrase].filter(Boolean).join(' ')),
    tags: tag_names,
  };
}

function escape_regex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function is_valid_date_parts(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function date_string_from_parts(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function local_year(options) {
  return Number(to_local_date_string(options.now || new Date(), options.timezone).slice(0, 4));
}

function upcoming_explicit_date({ year, month, day }, options) {
  const today = to_local_date_string(options.now || new Date(), options.timezone);
  let resolved_year = year || local_year(options);
  if (!is_valid_date_parts(resolved_year, month, day)) return null;

  let due_date = date_string_from_parts(resolved_year, month, day);
  if (!year && compare_date_strings(due_date, today) < 0) {
    resolved_year += 1;
    if (!is_valid_date_parts(resolved_year, month, day)) return null;
    due_date = date_string_from_parts(resolved_year, month, day);
  }
  return due_date;
}

function explicit_date_parts(input) {
  const text = clean_spaces(input);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    return {
      year: Number(iso[1]),
      month: Number(iso[2]),
      day: Number(iso[3]),
      has_explicit_year: true,
    };
  }

  const month_date = text.match(new RegExp(`^(${MONTH_NAME_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?$`, 'i'));
  if (month_date) {
    return {
      year: month_date[3] ? Number(month_date[3]) : null,
      month: MONTHS.get(month_date[1].toLowerCase()),
      day: Number(month_date[2]),
      has_explicit_year: !!month_date[3],
    };
  }

  const numeric = text.match(/^(\d{1,2})([/-])(\d{1,2})(?:\2(\d{2,4}))?$/);
  if (!numeric) return null;
  let year = numeric[4] ? Number(numeric[4]) : null;
  if (year && year < 100) year += 2000;
  return {
    year,
    month: Number(numeric[1]),
    day: Number(numeric[3]),
    has_explicit_year: !!numeric[4],
  };
}

function compare_month_day(left, right) {
  if (left.month !== right.month) return left.month - right.month;
  return left.day - right.day;
}

function resolve_range_start_date(start_parts, end_parts, options) {
  if (start_parts.has_explicit_year || !end_parts.has_explicit_year) {
    return upcoming_explicit_date(start_parts, options);
  }

  const year = compare_month_day(start_parts, end_parts) <= 0
    ? end_parts.year
    : end_parts.year - 1;
  if (!is_valid_date_parts(year, start_parts.month, start_parts.day)) return null;
  return date_string_from_parts(year, start_parts.month, start_parts.day);
}

function resolve_range_end_date(parts, start_date) {
  if (parts.has_explicit_year) {
    if (!is_valid_date_parts(parts.year, parts.month, parts.day)) return null;
    return date_string_from_parts(parts.year, parts.month, parts.day);
  }

  let year = Number(start_date.slice(0, 4));
  const [, start_month, start_day] = start_date.split('-').map(Number);
  if (compare_month_day(parts, { month: start_month, day: start_day }) < 0) {
    year += 1;
  }
  if (!is_valid_date_parts(year, parts.month, parts.day)) return null;
  return date_string_from_parts(year, parts.month, parts.day);
}

function extract_date_range(input, options) {
  const text = clean_spaces(input);
  const pattern = new RegExp(
    `\\bfrom\\s+(${EXPLICIT_DATE_TOKEN_PATTERN})\\s+to\\s+(${EXPLICIT_DATE_TOKEN_PATTERN})(?![\\w/-])`,
    'i',
  );
  const match = text.match(pattern);
  if (!match) return null;

  const start_parts = explicit_date_parts(match[1]);
  const end_parts = explicit_date_parts(match[2]);
  const start_date = start_parts && end_parts
    ? resolve_range_start_date(start_parts, end_parts, options)
    : null;
  const end_date = start_date && end_parts ? resolve_range_end_date(end_parts, start_date) : null;
  if (!start_date || !end_date) {
    throw new Error('Use valid dates for the event range.');
  }
  if (compare_date_strings(end_date, start_date) < 0) {
    throw new Error('End date must be on or after start date.');
  }

  return {
    text: clean_spaces(`${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`),
    fragment: match[0],
    start_date,
    end_date,
  };
}

function detect_explicit_date(input, options) {
  const iso = input.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    const due_date = upcoming_explicit_date({
      year: Number(iso[1]),
      month: Number(iso[2]),
      day: Number(iso[3]),
    }, options);
    if (due_date) return { due_date, fragment: iso[0] };
  }

  const month_date = input.match(/\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/i);
  if (month_date) {
    const due_date = upcoming_explicit_date({
      year: month_date[3] ? Number(month_date[3]) : null,
      month: MONTHS.get(month_date[1].toLowerCase()),
      day: Number(month_date[2]),
    }, options);
    if (due_date) return { due_date, fragment: month_date[0] };
  }

  const numeric = input.match(/(?:^|[^\w/-])((\d{1,2})([/-])(\d{1,2})(?:\3(\d{2,4}))?)(?![\w/-])/);
  if (numeric) {
    let year = numeric[5] ? Number(numeric[5]) : null;
    if (year && year < 100) year += 2000;
    const due_date = upcoming_explicit_date({
      year,
      month: Number(numeric[2]),
      day: Number(numeric[4]),
    }, options);
    if (due_date) return { due_date, fragment: numeric[1] };
  }

  return null;
}

function weekday_alias_pattern(aliases) {
  return aliases
    .slice()
    .sort((left, right) => right.length - left.length)
    .map((alias) => escape_regex(alias))
    .join('|');
}

function bare_weekday_alias_has_temporal_context(input, match) {
  const suffix = input.slice(match.index + match[0].length);
  return /^\s*(?:[,.;:!?]\s*)?(?:$|(?:at|by|@)\b|noon\b|midnight\b|(?:0?[1-9]|1[0-2])(?::[0-5]\d)?\s*(?:a|p)(?:\.?\s*m\.?)?\b|(?:morning|afternoon|evening|tonight)\b)/i.test(suffix);
}

function detect_relative_date(input, options) {
  const timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const today = to_local_date_string(now, timezone);

  const explicit = detect_explicit_date(input, { timezone, now });
  if (explicit) return explicit;

  if (/\btoday\b/i.test(input)) return { due_date: today, fragment: 'today' };
  if (/\btonight\b/i.test(input)) return { due_date: today, fragment: 'tonight' };
  const day_after_tomorrow = input.match(/\b(?:the\s+)?day\s+after\s+tomorrow\b/i);
  if (day_after_tomorrow) {
    return { due_date: add_days_to_date_string(today, 2), fragment: day_after_tomorrow[0] };
  }
  const calendar_offset = detect_relative_offset(input, { timezone, now });
  if (calendar_offset?.kind === 'calendar') {
    return { due_date: calendar_offset.due_date, fragment: calendar_offset.fragment };
  }
  const tomorrow = input.match(TOMORROW_PATTERN);
  if (tomorrow) {
    return { due_date: add_days_to_date_string(today, 1), fragment: tomorrow[0] };
  }

  for (const weekday_info of WEEKDAY_ALIASES) {
    const aliases = weekday_alias_pattern(weekday_info.aliases);
    const next_pattern = new RegExp(`\\bnext\\s+(${aliases})\\b`, 'i');
    const next_match = input.match(next_pattern);
    if (next_match) {
      return {
        due_date: weekday_date(weekday_info.weekday, { timezone, now, force_next_week: true }),
        fragment: next_match[0],
      };
    }

    const this_pattern = new RegExp(`\\bthis\\s+(${aliases})\\b`, 'i');
    const this_match = input.match(this_pattern);
    if (this_match) {
      return {
        due_date: weekday_date(weekday_info.weekday, { timezone, now, allow_today: true }),
        fragment: this_match[0],
      };
    }

    const weekday_pattern = new RegExp(`\\b(?:(?:by|on)\\s+)?(${aliases})\\b`, 'i');
    const weekday_match = input.match(weekday_pattern);
    if (weekday_match) {
      const matched_alias = weekday_match[1].toLowerCase();
      const has_date_connector = /^(?:by|on)\s+/i.test(weekday_match[0]);
      const is_short_alias = matched_alias !== weekday_info.weekday;
      if (is_short_alias && !has_date_connector && !bare_weekday_alias_has_temporal_context(input, weekday_match)) {
        continue;
      }
      return {
        due_date: weekday_date(weekday_info.weekday, { timezone, now, allow_today: true }),
        fragment: weekday_match[0],
      };
    }
  }

  return { due_date: null, fragment: null };
}

function parse_positive_quantity(text, { integer = false } = {}) {
  const parsed = number_value(text);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  if (integer && !Number.isInteger(parsed)) return null;
  return parsed;
}

function elapsed_time_info(minutes, fragment, options) {
  const app_timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const due = new Date(now.getTime() + (minutes * 60000));
  const due_date = to_local_date_string(due, app_timezone);
  const due_time = to_local_time_string(due, app_timezone);
  return {
    due_date,
    due_time,
    due_at: `${due_date}T${due_time}`,
    due_at_utc: due.toISOString(),
    source_timezone: app_timezone,
    source_due_time: fragment,
    time_was_converted: false,
    needs_timezone: false,
    ambiguous_timezone: null,
    needs_meridiem: false,
    ambiguous_time: null,
  };
}

function detect_relative_offset(input, options) {
  const timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const today = to_local_date_string(now, timezone);
  const unit_pattern = '(days?|weeks?|hours?|hrs?|minutes?|mins?|min|m)';
  const in_pattern = new RegExp(`\\bin\\s+(${RELATIVE_QUANTITY_PATTERN})\\s+${unit_pattern}(?:\\s+(${RELATIVE_QUANTITY_PATTERN})\\s+(minutes?|mins?|min|m))?\\b`, 'i');
  const from_now_pattern = new RegExp(`\\b(${RELATIVE_QUANTITY_PATTERN})\\s+${unit_pattern}(?:\\s+(${RELATIVE_QUANTITY_PATTERN})\\s+(minutes?|mins?|min|m))?\\s+from\\s+now\\b`, 'i');
  const match = input.match(in_pattern) || input.match(from_now_pattern);
  if (!match) return null;

  const quantity = parse_positive_quantity(match[1], { integer: /^(?:days?|weeks?)$/i.test(match[2]) });
  if (quantity == null) return null;
  const unit = match[2].toLowerCase();
  const extra_minutes = match[3] ? parse_positive_quantity(match[3], { integer: false }) : 0;
  if (match[3] && extra_minutes == null) return null;

  if (/^weeks?$/.test(unit)) {
    return { kind: 'calendar', due_date: add_days_to_date_string(today, quantity * 7), fragment: match[0] };
  }
  if (/^days?$/.test(unit)) {
    return { kind: 'calendar', due_date: add_days_to_date_string(today, quantity), fragment: match[0] };
  }
  if (/^(?:hours?|hrs?)$/.test(unit)) {
    return { kind: 'elapsed', ...elapsed_time_info(Math.round((quantity * 60) + extra_minutes), match[0], { timezone, now }), fragment: match[0] };
  }
  if (/^(?:minutes?|mins?|min|m)$/.test(unit)) {
    return { kind: 'elapsed', ...elapsed_time_info(Math.round(quantity + extra_minutes), match[0], { timezone, now }), fragment: match[0] };
  }
  return null;
}

function detect_time_label(input) {
  for (const label of TIME_LABELS) {
    if (new RegExp(`\\b${label}\\b`, 'i').test(input)) return label;
  }
  return null;
}

function parser_time_abstractions(abstractions = BUILTIN_TIME_ABSTRACTIONS) {
  return (abstractions || [])
    .filter((item) => item?.is_enabled !== false)
    .map((item) => {
      const name = normalize_time_abstraction_alias(item.name);
      const aliases = Array.isArray(item.aliases) ? item.aliases : String(item.aliases || '').split(',');
      return {
        id: item.id || null,
        name,
        aliases: [...new Set([name, ...aliases.map(normalize_time_abstraction_alias)].filter(Boolean))],
        start_time: item.start_time,
        duration_minutes: Number(item.duration_minutes),
      };
    })
    .filter((item) => item.name && /^\d{2}:\d{2}$/.test(item.start_time) && Number.isInteger(item.duration_minutes) && item.duration_minutes > 0);
}

function alias_match_pattern(alias) {
  const escaped = escape_regex(alias).replace(/\\ /g, '\\s+');
  const prefixed = alias.includes(' ') ? escaped : `(?:(?:this|tomorrow)\\s+)?${escaped}`;
  return new RegExp(`(^|[^A-Za-z0-9])(${prefixed})(?=$|[^A-Za-z0-9])`, 'i');
}

function has_time_abstraction_context(alias, input, match) {
  if (alias !== 'lunch') return true;
  const fragment = String(match?.[2] || '').toLowerCase();
  if (/\b(?:this|tomorrow)\s+lunch\b/.test(fragment)) return true;
  const before = input.slice(0, match.index + match[1].length).toLowerCase();
  return /\b(?:at|around|by|during)\s+$/.test(before);
}

function detect_time_abstraction(input, abstractions = BUILTIN_TIME_ABSTRACTIONS) {
  const candidates = [];
  for (const abstraction of parser_time_abstractions(abstractions)) {
    for (const alias of abstraction.aliases) {
      candidates.push({ abstraction, alias });
    }
  }
  candidates.sort((left, right) => right.alias.length - left.alias.length);

  for (const candidate of candidates) {
    const match = input.match(alias_match_pattern(candidate.alias));
    if (!match) continue;
    const before = input.slice(0, match.index + match[1].length).toLowerCase();
    if (/\b(?:before|after)\s+$/.test(before)) continue;
    if (!has_time_abstraction_context(candidate.alias, input, match)) continue;
    return {
      ...candidate.abstraction,
      fragment: match[2],
    };
  }
  return null;
}

function parse_time_match(match) {
  if (match[1]) {
    return match[1].toLowerCase() === 'noon'
      ? { time: '12:00', source_due_time: 'noon' }
      : { time: '00:00', source_due_time: 'midnight' };
  }

  if (match[4]) {
    let hour = Number(match[2]);
    const minute = Number(match[3] || '0');
    const meridiem = match[4].toLowerCase();
    if (meridiem.startsWith('a') && hour === 12) hour = 0;
    if (meridiem.startsWith('p') && hour !== 12) hour += 12;
    return { time: `${pad2(hour)}:${pad2(minute)}`, source_due_time: clean_spaces(match[0]) };
  }

  if (match[5]) {
    return {
      time: `${pad2(Number(match[5]))}:${pad2(Number(match[6]))}`,
      source_due_time: clean_spaces(match[0]),
    };
  }

  if (match[7]) {
    return {
      time: `${pad2(Number(match[7]))}:${pad2(Number(match[8]))}`,
      source_due_time: clean_spaces(match[0]),
      is_ambiguous_meridiem: true,
      hour12: Number(match[7]),
      minute: Number(match[8]),
    };
  }

  return {
    time: `${pad2(Number(match[10]))}:00`,
    source_due_time: clean_spaces(match[0]),
    is_ambiguous_meridiem: true,
    hour12: Number(match[10]),
    minute: 0,
  };
}

function time_from_meridiem(hour12, minute, meridiem) {
  let hour = Number(hour12);
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (meridiem === 'pm' && hour !== 12) hour += 12;
  return `${pad2(hour)}:${pad2(minute || 0)}`;
}

function time_from_meridiem_phrase(hour12, minute, period) {
  if (period === 'morning') return time_from_meridiem(hour12, minute, 'am');
  if (period === 'night' && Number(hour12) === 12) return `${pad2(0)}:${pad2(minute || 0)}`;
  return time_from_meridiem(hour12, minute, 'pm');
}

function find_meridiem_phrase_suffix(input, end_index) {
  const suffix = input.slice(end_index);
  const patterns = [
    { period: 'morning', pattern: /^[\s,]*(?:(?:in\s+the|this|tomorrow)\s+)?morning\b/i },
    { period: 'afternoon', pattern: /^[\s,]*(?:(?:in\s+the|this|tomorrow)\s+)?afternoon\b/i },
    { period: 'evening', pattern: /^[\s,]*(?:(?:in\s+the|this|tomorrow)\s+)?evening\b/i },
    { period: 'night', pattern: /^[\s,]*(?:at\s+night|in\s+the\s+night|tonight)\b/i },
  ];

  for (const item of patterns) {
    const match = suffix.match(item.pattern);
    if (!match) continue;
    return {
      period: item.period,
      raw: match[0],
      end_index: end_index + match[0].length,
    };
  }

  return null;
}

function ambiguous_meridiem_options(candidate, source_date, app_timezone) {
  return ['am', 'pm'].map((meridiem) => ({
    ...candidate,
    selected_meridiem: meridiem,
    ...convert_zoned_datetime_to_app_timezone({
      date: source_date,
      time: time_from_meridiem(candidate.hour12, candidate.minute, meridiem),
      source_timezone: candidate.source_timezone,
      app_timezone,
    }),
  }));
}

function select_next_ambiguous_occurrence(candidate, source_date, app_timezone, now) {
  const options = ambiguous_meridiem_options(candidate, source_date, app_timezone)
    .sort((left, right) => left.due_at_utc.localeCompare(right.due_at_utc));
  return options.find((item) => new Date(item.due_at_utc).getTime() > now.getTime()) || options[options.length - 1];
}

function pending_ambiguous_time(candidate, source_date) {
  return {
    hour12: candidate.hour12,
    minute: candidate.minute,
    source_timezone: candidate.source_timezone,
    has_explicit_timezone: candidate.has_explicit_timezone,
    source_due_time: candidate.source_due_time,
    source_date,
  };
}

function find_time_removal_fragment(input, start_index, end_index, timezone_raw) {
  const prefix = input.slice(Math.max(0, start_index - 24), start_index);
  const connector = prefix.match(/(?:,\s*)?(?:@|\b(?:due|do)\s+at|\bat|\bby)\s*$/i);
  const comma = prefix.match(/,\s*$/);
  const remove_start = connector
    ? start_index - connector[0].length
    : comma
      ? start_index - comma[0].length
      : start_index;
  return {
    raw: input.slice(remove_start, end_index + (timezone_raw ? timezone_raw.length : 0)),
    interpreted_do_at: /do\s+at\s*$/i.test(prefix),
    has_explicit_connector: !!connector,
  };
}

function extract_time_candidates(input, app_timezone, options = {}) {
  const candidates = [];
  const pattern = new RegExp(EXPLICIT_TIME_PATTERN);
  let match = pattern.exec(input);

  while (match) {
    const parsed = parse_time_match(match);
    const meridiem_phrase = parsed.is_ambiguous_meridiem
      ? find_meridiem_phrase_suffix(input, pattern.lastIndex)
      : null;
    const time_end_index = meridiem_phrase?.end_index || pattern.lastIndex;
    const timezone = find_time_zone_suffix(input, time_end_index, {
      resolved_time_zone: options.resolved_time_zone,
    });
    const removal = find_time_removal_fragment(input, match.index, time_end_index, timezone?.raw);
    const ambiguous_timezone = timezone?.lookup?.status === 'ambiguous' ? {
      raw: timezone.raw,
      alias: timezone.alias,
      label: timezone.lookup.label,
      options: timezone.lookup.options,
    } : null;
    const inferred_time = meridiem_phrase
      ? time_from_meridiem_phrase(parsed.hour12, parsed.minute, meridiem_phrase.period)
      : null;
    candidates.push({
      time: inferred_time || parsed.time,
      source_due_time: meridiem_phrase
        ? clean_spaces(`${parsed.source_due_time} ${meridiem_phrase.raw}`)
        : parsed.source_due_time,
      source_timezone: timezone?.timezone || app_timezone,
      has_explicit_timezone: !!timezone?.timezone,
      has_timezone_phrase: !!timezone,
      ambiguous_timezone,
      is_ambiguous_meridiem: !!parsed.is_ambiguous_meridiem && !meridiem_phrase,
      hour12: parsed.hour12 || null,
      minute: parsed.minute ?? null,
      fragment: removal.raw,
      interpreted_do_at: removal.interpreted_do_at || /^do\s+at\b/i.test(parsed.source_due_time),
      is_named_time: !!match[1],
      has_explicit_connector: removal.has_explicit_connector,
    });
    pattern.lastIndex = timezone?.end_index || time_end_index;
    match = pattern.exec(input);
  }

  const has_connector_qualified_time = candidates.some((candidate) => candidate.has_explicit_connector);
  return has_connector_qualified_time
    ? candidates.filter((candidate) => !candidate.is_named_time || candidate.has_explicit_connector)
    : candidates;
}

function resolve_time_candidates(candidates, date_info, options, parser_warnings) {
  if (!candidates.length) return null;

  const app_timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const today = to_local_date_string(now, app_timezone);
  const tomorrow = add_days_to_date_string(today, 1);

  const timezone_pending = candidates.find((candidate) => candidate.ambiguous_timezone);
  if (timezone_pending) {
    return {
      due_date: date_info.due_date,
      due_time: null,
      due_at: null,
      due_at_utc: null,
      source_timezone: null,
      source_due_time: timezone_pending.source_due_time,
      time_was_converted: false,
      needs_timezone: true,
      ambiguous_timezone: timezone_pending.ambiguous_timezone,
      needs_meridiem: false,
      ambiguous_time: null,
    };
  }

  const converted = candidates.map((candidate) => {
    if (candidate.is_ambiguous_meridiem) {
      const source_today = to_local_date_string(now, candidate.source_timezone);
      if (date_info.due_date) {
        if (date_info.due_date !== source_today) {
          return {
            ...candidate,
            due_date: date_info.due_date,
            due_time: null,
            due_at: null,
            due_at_utc: null,
            needs_meridiem: true,
            ambiguous_time: pending_ambiguous_time(candidate, date_info.due_date),
          };
        }

        return {
          ...select_next_ambiguous_occurrence(candidate, date_info.due_date, app_timezone, now),
          assumed_date: null,
        };
      }

      const selected_today = select_next_ambiguous_occurrence(candidate, source_today, app_timezone, now);
      if (new Date(selected_today.due_at_utc).getTime() > now.getTime()) {
        return {
          ...selected_today,
          assumed_date: selected_today.due_date === today ? 'today' : selected_today.due_date === tomorrow ? 'tomorrow' : selected_today.due_date,
        };
      }

      const source_tomorrow = add_days_to_date_string(source_today, 1);
      const selected_tomorrow = ambiguous_meridiem_options(candidate, source_tomorrow, app_timezone)[0];
      return {
        ...selected_tomorrow,
        assumed_date: selected_tomorrow.due_date === today ? 'today' : selected_tomorrow.due_date === tomorrow ? 'tomorrow' : selected_tomorrow.due_date,
      };
    }

    if (date_info.due_date) {
      return {
        ...candidate,
        assumed_date: null,
        ...convert_zoned_datetime_to_app_timezone({
          date: date_info.due_date,
          time: candidate.time,
          source_timezone: candidate.source_timezone,
          app_timezone,
        }),
      };
    }

    const source_today = to_local_date_string(now, candidate.source_timezone);
    const source_dates = [
      add_days_to_date_string(source_today, -1),
      source_today,
      add_days_to_date_string(source_today, 1),
      add_days_to_date_string(source_today, 2),
    ];
    const possible = source_dates
      .map((date) => ({
        ...candidate,
        ...convert_zoned_datetime_to_app_timezone({
          date,
          time: candidate.time,
          source_timezone: candidate.source_timezone,
          app_timezone,
        }),
      }))
      .sort((left, right) => left.due_at_utc.localeCompare(right.due_at_utc));
    const selected = possible.find((item) => new Date(item.due_at_utc).getTime() > now.getTime()) || possible[possible.length - 1];
    return {
      ...selected,
      assumed_date: selected.due_date === today ? 'today' : selected.due_date === tomorrow ? 'tomorrow' : selected.due_date,
    };
  });

  const pending = converted.find((candidate) => candidate.needs_meridiem);
  if (pending) {
    return {
      due_date: pending.due_date,
      due_time: null,
      due_at: null,
      due_at_utc: null,
      source_timezone: pending.source_timezone,
      source_due_time: pending.source_due_time,
      time_was_converted: pending.source_timezone !== app_timezone,
      needs_meridiem: true,
      ambiguous_time: pending.ambiguous_time,
    };
  }

  const unique_app_times = new Set(converted.map((candidate) => `${candidate.due_date} ${candidate.due_time}`));
  const app_timezone_candidate = converted.find((candidate) => candidate.source_timezone === app_timezone);
  const selected = app_timezone_candidate || converted[0];

  if (unique_app_times.size > 1) {
    parser_warnings.push(`Multiple time mentions conflict; used ${selected.due_date} ${selected.due_time} ${app_timezone}.`);
  }

  if (!date_info.due_date && selected.assumed_date) {
    parser_warnings.push(`No date supplied; assumed ${selected.assumed_date}.`);
  }

  return {
    due_date: selected.due_date,
    due_time: selected.due_time,
    due_at: selected.due_at,
    due_at_utc: selected.due_at_utc,
    source_timezone: selected.source_timezone,
    source_due_time: selected.source_due_time,
    time_was_converted: selected.source_timezone !== app_timezone,
    needs_timezone: false,
    ambiguous_timezone: null,
    needs_meridiem: false,
    ambiguous_time: null,
  };
}

function abstraction_due_date(abstraction, date_info, options = {}) {
  if (date_info.due_date) return date_info.due_date;
  const app_timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const today = to_local_date_string(now, app_timezone);
  const start = convert_zoned_datetime_to_app_timezone({
    date: today,
    time: abstraction.start_time,
    source_timezone: app_timezone,
    app_timezone,
  });
  const end = new Date(new Date(start.due_at_utc).getTime() + (abstraction.duration_minutes * 60000));
  return now.getTime() < end.getTime() ? today : add_days_to_date_string(today, 1);
}

function abstraction_time_info(abstraction, date_info, options = {}) {
  if (!abstraction) return null;
  return {
    due_date: abstraction_due_date(abstraction, date_info, options),
    due_time: abstraction.name,
    due_at: null,
    due_at_utc: null,
    source_timezone: options.timezone || 'America/Los_Angeles',
    source_due_time: abstraction.name,
    time_was_converted: false,
    needs_timezone: false,
    ambiguous_timezone: null,
    needs_meridiem: false,
    ambiguous_time: null,
    time_abstraction_id: abstraction.id || null,
    time_abstraction_name: abstraction.name,
    due_start_time: abstraction.start_time,
    due_duration_minutes: abstraction.duration_minutes,
  };
}

export function apply_meridiem_to_parsed_journal(parsed, meridiem, options = {}) {
  const app_timezone = options.timezone || parsed?.timezone || 'America/Los_Angeles';
  const ambiguous_time = parsed?.ambiguous_time;
  if (!ambiguous_time) return parsed;

  const normalized_meridiem = String(meridiem || '').toLowerCase().startsWith('p') ? 'pm' : 'am';
  if (ambiguous_time.kind === 'range') {
    const start = parse_range_clock(ambiguous_time.start_text, normalized_meridiem);
    const end = parse_range_clock(ambiguous_time.end_text, normalized_meridiem);
    if (!start?.time || !end?.time) return parsed;
    const duration_minutes = Math.max(0, time_to_minutes(end.time) - time_to_minutes(start.time));
    return {
      ...parsed,
      due_time: start.time,
      due_start_time: start.time,
      due_duration_minutes: duration_minutes || parsed.due_duration_minutes || null,
      start_time: start.time,
      end_time: end.time,
      duration_minutes: duration_minutes || parsed.duration_minutes || null,
      source_due_time: `${ambiguous_time.source_due_time} ${normalized_meridiem}`.trim(),
      source_time_text: `${ambiguous_time.source_due_time} ${normalized_meridiem}`.trim(),
      needs_meridiem: false,
      ambiguous_time: null,
    };
  }

  const converted = convert_zoned_datetime_to_app_timezone({
    date: ambiguous_time.source_date || parsed.due_date,
    time: time_from_meridiem(ambiguous_time.hour12, ambiguous_time.minute, normalized_meridiem),
    source_timezone: ambiguous_time.source_timezone || app_timezone,
    app_timezone,
  });

  return {
    ...parsed,
    due_date: converted.due_date,
    due_time: converted.due_time,
    due_at: converted.due_at,
    due_at_utc: converted.due_at_utc,
    entry_date: converted.due_date,
    start_time: converted.due_time,
    start_at: converted.due_at,
    source_timezone: ambiguous_time.source_timezone || null,
    source_due_time: `${ambiguous_time.source_due_time} ${normalized_meridiem}`.trim(),
    source_time_text: `${ambiguous_time.source_due_time} ${normalized_meridiem}`.trim(),
    time_was_converted: (ambiguous_time.source_timezone || app_timezone) !== app_timezone,
    needs_meridiem: false,
    ambiguous_time: null,
  };
}

function remove_literal_fragment(input, fragment) {
  if (!fragment) return input;
  return input.replace(new RegExp(escape_regex(fragment), 'i'), ' ');
}

function remove_date_fragment(input, fragment) {
  if (!fragment) return input;
  const escaped = escape_regex(fragment);
  return input
    .replace(new RegExp(`\\b(?:by|on|for)\\s+${escaped}\\b`, 'i'), ' ')
    .replace(new RegExp(`\\b${escaped}\\b`, 'i'), ' ');
}

function cleanup_title(input) {
  return clean_spaces(input)
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/([,.;:]){2,}/g, '$1')
    .replace(/^[,.;:-]+|[,.;:-]+$/g, '')
    .replace(/\b(?:at|by|on|for|due|do)\s*$/i, '')
    .replace(/^[,.;:-]+|[,.;:-]+$/g, '')
    .trim();
}

function clean_title(input, date_info, time_candidates, due_time_label_fragment, offset_fragment = null) {
  let title = input;
  for (const candidate of time_candidates) title = remove_literal_fragment(title, candidate.fragment);
  title = remove_literal_fragment(title, offset_fragment);
  if (due_time_label_fragment) title = remove_date_fragment(title, due_time_label_fragment);
  title = remove_date_fragment(title, date_info.fragment);
  title = cleanup_title(title);
  title = strip_prefix(title);
  return cleanup_title(title);
}

function detect_priority(input) {
  if (/\b(urgent|high priority|asap)\b/i.test(input)) return 'high';
  if (/\b(low priority|whenever)\b/i.test(input)) return 'low';
  return 'normal';
}

export function parse_journal_input(input, options = {}) {
  const timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const original = clean_spaces(input);
  const action_prefix = has_action_prefix(original);
  const entry_type = classify_entry_type(original);
  const without_prefix = strip_prefix(original);
  const date_range_info = extract_date_range(without_prefix, { timezone, now });
  if (date_range_info && entry_type !== 'event') {
    throw new Error('Only events can have an end date.');
  }
  const time_range_info = date_range_info ? null : extract_time_range(without_prefix);
  const trailing_time_range_info = date_range_info ? extract_time_range(date_range_info.text) : null;
  const duration_info = extract_duration(date_range_info?.text || time_range_info?.text || without_prefix);
  const tag_info = extract_for_tag(duration_info.text);
  const journal_text = tag_info.text;
  const parser_warnings = [];

  const trailing_time_candidates = date_range_info
    ? extract_time_candidates(journal_text, timezone, options)
    : [];
  const time_candidates = date_range_info || time_range_info ? [] : extract_time_candidates(journal_text, timezone, options);
  const date_timezone = time_candidates.find((candidate) => candidate.has_explicit_timezone)?.source_timezone || timezone;
  const date_info = date_range_info
    ? { due_date: date_range_info.start_date, fragment: null }
    : detect_relative_date(time_range_info?.date_fragment || journal_text, { timezone: date_timezone, now });
  const offset_info = !date_range_info && !time_range_info ? detect_relative_offset(journal_text, { timezone, now }) : null;
  const detected_abstraction = detect_time_abstraction(journal_text, options.time_abstractions || BUILTIN_TIME_ABSTRACTIONS);
  const is_multi_day_range = date_range_info?.end_date > date_range_info?.start_date;
  const has_explicit_trailing_time = trailing_time_candidates.some(
    (candidate) => !candidate.is_named_time || candidate.has_explicit_connector,
  );
  if (
    is_multi_day_range
    && (
      trailing_time_range_info
      || duration_info.duration_minutes
      || has_explicit_trailing_time
      || detected_abstraction
    )
  ) {
    throw new Error('Multi-day events cannot have a time or duration.');
  }
  const resolved_time_info = date_range_info
    ? null
    : resolve_time_candidates(time_candidates, date_info, { timezone, now }, parser_warnings);
  const time_info = resolved_time_info || (offset_info?.kind === 'elapsed' ? offset_info : null);
  const abstraction_info = !date_range_info && !time_info?.due_time && !time_info?.needs_meridiem && !time_info?.needs_timezone
    ? abstraction_time_info(detected_abstraction, date_info, { timezone, now })
    : null;
  const today = to_local_date_string(now, timezone);
  const range_needs_meridiem = !!(
    time_range_info?.needs_meridiem
    && date_info.due_date
    && date_info.due_date !== today
  );
  const has_user_temporal_signal = !!(
    date_range_info
    || time_range_info
    || duration_info.duration_minutes
    || time_info?.due_time
    || time_info?.needs_meridiem
    || time_info?.needs_timezone
    || abstraction_info
    || date_info.due_date
  );
  const default_abstraction_info = action_prefix
    && entry_type !== 'todo'
    && !has_user_temporal_signal
      ? {
        due_date: today,
        due_time: DEFAULT_ENTRY_ABSTRACTION.name,
        source_timezone: timezone,
        source_due_time: DEFAULT_ENTRY_ABSTRACTION.name,
        time_abstraction_id: DEFAULT_ENTRY_ABSTRACTION.id,
        time_abstraction_name: DEFAULT_ENTRY_ABSTRACTION.name,
        due_start_time: DEFAULT_ENTRY_ABSTRACTION.start_time,
        due_duration_minutes: DEFAULT_ENTRY_ABSTRACTION.duration_minutes,
      }
      : null;
  const due_time_label = date_range_info
    ? null
    : abstraction_info?.time_abstraction_name || detect_time_label(journal_text);
  const due_time_label_fragment = abstraction_info ? detected_abstraction?.fragment : due_time_label;

  if (time_candidates.some((candidate) => candidate.interpreted_do_at)) {
    parser_warnings.push('"do at" was interpreted as "due at".');
  }

  const title = clean_title(journal_text, date_info, time_candidates, due_time_label_fragment || time_range_info?.date_fragment, offset_info?.fragment || null);
  if (!title) parser_warnings.push('No journal title found.');

  const has_temporal_signal = has_user_temporal_signal || !!default_abstraction_info;
  const kind = has_temporal_signal || action_prefix || entry_type === 'todo' ? 'entry' : 'note';
  const resolved_due_date = time_info?.due_date
    || abstraction_info?.due_date
    || default_abstraction_info?.due_date
    || date_info.due_date
    || (kind === 'note' || has_temporal_signal ? today : null);
  const resolved_start_time = time_range_info?.start_time
    || time_info?.due_time
    || abstraction_info?.due_start_time
    || default_abstraction_info?.due_start_time
    || (kind === 'note' ? to_local_time_string(now, timezone) : null);
  const resolved_duration = time_range_info?.duration_minutes
    || duration_info.duration_minutes
    || abstraction_info?.due_duration_minutes
    || default_abstraction_info?.due_duration_minutes
    || null;
  const source_time_text = time_range_info?.fragment
    || duration_info.fragment
    || time_info?.source_due_time
    || abstraction_info?.source_due_time
    || default_abstraction_info?.source_due_time
    || null;

  return {
    kind,
    entry_type: kind === 'entry' ? entry_type : 'event',
    title,
    body: kind === 'note' ? title : null,
    entry_date: resolved_due_date,
    end_date: date_range_info?.end_date || null,
    start_time: resolved_start_time,
    end_time: time_range_info?.end_time || null,
    duration_minutes: resolved_duration,
    notes: null,
    due_date: resolved_due_date,
    due_time: time_range_info?.start_time || time_info?.due_time || abstraction_info?.due_time || default_abstraction_info?.due_time || null,
    due_time_label: default_abstraction_info?.time_abstraction_name || due_time_label,
    priority: detect_priority(original),
    confidence: title ? 0.88 : 0,
    parser_warnings,
    source_timezone: time_info?.source_timezone || abstraction_info?.source_timezone || default_abstraction_info?.source_timezone || null,
    source_due_time: source_time_text,
    source_time_text,
    due_at: time_info?.due_at || null,
    due_at_utc: time_info?.due_at_utc || null,
    start_at: time_info?.due_at || null,
    end_at: null,
    time_was_converted: time_info?.time_was_converted || false,
    needs_timezone: time_info?.needs_timezone || false,
    ambiguous_timezone: time_info?.ambiguous_timezone || null,
    needs_meridiem: time_info?.needs_meridiem || range_needs_meridiem || false,
    ambiguous_time: range_needs_meridiem ? {
      kind: 'range',
      source_date: resolved_due_date,
      start_text: time_range_info.fragment.match(/\bfrom\s+(?:\S+\s+)?(.+?)\s+to\s+/i)?.[1] || time_range_info.start_time,
      end_text: time_range_info.fragment.match(/\s+to\s+(.+)$/i)?.[1] || time_range_info.end_time,
      source_due_time: time_range_info.fragment,
    } : (time_info?.ambiguous_time || null),
    time_abstraction_id: abstraction_info?.time_abstraction_id || default_abstraction_info?.time_abstraction_id || null,
    time_abstraction_name: abstraction_info?.time_abstraction_name || default_abstraction_info?.time_abstraction_name || null,
    due_start_time: resolved_start_time,
    due_duration_minutes: resolved_duration,
    tags: tag_info.tags,
  };
}
