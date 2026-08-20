import assert from 'node:assert/strict';
import test from 'node:test';

import { FakeD1 } from './fake_d1.mjs';
import {
  create_finance_account,
  create_external_savings_entry,
  create_finance_transfer,
  create_loan_finance_entry,
  create_recurring_template,
  create_simple_finance_entry,
  delete_recurring_template,
  ensure_finance_system_accounts,
  expand_recurring_template,
  finance_balance_series,
  finance_day_detail,
  finance_overview,
  format_cents_usd,
  get_default_bank_account,
  list_finance_accounts,
  list_finance_entries,
  list_recurring_templates,
  normalize_default_bank_account,
  normalize_monthly_days,
  parse_money_to_cents,
  projected_balances,
  set_default_bank_account,
  set_recurring_skip,
  update_simple_finance_entry,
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

test('creates savings accounts, transfers, direct savings entries, and typed projections', async () => {
  const db = new FakeD1();
  const checking = await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    bank_account_type: 'checking',
    is_default_bank_account: true,
  });
  const savings = await create_finance_account(db, 'default', {
    id: 'savings',
    name: 'Savings',
    initial_balance: '25.00',
    bank_account_type: 'savings',
  });
  assert.equal(checking.bank_account_type, 'checking');
  assert.equal(savings.bank_account_type, 'savings');

  const transfer = await create_finance_transfer(db, {
    user_id: 'default',
    entry_date: '2026-07-01',
    amount: '10.00',
    source_account_id: checking.id,
    destination_account_id: savings.id,
    description: 'Move to savings',
  });
  assert.equal(transfer.entry_kind, 'transfer');
  assert.equal(transfer.lines.reduce((sum, line) => sum + line.debit_cents, 0), transfer.lines.reduce((sum, line) => sum + line.credit_cents, 0));

  const updated_transfer = await update_simple_finance_entry(db, 'default', transfer.id, {
    entry_date: '2026-07-02',
    amount: '12.50',
    description: 'Updated savings move',
    from_account_id: savings.id,
    to_account_id: checking.id,
    edit_note: 'Reversed transfer direction',
  }, new Date('2026-07-02T12:00:00.000Z'));
  assert.equal(updated_transfer.entry_kind, 'transfer');
  assert.equal(updated_transfer.entry_date, '2026-07-02');
  assert.equal(updated_transfer.description, 'Updated savings move');
  assert.equal(updated_transfer.amount_cents, 1250);
  assert.equal(updated_transfer.lines.length, 2);
  assert.equal(updated_transfer.lines.reduce((sum, line) => sum + line.debit_cents, 0), 1250);
  assert.equal(updated_transfer.lines.reduce((sum, line) => sum + line.credit_cents, 0), 1250);
  assert.equal(updated_transfer.lines.find((line) => line.account_id === checking.id)?.debit_cents, 1250);
  assert.equal(updated_transfer.lines.find((line) => line.account_id === savings.id)?.credit_cents, 1250);
  assert.equal(updated_transfer.history[0].note, 'Reversed transfer direction');
  assert.deepEqual(updated_transfer.history[0].changed_fields.sort(), ['amount_cents', 'description', 'entry_date', 'from_account_id', 'to_account_id'].sort());

  await assert.rejects(() => update_simple_finance_entry(db, 'default', transfer.id, {
    from_account_id: checking.id,
    to_account_id: checking.id,
  }), /different/);

  await assert.rejects(() => create_finance_transfer(db, {
    user_id: 'default',
    entry_date: '2026-07-01',
    amount: '1.00',
    source_account_id: checking.id,
    destination_account_id: checking.id,
  }), /different/);

  const deposit = await create_external_savings_entry(db, {
    user_id: 'default',
    direction: 'deposit',
    entry_date: '2026-07-02',
    amount: '5.00',
    savings_account_id: savings.id,
  });
  assert.equal(deposit.entry_kind, 'savings_deposit');

  const withdrawal = await create_external_savings_entry(db, {
    user_id: 'default',
    direction: 'withdrawal',
    entry_date: '2026-07-03',
    amount: '3.00',
    savings_account_id: savings.id,
  });
  assert.equal(withdrawal.entry_kind, 'savings_withdrawal');
  await assert.rejects(() => create_external_savings_entry(db, {
    user_id: 'default',
    direction: 'deposit',
    entry_date: '2026-07-03',
    amount: '0',
    savings_account_id: savings.id,
  }), /positive|range/);

  const balances = await finance_balance_series(db, {
    user_id: 'default',
    start_date: '2026-07-01',
    end_date: '2026-07-03',
  });
  assert.deepEqual(balances.balances.map((row) => [row.date, row.checking_balance_cents, row.savings_balance_cents]), [
    ['2026-07-01', 10000, 2500],
    ['2026-07-02', 11250, 1750],
    ['2026-07-03', 11250, 1450],
  ]);
});

