import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { onRequestGet } from '../functions/api/calendar/index.js';
import { create_todo } from '../functions/_lib/todo_repository.mjs';

function env(db) {
  return {
    DB: db,
    DEFAULT_USER_ID: 'test-user',
  };
}

function calendar_request(path) {
  return new Request(`https://example.com${path}`);
}

test('calendar API validates start and end dates', async () => {
  const db = new FakeD1();

  const missing = await onRequestGet({ request: calendar_request('/api/calendar'), env: env(db) });
  assert.equal(missing.status, 400);

  const reversed = await onRequestGet({ request: calendar_request('/api/calendar?start=2026-06-12&end=2026-06-10'), env: env(db) });
  assert.equal(reversed.status, 400);

  const huge = await onRequestGet({ request: calendar_request('/api/calendar?start=2026-01-01&end=2027-12-31'), env: env(db) });
  assert.equal(huge.status, 400);
});

test('calendar API returns calendar days, entries, and todos together', async () => {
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
  await create_todo(db, {
    id: 'todo-1',
    user_id: 'test-user',
    title: 'Bring wraps',
    notes: null,
    status: 'open',
    priority: 'normal',
    due_date: '2026-06-10',
    due_time: null,
    timezone: 'America/Anchorage',
    source: 'api',
    raw_input: null,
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
  assert.equal(body.data.days[0].todos[0].title, 'Bring wraps');
});
