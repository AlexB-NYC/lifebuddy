import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attach_snoozes_to_journal_entries,
  calculate_snoozed_until,
  clear_journal_entry_snooze,
  filter_journal_entries_by_snooze,
  get_journal_entry_snooze,
  normalize_snooze_settings,
  upsert_journal_entry_snooze,
} from '../functions/_lib/journal_snooze_repository.mjs';
import { FakeD1 } from './fake_d1.mjs';

const fixed_now = new Date('2026-06-23T10:00:00.000Z');

test('calculate_snoozed_until supports for-mode days and hours', () => {
  assert.equal(calculate_snoozed_until({
    mode: 'for',
    unit: 'days',
    amount: 3,
    now: fixed_now,
  }), '2026-06-26T10:00:00.000Z');

  assert.equal(calculate_snoozed_until({
    mode: 'for',
    unit: 'hours',
    amount: 5,
    now: fixed_now,
  }), '2026-06-23T15:00:00.000Z');
});

test('calculate_snoozed_until supports until-mode without mutating entry dates', () => {
  const date_only = {
    id: 'date-only',
    entry_date: '2026-07-23',
    timezone: 'UTC',
  };
  const timed = {
    id: 'timed',
    entry_date: '2026-07-23',
    start_time: '18:30',
    timezone: 'UTC',
  };

  assert.equal(calculate_snoozed_until({
    entry: date_only,
    mode: 'until',
    unit: 'days',
    amount: 3,
    now: fixed_now,
    timezone: 'UTC',
  }), '2026-07-20T06:00:00.000Z');
  assert.equal(date_only.entry_date, '2026-07-23');

  assert.equal(calculate_snoozed_until({
    entry: timed,
    mode: 'until',
    unit: 'hours',
    amount: 6,
    now: fixed_now,
    timezone: 'UTC',
  }), '2026-07-23T12:30:00.000Z');
  assert.equal(timed.start_time, '18:30');
});

test('snooze validation rejects invalid settings and impossible until-mode windows', () => {
  assert.throws(() => normalize_snooze_settings({ mode: 'later' }), /Snooze mode/);
  assert.throws(() => normalize_snooze_settings({ unit: 'weeks' }), /Snooze unit/);
  assert.throws(() => normalize_snooze_settings({ amount: 0 }), /positive integer/);
  assert.throws(() => normalize_snooze_settings({ unit: 'days', amount: 366 }), /365 or less/);
  assert.throws(() => calculate_snoozed_until({
    entry: { id: 'note' },
    mode: 'until',
    unit: 'days',
    amount: 1,
    now: fixed_now,
  }), /requires a dated entry/);
  assert.throws(() => calculate_snoozed_until({
    entry: { id: 'due-soon', entry_date: '2026-06-23', start_time: '11:00', timezone: 'UTC' },
    mode: 'until',
    unit: 'hours',
    amount: 6,
    now: fixed_now,
    timezone: 'UTC',
  }), /already within 6 hours/);
});

test('journal snooze rows upsert, attach, filter, and clear idempotently', async () => {
  const db = new FakeD1();
  const entry = {
    id: 'entry-1',
    user_id: 'default',
    title: 'Call Mom',
  };

  await upsert_journal_entry_snooze(db, {
    user_id: 'default',
    entry_id: entry.id,
    snoozed_until: '2026-06-24T10:00:00.000Z',
    now: fixed_now,
  });
  await upsert_journal_entry_snooze(db, {
    user_id: 'default',
    entry_id: entry.id,
    snoozed_until: '2026-06-25T10:00:00.000Z',
    now: new Date('2026-06-23T11:00:00.000Z'),
  });

  const row = await get_journal_entry_snooze(db, 'default', entry.id);
  assert.equal(row.id, 1);
  assert.equal(row.snoozed_until, '2026-06-25T10:00:00.000Z');

  const [attached] = await attach_snoozes_to_journal_entries(db, [entry]);
  assert.equal(attached.snoozed_until, '2026-06-25T10:00:00.000Z');
  assert.deepEqual(
    filter_journal_entries_by_snooze([attached], 'active', fixed_now).map((item) => item.id),
    ['entry-1'],
  );
  assert.deepEqual(
    filter_journal_entries_by_snooze([attached], 'visible', fixed_now).map((item) => item.id),
    [],
  );

  await clear_journal_entry_snooze(db, 'default', entry.id);
  await clear_journal_entry_snooze(db, 'default', entry.id);
  assert.equal(await get_journal_entry_snooze(db, 'default', entry.id), null);
});

test('journal snooze lookups stay within the D1 100-variable limit', async () => {
  const db = new FakeD1();
  const entries = Array.from({ length: 101 }, (_, index) => ({
    id: `entry-${index}`,
    user_id: 'default',
    title: `Entry ${index}`,
  }));
  await upsert_journal_entry_snooze(db, {
    user_id: 'default',
    entry_id: 'entry-100',
    snoozed_until: '2026-06-25T10:00:00.000Z',
    now: fixed_now,
  });

  const prepared_sql = [];
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    prepared_sql.push(sql);
    const variable_numbers = [...sql.matchAll(/\?(\d+)/g)].map((match) => Number(match[1]));
    if (variable_numbers.length) assert.ok(Math.max(...variable_numbers) <= 100);
    return prepare(sql);
  };

  const attached = await attach_snoozes_to_journal_entries(db, entries);

  assert.equal(prepared_sql.length, 3);
  assert.equal(attached[100].snoozed_until, '2026-06-25T10:00:00.000Z');
});