test('loan creation creates balanced borrow and repayment entries with tags and projections', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });

  const loan = await create_loan_finance_entry(db, {
    user_id: 'default',
    amount: '100.00',
    entry_date: '2026-06-01',
    due_date: '2026-06-03',
    lender: 'Mom',
    charge: '$25',
    bank_account_id: 'checking',
    tags: ['School'],
  }, new Date('2026-06-01T00:00:00.000Z'));

  assert.equal(loan.entry_kind, 'loan');
  assert.equal(loan.principal_cents, 10000);
  assert.equal(loan.fee_cents, 2500);
  assert.equal(loan.total_due_cents, 12500);
  assert.equal(loan.borrowed_entry.entry_kind, 'income');
  assert.equal(loan.borrowed_entry.description, 'Loan from Mom');
  assert.equal(loan.repayment_entry.entry_kind, 'expense');
  assert.equal(loan.repayment_entry.description, 'Loan repayment to Mom');
  assert.deepEqual(loan.borrowed_entry.tags.map((tag) => tag.name), ['School']);
  assert.deepEqual(loan.repayment_entry.tags.map((tag) => tag.name), ['School']);

  for (const entry of loan.entries) {
    assert.equal(entry.lines.reduce((sum, line) => sum + line.debit_cents, 0), entry.lines.reduce((sum, line) => sum + line.credit_cents, 0));
  }
  assert.equal(loan.borrowed_entry.lines.some((line) => line.account?.name === 'Loans Payable' && line.credit_cents === 10000), true);
  assert.equal(loan.repayment_entry.lines.some((line) => line.account?.name === 'Loan Fees & Interest' && line.debit_cents === 2500), true);

  const projection = await projected_balances(db, {
    user_id: 'default',
    start_date: '2026-06-01',
    end_date: '2026-06-03',
    account_id: 'checking',
  });
  assert.deepEqual(projection.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-01', 20000],
    ['2026-06-02', 20000],
    ['2026-06-03', 7500],
  ]);
});

test('loan APR interest uses days between entry date and due date', async () => {
  const db = new FakeD1();
  const loan = await create_loan_finance_entry(db, {
    user_id: 'default',
    amount: '1000.00',
    entry_date: '2026-06-01',
    due_date: '2026-06-11',
    charge: '5% APR',
  }, new Date('2026-06-01T00:00:00.000Z'));

  assert.equal(loan.interest_cents, 137);
  assert.equal(loan.total_due_cents, 100137);
});

test('fresh account list ensures system accounts and exactly one fallback bank', async () => {
  const db = new FakeD1();
  const accounts = await list_finance_accounts(db, 'default');
  const active_banks = accounts.filter((account) => account.is_bank_account && !account.is_archived);

  assert.equal(active_banks.length, 1);
  assert.equal(active_banks[0].name, 'Default Checking');
  assert.equal(active_banks[0].is_default_bank_account, 1);
  assert.equal(accounts.some((account) => account.name === 'Uncategorized Expense'), true);
  assert.equal(accounts.some((account) => account.name === 'Uncategorized Income'), true);
  assert.equal(accounts.some((account) => account.name === 'Opening Balances Equity'), true);
});

test('finance day detail handles no user-created accounts with a clean empty projection', async () => {
  const db = new FakeD1();
  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-10', as_of_date: '2026-06-09' });

  assert.equal(detail.date, '2026-06-10');
  assert.equal(detail.as_of_date, '2026-06-09');
  assert.equal(detail.date_relation, 'future');
  assert.equal(detail.has_accounts, false);
  assert.equal(detail.has_meaningful_balance, false);
  assert.equal(detail.projected_total_balance_cents, 0);
  assert.equal(detail.day_delta_cents, 0);
  assert.deepEqual(detail.accounts, []);
  assert.deepEqual(detail.entries, []);
});

