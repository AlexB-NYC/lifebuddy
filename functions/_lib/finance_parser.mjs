import { parse_money_to_cents } from './finance_repository.mjs';
import { parse_tag_names } from './tag_repository.mjs';

const AMOUNT_PATTERN = '(\\$?\\d[\\d,]*(?:\\.\\d{1,2})?)';
const EXPENSE_PATTERN = new RegExp(`^spent\\s+${AMOUNT_PATTERN}\\s+(?:on|at|with)\\s+(.+)$`, 'i');
const INCOME_PATTERN = new RegExp(`^(?:received|got|earned)\\s+${AMOUNT_PATTERN}\\s+from\\s+(.+)$`, 'i');
const RECONCILIATION_START_PATTERN = /^reconcile\s+checking\b/i;
const RECONCILIATION_PATTERN = /^reconcile\s+checking\s+(?:(minus|negative)\s+)?([+-])?\s*\$?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/i;
const FINANCE_START_PATTERN = /^(?:(?:spent|received|got|earned)\s+\$?\d|reconcile\s+checking\b)/i;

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

function safe_parse_money(value) {
  try {
    return parse_money_to_cents(value);
  } catch (_error) {
    return null;
  }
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

export function looks_like_finance_message(input) {
  return FINANCE_START_PATTERN.test(String(input || '').trim());
}

export function parse_finance_message(input) {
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

  const expense = text.match(EXPENSE_PATTERN);
  if (expense) {
    const amount_cents = safe_parse_money(expense[1]);
    if (!amount_cents) return null;
    const { description, tags } = split_trailing_tags(expense[2]);
    if (!description) return null;
    return {
      entry_kind: 'expense',
      amount_cents,
      description,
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
