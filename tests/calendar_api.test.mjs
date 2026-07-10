import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FakeD1 } from './fake_d1.mjs';
import { onRequestGet } from '../functions/api/calendar/index.js';
import { onRequestGet as getDay, onRequestPatch as patchDay } from '../functions/api/calendar/day.js';
import { onRequestPost as createEntry } from '../functions/api/calendar/entries.js';
import {
  create_reconciliation_entry,
  create_finance_account,
  create_recurring_template,
  create_simple_finance_entry,
  list_finance_entries,
  projected_balances,
  set_recurring_skip,
} from '../functions/_lib/finance_repository.mjs';
import { create_journal_entry } from '../functions/_lib/journal_repository.mjs';

function env(db) {
  return {
    DB: db,
    DEFAULT_USER_ID: 'test-user',
  };
}

function calendar_request(path) {
  return new Request(`https://example.com${path}`);
}

function json_request(path, body, method = 'POST') {
  return new Request(`https://example.com${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('seed cleanup migration deletes only known seed calendar rows', async () => {
  const sql = await readFile(new URL('../migrations/0005_remove_calendar_seed_data.sql', import.meta.url), 'utf8');
  assert.match(sql, /DELETE FROM calendar_entries\s+WHERE id LIKE 'seed-cal-entry-%'/i);
  assert.match(sql, /DELETE FROM calendar_days\s+WHERE id LIKE 'seed-cal-day-%'/i);
  assert.doesNotMatch(sql, /DROP TABLE/i);
});

test('calendar API validates start and end dates', async () => {
  const db = new FakeD1();

  const missing = await onRequestGet({ request: calendar_request('/api/calendar'), env: env(db) });
  assert.equal(missing.status, 400);

  const reversed = await onRequestGet({ request: calendar_request('/api/calendar?start=2026-06-12&end=2026-06-10'), env: env(db) });
  assert.equal(reversed.status, 400);

  const huge = await onRequestGet({ request: calendar_request('/api/calendar?start=2026-01-01&end=2027-12-31'), env: env(db) });
  assert.equal(huge.status, 400);
});

test('calendar API returns calendar days, entries, and Journal entries together', async () => {
  const db = new FakeD1();
  db.calendar_days.set('day-1', {
    id: 'day-1',
    user_id: 'test-user',
    date: '2026-06-10',
    location: 'Auckland',
    lodging_name: 'Goodview Hotel',
    lodging_type: 'hotel',
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  db.calendar_entries.set('entry-1', {
    id: 'entry-1',
    user_id: 'test-user',
    date: '2026-06-10',
    kind: 'activity',
    title: 'City Kickboxing training',
    start_time: '17:45',
    end_time: null,
    origin: null,
    destination: null,
    mode: null,
    sort_order: 10,
    details_json: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  await create_journal_entry(db, {
    id: 'journal-1',
    user_id: 'test-user',
    kind: 'entry',
    title: 'Bring wraps',
    body: null,
    status: 'open',
    priority: 'normal',
    entry_date: '2026-06-10',
    start_time: null,
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Anchorage',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
    completed_at: null,
  });

  const response = await onRequestGet({
    request: calendar_request('/api/calendar?start=2026-06-10&end=2026-06-10'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.days[0].location, 'Auckland');
  assert.equal(body.data.days[0].entries[0].title, 'City Kickboxing training');
  assert.equal(body.data.days[0].journal_entries[0].title, 'Bring wraps');
});

test('calendar API returns daily finance debit and credit totals for the default account', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'test-user', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '500.00',
    is_default_bank_account: true,
  });
  await create_finance_account(db, 'test-user', {
    id: 'savings',
    name: 'Savings',
    initial_balance: '1000.00',
  });
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'expense',
    amount: '12.34',
    entry_date: '2026-06-10',
    description: 'lunch',
    bank_account_id: 'checking',
  });
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'income',
    amount: '50.00',
    entry_date: '2026-06-10',
    description: 'refund',
    bank_account_id: 'checking',
  });
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'expense',
    amount: '300.00',
    entry_date: '2026-06-10',
    description: 'savings-only',
    bank_account_id: 'savings',
  });

  const response = await onRequestGet({
    request: calendar_request('/api/calendar?start=2026-06-10&end=2026-06-10'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.data.days.map((day) => day.date), ['2026-06-10']);
  assert.deepEqual(body.data.days[0].finance, {
    date: '2026-06-10',
    debits_cents: 1234,
    credits_cents: 5000,
    debits_total: 12.34,
    credits_total: 50,
    debits_label: '-$12.34',
    credits_label: '+$50.00',
    currency: 'USD',
  });
});

test('calendar finance badges exclude reconciliations while projected balances include them', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'test-user', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '100.00',
    is_default_bank_account: true,
  });
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'expense',
    amount: '5.00',
    entry_date: '2026-06-10',
    description: 'lunch',
    bank_account_id: 'checking',
  });
  await create_reconciliation_entry(db, {
    user_id: 'test-user',
    amount: '10.00',
    entry_date: '2026-06-10',
    description: 'Reconciliation',
    bank_account_id: 'checking',
  });

  const response = await onRequestGet({
    request: calendar_request('/api/calendar?start=2026-06-10&end=2026-06-10'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.data.days[0].finance, {
    date: '2026-06-10',
    debits_cents: 500,
    credits_cents: 0,
    debits_total: 5,
    credits_total: 0,
    debits_label: '-$5.00',
    credits_label: null,
    currency: 'USD',
  });

  const detail = await (await getDay({
    request: calendar_request('/api/calendar/day?date=2026-06-10'),
    env: env(db),
  })).json();
  assert.equal(detail.data.finance.date, '2026-06-10');
  assert.equal(detail.data.finance.projected_total_balance_cents, 10500);
  assert.equal(detail.data.finance.day_delta_cents, 500);
  assert.equal(detail.data.finance.money_out_cents, 500);
  assert.deepEqual(detail.data.finance.entries.map((entry) => [entry.kind, entry.description, entry.amount_cents]), [
    ['posted', 'lunch', -500],
    ['posted', 'Reconciliation', 1000],
  ]);

  const projection = await projected_balances(db, {
    user_id: 'test-user',
    start_date: '2026-06-10',
    end_date: '2026-06-11',
  });
  assert.deepEqual(projection.balances.map((row) => [row.date, row.balance_cents]), [
    ['2026-06-10', 10500],
    ['2026-06-11', 10500],
  ]);

  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-10',
    end_date: '2026-06-10',
  });
  assert.deepEqual(entries.map((entry) => entry.entry_kind).sort(), ['expense', 'reconciliation']);
});

test('calendar API finance totals include recurring entries and exclude skipped occurrences', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'test-user', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '500.00',
    is_default_bank_account: true,
  });
  const template = await create_recurring_template(db, 'test-user', {
    id: 'coffee',
    entry_kind: 'expense',
    amount: '5.00',
    description: 'Coffee',
    start_date: '2026-06-10',
    frequency: 'daily',
    bank_account_id: 'checking',
  });
  await set_recurring_skip(db, 'test-user', template.id, '2026-06-11', true);

  const response = await onRequestGet({
    request: calendar_request('/api/calendar?start=2026-06-10&end=2026-06-12'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.data.days.map((day) => [day.date, day.finance?.debits_cents || 0]), [
    ['2026-06-10', 500],
    ['2026-06-12', 500],
  ]);
});

test('calendar API range returns inherited effective locations for visible days', async () => {
  const db = new FakeD1();
  db.calendar_days.set('day-healy', {
    id: 'day-healy',
    user_id: 'test-user',
    date: '2026-06-10',
    location: 'Healy, AK',
    lodging_name: null,
    lodging_type: null,
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  const response = await onRequestGet({
    request: calendar_request('/api/calendar?start=2026-06-10&end=2026-06-12'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.data.days.map((day) => [day.date, day.location, day.effective_location, day.location_source]), [
    ['2026-06-10', 'Healy, AK', 'Healy, AK', 'explicit'],
    ['2026-06-11', null, 'Healy, AK', 'inherited'],
    ['2026-06-12', null, 'Healy, AK', 'inherited'],
  ]);
});

test('calendar day detail returns inherited location metadata', async () => {
  const db = new FakeD1();
  db.calendar_days.set('day-healy', {
    id: 'day-healy',
    user_id: 'test-user',
    date: '2026-06-10',
    location: 'Healy, AK',
    lodging_name: null,
    lodging_type: null,
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  const response = await getDay({
    request: calendar_request('/api/calendar/day?date=2026-06-11'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.explicit_location, null);
  assert.equal(body.data.effective_location, 'Healy, AK');
  assert.equal(body.data.location_source, 'inherited');
  assert.equal(body.data.inherited_from_date, '2026-06-10');
});

test('calendar day PATCH upserts calendar_days and returns refreshed detail', async () => {
  const db = new FakeD1();
  const response = await patchDay({
    request: json_request('/api/calendar/day?date=2026-06-10', {
      location: 'Hanoi',
      lodging_name: 'Achie Home',
      lodging_type: 'hotel',
      notes: 'Arrive early',
    }, 'PATCH'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.location, 'Hanoi');
  assert.equal(body.data.explicit_location, 'Hanoi');
  assert.equal(body.data.effective_location, 'Hanoi');
  assert.equal(body.data.lodging.name, 'Achie Home');
  assert.equal(body.data.notes, 'Arrive early');
  assert.equal(db.calendar_days.size, 1);
});

test('calendar day PATCH can clear explicit location and return inherited location', async () => {
  const db = new FakeD1();
  db.calendar_days.set('day-anchorage', {
    id: 'day-anchorage',
    user_id: 'test-user',
    date: '2026-06-01',
    location: 'Anchorage',
    lodging_name: null,
    lodging_type: null,
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  db.calendar_days.set('day-seattle', {
    id: 'day-seattle',
    user_id: 'test-user',
    date: '2026-06-03',
    location: 'Seattle',
    lodging_name: null,
    lodging_type: null,
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  const response = await patchDay({
    request: json_request('/api/calendar/day?date=2026-06-03', { location: '' }, 'PATCH'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.location, null);
  assert.equal(body.data.explicit_location, null);
  assert.equal(body.data.effective_location, 'Anchorage');
});

test('calendar entry POST creates entries and returns refreshed day', async () => {
  const db = new FakeD1();
  const response = await createEntry({
    request: json_request('/api/calendar/entries', {
      date: '2026-06-10',
      kind: 'transport',
      mode: 'flight',
      origin: 'Anchorage',
      destination: 'Seattle',
      start_time: '09:00',
      end_time: '12:30',
    }),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(body.data.entries[0].kind, 'transport');
  assert.equal(body.data.entries[0].title, 'Flight: Anchorage -> Seattle');
  assert.equal(db.calendar_entries.size, 1);
});

test('calendar entry POST validates dates and entry kinds', async () => {
  const db = new FakeD1();
  const bad_date = await createEntry({
    request: json_request('/api/calendar/entries', { date: 'not-date', kind: 'activity', title: 'Run' }),
    env: env(db),
  });
  assert.equal(bad_date.status, 400);

  const bad_kind = await createEntry({
    request: json_request('/api/calendar/entries', { date: '2026-06-10', kind: 'budget', title: 'Nope' }),
    env: env(db),
  });
  assert.equal(bad_kind.status, 400);
});

test('calendar day detail includes Journal entries and excludes cancelled entries', async () => {
  const db = new FakeD1();
  await create_journal_entry(db, {
    id: 'journal-open',
    user_id: 'test-user',
    kind: 'entry',
    title: 'Open entry',
    body: null,
    status: 'open',
    priority: 'normal',
    entry_date: '2026-06-10',
    start_time: null,
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Anchorage',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
    completed_at: null,
  });
  await create_journal_entry(db, {
    id: 'journal-cancelled',
    user_id: 'test-user',
    kind: 'entry',
    title: 'Cancelled entry',
    body: null,
    status: 'cancelled',
    priority: 'normal',
    entry_date: '2026-06-10',
    start_time: null,
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Anchorage',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
    completed_at: null,
  });

  const response = await getDay({
    request: calendar_request('/api/calendar/day?date=2026-06-10'),
    env: env(db),
  });
  const body = await response.json();

  assert.deepEqual(body.data.journal_entries.map((entry) => entry.title), ['Open entry']);
});

test('calendar day detail keeps finance entries out of Journal todo sections', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'test-user', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '20.00',
    is_default_bank_account: true,
  });
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'expense',
    amount: '5.00',
    entry_date: '2026-06-10',
    description: 'pizza',
    bank_account_id: 'checking',
  });

  const response = await getDay({
    request: calendar_request('/api/calendar/day?date=2026-06-10'),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.data.journal_entries, []);
  assert.deepEqual(body.data.journal_notes, []);
  assert.deepEqual(body.data.entries, []);
  assert.deepEqual(body.data.finance.entries.map((entry) => [entry.kind, entry.description, entry.amount_cents]), [
    ['posted', 'pizza', -500],
  ]);
});


test('calendar transport API preserves multi-day flight layovers in details_json', async () => {
  const db = new FakeD1();
  const payload = { date: '2026-09-17', kind: 'transport', mode: 'flight', origin: 'ANC - Anchorage', destination: 'LGA - New York LaGuardia', start_time: '21:54', end_time: '11:30', details: { travel: { departure_date: '2026-09-17', arrival_date: '2026-09-18', origin_airport_code: 'anc', destination_airport_code: 'lga', layovers: [{ airport_code: 'ord', airport_label: "ORD - Chicago O'Hare", arrival_date: '2026-09-18', arrival_time: '07:25', departure_date: '2026-09-18', departure_time: '08:14' }] } } };
  const response = await createEntry({ request: json_request('/api/calendar/entries', payload), env: env(db) });
  const body = await response.json();
  assert.equal(response.status, 201);
  const entry = body.data.entries[0];
  assert.equal(entry.origin, 'ANC - Anchorage');
  assert.equal(entry.destination, 'LGA - New York LaGuardia');
  assert.equal(entry.start_time, '21:54');
  assert.equal(entry.end_time, '11:30');
  assert.equal(entry.details.travel.departure_date, '2026-09-17');
  assert.equal(entry.details.travel.arrival_date, '2026-09-18');
  assert.equal(entry.details.travel.origin_airport_code, 'ANC');
  assert.equal(entry.details.travel.layovers[0].airport_code, 'ORD');
  const detail = await (await getDay({ request: calendar_request('/api/calendar/day?date=2026-09-17'), env: env(db) })).json();
  assert.deepEqual(detail.data.entries[0].details.travel, entry.details.travel);
});

test('calendar transport API validates travel details while legacy details remain optional', async () => {
  const db = new FakeD1();
  assert.equal((await createEntry({ request: json_request('/api/calendar/entries', { date: '2026-09-17', kind: 'transport', mode: 'flight', origin: 'A', destination: 'B' }), env: env(db) })).status, 201);
  const base = { date: '2026-09-17', kind: 'transport', title: 'Flight', details: { travel: {} } };
  assert.equal((await createEntry({ request: json_request('/api/calendar/entries', { ...base, details: { travel: { departure_date: 'bad' } } }), env: env(new FakeD1()) })).status, 400);
  assert.equal((await createEntry({ request: json_request('/api/calendar/entries', { ...base, details: { travel: { layovers: {} } } }), env: env(new FakeD1()) })).status, 400);
  assert.equal((await createEntry({ request: json_request('/api/calendar/entries', { ...base, details: { travel: { origin_airport_code: 'ABCD' } } }), env: env(new FakeD1()) })).status, 400);
  assert.equal((await createEntry({ request: json_request('/api/calendar/entries', { ...base, details: { travel: { layovers: Array.from({ length: 11 }, () => ({ airport_label: 'X', arrival_date: '2026-09-17', arrival_time: '10:00', departure_date: '2026-09-17', departure_time: '11:00' })) } } }), env: env(new FakeD1()) })).status, 400);
  assert.equal((await createEntry({ request: json_request('/api/calendar/entries', { ...base, details: { travel: { layovers: [{ airport_label: 'X', arrival_date: '2026-09-17', arrival_time: '12:00', departure_date: '2026-09-17', departure_time: '11:00' }] } } }), env: env(new FakeD1()) })).status, 400);
  const note = await createEntry({ request: json_request('/api/calendar/entries', { date: '2026-09-17', kind: 'note', title: 'Note', details: { arbitrary: true } }), env: env(new FakeD1()) });
  assert.equal(note.status, 201);
});