test('finance day detail shows balances without activity', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '123.45',
    is_default_bank_account: true,
  });

  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-10', as_of_date: '2026-06-09' });

  assert.equal(detail.has_accounts, true);
  assert.equal(detail.has_meaningful_balance, true);
  assert.equal(detail.projected_total_balance_cents, 12345);
  assert.equal(detail.actual_total_balance_cents, 12345);
  assert.equal(detail.day_delta_cents, 0);
  assert.deepEqual(detail.accounts.map((account) => [account.id, account.projected_balance_cents, account.actual_balance_cents]), [['checking', 12345, 12345]]);
  assert.deepEqual(detail.entries, []);
});

test('finance day detail classifies future one-off journal entries as scheduled', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '5.00',
    entry_date: '2026-06-10',
    description: 'Pizza',
    bank_account_id: 'checking',
  });

  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-10', as_of_date: '2026-06-09' });

  assert.equal(detail.projected_total_balance_cents, 9500);
  assert.equal(detail.actual_total_balance_cents, 10000);
  assert.equal(detail.day_delta_cents, -500);
  assert.equal(detail.posted_day_delta_cents, 0);
  assert.equal(detail.scheduled_day_delta_cents, -500);
  assert.equal(detail.money_in_cents, 0);
  assert.equal(detail.money_out_cents, 500);
  assert.deepEqual(detail.entries.map((entry) => [
    entry.source_kind,
    entry.display_status,
    entry.is_actual,
    entry.is_projected,
    entry.description,
    entry.account_name,
    entry.amount_cents,
  ]), [
    ['journal_entry', 'scheduled', false, true, 'Pizza', 'Checking', -500],
  ]);
});


test('finance day detail exposes transfer display amount while preserving neutral net', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    bank_account_type: 'checking',
    is_default_bank_account: true,
  });
  await create_finance_account(db, 'default', {
    id: 'savings',
    name: 'Savings',
    initial_balance: '25.00',
    bank_account_type: 'savings',
  });
  await create_finance_transfer(db, {
    user_id: 'default',
    entry_date: '2026-06-10',
    amount: '12.34',
    source_account_id: 'checking',
    destination_account_id: 'savings',
    description: 'Move to savings',
  });

  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-10', as_of_date: '2026-06-09' });
  const transfer = detail.entries.find((entry) => entry.entry_kind === 'transfer');

  assert.equal(detail.day_delta_cents, 0);
  assert.equal(detail.scheduled_day_delta_cents, 0);
  assert.equal(detail.money_in_cents, 0);
  assert.equal(detail.money_out_cents, 0);
  assert.equal(transfer.amount_cents, 0);
  assert.equal(transfer.amount, '$0.00');
  assert.equal(transfer.display_amount_cents, 1234);
  assert.equal(transfer.display_amount, '$12.34');
  assert.equal(transfer.transfer_amount_cents, 1234);
});

test('finance day detail classifies today one-offs as posted while recurring stays scheduled', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '5.00',
    entry_date: '2026-06-10',
    description: 'Pizza',
    bank_account_id: 'checking',
  });
  await create_recurring_template(db, 'default', {
    id: 'coffee',
    entry_kind: 'expense',
    amount: '3.00',
    description: 'Coffee',
    start_date: '2026-06-10',
    frequency: 'daily',
    bank_account_id: 'checking',
  });

  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-10', as_of_date: '2026-06-10' });

  assert.equal(detail.date_relation, 'today');
  assert.equal(detail.projected_total_balance_cents, 9200);
  assert.equal(detail.actual_total_balance_cents, 9500);
  assert.equal(detail.posted_day_delta_cents, -500);
  assert.equal(detail.scheduled_day_delta_cents, -300);
  assert.deepEqual(detail.entries.map((entry) => [entry.source_kind, entry.display_status, entry.description, entry.amount_cents]), [
    ['journal_entry', 'posted', 'Pizza', -500],
    ['recurring_occurrence', 'scheduled', 'Coffee', -300],
  ]);
});

