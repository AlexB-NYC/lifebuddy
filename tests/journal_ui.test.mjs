import test from 'node:test';
import assert from 'node:assert/strict';
import { format_journal_entry_date_label, format_journal_time_remaining, format_time_remaining } from '../public/js/date_utils.js';
import {
  apply_journal_filters,
  create_journal_store,
  is_journal_detail_open,
  journal_entry_sort_key,
  journal_detail_id,
  normalize_journal_entry_for_display,
  prune_journal_detail_ids,
  sort_journal_entries,
  toggle_journal_detail,
  visible_journal_items,
} from '../public/js/journal.js';

function with_local_storage(storage, callback) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });

  try {
    callback();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
}

test('journal store hides completed entries by default', () => {
  with_local_storage({ getItem: () => null }, () => {
    const store = create_journal_store();
    assert.equal(store.show_completed, false);
  });
});

test('journal store reads persisted show-completed preference', () => {
  with_local_storage({ getItem: () => 'true' }, () => {
    const store = create_journal_store();
    assert.equal(store.show_completed, true);
  });
});

test('visible journal items include completed entries only when enabled', () => {
  const items = [
    { id: 'active', kind: 'entry', entry_type: 'todo', status: 'open' },
    { id: 'done', kind: 'entry', entry_type: 'todo', status: 'done' },
    { id: 'past-event', kind: 'entry', entry_type: 'event', status: 'done' },
  ];

  assert.deepEqual(visible_journal_items({ items, show_completed: false }).map((entry) => entry.id), ['active', 'past-event']);
  assert.deepEqual(visible_journal_items({ items, show_completed: true }).map((entry) => entry.id), ['active', 'done', 'past-event']);
});

test('journal filters support status tabs and completed visibility', () => {
  const items = [
    { id: 'active-todo', kind: 'entry', entry_type: 'todo', status: 'open' },
    { id: 'done-todo', kind: 'entry', entry_type: 'todo', status: 'done' },
    { id: 'event', kind: 'entry', entry_type: 'event', status: 'done' },
  ];

  assert.deepEqual(
    apply_journal_filters(items, { status_filter: 'all', show_completed: false }).map((entry) => entry.id),
    ['active-todo', 'event'],
  );
  assert.deepEqual(
    apply_journal_filters(items, { status_filter: 'open', show_completed: false }).map((entry) => entry.id),
    ['active-todo', 'event'],
  );
  assert.deepEqual(
    apply_journal_filters(items, { status_filter: 'completed', show_completed: false }).map((entry) => entry.id),
    ['done-todo'],
  );
});

test('journal search filters by title, body, tags, and entry metadata', () => {
  const items = [
    {
      id: 'note',
      kind: 'note',
      title: 'Trail note',
      body: 'Saw an eagle near the trailhead',
      tags: [{ name: 'wildlife' }],
    },
    {
      id: 'event',
      kind: 'entry',
      entry_type: 'event',
      title: 'Dinner with Sam',
      entry_date: '2026-06-20',
      start_time: '19:00',
      tags: [{ name: 'personal' }],
    },
    {
      id: 'todo',
      kind: 'entry',
      entry_type: 'todo',
      status: 'done',
      title: 'Call mom',
      tags: [{ name: 'family' }],
    },
  ];

  assert.deepEqual(
    apply_journal_filters(items, { search_text: 'eagle', show_completed: true }).map((entry) => entry.id),
    ['note'],
  );
  assert.deepEqual(
    apply_journal_filters(items, { search_text: 'personal', show_completed: true }).map((entry) => entry.id),
    ['event'],
  );
  assert.deepEqual(
    apply_journal_filters(items, { search_text: 'todo', show_completed: true }).map((entry) => entry.id),
    ['todo'],
  );
  assert.deepEqual(
    apply_journal_filters(items, { search_text: 'call', show_completed: false }).map((entry) => entry.id),
    [],
  );
});

test('journal feed sorts explicit date and time entries newest first', () => {
  const items = [
    { id: 'morning', kind: 'entry', entry_type: 'event', entry_date: '2026-06-22', start_time: '08:00', created_at: '2026-06-01T00:00:00.000Z' },
    { id: 'evening', kind: 'entry', entry_type: 'event', entry_date: '2026-06-22', start_time: '19:00', created_at: '2026-06-01T00:00:00.000Z' },
    { id: 'tomorrow', kind: 'entry', entry_type: 'event', entry_date: '2026-06-23', start_time: '07:00', created_at: '2026-06-01T00:00:00.000Z' },
  ];

  assert.deepEqual(sort_journal_entries(items).map((entry) => entry.id), ['tomorrow', 'evening', 'morning']);
});

