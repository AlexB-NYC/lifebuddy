import assert from 'node:assert/strict';
import test from 'node:test';

import { list_calendar_range } from '../functions/_lib/calendar_repository.mjs';
import {
  create_work_employer,
  create_work_shift_template,
  expand_work_shift_template,
  list_work_shift_occurrences,
  set_work_shift_skip,
} from '../functions/_lib/work_repository.mjs';
import { FakeD1 } from './fake_d1.mjs';

async function seed_employer(db) {
  return create_work_employer(db, 'test-user', {
    id: 'employer-1',
    name: 'ACME',
    location: 'Anchorage',
  });
}

test('work shift expansion supports every Monday through June with inclusive boundaries', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-june-mondays',
    employer_id: employer.id,
    title: 'Warehouse',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });

  const occurrences = expand_work_shift_template(template, {
    start_date: '2026-06-01',
    end_date: '2026-06-30',
  });

  assert.deepEqual(occurrences.map((occurrence) => occurrence.date), [
    '2026-06-01',
    '2026-06-08',
    '2026-06-15',
    '2026-06-22',
    '2026-06-29',
  ]);
  assert.equal(occurrences[0].employer_name, 'ACME');
  assert.equal(occurrences[0].start_time, '08:00');
  assert.equal(occurrences[0].end_time, '16:00');
});

test('work shift expansion supports multiple weekdays and bounded open-ended ranges', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-open',
    employer_id: employer.id,
    start_date: '2026-06-03',
    start_time: '09:00',
    end_time: '17:00',
    weekdays: ['wednesday', 'friday'],
  });

  const occurrences = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-12',
  });

  assert.deepEqual(occurrences.map((occurrence) => occurrence.date), [
    '2026-06-03',
    '2026-06-05',
    '2026-06-10',
    '2026-06-12',
  ]);
  assert.equal(template.weekdays.join(','), '3,5');
});

test('work shift skips omit individual occurrences without creating todos or calendar entries', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-skip',
    employer_id: employer.id,
    title: 'Server shift',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });
  await set_work_shift_skip(db, 'test-user', template.id, '2026-06-15', true);

  const occurrences = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
  });

  assert.equal(occurrences.some((occurrence) => occurrence.date === '2026-06-15'), false);
  assert.equal(db.todos.size, 0);
  assert.equal(db.calendar_entries.size, 0);
});

test('calendar range includes work shift occurrences as separate work_shifts payload', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  await create_work_shift_template(db, 'test-user', {
    id: 'shift-calendar',
    employer_id: employer.id,
    title: 'Warehouse',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });

  const days = await list_calendar_range(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-01',
  });

  assert.equal(days.length, 1);
  assert.equal(days[0].work_shifts.length, 1);
  assert.equal(days[0].work_shifts[0].employer_name, 'ACME');
  assert.equal(days[0].entries.length, 0);
  assert.equal(db.calendar_entries.size, 0);
});
