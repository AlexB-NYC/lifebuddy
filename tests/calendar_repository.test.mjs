import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { get_effective_location, list_calendar_range, upsert_calendar_day } from '../functions/_lib/calendar_repository.mjs';
import { create_journal_entry, list_journal_entries_for_calendar } from '../functions/_lib/journal_repository.mjs';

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

async function seed_journal_entry(db, overrides = {}) {
  return create_journal_entry(db, {
    id: overrides.id || crypto.randomUUID(),
    user_id: 'test-user',
    kind: overrides.kind || 'entry',
    entry_type: overrides.entry_type || 'event',
    title: overrides.title || 'calendar entry',
    body: null,
    status: overrides.status || 'open',
    priority: 'normal',
    entry_date: overrides.entry_date,
    end_date: overrides.end_date ?? null,
    start_time: overrides.start_time ?? null,
    end_time: overrides.end_time ?? null,
    duration_minutes: overrides.duration_minutes ?? null,
    timezone: 'America/Anchorage',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: overrides.start_at ?? null,
    end_at: overrides.end_at ?? null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
    completed_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    tags: overrides.tags,
    tag_names: overrides.tag_names,
  });
}

test('journal tag creation reuses existing tags case-insensitively', async () => {
  const db = new FakeD1();

  const first = await seed_journal_entry(db, { id: 'tag-1', title: 'Run', entry_date: '2026-06-10', tags: ['fitness'] });
  const second = await seed_journal_entry(db, { id: 'tag-2', title: 'Lift', entry_date: '2026-06-11', tags: ['Fitness'] });
  const third = await seed_journal_entry(db, { id: 'tag-3', title: 'Sprint', entry_date: '2026-06-12', tags: ['FITNESS'] });
  const cased = await seed_journal_entry(db, { id: 'tag-4', title: 'Cased', entry_date: '2026-06-13', tags: ['MyTag'] });
  const cased_reuse = await seed_journal_entry(db, { id: 'tag-5', title: 'Reuse', entry_date: '2026-06-14', tags: ['mytag'] });
  const new_tag = await seed_journal_entry(db, { id: 'tag-6', title: 'New', entry_date: '2026-06-15', tags: ['Outdoors'] });

  assert.equal(first.tags[0].name, 'fitness');
  assert.equal(second.tags[0].id, first.tags[0].id);
  assert.equal(second.tags[0].name, 'fitness');
  assert.equal(third.tags[0].id, first.tags[0].id);
  assert.equal(cased_reuse.tags[0].id, cased.tags[0].id);
  assert.equal(cased_reuse.tags[0].name, 'MyTag');
  assert.equal(new_tag.tags[0].name, 'Outdoors');
  assert.equal(db.tags.size, 3);
});

test('list_calendar_range groups days, entries, and Journal entries by date', async () => {
  const db = new FakeD1();
  seed_calendar(db);
  await seed_journal_entry(db, { id: 'journal-1', title: 'Pack passport', entry_date: '2026-06-10' });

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
  assert.equal(days[0].journal_entries[0].title, 'Pack passport');
});

test('list_journal_entries_for_calendar maps entry dates and excludes cancelled', async () => {
  const db = new FakeD1();
  await seed_journal_entry(db, { id: 'entry-date', title: 'entry date', entry_date: '2026-06-10' });
  await seed_journal_entry(db, { id: 'entry-start', title: 'entry start', entry_date: '2026-06-11', start_at: '2026-06-11T12:00' });
  await seed_journal_entry(db, { id: 'note', kind: 'note', title: 'note', entry_date: '2026-06-12' });
  await seed_journal_entry(db, { id: 'cancelled', title: 'cancelled entry', entry_date: '2026-06-10', status: 'cancelled' });
  await seed_journal_entry(db, { id: 'general-todo', entry_type: 'todo', title: 'general todo', entry_date: null });

  const entries = await list_journal_entries_for_calendar(db, {
    user_id: 'test-user',
    start_date: '2026-06-10',
    end_date: '2026-06-12',
  });

  assert.deepEqual(entries.map((entry) => [entry.id, entry.calendar_date]), [
    ['entry-date', '2026-06-10'],
    ['entry-start', '2026-06-11'],
  ]);

  const with_notes = await list_journal_entries_for_calendar(db, {
    user_id: 'test-user',
    start_date: '2026-06-10',
    end_date: '2026-06-12',
    include_notes: true,
  });
  assert.deepEqual(with_notes.map((entry) => [entry.id, entry.kind, entry.calendar_date]), [
    ['entry-date', 'entry', '2026-06-10'],
    ['entry-start', 'entry', '2026-06-11'],
    ['note', 'note', '2026-06-12'],
  ]);
});

test('multi-day Journal events project inclusive calendar occurrences with one canonical id', async () => {
  const db = new FakeD1();
  await seed_journal_entry(db, {
    id: 'packrafting-trip',
    title: 'Packrafting trip',
    entry_date: '2026-08-08',
    end_date: '2026-08-10',
  });
  await seed_journal_entry(db, {
    id: 'single-day',
    title: 'Resupply',
    entry_date: '2026-08-09',
  });
  await seed_journal_entry(db, {
    id: 'cancelled-trip',
    title: 'Cancelled trip',
    entry_date: '2026-08-08',
    end_date: '2026-08-10',
    status: 'cancelled',
  });

  const entries = await list_journal_entries_for_calendar(db, {
    user_id: 'test-user',
    start_date: '2026-08-07',
    end_date: '2026-08-11',
  });

  assert.deepEqual(
    entries.filter((entry) => entry.id === 'packrafting-trip').map((entry) => [
      entry.id,
      entry.calendar_date,
      entry.calendar_anchor_time,
      entry.start_time,
    ]),
    [
      ['packrafting-trip', '2026-08-08', '08:00', null],
      ['packrafting-trip', '2026-08-09', '08:00', null],
      ['packrafting-trip', '2026-08-10', '08:00', null],
    ],
  );
  assert.deepEqual(
    entries.filter((entry) => entry.id === 'single-day').map((entry) => [
      entry.calendar_date,
      entry.calendar_anchor_time,
    ]),
    [['2026-08-09', null]],
  );
  assert.equal(entries.some((entry) => entry.id === 'cancelled-trip'), false);

  const middle_day = await list_journal_entries_for_calendar(db, {
    user_id: 'test-user',
    start_date: '2026-08-09',
    end_date: '2026-08-09',
  });
  assert.deepEqual(middle_day.map((entry) => entry.id), ['packrafting-trip', 'single-day']);
});

test('multi-day Journal projection crosses month and year boundaries', async () => {
  const db = new FakeD1();
  await seed_journal_entry(db, {
    id: 'new-year-trip',
    title: 'New Year trip',
    entry_date: '2026-12-31',
    end_date: '2027-01-02',
  });

  const entries = await list_journal_entries_for_calendar(db, {
    user_id: 'test-user',
    start_date: '2026-12-31',
    end_date: '2027-01-02',
  });
  assert.deepEqual(entries.map((entry) => entry.calendar_date), [
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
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
