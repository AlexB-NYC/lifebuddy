import { parse_money_to_cents } from './finance_repository.mjs';

const AMOUNT_PATTERN = '(\\$?\\d[\\d,]*(?:\\.\\d{1,2})?)';
const EXPENSE_PATTERN = new RegExp(`^spent\\s+${AMOUNT_PATTERN}\\s+(?:on|at|with)\\s+(.+)$`, 'i');
const INCOME_PATTERN = new RegExp(`^(?:received|got|earned)\\s+${AMOUNT_PATTERN}\\s+from\\s+(.+)$`, 'i');
const FINANCE_START_PATTERN = /^(?:spent|received|got|earned)\s+\$?\d/i;

function clean_description(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[,.;:!?]+|[,.;:!?]+$/g, '')
    .trim();
}

function safe_parse_money(value) {
  try {
    return parse_money_to_cents(value);
  } catch (_error) {
    return null;
  }
}

export function looks_like_finance_message(input) {
  return FINANCE_START_PATTERN.test(String(input || '').trim());
}

export function parse_finance_message(input) {
  const text = String(input || '').trim();
  const expense = text.match(EXPENSE_PATTERN);
  if (expense) {
    const amount_cents = safe_parse_money(expense[1]);
    if (!amount_cents) return null;
    const description = clean_description(expense[2]);
    if (!description) return null;
    return {
      entry_kind: 'expense',
      amount_cents,
      description,
    };
  }

  const income = text.match(INCOME_PATTERN);
  if (income) {
    const amount_cents = safe_parse_money(income[1]);
    if (!amount_cents) return null;
    const description = clean_description(income[2]);
    if (!description) return null;
    return {
      entry_kind: 'income',
      amount_cents,
      description,
    };
  }

  return null;
}
