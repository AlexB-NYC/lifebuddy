import assert from 'node:assert/strict';
import test from 'node:test';

import { looks_like_finance_message, parse_finance_message } from '../functions/_lib/finance_parser.mjs';

const loan_options = {
  timezone: 'America/Los_Angeles',
  now: new Date('2026-05-20T12:00:00.000Z'),
};

test('parses one-off Telegram expense phrases', () => {
  assert.deepEqual(parse_finance_message('spent $5 on pizza'), {
    entry_kind: 'expense',
    amount_cents: 500,
    description: 'pizza',
  });
  assert.deepEqual(parse_finance_message('spent 12.50 at Starbucks'), {
    entry_kind: 'expense',
    amount_cents: 1250,
    description: 'Starbucks',
  });
  assert.deepEqual(parse_finance_message('spent $23.10 with groceries'), {
    entry_kind: 'expense',
    amount_cents: 2310,
    description: 'groceries',
  });
  assert.deepEqual(parse_finance_message('Spent $9 on Bridgit Subscription for Finances'), {
    entry_kind: 'expense',
    amount_cents: 900,
    description: 'Bridgit Subscription',
    tags: ['Finances'],
  });
  assert.deepEqual(parse_finance_message('spent $14 on 3 Bears (Groceries)'), {
    entry_kind: 'expense',
    amount_cents: 1400,
    description: '3 Bears (Groceries)',
  });
  assert.deepEqual(parse_finance_message('spent $12 on tune-up for mountaineering project'), {
    entry_kind: 'expense',
    amount_cents: 1200,
    description: 'tune-up',
    tags: ['mountaineering'],
  });
});

test('parses recognized trailing dates from one-off Telegram expenses', () => {
  const options = {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-08-29T21:00:00.000Z'),
  };

  assert.deepEqual(parse_finance_message('Spent 30 on Elora shirt on 9-1', options), {
    entry_kind: 'expense',
    amount_cents: 3000,
    description: 'Elora shirt',
    entry_date: '2026-09-01',
  });
  assert.deepEqual(parse_finance_message('Spent 125 on Jordan tix and shirt on 9-1', options), {
    entry_kind: 'expense',
    amount_cents: 12500,
    description: 'Jordan tix and shirt',
    entry_date: '2026-09-01',
  });
  assert.deepEqual(parse_finance_message('spent $20 at dinner on Friday for travel', options), {
    entry_kind: 'expense',
    amount_cents: 2000,
    description: 'dinner',
    entry_date: '2026-09-04',
    tags: ['travel'],
  });
});

test('keeps trailing on phrases that are not recognized dates in expense descriptions', () => {
  assert.deepEqual(parse_finance_message('spent $12 on shirt on sale'), {
    entry_kind: 'expense',
    amount_cents: 1200,
    description: 'shirt on sale',
  });
});

test('parses one-off Telegram income phrases', () => {
  assert.deepEqual(parse_finance_message('received $500 from paycheck'), {
    entry_kind: 'income',
    amount_cents: 50000,
    description: 'paycheck',
  });
  assert.deepEqual(parse_finance_message('got 20 from refund'), {
    entry_kind: 'income',
    amount_cents: 2000,
    description: 'refund',
  });
  assert.deepEqual(parse_finance_message('earned 1,234.56 from consulting'), {
    entry_kind: 'income',
    amount_cents: 123456,
    description: 'consulting',
  });
});

test('parses Telegram borrowed phrases into loans when an until date is present', () => {
  const from_mom = parse_finance_message('Borrowed $5 from Mom until june 1st', loan_options);
  assert.equal(from_mom.entry_kind, 'loan');
  assert.equal(from_mom.principal_cents, 500);
  assert.equal(from_mom.description, 'Mom');
  assert.equal(from_mom.lender, 'Mom');
  assert.equal(from_mom.entry_date, '2026-05-20');
  assert.equal(from_mom.due_date, '2026-06-01');

  const friday = parse_finance_message('Borrowed $5 until Friday', loan_options);
  assert.equal(friday.entry_kind, 'loan');
  assert.equal(friday.description, 'Loan');
  assert.equal(friday.due_date, '2026-05-22');

  const next_friday = parse_finance_message('Borrowed $5 until next Friday', loan_options);
  assert.equal(next_friday.entry_kind, 'loan');
  assert.equal(next_friday.due_date, '2026-05-29');

  const apr = parse_finance_message('Borrowed $5 from Mom at 5% APR until june 1st', loan_options);
  assert.equal(apr.entry_kind, 'loan');
  assert.equal(apr.charge, '5% APR');
  assert.equal(apr.interest_cents, 1);
  assert.equal(apr.interest_rate_percent, 5);
  assert.equal(apr.interest_is_apr, true);

  const fixed = parse_finance_message('I borrowed $1000 at $25 until next month', loan_options);
  assert.equal(fixed.entry_kind, 'loan');
  assert.equal(fixed.due_date, '2026-06-20');
  assert.equal(fixed.fee_cents, 2500);
  assert.equal(fixed.total_charge_cents, 2500);

  const month_end = parse_finance_message('Borrowed $5 until next month', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-01-31T12:00:00.000Z'),
  });
  assert.equal(month_end.due_date, '2026-02-28');

  const percent = parse_finance_message('Borrowed $75 at 2 percent until 30 days', loan_options);
  assert.equal(percent.entry_kind, 'loan');
  assert.equal(percent.due_date, '2026-06-19');
  assert.equal(percent.interest_cents, 150);
  assert.equal(percent.interest_is_apr, false);

  const fee = parse_finance_message('Borrowed $10 at 2.95 until Friday', loan_options);
  assert.equal(fee.entry_kind, 'loan');
  assert.equal(fee.fee_cents, 295);

  const tagged = parse_finance_message('Borrowed $5 from Mom for School until Friday', loan_options);
  assert.equal(tagged.entry_kind, 'loan');
  assert.deepEqual(tagged.tags, ['School']);

  const tag_without_lender = parse_finance_message('Borrowed $5 for School until Friday', loan_options);
  assert.equal(tag_without_lender.entry_kind, 'loan');
  assert.equal(tag_without_lender.description, 'Loan');
  assert.deepEqual(tag_without_lender.tags, ['School']);

  const tagged_after_due = parse_finance_message('Borrowed $5 from Mom until Friday for School', loan_options);
  assert.equal(tagged_after_due.entry_kind, 'loan');
  assert.deepEqual(tagged_after_due.tags, ['School']);
});

