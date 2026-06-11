import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { get_effective_location, list_calendar_range, upsert_calendar_day } from '../functions/_lib/calendar_repository.mjs';
import { create_todo, list_todos_for_calendar } from '../functions/_lib/todo_repository.mjs';

function seed_calendar(db) {
  db.calendar_days.set('day-1', {
    id: 'day-1',
    user_id: 'test-user',
    date: '2026-06-10',
    location: 'Hanoi',
    lodging_name: 'Achie Home - Old Quarter',
    lodging_type: 'hotel',
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  db.calendar_entries.set('entry-1', {
    id: 'entry-1',
    user_id: 'test-user',
    date: '2026-06-10',
    kind: 'transport',
    title: 'Flight to Hanoi',
    start_time: '06:55',
    end_time: '08:45',
    origin: 'Bangkok',
    destination: 'Hanoi',
    mode: 'flight',
    sort_order: 10,
    details_json: '{"confirmation":"sample"}',
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
}

async function seed_todo(db, overrides = {}) {
  return create_todo(db, {
    id: overrides.id || crypto.randomUUID(),
    user_id: 'test-user',
    title: overrides.title || 'calendar todo',
    notes: null,
    status: overrides.status || 'open',
    priority: 'normal',
    due_date: overrides.due_date ?? null,
    due_time: null,
    timezone: 'America/Anchorage',
    source: 'api',
    raw_input: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
    completed_at: null,
    due_at: overrides.due_at ?? null,
    do_at: overrides.do_at ?? null,
  });
}

test('list_calendar_range groups days, entries, and todos by date', async () => {
  const db = new FakeD1();
  seed_calendar(db);
  await seed_todo(db, { id: 'todo-1', title: 'Pack passport', due_date: '2026-06-10' });

  const days = await list_calendar_range(db, {
    user_id: 'test-user',
    start_date: '2026-06-10',
    end_date: '2026-06-10',
  });

  assert.equal(days.length, 1);
  assert.equal(days[0].location, 'Hanoi');
  assert.equal(days[0].lodging.name, 'Achie Home - Old Quarter');
  assert.equal(days[0].entries[0].title, 'Flight to Hanoi');
  assert.equal(days[0].entries[0].details.confirmation, 'sample');
  assert.equal(days[0].todos[0].title, 'Pack passport');
});

test('list_todos_for_calendar maps due_date, due_at, and do_at and excludes cancelled', async () => {
  const db = new FakeD1();
  await seed_todo(db, { id: 'due-date', title: 'due date todo', due_date: '2026-06-10' });
  await seed_todo(db, { id: 'due-at', title: 'due at todo', due_at: '2026-06-11T12:00' });
  await seed_todo(db, { id: 'do-at', title: 'do at todo', do_at: '2026-06-12T09:00' });
  await seed_todo(db, { id: 'cancelled', title: 'cancelled todo', due_date: '2026-06-10', status: 'cancelled' });

  const todos = await list_todos_for_calendar(db, {
    user_id: 'test-user',
    start_date: '2026-06-10',
    end_date: '2026-06-12',
  });

  assert.deepEqual(todos.map((todo) => [todo.id, todo.calendar_date]), [
    ['due-date', '2026-06-10'],
    ['due-at', '2026-06-11'],
    ['do-at', '2026-06-12'],
  ]);
});

test('effective location uses explicit, inherited, override, and default locations', async () => {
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
    date: '2026-06-04',
    location: 'Seattle',
    lodging_name: null,
    lodging_type: null,
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  assert.equal(await get_effective_location(db, { user_id: 'test-user', date: '2026-05-31' }), 'Home');
  assert.equal(await get_effective_location(db, { user_id: 'test-user', date: '2026-06-01' }), 'Anchorage');
  assert.equal(await get_effective_location(db, { user_id: 'test-user', date: '2026-06-03' }), 'Anchorage');
  assert.equal(await get_effective_location(db, { user_id: 'test-user', date: '2026-06-05' }), 'Seattle');
});

test('list_calendar_range includes inherited user locations without default-only days', async () => {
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
  db.calendar_days.set('day-fairbanks', {
    id: 'day-fairbanks',
    user_id: 'test-user',
    date: '2026-06-13',
    location: 'Fairbanks, AK',
    lodging_name: null,
    lodging_type: null,
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  const default_days = await list_calendar_range(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-03',
  });
  assert.deepEqual(default_days, []);

  const days = await list_calendar_range(db, {
    user_id: 'test-user',
    start_date: '2026-06-10',
    end_date: '2026-06-14',
  });

  assert.deepEqual(days.map((day) => [day.date, day.explicit_location, day.effective_location, day.location_source]), [
    ['2026-06-10', 'Healy, AK', 'Healy, AK', 'explicit'],
    ['2026-06-11', null, 'Healy, AK', 'inherited'],
    ['2026-06-12', null, 'Healy, AK', 'inherited'],
    ['2026-06-13', 'Fairbanks, AK', 'Fairbanks, AK', 'explicit'],
    ['2026-06-14', null, 'Fairbanks, AK', 'inherited'],
  ]);
});

test('clearing explicit location falls back to inherited location', async () => {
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

  const updated = await upsert_calendar_day(db, {
    id: 'day-clear',
    user_id: 'test-user',
    date: '2026-06-03',
    location: 'Seattle',
    lodging_name: null,
    lodging_type: null,
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  assert.equal(updated.explicit_location, 'Seattle');
  assert.equal(updated.effective_location, 'Seattle');

  const cleared = await upsert_calendar_day(db, {
    id: 'day-clear',
    user_id: 'test-user',
    date: '2026-06-03',
    location: null,
    lodging_name: null,
    lodging_type: null,
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T01:00:00.000Z',
  });

  assert.equal(cleared.explicit_location, null);
  assert.equal(cleared.effective_location, 'Anchorage');
});
