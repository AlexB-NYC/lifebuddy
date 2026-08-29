import {
  add_days_to_date_string,
  next_weekday_date,
  to_local_date_string,
  weekday_date,
  WEEKDAYS,
} from './date_utils.mjs';
import { normalize_loan_charge, parse_money_to_cents } from './finance_repository.mjs';
import { parse_tag_names } from './tag_repository.mjs';

const AMOUNT_PATTERN = '(\\$?\\d[\\d,]*(?:\\.\\d{1,2})?)';
const EXPENSE_PATTERN = new RegExp(`^spent\\s+${AMOUNT_PATTERN}\\s+(?:on|at|with)\\s+(.+)$`, 'i');
const INCOME_PATTERN = new RegExp(`^(?:received|got|earned)\\s+${AMOUNT_PATTERN}\\s+from\\s+(.+)$`, 'i');
const BORROWED_PATTERN = new RegExp(`^(?:i\\s+)?borrowed\\s+${AMOUNT_PATTERN}\\b\\s*(.*)$`, 'i');
const RECONCILIATION_START_PATTERN = /^reconcile\s+checking\b/i;
const RECONCILIATION_PATTERN = /^reconcile\s+checking\s+(?:(minus|negative)\s+)?([+-])?\s*\$?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/i;
const FINANCE_START_PATTERN = /^(?:(?:spent|received|got|earned)\s+\$?\d|reconcile\s+checking\b|(?:i\s+)?borrowed\s+\$?\d)/i;
const MONTH_ALIASES = new Map([
  ['jan', 1], ['january', 1],
  ['feb', 2], ['february', 2],
  ['mar', 3], ['march', 3],
  ['apr', 4], ['april', 4],
  ['may', 5],
  ['jun', 6], ['june', 6],
  ['jul', 7], ['july', 7],
  ['aug', 8], ['august', 8],
  ['sep', 9], ['sept', 9], ['september', 9],
  ['oct', 10], ['october', 10],
  ['nov', 11], ['november', 11],
  ['dec', 12], ['december', 12],
]);

function clean_description(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[,.;:!?]+|[,.;:!?]+$/g, '')
    .trim();
}

function split_trailing_tags(description) {
  const cleaned = clean_description(description);
  const match = cleaned.match(/\s+for\s+(.+)$/i);
  if (!match) return { description: cleaned, tags: [] };

  const tag_text = match[1];
  const tags = parse_tag_names(tag_text, { strip_trailing_project: true });
  const next_description = clean_description(cleaned.slice(0, match.index));
  if (!next_description || !tags.length) return { description: cleaned, tags: [] };
  return { description: next_description, tags };
}

function split_trailing_entry_date(description, options) {
  const cleaned = clean_description(description);
  const match = cleaned.match(/\s+on\s+(.+)$/i);
  if (!match) return { description: cleaned, entry_date: null };

  const entry_date = parse_finance_due_date(match[1], options);
  const next_description = clean_description(cleaned.slice(0, match.index));
  if (!entry_date || !next_description) return { description: cleaned, entry_date: null };
  return { description: next_description, entry_date };
}

function split_borrowed_tags(description) {
  const cleaned = clean_description(description);
  const leading = cleaned.match(/^for\s+(.+)$/i);
  if (leading) {
    const tags = parse_tag_names(leading[1], { strip_trailing_project: true });
    if (tags.length) return { description: '', tags };
  }
  return split_trailing_tags(cleaned);
}

function merge_tags(...groups) {
  const seen = new Set();
  const tags = [];
  for (const group of groups) {
    for (const tag of group || []) {
      const key = String(tag).toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        tags.push(tag);
      }
    }
  }
  return tags;
}

function safe_parse_money(value) {
  try {
    return parse_money_to_cents(value);
  } catch (_error) {
    return null;
  }
}

