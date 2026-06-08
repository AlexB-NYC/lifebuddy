import { add_days_to_date_string, next_weekday_date, to_local_date_string, WEEKDAYS } from './date_utils.mjs';

const PREFIX_PATTERNS = [
  /^remind me to\s+/i,
  /^reminder to\s+/i,
  /^i need to\s+/i,
  /^need to\s+/i,
  /^add todo\s+/i,
  /^todo\s+/i,
  /^don['’]t forget to\s+/i,
  /^remember to\s+/i,
  /^make sure i\s+/i,
  /^make sure to\s+/i,
];

const TIME_LABELS = ['morning', 'afternoon', 'evening', 'tonight', 'noon'];

function clean_spaces(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function strip_prefix(input) {
  let next = clean_spaces(input);
  for (const pattern of PREFIX_PATTERNS) {
    next = next.replace(pattern, '');
  }
  return clean_spaces(next);
}

function remove_date_fragment(title, fragment) {
  if (!fragment) return title;
  const escaped = fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return clean_spaces(
    title
      .replace(new RegExp(`\\s+(by|on|at|for)\\s+${escaped}\\b`, 'i'), ' ')
      .replace(new RegExp(`\\b${escaped}\\b`, 'i'), ' ')
      .replace(/\s+(by|on|at|for)$/i, ' ')
      .replace(/\b(by|on|at|for)\s*$/i, ' '),
  );
}

function detect_relative_date(input, options) {
  const timezone = options.timezone || 'America/Los_Angeles';
  const now = options.now || new Date();
  const today = to_local_date_string(now, timezone);

  if (/\btoday\b/i.test(input)) return { due_date: today, fragment: 'today' };
  if (/\btomorrow\b/i.test(input)) {
    return { due_date: add_days_to_date_string(today, 1), fragment: 'tomorrow' };
  }

  for (const weekday of WEEKDAYS) {
    const next_pattern = new RegExp(`\\bnext\\s+${weekday}\\b`, 'i');
    if (next_pattern.test(input)) {
      return {
        due_date: next_weekday_date(weekday, { timezone, now, force_next_week: true }),
        fragment: `next ${weekday}`,
      };
    }

    const weekday_pattern = new RegExp(`\\b(?:by|on)?\\s*${weekday}\\b`, 'i');
    if (weekday_pattern.test(input)) {
      return {
        due_date: next_weekday_date(weekday, { timezone, now }),
        fragment: weekday,
      };
    }
  }

  return { due_date: null, fragment: null };
}

function detect_time_label(input) {
  for (const label of TIME_LABELS) {
    if (new RegExp(`\\b${label}\\b`, 'i').test(input)) return label;
  }
  return null;
}

function detect_priority(input) {
  if (/\b(urgent|high priority|asap)\b/i.test(input)) return 'high';
  if (/\b(low priority|whenever)\b/i.test(input)) return 'low';
  return 'normal';
}

export function parse_todo_input(input, options = {}) {
  const timezone = options.timezone || 'America/Los_Angeles';
  const original = clean_spaces(input);
  let title = strip_prefix(original);
  const date_info = detect_relative_date(title, { timezone, now: options.now });
  const due_time_label = detect_time_label(title);

  title = remove_date_fragment(title, date_info.fragment);
  if (due_time_label) title = remove_date_fragment(title, due_time_label);
  title = clean_spaces(title.replace(/^[,.;:-]+|[,.;:-]+$/g, ''));

  const parser_warnings = [];
  if (!title) parser_warnings.push('No todo title found.');

  return {
    title,
    notes: null,
    due_date: date_info.due_date,
    due_time: null,
    due_time_label,
    priority: detect_priority(original),
    confidence: title ? 0.82 : 0,
    parser_warnings,
  };
}
