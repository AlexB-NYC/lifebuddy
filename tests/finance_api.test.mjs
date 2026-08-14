import assert from 'node:assert/strict';
import test from 'node:test';

import { FakeD1 } from './fake_d1.mjs';
import { onRequestGet as listAccounts, onRequestPost as createAccount } from '../functions/api/finance/accounts/index.js';
import { onRequestGet as listBalances } from '../functions/api/finance/balances.js';
import { onRequestGet as getOverview } from '../functions/api/finance/overview.js';
import { onRequestGet as listEntries, onRequestPost as createEntry } from '../functions/api/finance/entries/index.js';
import { onRequestDelete as deleteEntry, onRequestPatch as updateEntry } from '../functions/api/finance/entries/[id].js';
import { onRequestPost as createRecurring } from '../functions/api/finance/recurring/index.js';
import { onRequestPatch as updateRecurring, onRequestDelete as deleteRecurring } from '../functions/api/finance/recurring/[id].js';
import { onRequestPost as setSkip } from '../functions/api/finance/recurring/[id]/skips.js';
import { finance_day_detail } from '../functions/_lib/finance_repository.mjs';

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
  const missing = await listEntries({ request: request('/api/finance/entries?today=2026-06-24'), env: env(db) });
  const missing_body = await missing.json();
  assert.equal(missing.status, 200);
  assert.equal(missing_body.data.length, 0);

  const bad_balance = await listBalances({ request: request('/api/finance/balances?start=2026-06-01&end=nope'), env: env(db) });
  assert.equal(bad_balance.status, 400);

  const reversed = await listBalances({ request: request('/api/finance/balances?start=2026-06-24&end=2026-06-01'), env: env(db) });
  assert.equal(reversed.status, 400);
});

test('finance APIs default missing ranges to previous month ending today', async () => {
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
  await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'expense',
      amount: '5.00',
      entry_date: '2026-06-24',
      description: 'Pizza',
      bank_account_id: 'checking',
    }),
    env: env(db),
  });

  const entries_response = await listEntries({ request: request('/api/finance/entries?today=2026-06-24'), env: env(db) });
  const entries_body = await entries_response.json();
  assert.equal(entries_response.status, 200);
  assert.deepEqual(entries_body.data.map((entry) => entry.description), ['Pizza']);

  const balances_response = await listBalances({ request: request('/api/finance/balances?today=2026-06-24&account_id=checking'), env: env(db) });
  const balances_body = await balances_response.json();
  assert.equal(balances_response.status, 200);
  assert.equal(balances_body.data.balances.length, 30);
  assert.equal(balances_body.data.balances.at(-1).date, '2026-06-24');
  assert.equal(balances_body.data.balances.at(-1).balance_cents, 9500);
  assert.equal(balances_body.data.balances.at(-1).balance, '$95.00');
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