test('journal feed anchors date-only entries at 06:00 for sorting only', () => {
  const items = [
    { id: 'five', kind: 'entry', entry_type: 'event', entry_date: '2026-06-22', start_time: '05:00' },
    { id: 'date-only', kind: 'entry', entry_type: 'todo', entry_date: '2026-06-22' },
    { id: 'seven', kind: 'entry', entry_type: 'event', entry_date: '2026-06-22', start_time: '07:00' },
  ];

  assert.equal(journal_entry_sort_key(items[1]).occurrence_ms, new Date(2026, 5, 22, 6, 0, 0, 0).getTime());
  assert.deepEqual(sort_journal_entries(items).map((entry) => entry.id), ['seven', 'date-only', 'five']);
});

test('journal feed places undated entries after dated entries and sorts them by updated time', () => {
  const items = [
    { id: 'undated-old', kind: 'note', title: 'Old note', updated_at: '2026-06-24T09:00:00.000Z' },
    { id: 'dated', kind: 'entry', entry_type: 'event', entry_date: '2026-06-20' },
    { id: 'undated-new', kind: 'note', title: 'New note', updated_at: '2026-06-24T10:00:00.000Z' },
  ];

  assert.deepEqual(sort_journal_entries(items).map((entry) => entry.id), ['dated', 'undated-new', 'undated-old']);
});

test('journal feed uses stable id tie-breakers when timestamps match', () => {
  const items = [
    { id: 'b', kind: 'entry', entry_type: 'event', entry_date: '2026-06-22', created_at: '2026-06-01T00:00:00.000Z' },
    { id: 'a', kind: 'entry', entry_type: 'event', entry_date: '2026-06-22', created_at: '2026-06-01T00:00:00.000Z' },
  ];

  assert.deepEqual(sort_journal_entries(items).map((entry) => entry.id), ['a', 'b']);
});

test('journal search and status filters preserve newest-first order', () => {
  const items = [
    { id: 'old', kind: 'entry', entry_type: 'todo', status: 'open', title: 'Project call', entry_date: '2026-06-20', start_time: '10:00' },
    { id: 'done', kind: 'entry', entry_type: 'todo', status: 'done', title: 'Project call done', entry_date: '2026-06-23', start_time: '09:00' },
    { id: 'new', kind: 'entry', entry_type: 'event', status: 'open', title: 'Project call', entry_date: '2026-06-22', start_time: '18:00' },
  ];

  assert.deepEqual(
    apply_journal_filters(items, { search_text: 'project', show_completed: false }).map((entry) => entry.id),
    ['new', 'old'],
  );
  assert.deepEqual(
    apply_journal_filters(items, { search_text: 'project', status_filter: 'completed', show_completed: true }).map((entry) => entry.id),
    ['done'],
  );
});

test('journal display model shows absolute metadata and right-side timeline for timed events', () => {
  const display = normalize_journal_entry_for_display({
    id: 'event',
    kind: 'entry',
    entry_type: 'event',
    title: 'Chaitone fight',
    entry_date: '2026-06-27',
    start_time: '05:00',
  }, { now: new Date(2026, 5, 22, 12, 0, 0, 0) });

  assert.equal(display.entry_type_label, 'Event');
  assert.match(display.absolute_datetime_label, /Jun 27, 2026/);
  assert.match(display.absolute_datetime_label, /5:00 AM/);
  assert.equal(display.right_side_time_label, 'in 4 days, 17 hours');
  assert.equal(display.has_explicit_time, true);
});

test('journal display model gives date-only To-Dos day-level countdowns without fake times', () => {
  const display = normalize_journal_entry_for_display({
    id: 'todo',
    kind: 'entry',
    entry_type: 'todo',
    title: 'Pay phone bill',
    entry_date: '2026-07-15',
  }, { now: new Date(2026, 5, 22, 12, 0, 0, 0) });

  assert.equal(display.entry_type_label, 'To-Do');
  assert.match(display.absolute_datetime_label, /Jul 15, 2026/);
  assert.equal(display.right_side_time_label, 'in 23 days');
  assert.equal(display.is_date_only, true);
  assert.doesNotMatch(`${display.absolute_datetime_label} ${display.right_side_time_label}`, /06:00|6:00|12:00|12:00 AM/);
});

