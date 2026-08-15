import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequestGet as list_employers, onRequestPost as create_employer } from '../functions/api/work/employers/index.js';
import { onRequestPatch as patch_employer } from '../functions/api/work/employers/[id].js';
import { onRequestGet as list_shifts, onRequestPost as create_shift } from '../functions/api/work/shifts/index.js';
import { onRequestDelete as delete_shift, onRequestPatch as patch_shift } from '../functions/api/work/shifts/[id].js';
import { onRequestPost as set_shift_skip } from '../functions/api/work/shifts/[id]/skips.js';
import { onRequestPatch as patch_shift_occurrence } from '../functions/api/work/shifts/[id]/occurrences/[occurrence_date].js';
import { FakeD1 } from './fake_d1.mjs';

function env(db) {
  return { DB: db, DEFAULT_USER_ID: 'test-user' };
}

function request(path, body = null, method = 'POST') {
  return new Request(`https://example.com${path}`, body ? {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : undefined);
}

async function json(response) {
  return response.json();
}

async function make_employer(db) {
  const response = await create_employer({
    request: request('/api/work/employers', { id: 'employer-1', name: 'ACME', job_title: 'Server' }),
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
  assert.equal(body.data[0].job_title, 'Server');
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
  assert.equal(initial_body.data.templates[0].effective_job_title, 'Server');
  assert.equal(initial_body.data.templates[0].job_title_override, null);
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

test('work shift occurrence PATCH edits and moves only the selected day', async () => {
  const db = new FakeD1();
  const employer = await make_employer(db);
  await create_shift({
    request: request('/api/work/shifts', {
      id: 'shift-occurrence-api',
      employer_id: employer.id,
      start_date: '2026-06-01',
      end_date: '2026-06-30',
      start_time: '08:00',
      end_time: '16:00',
      weekdays: [1],
    }),
    env: env(db),
  });

  const response = await patch_shift_occurrence({
    request: request('/api/work/shifts/shift-occurrence-api/occurrences/2026-06-08', {
      date: '2026-06-10',
      employer_name: 'Temporary Site',
      job_title: 'Relief',
      start_time: '11:00',
      end_time: '19:00',
      notes: 'Changed once',
    }, 'PATCH'),
    params: { id: 'shift-occurrence-api', occurrence_date: '2026-06-08' },
    env: env(db),
  });
  const response_body = await json(response);
  assert.equal(response.status, 200);
  assert.equal(response_body.data.date, '2026-06-10');
  assert.equal(response_body.data.occurrence_date, '2026-06-08');

  const listed = await json(await list_shifts({
    request: request('/api/work/shifts?start=2026-06-01&end=2026-06-15'),
    env: env(db),
  }));
  assert.deepEqual(listed.data.occurrences.map((occurrence) => occurrence.date), ['2026-06-01', '2026-06-10', '2026-06-15']);
  assert.equal(listed.data.occurrences.find((occurrence) => occurrence.is_override).employer_name, 'Temporary Site');

  const invalid = await patch_shift_occurrence({
    request: request('/api/work/shifts/shift-occurrence-api/occurrences/2026-06-15', { start_time: 'tomorrow' }, 'PATCH'),
    params: { id: 'shift-occurrence-api', occurrence_date: '2026-06-15' },
    env: env(db),
  });
  assert.equal(invalid.status, 400);
});

test('work PATCH APIs update employers and shifts in place', async () => {
  const db = new FakeD1();
  const employer = await make_employer(db);
  const updated_employer = await patch_employer({
    request: request('/api/work/employers/employer-1', {
      name: 'New ACME',
      job_title: 'Lead Server',
      location: 'Healy',
      notes: 'updated',
    }, 'PATCH'),
    params: { id: employer.id },
    env: env(db),
  });
  const employer_body = await json(updated_employer);

  assert.equal(updated_employer.status, 200);
  assert.equal(employer_body.data.name, 'New ACME');
  assert.equal(employer_body.data.job_title, 'Lead Server');
  assert.equal(db.work_employers.size, 1);

  await create_shift({
    request: request('/api/work/shifts', {
      id: 'shift-1',
      employer_id: employer.id,
      start_date: '2026-06-01',
      end_date: '2026-06-30',
      start_time: '08:00',
      end_time: '16:00',
      weekdays: [1],
    }),
    env: env(db),
  });
  const updated_shift = await patch_shift({
    request: request('/api/work/shifts/shift-1', {
      job_title_override: 'Evening',
      start_time: '12:30',
      end_time: '20:45',
      weekdays: [2, 4],
    }, 'PATCH'),
    params: { id: 'shift-1' },
    env: env(db),
  });
  const shift_body = await json(updated_shift);

  assert.equal(updated_shift.status, 200);
  assert.equal(shift_body.data.job_title_override, 'Evening');
  assert.equal(shift_body.data.effective_job_title, 'Evening');
  assert.equal(shift_body.data.start_time, '12:30');
  assert.deepEqual(shift_body.data.weekdays, [2, 4]);
  assert.equal(db.work_shift_templates.size, 1);

  const cleared_shift = await patch_shift({
    request: request('/api/work/shifts/shift-1', {
      job_title_override: '',
    }, 'PATCH'),
    params: { id: 'shift-1' },
    env: env(db),
  });
  const cleared_body = await json(cleared_shift);
  assert.equal(cleared_shift.status, 200);
  assert.equal(cleared_body.data.job_title_override, null);
  assert.equal(cleared_body.data.effective_job_title, 'Lead Server');
});

test('work PATCH APIs reject invalid edit payloads', async () => {
  const db = new FakeD1();
  const employer = await make_employer(db);
  await create_shift({
    request: request('/api/work/shifts', {
      id: 'shift-1',
      employer_id: employer.id,
      start_date: '2026-06-01',
      end_date: '2026-06-30',
      start_time: '08:00',
      end_time: '16:00',
      weekdays: [1],
    }),
    env: env(db),
  });

  const bad_name = await patch_employer({
    request: request('/api/work/employers/employer-1', { name: '' }, 'PATCH'),
    params: { id: employer.id },
    env: env(db),
  });
  assert.equal(bad_name.status, 400);

  const bad_job_title = await patch_employer({
    request: request('/api/work/employers/employer-1', { job_title: 'x'.repeat(161) }, 'PATCH'),
    params: { id: employer.id },
    env: env(db),
  });
  assert.equal(bad_job_title.status, 400);

  for (const payload of [
    { start_date: 'bad' },
    { start_time: '8am' },
    { weekdays: [] },
    { employer_id: 'missing' },
    { start_date: '2026-07-01', end_date: '2026-06-01' },
  ]) {
    const response = await patch_shift({
      request: request('/api/work/shifts/shift-1', payload, 'PATCH'),
      params: { id: 'shift-1' },
      env: env(db),
    });
    assert.equal(response.status, 400);
  }
});


test('work shift API hides archived by default and includes bounded archived shifts on request', async () => {
  const db = new FakeD1();
  const employer = await make_employer(db);
  await create_shift({
    request: request('/api/work/shifts', { id: 'shift-archived-api', employer_id: employer.id, start_date: '2026-06-01', start_time: '08:00', end_time: '16:00', weekdays: [1] }),
    env: env(db),
  });
  const archived = await delete_shift({ request: request('/api/work/shifts/shift-archived-api', null, 'DELETE'), params: { id: 'shift-archived-api' }, env: { ...env(db), APP_TIMEZONE: 'UTC' } });
  assert.equal(archived.status, 200);

  const hidden = await json(await list_shifts({ request: request('/api/work/shifts?start=2026-06-01&end=2026-06-30'), env: env(db) }));
  const shown = await json(await list_shifts({ request: request('/api/work/shifts?start=2026-06-01&end=2026-06-30&include_archived=1'), env: env(db) }));

  assert.equal(hidden.data.templates.length, 0);
  assert.equal(hidden.data.occurrences.length, 0);
  assert.equal(shown.data.templates.length, 1);
  assert.ok(shown.data.occurrences.every((occurrence) => occurrence.date <= shown.data.templates[0].end_date));
});