test('finance recurring API accepts monthly-day arrays and single-day edit strings while rejecting invalid values', async () => {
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

  const single_day_update_response = await updateRecurring({
    request: json_request('/api/finance/recurring/twice-monthly', {
      start_date: '2026-06-22',
      end_date: null,
      frequency: 'monthly',
      interval: '1',
      entry_kind: 'expense',
      amount: '110',
      description: 'OpenAI Pro',
      bank_account_id: 'checking',
      monthly_days: '22',
    }, 'PATCH'),
    env: env(db),
    params: { id: 'twice-monthly' },
  });
  const single_day_update_body = await single_day_update_response.json();
  assert.equal(single_day_update_response.status, 200);
  assert.equal(single_day_update_body.data.description, 'OpenAI Pro');
  assert.equal(single_day_update_body.data.amount_cents, 11000);
  assert.deepEqual(single_day_update_body.data.monthly_days, [22]);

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

test('finance balances endpoint totals all accounts by default and preserves account filtering', async () => {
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
  await createAccount({
    request: json_request('/api/finance/accounts', {
      id: 'savings',
      name: 'Savings',
      initial_balance: '200.00',
    }),
    env: env(db),
  });

  const accounts_response = await listAccounts({ request: request('/api/finance/accounts'), env: env(db) });
  const accounts_body = await accounts_response.json();
  const active_banks = accounts_body.data.filter((account) => account.is_bank_account && !account.is_archived);
  assert.deepEqual(active_banks.map((account) => account.id), ['checking', 'savings']);

  const initial_response = await listBalances({
    request: request('/api/finance/balances?start=2026-06-10&end=2026-06-12'),
    env: env(db),
  });
  const initial_body = await initial_response.json();
  assert.equal(initial_body.data.scope, 'all_accounts');
  assert.equal(initial_body.data.account, null);
  assert.equal(initial_body.data.label, 'All bank accounts');
  assert.deepEqual(initial_body.data.balances.map((row) => [row.date, row.balance, row.balance_cents]), [
    ['2026-06-10', '$700.00', 70000],
    ['2026-06-11', '$700.00', 70000],
    ['2026-06-12', '$700.00', 70000],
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
    ['2026-06-10', '$700.00'],
    ['2026-06-11', '$695.00'],
    ['2026-06-12', '$795.00'],
  ]);

  const filtered_response = await listBalances({
    request: request('/api/finance/balances?start=2026-06-10&end=2026-06-12&account_id=checking'),
    env: env(db),
  });
  const filtered_body = await filtered_response.json();
  assert.equal(filtered_body.data.scope, 'account');
  assert.equal(filtered_body.data.account.id, 'checking');
  assert.deepEqual(filtered_body.data.balances.map((row) => [row.date, row.balance]), [
    ['2026-06-10', '$500.00'],
    ['2026-06-11', '$495.00'],
    ['2026-06-12', '$595.00'],
  ]);
});

test('finance overview returns calendar-compatible total balance points ending today', async () => {
  const db = new FakeD1();
  await createAccount({
    request: json_request('/api/finance/accounts', {
      id: 'checking',
      name: 'Checking',
      initial_balance: '500.00',
      is_default_bank_account: true,
    }),
    env: env(db),
  });
  await createAccount({
    request: json_request('/api/finance/accounts', {
      id: 'savings',
      name: 'Savings',
      initial_balance: '200.00',
    }),
    env: env(db),
  });
  await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'expense',
      amount: '5.00',
      entry_date: '2026-06-23',
      description: 'pizza',
      bank_account_id: 'checking',
    }),
    env: env(db),
  });
  await createEntry({
    request: json_request('/api/finance/entries', {
      entry_kind: 'income',
      amount: '25.00',
      entry_date: '2026-06-24',
      description: 'refund',
      bank_account_id: 'savings',
    }),
    env: env(db),
  });

  const overview_response = await getOverview({
    request: request('/api/finance/overview?today=2026-06-24&days=30'),
    env: env(db),
  });
  const overview_body = await overview_response.json();
  assert.equal(overview_response.status, 200);
  assert.equal(overview_body.data.today, '2026-06-24');
  assert.equal(overview_body.data.start_date, '2026-05-26');
  assert.equal(overview_body.data.scope, 'all_accounts');
  assert.equal(overview_body.data.label, 'All bank accounts');
  assert.equal(overview_body.data.balances.length, 30);
  assert.equal(overview_body.data.today_balance.date, '2026-06-24');
  assert.equal(overview_body.data.today_balance.balance_cents, 72000);
  assert.equal(overview_body.data.today_balance.balance, '$720.00');

  const detail = await finance_day_detail(db, {
    user_id: 'test-user',
    date: '2026-06-24',
    as_of_date: '2026-06-24',
  });
  assert.equal(overview_body.data.today_balance.balance_cents, detail.projected_total_balance_cents);

  const balances_response = await listBalances({
    request: request('/api/finance/balances?start=2026-05-26&end=2026-06-24'),
    env: env(db),
  });
  const balances_body = await balances_response.json();
  assert.deepEqual(overview_body.data.balances, balances_body.data.balances);
});