test('journal display model shows precise metadata for timed To-Dos', () => {
  const display = normalize_journal_entry_for_display({
    id: 'todo',
    kind: 'entry',
    entry_type: 'todo',
    title: 'Call mom',
    entry_date: '2026-06-22',
    start_time: '18:30',
  }, { now: new Date(2026, 5, 22, 12, 0, 0, 0) });

  assert.equal(display.entry_type_label, 'To-Do');
  assert.match(display.absolute_datetime_label, /Jun 22, 2026/);
  assert.match(display.absolute_datetime_label, /6:30 PM/);
  assert.equal(display.right_side_time_label, 'in 6 hours, 30 minutes');
});

test('journal display model uses count-up labels for past dated entries', () => {
  const display = normalize_journal_entry_for_display({
    id: 'event',
    kind: 'entry',
    entry_type: 'event',
    title: 'Past meeting',
    entry_date: '2026-06-20',
    start_time: '10:00',
  }, { now: new Date(2026, 5, 22, 12, 0, 0, 0) });

  assert.match(display.absolute_datetime_label, /Jun 20, 2026/);
  assert.equal(display.right_side_time_label, '2 days, 2 hours ago');
});

test('journal display model keeps time abstractions human-readable without fake clock metadata', () => {
  const display = normalize_journal_entry_for_display({
    id: 'morning',
    kind: 'entry',
    entry_type: 'todo',
    title: 'Morning check-in',
    entry_date: '2026-06-22',
    start_time: '09:00',
    duration_minutes: 180,
    time_abstraction_name: 'morning',
  }, { now: new Date(2026, 5, 22, 8, 0, 0, 0) });

  assert.match(display.absolute_datetime_label, /Jun 22, 2026/);
  assert.match(display.absolute_datetime_label, /morning/);
  assert.doesNotMatch(display.absolute_datetime_label, /9:00|09:00/);
  assert.equal(display.right_side_time_label, 'in 1 hour');
});

test('journal display model handles undated entries without crashing', () => {
  const display = normalize_journal_entry_for_display({
    id: 'note',
    kind: 'note',
    title: 'Saw an eagle near the trailhead',
    updated_at: '2026-06-22T20:00:00.000Z',
  }, { now: new Date(2026, 5, 22, 12, 0, 0, 0) });

  assert.equal(display.entry_type_label, 'Note');
  assert.equal(display.absolute_datetime_label, null);
  assert.equal(display.right_side_time_label, null);
  assert.equal(display.has_date, false);
});

test('journal detail state toggles only the selected entry', () => {
  const store = create_journal_store();

  assert.equal(toggle_journal_detail(store, 'entry-a'), true);
  assert.equal(is_journal_detail_open(store, 'entry-a'), true);
  assert.equal(is_journal_detail_open(store, 'entry-b'), false);

  assert.equal(toggle_journal_detail(store, 'entry-b'), true);
  assert.equal(is_journal_detail_open(store, 'entry-a'), true);
  assert.equal(is_journal_detail_open(store, 'entry-b'), true);

  assert.equal(toggle_journal_detail(store, 'entry-a'), false);
  assert.equal(is_journal_detail_open(store, 'entry-a'), false);
  assert.equal(is_journal_detail_open(store, 'entry-b'), true);
});

test('journal detail state survives rerender pruning for visible entries', () => {
  const store = create_journal_store();
  const entries = [
    { id: 'entry-a', kind: 'entry', entry_type: 'event', status: 'open' },
    { id: 'entry-b', kind: 'entry', entry_type: 'todo', status: 'open' },
  ];

  toggle_journal_detail(store, 'entry-a');
  toggle_journal_detail(store, 'entry-b');
  prune_journal_detail_ids(store, entries);

  assert.equal(is_journal_detail_open(store, 'entry-a'), true);
  assert.equal(is_journal_detail_open(store, 'entry-b'), true);

  prune_journal_detail_ids(store, [entries[1]]);
  assert.equal(is_journal_detail_open(store, 'entry-a'), false);
  assert.equal(is_journal_detail_open(store, 'entry-b'), true);
});

