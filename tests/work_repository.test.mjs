import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { list_calendar_range } from '../functions/_lib/calendar_repository.mjs';
import {
  archive_work_shift_template,
  create_work_employer,
  create_work_shift_template,
  expand_work_shift_template,
  list_work_shift_occurrence_overrides,
  list_work_shift_occurrences,
  list_work_shift_skips,
  set_work_shift_skip,
  upsert_work_shift_occurrence_override,
  update_work_employer,
  update_work_shift_template,
} from '../functions/_lib/work_repository.mjs';
import { FakeD1 } from './fake_d1.mjs';

async function seed_employer(db) {
  return create_work_employer(db, 'test-user', {
    id: 'employer-1',
    name: 'ACME',
    job_title: 'Server',
    location: 'Anchorage',
  });
}

test('work shift occurrence override migration creates the detached-instance table and lookup indexes', async () => {
  const sql = await readFile(new URL('../migrations/0035_work_shift_occurrence_overrides.sql', import.meta.url), 'utf8');
  assert.match(sql, /CREATE TABLE work_shift_occurrence_overrides/i);
  assert.match(sql, /UNIQUE \(user_id, shift_template_id, occurrence_date\)/i);
  assert.match(sql, /effective_date TEXT NOT NULL/i);
  assert.match(sql, /idx_work_shift_occurrence_overrides_effective_date/i);
});

test('work shift metadata lookups stay within the D1 100-variable limit', async () => {
  const db = new FakeD1();
  const template_ids = Array.from({ length: 101 }, (_, index) => `shift-${index}`);
  const prepared_sql = [];
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    prepared_sql.push(sql);
    const variable_numbers = [...sql.matchAll(/\?(\d+)/g)].map((match) => Number(match[1]));
    assert.ok(Math.max(...variable_numbers) <= 100);
    return prepare(sql);
  };
  db.work_shift_occurrence_overrides.set('test-user:shift-100:2026-06-01', {
    id: 'override-100',
    user_id: 'test-user',
    shift_template_id: 'shift-100',
    occurrence_date: '2026-06-01',
    effective_date: '2026-06-02',
    employer_name: 'ACME',
    job_title: 'Server',
    start_time: '08:00',
    end_time: '16:00',
    notes: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  db.work_shift_skips.set('test-user:shift-100:2026-06-08', {
    id: 'skip-100',
    user_id: 'test-user',
    shift_template_id: 'shift-100',
    occurrence_date: '2026-06-08',
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  const overrides = await list_work_shift_occurrence_overrides(db, 'test-user', template_ids);
  const skips = await list_work_shift_skips(db, 'test-user', template_ids);

  assert.equal(prepared_sql.length, 4);
  assert.equal(overrides.get('shift-100').get('2026-06-01').effective_date, '2026-06-02');
  assert.equal(skips.get('shift-100').has('2026-06-08'), true);
});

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

test('work shift skips omit individual occurrences without creating Journal or calendar entries', async () => {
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
  assert.equal(db.journal_entries.size, 0);
  assert.equal(db.calendar_entries.size, 0);
});

test('single-day shift overrides can move and edit one occurrence without changing the schedule', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-one-day-edit',
    employer_id: employer.id,
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
    notes: 'Normal schedule',
  });

  const edited = await upsert_work_shift_occurrence_override(
    db,
    'test-user',
    template.id,
    '2026-06-08',
    {
      date: '2026-06-10',
      employer_name: 'Special Site',
      job_title: 'Relief Manager',
      start_time: '10:30',
      end_time: '18:45',
      notes: 'One day only',
    },
  );
  assert.equal(edited.date, '2026-06-10');
  assert.equal(edited.occurrence_date, '2026-06-08');
  assert.equal(edited.is_override, true);

  await update_work_employer(db, 'test-user', employer.id, { name: 'Updated ACME', job_title: 'Lead Server' });
  await update_work_shift_template(db, 'test-user', template.id, { start_time: '09:00', end_time: '17:00', weekdays: [2] });

  let occurrences = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-15',
  });
  assert.deepEqual(occurrences.map((occurrence) => occurrence.date), ['2026-06-02', '2026-06-09', '2026-06-10']);
  const override = occurrences.find((occurrence) => occurrence.is_override);
  assert.equal(override.employer_name, 'Special Site');
  assert.equal(override.effective_job_title, 'Relief Manager');
  assert.equal(override.start_time, '10:30');
  assert.equal(override.notes, 'One day only');
  assert.equal(occurrences.find((occurrence) => occurrence.date === '2026-06-09').employer_name, 'Updated ACME');
  assert.equal(occurrences.find((occurrence) => occurrence.date === '2026-06-09').start_time, '09:00');

  await upsert_work_shift_occurrence_override(db, 'test-user', template.id, '2026-06-08', { date: '2026-06-11' });
  occurrences = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-15',
  });
  const moved_again = occurrences.find((occurrence) => occurrence.is_override);
  assert.equal(moved_again.date, '2026-06-11');
  assert.equal(moved_again.start_time, '10:30');
  assert.equal(db.work_shift_templates.size, 1);
  assert.equal(db.work_shift_occurrence_overrides.size, 1);
});