test('finance entry update keeps journal balanced and changes projected balances', async () => {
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
    }),
    env: env(db),
  });
  const entry_body = await entry_response.json();

  const update_response = await updateEntry({
    request: json_request(`/api/finance/entries/${entry_body.data.id}`, {
      entry_kind: 'income',
      amount: '25.00',
      entry_date: '2026-06-03',
      description: 'Refund',
      bank_account_id: 'checking',
    }, 'PATCH'),
    env: env(db),
    params: { id: entry_body.data.id },
  });
  const update_body = await update_response.json();
  assert.equal(update_response.status, 200);
  assert.equal(update_body.data.entry_kind, 'income');
  assert.equal(update_body.data.entry_date, '2026-06-03');
  assert.equal(update_body.data.amount_cents, 2500);
  assert.equal(update_body.data.lines.reduce((sum, line) => sum + line.debit_cents, 0), 2500);
  assert.equal(update_body.data.lines.reduce((sum, line) => sum + line.credit_cents, 0), 2500);

  const balances_response = await listBalances({
    request: request('/api/finance/balances?start=2026-06-02&end=2026-06-03&account_id=checking'),
    env: env(db),
  });
  const balances_body = await balances_response.json();
  assert.deepEqual(balances_body.data.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-02', 10000],
    ['2026-06-03', 12500],
  ]);
});

test('finance recurring update and delete change future projections while preserving end-date semantics', async () => {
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
  await createRecurring({
    request: json_request('/api/finance/recurring', {
      id: 'coffee',
      entry_kind: 'expense',
      amount: '5.00',
      description: 'Coffee',
      start_date: '2026-06-01',
      frequency: 'daily',
      bank_account_id: 'checking',
    }),
    env: env(db),
  });
  await setSkip({
    request: json_request('/api/finance/recurring/coffee/skips', { occurrence_date: '2026-06-03', skipped: true }),
    env: env(db),
    params: { id: 'coffee' },
  });

  const update_response = await updateRecurring({
    request: json_request('/api/finance/recurring/coffee', {
      entry_kind: 'expense',
      amount: '7.00',
      description: 'Coffee',
      start_date: '2026-06-01',
      frequency: 'daily',
      bank_account_id: 'checking',
    }, 'PATCH'),
    env: env(db),
    params: { id: 'coffee' },
  });
  const update_body = await update_response.json();
  assert.equal(update_response.status, 200);
  assert.deepEqual(update_body.data.skips, ['2026-06-03']);

  const changed_response = await listBalances({
    request: request('/api/finance/balances?start=2026-06-01&end=2026-06-04&account_id=checking'),
    env: env(db),
  });
  const changed_body = await changed_response.json();
  assert.deepEqual(changed_body.data.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-01', 9300],
    ['2026-06-02', 8600],
    ['2026-06-03', 8600],
    ['2026-06-04', 7900],
  ]);

  const delete_response = await deleteRecurring({
    request: request('/api/finance/recurring/coffee'),
    env: env(db),
    params: { id: 'coffee' },
  });
  const delete_body = await delete_response.json();
  assert.equal(delete_response.status, 200);
  assert.equal(delete_body.data.deleted, true);
  assert.equal(delete_body.data.deletion_mode, 'hard');
  assert.equal(delete_body.data.end_date, null);
  const archived_response = await listBalances({
    request: request('/api/finance/balances?start=2026-06-01&end=2026-06-04&account_id=checking'),
    env: env(db),
  });
  const archived_body = await archived_response.json();
  assert.deepEqual(archived_body.data.balances.map((row) => row.balance_cents), [10000, 10000, 10000, 10000]);

  const missing_delete = await deleteRecurring({
    request: request('/api/finance/recurring/missing'),
    env: env(db),
    params: { id: 'missing' },
  });
  assert.equal(missing_delete.status, 404);
});