test('borrowed messages without due dates remain income', () => {
  assert.deepEqual(parse_finance_message('I borrowed $5 from Mom for School', loan_options), {
    entry_kind: 'income',
    amount_cents: 500,
    description: 'Mom',
    tags: ['School'],
  });
  assert.deepEqual(parse_finance_message('Borrowed $5 for School', loan_options), {
    entry_kind: 'income',
    amount_cents: 500,
    description: 'Loan',
    tags: ['School'],
  });
});

test('parses Telegram checking reconciliation phrases', () => {
  assert.deepEqual(parse_finance_message('Reconcile checking -4.51'), {
    entry_kind: 'reconciliation',
    amount_cents: -451,
    description: 'Reconciliation',
    account_hint: 'checking',
  });
  assert.deepEqual(parse_finance_message('reconcile checking 3.50'), {
    entry_kind: 'reconciliation',
    amount_cents: 350,
    description: 'Reconciliation',
    account_hint: 'checking',
  });
  assert.deepEqual(parse_finance_message('reconcile checking +10'), {
    entry_kind: 'reconciliation',
    amount_cents: 1000,
    description: 'Reconciliation',
    account_hint: 'checking',
  });
  assert.deepEqual(parse_finance_message('RECONCILE CHECKING minus $5'), {
    entry_kind: 'reconciliation',
    amount_cents: -500,
    description: 'Reconciliation',
    account_hint: 'checking',
  });
  assert.deepEqual(parse_finance_message('Reconcile checking negative $5'), {
    entry_kind: 'reconciliation',
    amount_cents: -500,
    description: 'Reconciliation',
    account_hint: 'checking',
  });
  assert.deepEqual(parse_finance_message('Reconcile checking $8.76'), {
    entry_kind: 'reconciliation',
    amount_cents: 876,
    description: 'Reconciliation',
    account_hint: 'checking',
  });
  assert.deepEqual(parse_finance_message('Reconcile checking +$10'), {
    entry_kind: 'reconciliation',
    amount_cents: 1000,
    description: 'Reconciliation',
    account_hint: 'checking',
  });
  assert.deepEqual(parse_finance_message('Reconcile checking -$8.76'), {
    entry_kind: 'reconciliation',
    amount_cents: -876,
    description: 'Reconciliation',
    account_hint: 'checking',
  });
});

test('rejects malformed finance-looking messages safely', () => {
  assert.equal(looks_like_finance_message('spent $5 on pizza'), true);
  assert.equal(looks_like_finance_message('remind me to spend $5 on pizza'), false);
  assert.equal(looks_like_finance_message('Reconcile checking -4.51'), true);
  assert.equal(looks_like_finance_message('Borrowed $5 from Mom until Friday'), true);
  assert.equal(looks_like_finance_message('reconcile checking'), true);
  assert.equal(looks_like_finance_message('Reconcile -4.51'), false);
  assert.equal(looks_like_finance_message('Reconcile savings -4.51'), false);
  assert.equal(parse_finance_message('spent $0 on pizza'), null);
  assert.equal(parse_finance_message('spent abc on pizza'), null);
  assert.equal(parse_finance_message('Reconcile checking 0'), null);
  assert.equal(parse_finance_message('Reconcile -4.51'), null);
  assert.equal(parse_finance_message('Reconcile savings -4.51'), null);
  assert.equal(parse_finance_message('reconcile checking'), null);
  assert.equal(parse_finance_message('Borrowed $5 from Mom until someday', loan_options), null);
  assert.equal(parse_finance_message('call Bob about refund'), null);
});