test('calendar range includes work shift occurrences as separate work_shifts payload', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  await create_work_shift_template(db, 'test-user', {
    id: 'shift-calendar',
    employer_id: employer.id,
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
  assert.equal(days[0].work_shifts[0].effective_job_title, 'Server');
  assert.equal(days[0].work_shifts[0].job_title_override, null);
  assert.equal(days[0].entries.length, 0);
  assert.equal(db.calendar_entries.size, 0);
});

test('editing an employer job title updates calendar-visible labels for inherited shifts', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  await create_work_shift_template(db, 'test-user', {
    id: 'shift-employer-edit',
    employer_id: employer.id,
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });

  await update_work_employer(db, 'test-user', employer.id, {
    name: 'Updated ACME',
    job_title: 'Lead Server',
    location: 'Healy',
    notes: 'new notes',
  });

  const days = await list_calendar_range(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-01',
  });

  assert.equal(days[0].work_shifts[0].employer_name, 'Updated ACME');
  assert.equal(days[0].work_shifts[0].effective_job_title, 'Lead Server');
  assert.equal(days[0].work_shifts[0].job_title_override, null);
  const last_change = [...db.sync_changes.values()].at(-1);
  assert.equal(last_change.entity_type, 'work_employer');
  assert.equal(last_change.operation, 'update');
  assert.deepEqual(JSON.parse(last_change.scope_json).modules, ['work', 'calendar']);
});

test('editing a work shift updates times and does not create duplicate templates', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-time-edit',
    employer_id: employer.id,
    job_title_override: 'Warehouse',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });

  const updated = await update_work_shift_template(db, 'test-user', template.id, {
    job_title_override: 'Evening',
    start_time: '12:30',
    end_time: '20:45',
  });
  const occurrences = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-01',
  });

  assert.equal(updated.id, template.id);
  assert.equal(db.work_shift_templates.size, 1);
  assert.equal(occurrences[0].job_title_override, 'Evening');
  assert.equal(occurrences[0].effective_job_title, 'Evening');
  assert.equal(occurrences[0].start_time, '12:30');
  assert.equal(occurrences[0].end_time, '20:45');
  const last_change = [...db.sync_changes.values()].at(-1);
  assert.equal(last_change.entity_type, 'work_shift_template');
  assert.equal(last_change.operation, 'update');
  assert.deepEqual(JSON.parse(last_change.scope_json).modules, ['work', 'calendar']);
});

test('clearing a shift job title override falls back to employer job title', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-title-clear',
    employer_id: employer.id,
    job_title_override: 'Warehouse',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });

  await update_work_shift_template(db, 'test-user', template.id, { job_title_override: '' });
  const occurrences = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-01',
  });

  assert.equal(occurrences[0].job_title_override, null);
  assert.equal(occurrences[0].effective_job_title, 'Server');
});

test('editing weekdays and date boundaries changes generated occurrence dates', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-weekday-edit',
    employer_id: employer.id,
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });

  await update_work_shift_template(db, 'test-user', template.id, {
    start_date: '2026-06-10',
    end_date: '2026-06-18',
    weekdays: [2, 4],
  });
  const occurrences = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
  });

  assert.deepEqual(occurrences.map((occurrence) => occurrence.date), [
    '2026-06-11',
    '2026-06-16',
    '2026-06-18',
  ]);
});