test('finance entry update accepts encoded and raw stable journal keys and records history', async () => {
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
    }),
    env: env(db),
  });
  const entry_body = await entry_response.json();
  const stable_key = `journal:${entry_body.data.id}`;

  const encoded_response = await updateEntry({
    request: json_request(`/api/finance/entries/${encodeURIComponent(stable_key)}`, {
      entry_kind: 'expense',
      amount: '12.00',
      entry_date: '2026-06-02',
      description: 'Lunch combo',
      bank_account_id: 'checking',
      edit_note: 'receipt correction',
    }, 'PATCH'),
    env: env(db),
    params: { id: encodeURIComponent(stable_key) },
  });
  const encoded_body = await encoded_response.json();
  assert.equal(encoded_response.status, 200);
  assert.equal(encoded_body.data.description, 'Lunch combo');
  assert.equal(encoded_body.data.amount_cents, 1200);
  assert.equal(encoded_body.data.history.length, 1);
  assert.equal(encoded_body.data.history[0].note, 'receipt correction');

  const raw_response = await updateEntry({
    request: json_request(`/api/finance/entries/${stable_key}`, {
      entry_kind: 'expense',
      amount: '13.00',
      entry_date: '2026-06-02',
      description: 'Lunch combo edited again',
      bank_account_id: 'checking',
    }, 'PATCH'),
    env: env(db),
    params: { id: stable_key },
  });
  const raw_body = await raw_response.json();
  assert.equal(raw_response.status, 200);
  assert.equal(raw_body.data.description, 'Lunch combo edited again');
  assert.equal(raw_body.data.amount_cents, 1300);
  assert.equal(raw_body.data.history.length, 2);
});

test('finance entry update stable key errors return JSON statuses', async () => {
  const db = new FakeD1();
  const invalid = await updateEntry({
    request: json_request('/api/finance/entries/recurring%3Abad', { amount: '1.00' }, 'PATCH'),
    env: env(db),
    params: { id: 'recurring%3Abad' },
  });
  const invalid_body = await invalid.json();
  assert.equal(invalid.status, 400);
  assert.equal(invalid_body.success, false);

  const missing = await updateEntry({
    request: json_request('/api/finance/entries/journal%3Amissing', { amount: '1.00' }, 'PATCH'),
    env: env(db),
    params: { id: 'journal%3Amissing' },
  });
  const missing_body = await missing.json();
  assert.equal(missing.status, 404);
  assert.equal(missing_body.success, false);
});

test('finance entry update accepts encoded projected recurring occurrence keys', async () => {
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
  await createRecurring({
    request: json_request('/api/finance/recurring', {
      id: 'coffee',
      entry_kind: 'expense',
      amount: '5.00',
      description: 'Coffee',
      start_date: '2026-06-01',
      frequency: 'daily',
      bank_account_id: 'checking',
    }),
    env: env(db),
  });

  const key = 'recurring:coffee:2026-06-03';
  const response = await updateEntry({
    request: json_request(`/api/finance/entries/${encodeURIComponent(key)}`, {
      entry_kind: 'expense',
      amount: '7.00',
      entry_date: '2026-06-03',
      description: 'Large coffee',
      bank_account_id: 'checking',
      edit_note: 'one day upgrade',
    }, 'PATCH'),
    env: env(db),
    params: { id: encodeURIComponent(key) },
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data.description, 'Large coffee');
  assert.equal(body.data.history[0].target_type, 'recurring_occurrence');
  assert.equal(body.data.history[0].note, 'one day upgrade');
});

test('finance entry update rejects invalid payloads', async () => {
  const db = new FakeD1();
  const response = await updateEntry({
    request: json_request('/api/finance/entries/missing', { amount: 'nope' }, 'PATCH'),
    env: env(db),
    params: { id: 'missing' },
  });
  assert.equal(response.status, 404);
});