function date_from_parts(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function last_day_of_month(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function valid_date_parts(year, month, day) {
  return Number.isInteger(year)
    && Number.isInteger(month)
    && Number.isInteger(day)
    && month >= 1
    && month <= 12
    && day >= 1
    && day <= last_day_of_month(year, month);
}

function next_month_clamped(today) {
  const [year, month, day] = today.split('-').map(Number);
  const total = (year * 12) + month;
  const next_year = Math.floor(total / 12);
  const next_month = (total % 12) + 1;
  return date_from_parts(next_year, next_month, Math.min(day, last_day_of_month(next_year, next_month)));
}

function choose_upcoming_month_day({ month, day, year = null, today }) {
  const [today_year] = today.split('-').map(Number);
  if (year) return valid_date_parts(year, month, day) ? date_from_parts(year, month, day) : null;
  let candidate_year = today_year;
  if (!valid_date_parts(candidate_year, month, day)) return null;
  let candidate = date_from_parts(candidate_year, month, day);
  if (candidate < today) {
    candidate_year += 1;
    if (!valid_date_parts(candidate_year, month, day)) return null;
    candidate = date_from_parts(candidate_year, month, day);
  }
  return candidate;
}

export function parse_finance_due_date(value, { timezone = 'America/Los_Angeles', now = new Date() } = {}) {
  const text = clean_description(value).replace(/\.$/, '');
  if (!text) return null;
  const lower = text.toLowerCase();
  const today = to_local_date_string(now, timezone);

  if (lower === 'today') return today;
  if (lower === 'tomorrow') return add_days_to_date_string(today, 1);
  if (lower === 'next month') return next_month_clamped(today);

  const days = lower.match(/^(?:in\s+)?(\d{1,4})\s+days?$/);
  if (days) return add_days_to_date_string(today, Number(days[1]));

  const iso = lower.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return valid_date_parts(year, month, day) ? date_from_parts(year, month, day) : null;
  }

  const numeric = lower.match(/^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2}|\d{4}))?$/);
  if (numeric) {
    const month = Number(numeric[1]);
    const day = Number(numeric[2]);
    const year = numeric[3]
      ? Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3])
      : null;
    return choose_upcoming_month_day({ month, day, year, today });
  }

  const month_day = lower.match(/^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/);
  if (month_day) {
    const month = MONTH_ALIASES.get(month_day[1].replace(/\.$/, ''));
    if (!month) return null;
    const day = Number(month_day[2]);
    const year = month_day[3] ? Number(month_day[3]) : null;
    return choose_upcoming_month_day({ month, day, year, today });
  }

  const next_weekday = lower.match(/^next\s+([a-z]+)$/);
  if (next_weekday && WEEKDAYS.includes(next_weekday[1])) {
    return next_weekday_date(next_weekday[1], { timezone, now, force_next_week: true });
  }
  if (WEEKDAYS.includes(lower)) return weekday_date(lower, { timezone, now, allow_today: false });

  return null;
}

function split_until_date(text, options) {
  const match = clean_description(text).match(/\buntil\b/i);
  if (!match) return null;
  const before = clean_description(text.slice(0, match.index));
  const after = clean_description(text.slice(match.index + match[0].length));
  const tokens = after.split(/\s+/).filter(Boolean);
  for (let length = tokens.length; length > 0; length -= 1) {
    const candidate = tokens.slice(0, length).join(' ');
    const due_date = parse_finance_due_date(candidate, options);
    if (!due_date) continue;
    return {
      before,
      due_date,
      due_text: candidate,
      after: clean_description(tokens.slice(length).join(' ')),
    };
  }
  return { before, due_date: null, due_text: after, after: '' };
}

function split_trailing_charge(text) {
  const cleaned = clean_description(text);
  const match = cleaned.match(/(?:^|\s)at\s+(.+)$/i);
  if (!match) return { description: cleaned, charge: null };
  return {
    description: clean_description(cleaned.slice(0, match.index)),
    charge: clean_description(match[1]),
  };
}

function lender_from_borrowed_remainder(text) {
  const cleaned = clean_description(text);
  const match = cleaned.match(/^from\s+(.+)$/i);
  return clean_description(match?.[1]) || null;
}