test('finance day detail includes recurring occurrences and respects skips', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  const rent = await create_recurring_template(db, 'default', {
    id: 'rent',
    entry_kind: 'expense',
    amount: '20.00',
    description: 'Rent',
    start_date: '2026-06-10',
    frequency: 'daily',
    bank_account_id: 'checking',
  });
  await set_recurring_skip(db, 'default', rent.id, '2026-06-11', true);

  const active = await finance_day_detail(db, { user_id: 'default', date: '2026-06-10', as_of_date: '2026-06-09' });
  const skipped = await finance_day_detail(db, { user_id: 'default', date: '2026-06-11', as_of_date: '2026-06-09' });

  assert.equal(active.projected_total_balance_cents, 8000);
  assert.equal(active.scheduled_day_delta_cents, -2000);
  assert.deepEqual(active.entries.map((entry) => [entry.source_kind, entry.display_status, entry.description, entry.amount_cents, entry.recurring_entry_id, entry.id]), [
    ['recurring_occurrence', 'scheduled', 'Rent', -2000, 'rent', 'rent:2026-06-10'],
  ]);
  assert.equal(skipped.projected_total_balance_cents, 8000);
  assert.equal(skipped.scheduled_day_delta_cents, 0);
  assert.deepEqual(skipped.entries, []);
});

test('finance day detail does not auto-post past recurring occurrences', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  await create_recurring_template(db, 'default', {
    id: 'rent',
    entry_kind: 'expense',
    amount: '20.00',
    description: 'Rent',
    start_date: '2026-06-10',
    frequency: 'daily',
    bank_account_id: 'checking',
  });

  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-10', as_of_date: '2026-06-12' });

  assert.equal(detail.date_relation, 'past');
  assert.equal(detail.actual_total_balance_cents, 10000);
  assert.equal(detail.projected_total_balance_cents, 8000);
  assert.deepEqual(detail.entries.map((entry) => [entry.source_kind, entry.display_status, entry.is_actual]), [
    ['recurring_occurrence', 'scheduled', false],
  ]);
});

test('finance day detail summarizes multiple accounts and total projected balance', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  await create_finance_account(db, 'default', {
    id: 'savings',
    name: 'Savings',
    initial_balance: '200.00',
  });
  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '10.00',
    entry_date: '2026-06-10',
    description: 'Lunch',
    bank_account_id: 'checking',
  });
  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'income',
    amount: '25.00',
    entry_date: '2026-06-10',
    description: 'Refund',
    bank_account_id: 'savings',
  });

  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-10', as_of_date: '2026-06-10' });

  assert.equal(detail.projected_total_balance_cents, 31500);
  assert.equal(detail.actual_total_balance_cents, 31500);
  assert.equal(detail.day_delta_cents, 1500);
  assert.equal(detail.posted_day_delta_cents, 1500);
  assert.equal(detail.scheduled_day_delta_cents, 0);
  assert.equal(detail.money_in_cents, 2500);
  assert.equal(detail.money_out_cents, 1000);
  assert.deepEqual(detail.accounts.map((account) => [account.id, account.projected_balance_cents, account.day_delta_cents]), [
    ['checking', 9000, -1000],
    ['savings', 22500, 2500],
  ]);
});

test('creating first user bank archives unreferenced fallback and makes user bank default', async () => {
  const db = new FakeD1();
  await list_finance_accounts(db, 'default');

  const checking = await create_finance_account(db, 'default', {
    id: 'user-checking',
    name: 'Checking',
    initial_balance: '500.00',
  });
  assert.equal(checking.is_default_bank_account, 1);

  const accounts = await list_finance_accounts(db, 'default', { include_archived: true });
  const active_banks = accounts.filter((account) => account.is_bank_account && !account.is_archived);
  assert.deepEqual(active_banks.map((account) => account.id), ['user-checking']);
  assert.equal(accounts.find((account) => account.id === 'finance:default:default-checking')?.is_archived, 1);
  assert.equal((await get_default_bank_account(db, 'default')).id, 'user-checking');
});

