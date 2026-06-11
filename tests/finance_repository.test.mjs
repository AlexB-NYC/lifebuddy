import assert from 'node:assert/strict';
import test from 'node:test';

import { FakeD1 } from './fake_d1.mjs';
import {
  create_finance_account,
  create_recurring_template,
  create_simple_finance_entry,
  ensure_finance_system_accounts,
  expand_recurring_template,
  format_cents_usd,
  get_default_bank_account,
  list_finance_entries,
  parse_money_to_cents,
  projected_balances,
  set_default_bank_account,
  set_recurring_skip,
} from '../functions/_lib/finance_repository.mjs';

test('parses and formats money without floating point persistence', () => {
  assert.equal(parse_money_to_cents('$5'), 500);
  assert.equal(parse_money_to_cents('5.25'), 525);
  assert.equal(parse_money_to_cents('$1,234.56'), 123456);
  assert.equal(format_cents_usd(123456), '$1,234.56');
  assert.equal(format_cents_usd(-1234), '-$12.34');

  for (const value of ['', 'abc', '$1.234', '-5', '0', 'Infinity']) {
    assert.throws(() => parse_money_to_cents(value));
  }
});

test('creates balanced expense and income journal entries', async () => {
  const db = new FakeD1();
  await ensure_finance_system_accounts(db, 'default');

  const expense = await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '$5',
    entry_date: '2026-06-11',
    description: 'pizza',
  });
  assert.equal(expense.entry_kind, 'expense');
  assert.equal(expense.amount_cents, 500);
  assert.equal(expense.lines.reduce((sum, line) => sum + line.debit_cents, 0), 500);
  assert.equal(expense.lines.reduce((sum, line) => sum + line.credit_cents, 0), 500);

  const income = await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'income',
    amount: '20',
    entry_date: '2026-06-12',
    description: 'refund',
  });
  assert.equal(income.entry_kind, 'income');
  assert.equal(income.lines.reduce((sum, line) => sum + line.debit_cents, 0), 2000);
  assert.equal(income.lines.reduce((sum, line) => sum + line.credit_cents, 0), 2000);
});

test('expands recurring entries with deterministic bounds and monthly clamp', () => {
  const daily = expand_recurring_template({
    id: 'daily',
    user_id: 'default',
    description: 'Coffee',
    start_date: '2026-06-01',
    frequency: 'daily',
    interval: 1,
    amount_cents: 500,
    entry_kind: 'expense',
    bank_account_id: 'bank',
    offset_account_id: 'expense',
    is_archived: 0,
  }, { start_date: '2026-06-02', end_date: '2026-06-04' });
  assert.deepEqual(daily.map((entry) => entry.entry_date), ['2026-06-02', '2026-06-03', '2026-06-04']);

  const weekly = expand_recurring_template({
    id: 'weekly',
    user_id: 'default',
    description: 'Class',
    start_date: '2026-06-01',
    frequency: 'weekly',
    interval: 1,
    amount_cents: 500,
    entry_kind: 'expense',
    bank_account_id: 'bank',
    offset_account_id: 'expense',
    is_archived: 0,
  }, { start_date: '2026-06-01', end_date: '2026-06-16' });
  assert.deepEqual(weekly.map((entry) => entry.entry_date), ['2026-06-01', '2026-06-08', '2026-06-15']);

  const biweekly = expand_recurring_template({
    id: 'biweekly',
    user_id: 'default',
    description: 'Paycheck',
    start_date: '2026-06-01',
    frequency: 'biweekly',
    interval: 1,
    amount_cents: 500,
    entry_kind: 'income',
    bank_account_id: 'bank',
    offset_account_id: 'income',
    is_archived: 0,
  }, { start_date: '2026-06-01', end_date: '2026-07-01' });
  assert.deepEqual(biweekly.map((entry) => entry.entry_date), ['2026-06-01', '2026-06-15', '2026-06-29']);

  const monthly = expand_recurring_template({
    id: 'monthly',
    user_id: 'default',
    description: 'Rent',
    start_date: '2026-01-31',
    frequency: 'monthly',
    interval: 1,
    amount_cents: 500,
    entry_kind: 'expense',
    bank_account_id: 'bank',
    offset_account_id: 'expense',
    is_archived: 0,
  }, { start_date: '2026-01-01', end_date: '2026-03-31' });
  assert.deepEqual(monthly.map((entry) => entry.entry_date), ['2026-01-31', '2026-02-28', '2026-03-31']);

  const yearly = expand_recurring_template({
    id: 'yearly',
    user_id: 'default',
    description: 'Dues',
    start_date: '2024-02-29',
    frequency: 'yearly',
    interval: 1,
    amount_cents: 500,
    entry_kind: 'expense',
    bank_account_id: 'bank',
    offset_account_id: 'expense',
    is_archived: 0,
  }, { start_date: '2024-01-01', end_date: '2026-12-31' });
  assert.deepEqual(yearly.map((entry) => entry.entry_date), ['2024-02-29', '2025-02-28', '2026-02-28']);
});

test('projected balances include initial balance, one-offs, recurring, and skips', async () => {
  const db = new FakeD1();
  const bank = await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  assert.equal(bank.is_default_bank_account, 1);

  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '10',
    entry_date: '2026-06-02',
    description: 'lunch',
    bank_account_id: 'checking',
  });
  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'income',
    amount: '50',
    entry_date: '2026-06-03',
    description: 'refund',
    bank_account_id: 'checking',
  });
  const template = await create_recurring_template(db, 'default', {
    id: 'rent',
    description: 'Rent',
    start_date: '2026-06-04',
    frequency: 'daily',
    entry_kind: 'expense',
    amount: '5',
    bank_account_id: 'checking',
  });
  await set_recurring_skip(db, 'default', template.id, '2026-06-05', true);

  const projection = await projected_balances(db, {
    user_id: 'default',
    start_date: '2026-06-01',
    end_date: '2026-06-06',
    account_id: 'checking',
  });
  assert.deepEqual(projection.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-01', 10000],
    ['2026-06-02', 9000],
    ['2026-06-03', 14000],
    ['2026-06-04', 13500],
    ['2026-06-05', 13500],
    ['2026-06-06', 13000],
  ]);

  const entries = await list_finance_entries(db, {
    user_id: 'default',
    start_date: '2026-06-04',
    end_date: '2026-06-06',
  });
  assert.deepEqual(entries.filter((entry) => entry.is_recurring).map((entry) => entry.entry_date), ['2026-06-04', '2026-06-06']);
});

test('setting a default bank account unsets the previous default', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', { id: 'bank-a', name: 'Bank A', initial_balance: '0', is_default_bank_account: true });
  await create_finance_account(db, 'default', { id: 'bank-b', name: 'Bank B', initial_balance: '0', is_default_bank_account: true });

  assert.equal((await get_default_bank_account(db, 'default')).id, 'bank-b');
  await set_default_bank_account(db, 'default', 'bank-a');
  assert.equal((await get_default_bank_account(db, 'default')).id, 'bank-a');
});
