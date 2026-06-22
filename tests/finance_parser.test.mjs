import assert from 'node:assert/strict';
import test from 'node:test';

import { looks_like_finance_message, parse_finance_message } from '../functions/_lib/finance_parser.mjs';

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
  assert.equal(looks_like_finance_message('reconcile checking'), true);
  assert.equal(looks_like_finance_message('Reconcile -4.51'), false);
  assert.equal(looks_like_finance_message('Reconcile savings -4.51'), false);
  assert.equal(parse_finance_message('spent $0 on pizza'), null);
  assert.equal(parse_finance_message('spent abc on pizza'), null);
  assert.equal(parse_finance_message('Reconcile checking 0'), null);
  assert.equal(parse_finance_message('Reconcile -4.51'), null);
  assert.equal(parse_finance_message('Reconcile savings -4.51'), null);
  assert.equal(parse_finance_message('reconcile checking'), null);
  assert.equal(parse_finance_message('call Bob about refund'), null);
});