test('account default normalization is idempotent and repairs multiple defaults', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', { id: 'bank-a', name: 'Bank A', initial_balance: '100.00', is_default_bank_account: true }, new Date('2026-06-01T00:00:00.000Z'));
  await create_finance_account(db, 'default', { id: 'bank-b', name: 'Bank B', initial_balance: '200.00', is_default_bank_account: true }, new Date('2026-06-02T00:00:00.000Z'));
  db.finance_accounts.get('bank-a').is_default_bank_account = 1;
  db.finance_accounts.get('bank-b').updated_at = '2026-06-03T00:00:00.000Z';

  const normalized = await normalize_default_bank_account(db, 'default');
  assert.equal(normalized.id, 'bank-b');
  const active_defaults = (await list_finance_accounts(db, 'default')).filter((account) => account.is_bank_account && account.is_default_bank_account && !account.is_archived);
  assert.deepEqual(active_defaults.map((account) => account.id), ['bank-b']);

  await list_finance_accounts(db, 'default');
  await projected_balances(db, { user_id: 'default', start_date: '2026-06-01', end_date: '2026-06-03' });
  const active_banks = (await list_finance_accounts(db, 'default')).filter((account) => account.is_bank_account && !account.is_archived);
  assert.equal(active_banks.length, 2);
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

test('normalizes and expands monthly recurring entries on multiple days', () => {
  assert.deepEqual(normalize_monthly_days([15, '1', 15]), [1, 15]);
  assert.throws(() => normalize_monthly_days([]));
  assert.throws(() => normalize_monthly_days([0, 32]));

  const twice_monthly = expand_recurring_template({
    id: 'twice-monthly',
    user_id: 'default',
    description: 'Investment',
    start_date: '2026-06-10',
    end_date: '2026-08-15',
    frequency: 'monthly',
    interval: 1,
    monthly_days: [1, 15],
    amount_cents: 10000,
    entry_kind: 'expense',
    bank_account_id: 'bank',
    offset_account_id: 'expense',
    is_archived: 0,
  }, { start_date: '2026-06-01', end_date: '2026-08-31' });
  assert.deepEqual(twice_monthly.map((entry) => entry.entry_date), [
    '2026-06-15',
    '2026-07-01',
    '2026-07-15',
    '2026-08-01',
    '2026-08-15',
  ]);

  const clamped = expand_recurring_template({
    id: 'clamped',
    user_id: 'default',
    description: 'Month end',
    start_date: '2026-01-30',
    frequency: 'monthly',
    interval: 1,
    monthly_days: [30, 31],
    amount_cents: 10000,
    entry_kind: 'expense',
    bank_account_id: 'bank',
    offset_account_id: 'expense',
    is_archived: 0,
  }, { start_date: '2026-01-01', end_date: '2026-03-31' });
  assert.deepEqual(clamped.map((entry) => entry.entry_date), [
    '2026-01-30',
    '2026-01-31',
    '2026-02-28',
    '2026-03-30',
    '2026-03-31',
  ]);

  const skipped = expand_recurring_template({
    id: 'skipped',
    user_id: 'default',
    description: 'Twice monthly',
    start_date: '2026-06-01',
    frequency: 'monthly',
    interval: 1,
    monthly_days: [1, 15],
    amount_cents: 10000,
    entry_kind: 'expense',
    bank_account_id: 'bank',
    offset_account_id: 'expense',
    is_archived: 0,
  }, { start_date: '2026-06-01', end_date: '2026-06-30', skips: new Set(['2026-06-15']) });
  assert.deepEqual(skipped.map((entry) => entry.entry_date), ['2026-06-01']);
});

test('monthly recurring templates with multiple days persist and affect projections', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '1000.00',
    is_default_bank_account: true,
  });
  const template = await create_recurring_template(db, 'default', {
    id: 'investment',
    description: 'Investment',
    start_date: '2026-06-01',
    frequency: 'monthly',
    monthly_days: [15, 1],
    entry_kind: 'expense',
    amount: '100.00',
    bank_account_id: 'checking',
  });
  assert.deepEqual(template.monthly_days, [1, 15]);
  await set_recurring_skip(db, 'default', template.id, '2026-06-15', true);

  const entries = await list_finance_entries(db, {
    user_id: 'default',
    start_date: '2026-06-01',
    end_date: '2026-07-15',
  });
  assert.deepEqual(entries.filter((entry) => entry.is_recurring).map((entry) => entry.entry_date), [
    '2026-06-01',
    '2026-07-01',
    '2026-07-15',
  ]);

  const projection = await projected_balances(db, {
    user_id: 'default',
    start_date: '2026-06-01',
    end_date: '2026-07-15',
    account_id: 'checking',
  });
  assert.deepEqual(projection.balances.filter((row) => ['2026-06-01', '2026-06-15', '2026-07-01', '2026-07-15'].includes(row.date)).map((row) => [row.date, row.balance_cents]), [
    ['2026-06-01', 90000],
    ['2026-06-15', 90000],
    ['2026-07-01', 80000],
    ['2026-07-15', 70000],
  ]);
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