function parse_reconciliation_amount(match) {
  const sign_word = String(match?.[1] || '').toLowerCase();
  const sign_symbol = match?.[2] || '';
  const amount_text = match?.[3] || '';
  const amount_cents = safe_parse_money(amount_text);
  if (!amount_cents) return null;
  const sign = sign_word === 'minus' || sign_word === 'negative' || sign_symbol === '-' ? -1 : 1;
  return sign * amount_cents;
}

function parse_borrowed_message(text, match, options) {
  const amount_cents = safe_parse_money(match[1]);
  if (!amount_cents) return null;

  const rest = clean_description(match[2]);
  const until = split_until_date(rest, options);
  if (!until) {
    const { description: remainder, tags } = split_borrowed_tags(rest);
    const lender = lender_from_borrowed_remainder(remainder);
    return {
      entry_kind: 'income',
      amount_cents,
      description: lender || 'Loan',
      ...(tags.length ? { tags } : {}),
    };
  }
  if (!until.due_date) return null;

  const { description: pre_tag_description, tags: pre_tags } = split_borrowed_tags(until.before);
  const post_tags = /^for\s+/i.test(until.after)
    ? parse_tag_names(until.after.replace(/^for\s+/i, ''), { strip_trailing_project: true })
    : [];
  const { description: lender_text, charge } = split_trailing_charge(pre_tag_description);
  const lender = lender_from_borrowed_remainder(lender_text);
  const entry_date = to_local_date_string(options?.now || new Date(), options?.timezone || 'America/Los_Angeles');
  let charge_summary = {};
  if (charge) {
    try {
      charge_summary = normalize_loan_charge({ charge }, {
        principal_cents: amount_cents,
        entry_date,
        due_date: until.due_date,
      });
    } catch {
      return null;
    }
  }
  const tags = merge_tags(pre_tags, post_tags);

  return {
    entry_kind: 'loan',
    amount_cents,
    principal_cents: amount_cents,
    description: lender || 'Loan',
    lender: lender || null,
    entry_date,
    due_date: until.due_date,
    due_text: until.due_text,
    ...(charge ? { charge } : {}),
    ...charge_summary,
    ...(tags.length ? { tags } : {}),
  };
}

export function looks_like_finance_message(input) {
  return FINANCE_START_PATTERN.test(String(input || '').trim());
}

export function parse_finance_message(input, options = {}) {
  const text = String(input || '').trim();
  if (RECONCILIATION_START_PATTERN.test(text)) {
    const reconciliation = text.match(RECONCILIATION_PATTERN);
    const amount_cents = reconciliation ? parse_reconciliation_amount(reconciliation) : null;
    if (!amount_cents) return null;
    return {
      entry_kind: 'reconciliation',
      amount_cents,
      description: 'Reconciliation',
      account_hint: 'checking',
    };
  }

  const borrowed = text.match(BORROWED_PATTERN);
  if (borrowed) return parse_borrowed_message(text, borrowed, options);

  const expense = text.match(EXPENSE_PATTERN);
  if (expense) {
    const amount_cents = safe_parse_money(expense[1]);
    if (!amount_cents) return null;
    const { description: untagged_description, tags } = split_trailing_tags(expense[2]);
    const { description, entry_date } = split_trailing_entry_date(untagged_description, options);
    if (!description) return null;
    return {
      entry_kind: 'expense',
      amount_cents,
      description,
      ...(entry_date ? { entry_date } : {}),
      ...(tags.length ? { tags } : {}),
    };
  }

  const income = text.match(INCOME_PATTERN);
  if (income) {
    const amount_cents = safe_parse_money(income[1]);
    if (!amount_cents) return null;
    const { description, tags } = split_trailing_tags(income[2]);
    if (!description) return null;
    return {
      entry_kind: 'income',
      amount_cents,
      description,
      ...(tags.length ? { tags } : {}),
    };
  }

  return null;
}