test('skips remain effective for unchanged dates and stale skips do not suppress new dates', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-skip-edit',
    employer_id: employer.id,
    title: 'Server shift',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
    start_time: '08:00',
    end_time: '16:00',
    weekdays: [1],
  });
  await set_work_shift_skip(db, 'test-user', template.id, '2026-06-15', true);

  await update_work_shift_template(db, 'test-user', template.id, { job_title_override: 'Updated server shift' });
  const after_title_edit = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
  });
  assert.equal(after_title_edit.some((occurrence) => occurrence.date === '2026-06-15'), false);

  await update_work_shift_template(db, 'test-user', template.id, { weekdays: [2] });
  const after_weekday_edit = await list_work_shift_occurrences(db, {
    user_id: 'test-user',
    start_date: '2026-06-01',
    end_date: '2026-06-30',
  });
  assert.deepEqual(after_weekday_edit.map((occurrence) => occurrence.date), [
    '2026-06-02',
    '2026-06-09',
    '2026-06-16',
    '2026-06-23',
    '2026-06-30',
  ]);
});

test('archived work shifts expand through effective end dates and respect skips', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', {
    id: 'shift-archive-expand', employer_id: employer.id, start_date: '2026-06-01', end_date: '2026-06-15', start_time: '08:00', end_time: '16:00', weekdays: [1],
  });
  const archived = await archive_work_shift_template(db, 'test-user', template.id, new Date('2026-06-20T18:00:00Z'), { env: { APP_TIMEZONE: 'UTC' } });
  await set_work_shift_skip(db, 'test-user', template.id, '2026-06-08', true);

  const occurrences = await list_work_shift_occurrences(db, { user_id: 'test-user', start_date: '2026-06-01', end_date: '2026-06-30', include_archived: true });

  assert.equal(archived.end_date, '2026-06-15');
  assert.deepEqual(occurrences.map((occurrence) => occurrence.date), ['2026-06-01', '2026-06-15']);
});

test('archiving work shifts sets or shortens end_date without extending on re-archive', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const open = await create_work_shift_template(db, 'test-user', { id: 'shift-open-archive', employer_id: employer.id, start_date: '2026-06-01', start_time: '08:00', end_time: '16:00', weekdays: [1] });
  const later = await create_work_shift_template(db, 'test-user', { id: 'shift-later-archive', employer_id: employer.id, start_date: '2026-06-01', end_date: '2026-07-31', start_time: '08:00', end_time: '16:00', weekdays: [1] });
  const earlier = await create_work_shift_template(db, 'test-user', { id: 'shift-earlier-archive', employer_id: employer.id, start_date: '2026-06-01', end_date: '2026-06-10', start_time: '08:00', end_time: '16:00', weekdays: [1] });

  assert.equal((await archive_work_shift_template(db, 'test-user', open.id, new Date('2026-06-15T18:00:00Z'), { env: { APP_TIMEZONE: 'UTC' } })).end_date, '2026-06-15');
  assert.equal((await archive_work_shift_template(db, 'test-user', later.id, new Date('2026-06-15T18:00:00Z'), { env: { APP_TIMEZONE: 'UTC' } })).end_date, '2026-06-15');
  assert.equal((await archive_work_shift_template(db, 'test-user', earlier.id, new Date('2026-06-15T18:00:00Z'), { env: { APP_TIMEZONE: 'UTC' } })).end_date, '2026-06-10');
  assert.equal((await archive_work_shift_template(db, 'test-user', earlier.id, new Date('2026-06-20T18:00:00Z'), { env: { APP_TIMEZONE: 'UTC' } })).end_date, '2026-06-10');
});

test('future-starting shift archived before start has no calendar occurrences', async () => {
  const db = new FakeD1();
  const employer = await seed_employer(db);
  const template = await create_work_shift_template(db, 'test-user', { id: 'shift-future-archive', employer_id: employer.id, start_date: '2026-07-01', start_time: '08:00', end_time: '16:00', weekdays: [3] });
  await archive_work_shift_template(db, 'test-user', template.id, new Date('2026-06-15T18:00:00Z'), { env: { APP_TIMEZONE: 'UTC' } });

  const days = await list_calendar_range(db, { user_id: 'test-user', start_date: '2026-06-01', end_date: '2026-07-31' });

  assert.equal(days.some((day) => day.work_shifts.length), false);
});