test('projected balances total all bank accounts by default and support explicit account filtering', async () => {
  const db = new FakeD1();
  await list_finance_accounts(db, 'default');
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '500.00',
  });
  await create_finance_account(db, 'default', {
    id: 'savings',
    name: 'Savings',
    initial_balance: '1000.00',
  });

  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '5.00',
    entry_date: '2026-06-11',
    description: 'pizza',
    bank_account_id: 'checking',
  });
  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'income',
    amount: '100.00',
    entry_date: '2026-06-12',
    description: 'payback',
    bank_account_id: 'checking',
  });
  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '300.00',
    entry_date: '2026-06-11',
    description: 'savings purchase',
    bank_account_id: 'savings',
  });

  const default_projection = await projected_balances(db, {
    user_id: 'default',
    start_date: '2026-06-10',
    end_date: '2026-06-13',
  });
  assert.equal(default_projection.scope, 'all_accounts');
  assert.equal(default_projection.account, null);
  assert.equal(default_projection.label, 'All bank accounts');
  assert.deepEqual(default_projection.balances.map((row) => [row.date, row.balance, row.balance_cents]), [
    ['2026-06-10', '$1,500.00', 150000],
    ['2026-06-11', '$1,195.00', 119500],
    ['2026-06-12', '$1,295.00', 129500],
    ['2026-06-13', '$1,295.00', 129500],
  ]);

  const checking_projection = await projected_balances(db, {
    user_id: 'default',
    start_date: '2026-06-10',
    end_date: '2026-06-13',
    account_id: 'checking',
  });
  assert.equal(checking_projection.scope, 'account');
  assert.equal(checking_projection.account.id, 'checking');
  assert.deepEqual(checking_projection.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-10', 50000],
    ['2026-06-11', 49500],
    ['2026-06-12', 59500],
    ['2026-06-13', 59500],
  ]);

  const savings_projection = await projected_balances(db, {
    user_id: 'default',
    start_date: '2026-06-10',
    end_date: '2026-06-13',
    account_id: 'savings',
  });
  assert.deepEqual(savings_projection.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-10', 100000],
    ['2026-06-11', 70000],
    ['2026-06-12', 70000],
    ['2026-06-13', 70000],
  ]);
});

test('finance overview and balance series match day detail projected totals', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  await create_finance_account(db, 'default', {
    id: 'savings',
    name: 'Savings',
    initial_balance: '50.00',
  });
  await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '10.00',
    entry_date: '2026-06-10',
    description: 'Lunch',
    bank_account_id: 'checking',
  });
  const subscription = await create_recurring_template(db, 'default', {
    id: 'subscription',
    entry_kind: 'expense',
    amount: '5.00',
    description: 'Subscription',
    start_date: '2026-06-10',
    frequency: 'daily',
    bank_account_id: 'savings',
  });
  await set_recurring_skip(db, 'default', subscription.id, '2026-06-11', true);

  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-11', as_of_date: '2026-06-09' });
  const overview = await finance_overview(db, { user_id: 'default', today: '2026-06-11', days: 2 });
  const series = await finance_balance_series(db, {
    user_id: 'default',
    start_date: '2026-06-11',
    end_date: '2026-06-11',
  });

  assert.equal(detail.projected_total_balance_cents, 13500);
  assert.equal(overview.today_balance.balance_cents, detail.projected_total_balance_cents);
  assert.equal(series.balances[0].balance_cents, detail.projected_total_balance_cents);
  assert.equal(overview.scope, 'all_accounts');
  assert.equal(overview.label, 'All bank accounts');
  assert.deepEqual(overview.balances.map((row) => row.date), ['2026-06-10', '2026-06-11']);
});

