import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { FakeD1 } from './fake_d1.mjs';
import { onRequestGet } from '../functions/api/sync/index.js';
import {
  create_finance_account,
  create_recurring_template,
  create_simple_finance_entry,
  set_recurring_skip,
} from '../functions/_lib/finance_repository.mjs';
import { record_sync_change } from '../functions/_lib/sync_repository.mjs';
import { create_journal_entry } from '../functions/_lib/journal_repository.mjs';
import { create_work_employer, create_work_shift_template } from '../functions/_lib/work_repository.mjs';

function env(db) {
  return {
    DB: db,
    DEFAULT_USER_ID: 'test-user',
  };
}

function request(path) {
  return new Request(`https://example.com${path}`);
}

test('sync migration creates changelog table and indexes', async () => {
  const sql = await readFile(new URL('../migrations/0008_sync_changes.sql', import.meta.url), 'utf8');

  assert.match(sql, /CREATE TABLE IF NOT EXISTS sync_changes/i);
  assert.match(sql, /id INTEGER PRIMARY KEY AUTOINCREMENT/i);
  assert.match(sql, /record_json TEXT/i);
  assert.match(sql, /scope_json TEXT/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_sync_changes_user_id/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_sync_changes_user_entity/i);
});

test('sync endpoint returns changes after since_id without loading module tables', async () => {
  const db = new FakeD1();
  await record_sync_change(db, {
    user_id: 'test-user',
    entity_type: 'journal_entry',
    entity_id: 'journal-1',
    operation: 'create',
    changed_at: '2026-06-12T10:00:00.000Z',
    record_json: { id: 'journal-1', title: 'First' },
    scope_json: { modules: ['journal'] },
  });
  await record_sync_change(db, {
    user_id: 'test-user',
    entity_type: 'journal_entry',
    entity_id: 'journal-2',
    operation: 'update',
    changed_at: '2026-06-12T11:00:00.000Z',
    record_json: { id: 'journal-2', title: 'Second' },
    scope_json: { modules: ['journal', 'calendar'] },
  });
  db.prepared_sql = [];

  const response = await onRequestGet({
    request: request('/api/sync?since_id=1'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.requires_full_resync, false);
  assert.equal(body.data.latest_change_id, 2);
  assert.deepEqual(body.data.changes.map((change) => [change.id, change.entity_id, change.record.title]), [
    [2, 'journal-2', 'Second'],
  ]);
  assert.equal(db.prepared_sql.some((sql) => /FROM journal_entries/i.test(sql)), false);
  assert.equal(db.prepared_sql.some((sql) => /FROM calendar_days/i.test(sql)), false);
  assert.equal(db.prepared_sql.some((sql) => /FROM finance_accounts/i.test(sql)), false);
});

test('sync endpoint requests full resync when changelog page is too large', async () => {
  const db = new FakeD1();
  for (let index = 0; index < 501; index += 1) {
    await record_sync_change(db, {
      user_id: 'test-user',
      entity_type: 'journal_entry',
      entity_id: `journal-${index}`,
      operation: 'update',
      changed_at: `2026-06-12T00:${String(index % 60).padStart(2, '0')}:00.000Z`,
      record_json: { id: `journal-${index}` },
      scope_json: { modules: ['journal'] },
    });
  }

  const response = await onRequestGet({
    request: request('/api/sync?since_id=0'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.requires_full_resync, true);
  assert.deepEqual(body.data.changes, []);
  assert.equal(body.data.latest_change_id, 501);
});

test('sync bootstrap returns bounded module snapshots and cursor metadata', async () => {
  const db = new FakeD1();
  await create_journal_entry(db, {
    id: 'journal-1',
    user_id: 'test-user',
    title: 'Pack gear',
    body: null,
    kind: 'entry',
    status: 'open',
    priority: 'normal',
    entry_date: '2026-06-12',
    start_time: '08:30',
    timezone: 'America/Anchorage',
    source: 'api',
    raw_input: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
    completed_at: null,
  });
  await create_finance_account(db, 'test-user', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '500.00',
    is_default_bank_account: true,
  });
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'expense',
    amount: '5.00',
    entry_date: '2026-06-12',
    description: 'pizza',
    bank_account_id: 'checking',
  });
  const recurring = await create_recurring_template(db, 'test-user', {
    id: 'coffee',
    entry_kind: 'expense',
    amount: '10.00',
    description: 'Coffee',
    start_date: '2026-07-01',
    frequency: 'daily',
    bank_account_id: 'checking',
  });
  await set_recurring_skip(db, 'test-user', recurring.id, '2026-07-03', true);
  const employer = await create_work_employer(db, 'test-user', {
    id: 'employer-1',
    name: 'ACME',
    job_title: 'Server',
  });
  await create_work_shift_template(db, 'test-user', {
    id: 'shift-1',
    employer_id: employer.id,
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });

  const response = await onRequestGet({
    request: request('/api/sync?bootstrap=1&calendar_start=2026-06-01&calendar_end=2026-07-31&finance_start=2026-05-27&finance_end=2026-06-25&work_start=2026-06-01&work_end=2026-06-30'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.cache_schema_version, 7);
  assert.equal(body.data.latest_change_id > 0, true);
  assert.deepEqual(body.data.snapshots.journal.map((entry) => entry.title), ['Pack gear']);
  assert.equal(body.data.snapshots.calendar.range.start, '2026-06-01');
  assert.equal(body.data.snapshots.calendar.range.end, '2026-07-31');
  assert.equal(body.data.snapshots.calendar.days.some((day) => day.date === '2026-06-12' && day.journal_entries[0].title === 'Pack gear'), true);
  assert.equal(body.data.snapshots.calendar.finance_balances.length, 61);
  assert.equal(body.data.snapshots.calendar.finance_balances.find((row) => row.date === '2026-07-02')?.balance, '$475.00');
  assert.equal(body.data.snapshots.calendar.finance_balances.find((row) => row.date === '2026-07-03')?.balance, '$475.00');
  assert.equal(body.data.snapshots.calendar.finance_balances.find((row) => row.date === '2026-07-31')?.balance_cents, 19500);
  assert.equal(body.data.snapshots.finances.accounts.some((account) => account.id === 'checking'), true);
  assert.equal(body.data.snapshots.finances.entries.some((entry) => entry.description === 'pizza'), true);
  assert.equal(body.data.snapshots.finances.range.end_date, '2026-06-25');
  assert.equal(body.data.snapshots.finances.balances.find((row) => row.date === '2026-06-12')?.balance, '$495.00');
  assert.equal(body.data.snapshots.finances.balances.some((row) => row.date === '2026-07-02'), false);
  assert.equal(body.data.snapshots.finances.overview.balances.length, 30);
  assert.equal(body.data.snapshots.work.employers[0].name, 'ACME');
  assert.equal(body.data.snapshots.work.employers[0].job_title, 'Server');
  assert.equal(body.data.snapshots.work.templates[0].effective_job_title, 'Server');
  assert.equal(body.data.snapshots.work.occurrences.some((occurrence) => occurrence.date === '2026-06-01'), true);
});