test('journal detail ids are stable and DOM-safe', () => {
  assert.equal(journal_detail_id('abc-123'), 'journal-detail-abc-123');
  assert.equal(journal_detail_id('entry:with spaces'), 'journal-detail-entry-with-spaces');
});

function minutes_from_now(now, minutes) {
  return new Date(now.getTime() + minutes * 60000).toISOString();
}

test('formats countdowns with human-readable units', () => {
  const now = new Date('2026-06-09T12:00:00.000Z');

  assert.equal(format_time_remaining(minutes_from_now(now, 12), now), '12 minutes');
  assert.equal(format_time_remaining(minutes_from_now(now, 2 * 60 + 35), now), '2 hours, 35 minutes');
  assert.equal(format_time_remaining(minutes_from_now(now, 3 * 24 * 60 + 12 * 60 + 5), now), '3 days, 12 hours, 5 minutes');
  assert.equal(format_time_remaining(minutes_from_now(now, 64 * 24 * 60 + 3 * 60 + 8), now), '2 months, 4 days, 3 hours, 8 minutes');
  assert.equal(format_time_remaining(minutes_from_now(now, 431 * 24 * 60), now), '1 year, 2 months, 6 days');
});

test('formats due-now and overdue countdown states', () => {
  const now = new Date('2026-06-09T12:00:00.000Z');

  assert.equal(format_time_remaining(minutes_from_now(now, 0.5), now), 'Due now');
  assert.equal(format_time_remaining(minutes_from_now(now, -14), now), 'Overdue by 14 minutes');
  assert.equal(format_time_remaining(minutes_from_now(now, -(2 * 24 * 60 + 3 * 60)), now), 'Overdue by 2 days, 3 hours');
});

test('omits countdowns for missing or invalid due dates', () => {
  const now = new Date('2026-06-09T12:00:00.000Z');

  assert.equal(format_time_remaining(null, now), null);
  assert.equal(format_time_remaining('not-a-date', now), null);
});

test('formats date-only and abstraction Journal labels without UTC day shifts', () => {
  const label = format_journal_entry_date_label({
    due_date: '2026-06-15',
    due_time: 'morning',
    time_abstraction_name: 'morning',
    due_start_time: '09:00',
    due_duration_minutes: 180,
  }, new Date(2026, 5, 15, 12, 0, 0, 0));

  assert.match(label, /Today/);
  assert.match(label, /morning/);
  assert.doesNotMatch(label, /Jun 14/);
  assert.doesNotMatch(label, /\d:\d{2}/);
});

test('formats date-only Journal labels as day-level metadata without fake times', () => {
  const now = new Date(2026, 5, 22, 12, 0, 0, 0);

  assert.equal(format_journal_entry_date_label({ due_date: '2026-06-22' }, now), 'Today');
  assert.equal(format_journal_entry_date_label({ due_date: '2026-06-21' }, now), 'Yesterday');
  assert.equal(format_journal_entry_date_label({ due_date: '2026-06-25' }, now), 'in 3 days');
  assert.doesNotMatch(format_journal_entry_date_label({ due_date: '2026-06-22' }, now), /06:00|6:00|12:00/);
});

test('uses abstraction end time as overdue threshold', () => {
  const lunch_entry = {
    entry_type: 'todo',
    due_date: '2026-06-15',
    time_abstraction_name: 'lunch',
    due_start_time: '12:00',
    due_duration_minutes: 60,
  };

  assert.equal(format_journal_time_remaining(lunch_entry, new Date(2026, 5, 15, 11, 45)), '15 minutes');
  assert.equal(format_journal_time_remaining(lunch_entry, new Date(2026, 5, 15, 12, 30)), 'Due now');
  assert.equal(format_journal_time_remaining(lunch_entry, new Date(2026, 5, 15, 13, 14)), 'Overdue by 14 minutes');
});

test('regular events use elapsed labels instead of overdue labels', () => {
  const now = new Date('2026-06-09T12:00:00.000Z');
  const past_event = {
    entry_type: 'event',
    due_at: minutes_from_now(now, -14),
  };
  const future_event = {
    entry_type: 'event',
    due_at: minutes_from_now(now, 45),
  };

  assert.equal(format_journal_time_remaining(past_event, now), '14 minutes ago');
  assert.equal(format_journal_time_remaining(future_event, now), '45 minutes');
});
