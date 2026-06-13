import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequestGet as list_employers, onRequestPost as create_employer } from '../functions/api/work/employers/index.js';
import { onRequestGet as list_shifts, onRequestPost as create_shift } from '../functions/api/work/shifts/index.js';
import { onRequestPost as set_shift_skip } from '../functions/api/work/shifts/[id]/skips.js';
import { FakeD1 } from './fake_d1.mjs';

function env(db) {
  return { DB: db, DEFAULT_USER_ID: 'test-user' };
}

function request(path, body = null) {
  return new Request(`https://example.com${path}`, body ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : undefined);
}

async function json(response) {
  return response.json();
}

async function make_employer(db) {
  const response = await create_employer({
    request: request('/api/work/employers', { id: 'employer-1', name: 'ACME' }),
    env: env(db),
  });
  return (await json(response)).data;
}

test('work employer API validates names and lists employers', async () => {
  const db = new FakeD1();
  const invalid = await create_employer({
    request: request('/api/work/employers', { name: '   ' }),
    env: env(db),
  });
  assert.equal(invalid.status, 400);

  await make_employer(db);
  const response = await list_employers({ request: request('/api/work/employers'), env: env(db) });
  const body = await json(response);

  assert.equal(response.status, 200);
  assert.equal(body.data[0].name, 'ACME');
});

test('work shift API validates dates, times, and weekday selections', async () => {
  const db = new FakeD1();
  const employer = await make_employer(db);

  for (const payload of [
    { employer_id: employer.id, start_date: 'bad', start_time: '08:00', end_time: '16:00', weekdays: [1] },
    { employer_id: employer.id, start_date: '2026-06-01', start_time: '8am', end_time: '16:00', weekdays: [1] },
    { employer_id: employer.id, start_date: '2026-06-01', start_time: '08:00', end_time: '16:00', weekdays: [] },
  ]) {
    const response = await create_shift({
      request: request('/api/work/shifts', payload),
      env: env(db),
    });
    assert.equal(response.status, 400);
  }
});

test('work shift API creates schedules, lists occurrences, and skips one occurrence', async () => {
  const db = new FakeD1();
  const employer = await make_employer(db);
  const created = await create_shift({
    request: request('/api/work/shifts', {
      id: 'shift-1',
      employer_id: employer.id,
      title: 'Warehouse',
      start_date: '2026-06-01',
      end_date: '2026-06-30',
      start_time: '08:00',
      end_time: '16:00',
      weekdays: [1],
    }),
    env: env(db),
  });
  assert.equal(created.status, 201);

  const initial = await list_shifts({
    request: request('/api/work/shifts?start=2026-06-01&end=2026-06-30'),
    env: env(db),
  });
  const initial_body = await json(initial);
  assert.equal(initial_body.data.templates[0].title, 'Warehouse');
  assert.equal(initial_body.data.occurrences.length, 5);

  const skipped = await set_shift_skip({
    request: request('/api/work/shifts/shift-1/skips', { occurrence_date: '2026-06-15', skipped: true }),
    params: { id: 'shift-1' },
    env: env(db),
  });
  assert.equal(skipped.status, 200);

  const after_skip = await list_shifts({
    request: request('/api/work/shifts?start=2026-06-01&end=2026-06-30'),
    env: env(db),
  });
  const after_body = await json(after_skip);
  assert.equal(after_body.data.occurrences.some((occurrence) => occurrence.date === '2026-06-15'), false);
});