test('recurring template delete removes setup, skips, tags, and future projections', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  const template = await create_recurring_template(db, 'default', {
    id: 'coffee',
    entry_kind: 'expense',
    amount: '5.00',
    description: 'Coffee',
    start_date: '2026-06-01',
    frequency: 'daily',
    bank_account_id: 'checking',
    tags: 'Caffeine',
  });
  await set_recurring_skip(db, 'default', template.id, '2026-06-03', true);

  const before = await list_finance_entries(db, {
    user_id: 'default',
    start_date: '2026-06-01',
    end_date: '2026-06-04',
  });
  assert.deepEqual(before.filter((entry) => entry.is_recurring).map((entry) => entry.entry_date), [
    '2026-06-01',
    '2026-06-02',
    '2026-06-04',
  ]);
  assert.equal(db.taggings.size, 1);

  const deleted = await delete_recurring_template(db, 'default', template.id);
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.deletion_mode, 'hard');
  assert.equal(deleted.posted_history_preserved, false);
  assert.deepEqual(await list_recurring_templates(db, 'default'), []);
  assert.equal(db.finance_recurring_templates.has(template.id), false);
  assert.equal([...db.finance_recurring_skips.values()].some((skip) => skip.recurring_template_id === template.id), false);
  assert.equal(db.taggings.size, 0);

  const after = await list_finance_entries(db, {
    user_id: 'default',
    start_date: '2026-06-01',
    end_date: '2026-06-04',
  });
  assert.deepEqual(after.filter((entry) => entry.is_recurring), []);
  const detail = await finance_day_detail(db, { user_id: 'default', date: '2026-06-02', as_of_date: '2026-06-01' });
  assert.equal(detail.projected_total_balance_cents, 10000);
  assert.deepEqual(detail.entries, []);
  await assert.rejects(() => delete_recurring_template(db, 'default', 'missing'), /not found/i);
});

test('setting a default bank account unsets the previous default', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', { id: 'bank-a', name: 'Bank A', initial_balance: '0', is_default_bank_account: true });
  await create_finance_account(db, 'default', { id: 'bank-b', name: 'Bank B', initial_balance: '0', is_default_bank_account: true });

  assert.equal((await get_default_bank_account(db, 'default')).id, 'bank-b');
  await set_default_bank_account(db, 'default', 'bank-a');
  assert.equal((await get_default_bank_account(db, 'default')).id, 'bank-a');
});

test('finance entry edits create history with optional notes', async () => {
  const db = new FakeD1();
  await ensure_finance_system_accounts(db, 'default');
  const entry = await create_simple_finance_entry(db, {
    user_id: 'default',
    entry_kind: 'expense',
    amount: '5.00',
    entry_date: '2026-06-01',
    description: 'Pizza',
  });
  const updated = await update_simple_finance_entry(db, 'default', entry.id, {
    amount: '7.50',
    description: 'Pizza and soda',
    edit_note: '  receipt corrected  ',
  });
  assert.equal(updated.amount_cents, 750);
  assert.equal(updated.history.length, 1);
  assert.equal(updated.history[0].note, 'receipt corrected');
  assert.deepEqual(updated.history[0].changed_fields.sort(), ['amount_cents', 'description']);
  assert.equal(updated.history[0].before_snapshot.amount_cents, 500);
  assert.equal(updated.history[0].after_snapshot.amount_cents, 750);
});

test('recurring occurrence edit stores one override and updates projections without duplicates', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'default', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  const template = await create_recurring_template(db, 'default', {
    id: 'rent-template',
    entry_kind: 'expense',
    amount: '10.00',
    start_date: '2026-06-01',
    frequency: 'daily',
    description: 'Rent',
    bank_account_id: 'checking',
  });

  const edited = await update_simple_finance_entry(db, 'default', `recurring:${template.id}:2026-06-03`, {
    amount: '25.00',
    description: 'Special rent',
    edit_note: 'one day adjustment',
  });
  assert.equal(edited.amount_cents, 2500);
  assert.equal(edited.history[0].target_type, 'recurring_occurrence');
  assert.equal(edited.history[0].note, 'one day adjustment');

  const entries = await list_finance_entries(db, { user_id: 'default', start_date: '2026-06-01', end_date: '2026-06-04' });
  assert.deepEqual(entries.map((entry) => [entry.entry_date, entry.description, entry.amount_cents]), [
    ['2026-06-01', 'Rent', 1000],
    ['2026-06-02', 'Rent', 1000],
    ['2026-06-03', 'Special rent', 2500],
    ['2026-06-04', 'Rent', 1000],
  ]);

  const balances = await projected_balances(db, { user_id: 'default', start_date: '2026-06-01', end_date: '2026-06-04', account_id: 'checking' });
  assert.deepEqual(balances.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-01', 9000],
    ['2026-06-02', 8000],
    ['2026-06-03', 5500],
    ['2026-06-04', 4500],
  ]);

  const day = await finance_day_detail(db, { user_id: 'default', date: '2026-06-03', as_of_date: '2026-06-01' });
  assert.deepEqual(day.entries.map((entry) => [entry.description, entry.amount_cents, entry.source_kind]), [
    ['Special rent', -2500, 'recurring_occurrence'],
  ]);
});

