import assert from 'node:assert/strict';
import test from 'node:test';

import { FakeD1 } from './fake_d1.mjs';
import { onRequestGet as listAccounts, onRequestPost as createAccount } from '../functions/api/finance/accounts/index.js';
import { onRequestGet as listBalances } from '../functions/api/finance/balances.js';
import { onRequestGet as listEntries, onRequestPost as createEntry } from '../functions/api/finance/entries/index.js';
import { onRequestDelete as deleteEntry } from '../functions/api/finance/entries/[id].js';
import { onRequestPost as createRecurring } from '../functions/api/finance/recurring/index.js';
import { onRequestPost as setSkip } from '../functions/api/finance/recurring/[id]/skips.js';

function env(db) {
  return {
    DB: db,
    DEFAULT_USER_ID: 'test-user',
    APP_TIMEZONE: 'America/Anchorage',
  };
}

function request(path) {
  return new Request(`https://example.com${path}`);
}

function json_request(path, body, method = 'POST') {
  return new Request(`https://example.com${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('finance API validates date ranges', async () => {
  const db = new FakeD1();
  const missing = await listEntries({ request: request('/api/finance/entries'), env: env(db) });
  assert.equal(missing.status, 400);

  const bad_balance = await listBalances({ request: request('/api/finance/balances?start=2026-06-01&end=nope'), env: env(db) });
  assert.equal(bad_balance.status, 400);
});

test('finance API creates accounts, entries, recurring skips, and projected balances', async () => {
  const db = new FakeD1();
  const account_response = await createAccount({
    request: json_request('/api/finance/accounts', {
      id: 'checking',
      name: 'Checking',
      initial_balance: '100.00',
      is_default_bank_account: true,
    }),
    env: env(db),
  });
  const account_body = await account_response.json();
  assert.equal(account_response.status, 201);
  assert.equal(account_body.data.name, 'Checking');

  const accounts_response = await listAccounts({ request: request('/api/finance/accounts'), env: env(db) });
  const accounts_body = await accounts_response.json();
  assert.equal(accounts_body.data.some((account) => account.name === 'Checking' && account.is_default_bank_account), true);

  const entry_response = await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'expense',
      amount: '10.00',
      entry_date: '2026-06-02',
      description: 'Lunch',
      bank_account_id: 'checking',
      tags: ['Food', 'work, food'],
    }),
    env: env(db),
  });
  const entry_body = await entry_response.json();
  assert.equal(entry_response.status, 201);
  assert.equal(entry_body.data.entry_kind, 'expense');
  assert.deepEqual(entry_body.data.tags.map((tag) => tag.name), ['Food', 'work']);
  assert.equal(entry_body.data.lines.reduce((sum, line) => sum + line.debit_cents, 0), 1000);
  assert.equal(entry_body.data.lines.reduce((sum, line) => sum + line.credit_cents, 0), 1000);

  const recurring_response = await createRecurring({
    request: json_request('/api/finance/recurring', {
      id: 'coffee',
      entry_kind: 'expense',
      amount: '5.00',
      description: 'Coffee',
      start_date: '2026-06-03',
      frequency: 'daily',
      bank_account_id: 'checking',
      tags: 'Caffeine',
    }),
    env: env(db),
  });
  const recurring_body = await recurring_response.json();
  assert.equal(recurring_response.status, 201);
  assert.equal(recurring_body.data.id, 'coffee');
  assert.deepEqual(recurring_body.data.tags.map((tag) => tag.name), ['Caffeine']);

  const skip_response = await setSkip({
    request: json_request('/api/finance/recurring/coffee/skips', { occurrence_date: '2026-06-04', skipped: true }),
    env: env(db),
    params: { id: 'coffee' },
  });
  assert.equal(skip_response.status, 200);

  const entries_response = await listEntries({
    request: request('/api/finance/entries?start=2026-06-01&end=2026-06-05'),
    env: env(db),
  });
  const entries_body = await entries_response.json();
  assert.equal(db.taggings.size, 3);
  assert.deepEqual(entries_body.data.map((entry) => [entry.entry_date, entry.description, entry.is_recurring]), [
    ['2026-06-02', 'Lunch', false],
    ['2026-06-03', 'Coffee', true],
    ['2026-06-05', 'Coffee', true],
  ]);
  assert.deepEqual(entries_body.data.find((entry) => entry.description === 'Lunch').tags.map((tag) => tag.name), ['Food', 'work']);
  assert.deepEqual(entries_body.data.filter((entry) => entry.description === 'Coffee').map((entry) => entry.tags.map((tag) => tag.name)), [
    ['Caffeine'],
    ['Caffeine'],
  ]);

  const balances_response = await listBalances({
    request: request('/api/finance/balances?start=2026-06-01&end=2026-06-05&account_id=checking'),
    env: env(db),
  });
  const balances_body = await balances_response.json();
  assert.deepEqual(balances_body.data.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-01', 10000],
    ['2026-06-02', 9000],
    ['2026-06-03', 8500],
    ['2026-06-04', 8500],
    ['2026-06-05', 8000],
  ]);
});

test('finance entry delete removes generic finance taggings', async () => {
  const db = new FakeD1();
  await createAccount({
    request: json_request('/api/finance/accounts', {
      id: 'checking',
      name: 'Checking',
      initial_balance: '100.00',
      is_default_bank_account: true,
    }),
    env: env(db),
  });

  const entry_response = await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'expense',
      amount: '10.00',
      entry_date: '2026-06-02',
      description: 'Lunch',
      bank_account_id: 'checking',
      tags: 'Food',
    }),
    env: env(db),
  });
  const entry_body = await entry_response.json();
  assert.equal(entry_body.data.tags.length, 1);
  assert.equal(db.taggings.size, 1);

  const delete_response = await deleteEntry({
    request: request(`/api/finance/entries/${entry_body.data.id}`),
    env: env(db),
    params: { id: entry_body.data.id },
  });
  assert.equal(delete_response.status, 200);
  assert.equal(db.taggings.size, 0);
});

test('finance API creates loan entries through composite helper', async () => {
  const db = new FakeD1();
  await createAccount({
    request: json_request('/api/finance/accounts', {
      id: 'checking',
      name: 'Checking',
      initial_balance: '100.00',
      is_default_bank_account: true,
    }),
    env: env(db),
  });

  const response = await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'loan',
      amount: '100.00',
      entry_date: '2026-06-01',
      due_date: '2026-06-03',
      lender: 'Mom',
      charge: '$25',
      bank_account_id: 'checking',
      tags: 'School',
    }),
    env: env(db),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.data.entry_kind, 'loan');
  assert.equal(body.data.principal_cents, 10000);
  assert.equal(body.data.total_due_cents, 12500);
  assert.equal(body.data.borrowed_entry.entry_kind, 'income');
  assert.equal(body.data.repayment_entry.entry_kind, 'expense');
  assert.deepEqual(body.data.borrowed_entry.tags.map((tag) => tag.name), ['School']);

  const entries_response = await listEntries({
    request: request('/api/finance/entries?start=2026-06-01&end=2026-06-03'),
    env: env(db),
  });
  const entries_body = await entries_response.json();
  assert.deepEqual(entries_body.data.map((entry) => [entry.entry_date, entry.description, entry.entry_kind, entry.amount_cents]), [
    ['2026-06-01', 'Loan from Mom', 'income', 10000],
    ['2026-06-03', 'Loan repayment to Mom', 'expense', 12500],
  ]);
});

test('finance API rejects invalid loan dates', async () => {
  const db = new FakeD1();
  const response = await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'loan',
      amount: '100.00',
      entry_date: '2026-06-03',
      due_date: '2026-06-01',
    }),
    env: env(db),
  });
  assert.equal(response.status, 400);
});

test('finance recurring API accepts sorted monthly days and rejects invalid values', async () => {
  const db = new FakeD1();
  await createAccount({
    request: json_request('/api/finance/accounts', {
      id: 'checking',
      name: 'Checking',
      initial_balance: '100.00',
      is_default_bank_account: true,
    }),
    env: env(db),
  });

  const recurring_response = await createRecurring({
    request: json_request('/api/finance/recurring', {
      id: 'twice-monthly',
      entry_kind: 'expense',
      amount: '10.00',
      description: 'Twice monthly',
      start_date: '2026-06-01',
      frequency: 'monthly',
      monthly_days: [15, 1, 15],
      bank_account_id: 'checking',
    }),
    env: env(db),
  });
  const recurring_body = await recurring_response.json();
  assert.equal(recurring_response.status, 201);
  assert.deepEqual(recurring_body.data.monthly_days, [1, 15]);

  const entries_response = await listEntries({
    request: request('/api/finance/entries?start=2026-06-01&end=2026-06-30'),
    env: env(db),
  });
  const entries_body = await entries_response.json();
  assert.deepEqual(entries_body.data.map((entry) => entry.entry_date), ['2026-06-01', '2026-06-15']);

  const invalid_response = await createRecurring({
    request: json_request('/api/finance/recurring', {
      entry_kind: 'expense',
      amount: '10.00',
      description: 'Invalid monthly',
      start_date: '2026-06-01',
      frequency: 'monthly',
      monthly_days: [0, 32],
      bank_account_id: 'checking',
    }),
    env: env(db),
  });
  assert.equal(invalid_response.status, 400);

  const weekly_response = await createRecurring({
    request: json_request('/api/finance/recurring', {
      id: 'weekly',
      entry_kind: 'expense',
      amount: '10.00',
      description: 'Weekly',
      start_date: '2026-06-01',
      frequency: 'weekly',
      monthly_days: [1, 15],
      bank_account_id: 'checking',
    }),
    env: env(db),
  });
  const weekly_body = await weekly_response.json();
  assert.equal(weekly_response.status, 201);
  assert.equal(weekly_body.data.monthly_days, null);
});

test('finance balances endpoint uses current default account and calendar display shape', async () => {
  const db = new FakeD1();
  await listAccounts({ request: request('/api/finance/accounts'), env: env(db) });
  const account_response = await createAccount({
    request: json_request('/api/finance/accounts', {
      id: 'checking',
      name: 'Checking',
      initial_balance: '500.00',
    }),
    env: env(db),
  });
  const account_body = await account_response.json();
  assert.equal(account_body.data.is_default_bank_account, 1);

  const accounts_response = await listAccounts({ request: request('/api/finance/accounts'), env: env(db) });
  const accounts_body = await accounts_response.json();
  const active_banks = accounts_body.data.filter((account) => account.is_bank_account && !account.is_archived);
  assert.deepEqual(active_banks.map((account) => account.id), ['checking']);

  const initial_response = await listBalances({
    request: request('/api/finance/balances?start=2026-06-10&end=2026-06-12'),
    env: env(db),
  });
  const initial_body = await initial_response.json();
  assert.equal(initial_body.data.account.id, 'checking');
  assert.deepEqual(initial_body.data.balances.map((row) => [row.date, row.balance, row.balance_cents]), [
    ['2026-06-10', '$500.00', 50000],
    ['2026-06-11', '$500.00', 50000],
    ['2026-06-12', '$500.00', 50000],
  ]);

  await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'expense',
      amount: '5.00',
      entry_date: '2026-06-11',
      description: 'pizza',
      bank_account_id: 'checking',
    }),
    env: env(db),
  });
  await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'income',
      amount: '100.00',
      entry_date: '2026-06-12',
      description: 'refund',
      bank_account_id: 'checking',
    }),
    env: env(db),
  });

  const changed_response = await listBalances({
    request: request('/api/finance/balances?start=2026-06-10&end=2026-06-12'),
    env: env(db),
  });
  const changed_body = await changed_response.json();
  assert.deepEqual(changed_body.data.balances.map((row) => [row.date, row.balance]), [
    ['2026-06-10', '$500.00'],
    ['2026-06-11', '$495.00'],
    ['2026-06-12', '$595.00'],
  ]);
});