test('finance list metadata queries stay within the D1 100-variable limit', async () => {
  const db = new FakeD1();
  await ensure_finance_system_accounts(db, 'default');
  const accounts = [...db.finance_accounts.values()];
  const bank = accounts.find((account) => account.is_default_bank_account);
  const offset = accounts.find((account) => account.account_type === 'expense');
  const timestamp = '2026-06-01T00:00:00.000Z';

  for (let index = 0; index < 101; index += 1) {
    const entry_id = `entry-${index}`;
    db.finance_journal_entries.set(entry_id, {
      id: entry_id,
      user_id: 'default',
      entry_date: '2026-06-01',
      description: `Posted ${index}`,
      source: 'web',
      raw_input: null,
      recurring_template_id: null,
      occurrence_date: null,
      created_at: timestamp,
      updated_at: timestamp,
    });
    db.finance_journal_lines.set(`${entry_id}:offset`, {
      id: `${entry_id}:offset`,
      entry_id,
      account_id: offset.id,
      debit_cents: 100,
      credit_cents: 0,
      memo: null,
      created_at: timestamp,
    });
    db.finance_journal_lines.set(`${entry_id}:bank`, {
      id: `${entry_id}:bank`,
      entry_id,
      account_id: bank.id,
      debit_cents: 0,
      credit_cents: 100,
      memo: null,
      created_at: timestamp,
    });

    const template_id = `template-${index}`;
    db.finance_recurring_templates.set(template_id, {
      id: template_id,
      user_id: 'default',
      description: `Recurring ${index}`,
      start_date: '2026-06-01',
      end_date: '2026-06-01',
      frequency: 'daily',
      interval: 1,
      bank_account_id: bank.id,
      offset_account_id: offset.id,
      amount_cents: 100,
      entry_kind: 'expense',
      source: 'web',
      raw_input: null,
      is_archived: 0,
      monthly_days: null,
      created_at: timestamp,
      updated_at: timestamp,
    });
  }

  db.finance_recurring_skips.set('template-99:2026-06-01', {
    id: 'skip-99',
    recurring_template_id: 'template-99',
    occurrence_date: '2026-06-01',
    created_at: timestamp,
  });
  db.finance_recurring_occurrence_overrides.set('default:template-100:2026-06-01', {
    id: 'override-100',
    user_id: 'default',
    recurring_entry_id: 'template-100',
    occurrence_date: '2026-06-01',
    journal_entry_id: 'entry-100',
    created_at: timestamp,
    updated_at: timestamp,
  });

  const prepared_sql = [];
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    prepared_sql.push(sql);
    const variable_numbers = [...sql.matchAll(/\?(\d+)/g)].map((match) => Number(match[1]));
    if (variable_numbers.length) assert.ok(Math.max(...variable_numbers) <= 100, sql);
    return prepare(sql);
  };

  const entries = await list_finance_entries(db, {
    user_id: 'default',
    start_date: '2026-06-01',
    end_date: '2026-06-01',
  });

  assert.equal(entries.length, 200);
  assert.equal(entries.some((entry) => entry.id === 'template-99:2026-06-01'), false);
  assert.equal(entries.some((entry) => entry.id === 'template-100:2026-06-01'), false);
  assert.equal(prepared_sql.filter((sql) => sql.includes('FROM finance_journal_lines')).length, 3);
  assert.equal(prepared_sql.filter((sql) => sql.includes('FROM finance_recurring_occurrence_overrides')).length, 3);
});
