import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  format_date_only,
  format_journal_entry_date_label,
  format_journal_schedule_label,
  format_journal_time_remaining,
  format_time_remaining,
} from '../public/js/date_utils.js';
import {
  apply_journal_filters,
  calculate_journal_snooze_preview,
  create_journal_store,
  is_journal_detail_open,
  is_active_journal_snooze,
  journal_entry_sort_key,
  journal_detail_id,
  journal_payload_from_form_data,
  normalize_journal_entry_for_display,
  normalize_journal_snooze_settings,
  prune_journal_detail_ids,
  render_journal_card,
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

class FakeElement {
  constructor(tag_name) {
    this.tagName = String(tag_name || '').toUpperCase();
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.className = '';
    this.textContent = '';
    this.hidden = false;
  }

  appendChild(child) {
    this.children.push(child);
    child.parentNode = this;
    return child;
  }

  append(...children) {
    children.forEach((child) => this.appendChild(child));
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  addEventListener() {}

  replaceWith() {}

  focus() {}
}

function with_fake_document(callback) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    value: {
      createElement: (tag_name) => new FakeElement(tag_name),
    },
    configurable: true,
    writable: true,
  });

  try {
    callback();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'document', descriptor);
    else delete globalThis.document;
  }
}

function find_by_class(element, class_name) {
  if (String(element.className || '').split(/\s+/).includes(class_name)) return element;
  for (const child of element.children || []) {
    const found = find_by_class(child, class_name);
    if (found) return found;
  }
  return null;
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

test('journal filters hide active snoozes from normal feed and show them in Snoozed filter', () => {
  const now = new Date('2026-06-23T12:00:00.000Z');
  const items = [
    { id: 'visible', kind: 'entry', entry_type: 'event', status: 'open', entry_date: '2026-06-24' },
    { id: 'snoozed', kind: 'entry', entry_type: 'todo', status: 'open', entry_date: '2026-06-25', snoozed_until: '2026-06-24T12:00:00.000Z' },
    { id: 'expired', kind: 'entry', entry_type: 'todo', status: 'open', entry_date: '2026-06-26', snoozed_until: '2026-06-22T12:00:00.000Z' },
  ];

  assert.equal(is_active_journal_snooze(items[1], now), true);
  assert.equal(is_active_journal_snooze(items[2], now), false);
  assert.deepEqual(
    apply_journal_filters(items, { status_filter: 'all', show_completed: true, now }).map((entry) => entry.id),
    ['expired', 'visible'],
  );
  assert.deepEqual(
    apply_journal_filters(items, { status_filter: 'snoozed', show_completed: true, now }).map((entry) => entry.id),
    ['snoozed'],
  );
});

test('journal snooze preview supports for and until modes without changing entry dates', () => {
  const now = new Date('2026-06-23T10:00:00.000Z');
  const entry = {
    id: 'due',
    kind: 'entry',
    entry_type: 'todo',
    entry_date: '2026-07-23',
  };

  assert.deepEqual(normalize_journal_snooze_settings({ mode: 'until', unit: 'days', amount: 3 }), {
    mode: 'until',
    unit: 'days',
    amount: 3,
  });
  assert.equal(
    calculate_journal_snooze_preview(entry, { mode: 'for', unit: 'hours', amount: 5 }, now).snoozed_until,
    '2026-06-23T15:00:00.000Z',
  );
  const until = calculate_journal_snooze_preview(entry, { mode: 'until', unit: 'days', amount: 3 }, now);
  assert.equal(until.ok, true);
  assert.match(until.message, /Reappears/);
  assert.doesNotMatch(until.message, /6:00 AM|06:00|00:00/);
  assert.equal(calculate_journal_snooze_preview({ id: 'note', kind: 'note' }, { mode: 'until', unit: 'days', amount: 1 }, now).ok, false);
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
      end_date: '2026-06-22',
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
    apply_journal_filters(items, { search_text: '2026-06-22', show_completed: true }).map((entry) => entry.id),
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

test('journal form exposes an optional event end date', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const form = html.match(/<form id="journal-form"[\s\S]*?<\/form>/)?.[0] || '';

  assert.match(form, /Start date\s*<input type="date" name="entry_date">/);
  assert.match(form, /End date\s*<input type="date" name="end_date">/);
  assert.match(form, /Start time\s*<input[^>]+name="start_time">/);
  assert.match(form, /End time\s*<input[^>]+name="end_time">/);
});

test('journal form payload preserves an inclusive event date range', () => {
  const form_data = new URLSearchParams({
    title: ' Packrafting trip ',
    body: ' August route ',
    entry_date: '2026-08-08',
    end_date: '2026-08-10',
    start_time: '',
    end_time: '',
    duration_minutes: '',
    tags: 'outdoors, trip',
  });

  assert.deepEqual(journal_payload_from_form_data(form_data), {
    payload: {
      title: 'Packrafting trip',
      body: 'August route',
      kind: 'entry',
      entry_type: 'event',
      entry_date: '2026-08-08',
      end_date: '2026-08-10',
      start_time: null,
      end_time: null,
      duration_minutes: null,
      tags: ['outdoors', 'trip'],
    },
    error: null,
  });
});

test('journal form payload rejects invalid event date ranges', () => {
  const payload_for = (values) => journal_payload_from_form_data(new URLSearchParams({
    title: 'Trip',
    entry_date: '',
    end_date: '',
    start_time: '',
    end_time: '',
    duration_minutes: '',
    tags: '',
    ...values,
  }));

  assert.equal(payload_for({ end_date: '2026-08-10' }).error, 'Start date is required when an end date is set.');
  assert.equal(
    payload_for({ entry_date: '2026-08-10', end_date: '2026-08-08' }).error,
    'End date must be on or after start date.',
  );
  assert.equal(
    payload_for({ entry_date: '2026-08-08', end_date: '2026-08-10', entry_type_todo: 'on' }).error,
    'End date is only available for events.',
  );
});

test('journal form payload rejects timing on true ranges without changing same-day events', () => {
  const payload_for = (values) => journal_payload_from_form_data(new URLSearchParams({
    title: 'Trip',
    entry_date: '2026-08-08',
    end_date: '2026-08-10',
    start_time: '',
    end_time: '',
    duration_minutes: '',
    tags: '',
    ...values,
  }));
  const expected_error = 'Multi-day events cannot have a time or duration.';

  assert.equal(payload_for({ start_time: '09:00' }).error, expected_error);
  assert.equal(payload_for({ end_time: '10:00' }).error, expected_error);
  assert.equal(payload_for({ duration_minutes: '60' }).error, expected_error);

  const same_day = payload_for({
    end_date: '2026-08-08',
    start_time: '09:00',
    end_time: '10:00',
    duration_minutes: '60',
  });
  assert.equal(same_day.error, null);
  assert.equal(same_day.payload.start_time, '09:00');
  assert.equal(same_day.payload.end_time, '10:00');
  assert.equal(same_day.payload.duration_minutes, 60);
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

test('journal feed places general To-Dos before dated entries oldest first', () => {
  const items = [
    { id: 'dated', kind: 'entry', entry_type: 'event', entry_date: '2026-06-20', created_at: '2026-06-20T00:00:00.000Z' },
    { id: 'general-new', kind: 'entry', entry_type: 'todo', title: 'New general', created_at: '2026-06-07T02:00:00.000Z' },
    { id: 'undated-note', kind: 'note', title: 'Undated note', updated_at: '2026-06-24T10:00:00.000Z' },
    { id: 'general-old', kind: 'entry', entry_type: 'todo', title: 'Old general', created_at: '2026-06-07T01:00:00.000Z' },
  ];

  assert.deepEqual(sort_journal_entries(items).map((entry) => entry.id), [
    'general-old',
    'general-new',
    'dated',
    'undated-note',
  ]);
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

test('journal display model separates schedule and relative slots for date-only To-Dos', () => {
  const display = normalize_journal_entry_for_display({
    id: 'cancel-bridgit',
    kind: 'entry',
    entry_type: 'todo',
    status: 'open',
    title: 'Cancel Bridgit',
    entry_date: '2026-07-23',
  }, { now: new Date(2026, 5, 23, 12, 0, 0, 0) });

  assert.equal(display.entry_type_label, 'To-Do');
  assert.match(display.left_schedule_label, /Jul 23, 2026/);
  assert.notEqual(display.left_schedule_label, 'in 30 days');
  assert.equal(display.right_relative_label, 'in 30 days');
  assert.equal(display.is_date_only, true);
  assert.doesNotMatch(`${display.left_schedule_label} ${display.right_relative_label}`, /06:00|6:00 AM|12:00 AM|00:00/);
});

test('journal card render path puts date-only To-Do labels in the correct DOM slots', () => {
  with_fake_document(() => {
    const card = render_journal_card({
      display_now: new Date(2026, 5, 23, 12, 0, 0, 0),
      notes_immutable: false,
      open_detail_ids: new Set(),
    }, {
      id: 'cancel-spotify',
      kind: 'entry',
      entry_type: 'todo',
      status: 'open',
      title: 'Cancel Spotify',
      entry_date: '2026-07-16',
      tags: [],
    }, async () => {});

    const date_slot = find_by_class(card, 'journal-card__date');
    const relative_slot = find_by_class(card, 'journal-countdown');

    assert.ok(date_slot);
    assert.ok(relative_slot);
    assert.match(date_slot.textContent, /Jul 16, 2026/);
    assert.notEqual(date_slot.textContent, 'in 23 days');
    assert.equal(relative_slot.textContent, 'in 23 days');
    assert.doesNotMatch(date_slot.textContent, /06:00|6:00 AM|12:00 AM|00:00/);
  });
});

test('journal detail render path includes split Snooze controls when open', () => {
  with_fake_document(() => {
    const store = create_journal_store();
    toggle_journal_detail(store, 'snooze-me');
    const card = render_journal_card(store, {
      id: 'snooze-me',
      kind: 'entry',
      entry_type: 'event',
      status: 'open',
      title: 'Dinner with Sam',
      entry_date: '2026-06-27',
      start_time: '19:00',
      tags: [],
    }, async () => {});

    const split = find_by_class(card, 'journal-snooze-split');
    const main = find_by_class(card, 'journal-snooze-split__main');
    const custom = find_by_class(card, 'journal-snooze-split__custom');

    assert.ok(split);
    assert.ok(main);
    assert.ok(custom);
    assert.equal(main.textContent, 'Snooze');
    assert.equal(custom.textContent, 'Custom');
  });
});

test('journal display model keeps explicit-time events on left date-time and right countdown slots', () => {
  const display = normalize_journal_entry_for_display({
    id: 'chaitone',
    kind: 'entry',
    entry_type: 'event',
    status: 'open',
    title: 'Chaitone fight',
    entry_date: '2026-06-27',
    start_time: '05:00',
  }, { now: new Date(2026, 5, 23, 12, 0, 0, 0) });

  assert.equal(display.entry_type_label, 'Event');
  assert.match(display.left_schedule_label, /Jun 27, 2026/);
  assert.match(display.left_schedule_label, /5:00 AM/);
  assert.equal(display.right_relative_label, '3 days, 17 hours');
});

test('journal display model shows past dated entries as right-side countups', () => {
  const display = normalize_journal_entry_for_display({
    id: 'past-event',
    kind: 'entry',
    entry_type: 'event',
    status: 'open',
    title: 'Past meeting',
    entry_date: '2026-06-20',
    start_time: '10:00',
  }, { now: new Date(2026, 5, 23, 12, 0, 0, 0) });

  assert.match(display.left_schedule_label, /Jun 20, 2026/);
  assert.equal(display.right_relative_label, '3 days, 2 hours ago');
});

test('journal display model keeps time abstraction labels human-readable', () => {
  const display = normalize_journal_entry_for_display({
    id: 'morning',
    kind: 'entry',
    entry_type: 'todo',
    status: 'open',
    title: 'Morning check-in',
    entry_date: '2026-06-25',
    start_time: '09:00',
    duration_minutes: 180,
    time_abstraction_name: 'morning',
  }, { now: new Date(2026, 5, 25, 8, 0, 0, 0) });

  assert.match(display.left_schedule_label, /Jun 25, 2026/);
  assert.match(display.left_schedule_label, /morning/);
  assert.doesNotMatch(display.left_schedule_label, /9:00|09:00/);
  assert.equal(display.right_relative_label, '1 hour');
});

test('journal display model handles undated entries without misleading countdowns', () => {
  const display = normalize_journal_entry_for_display({
    id: 'undated-note',
    kind: 'note',
    title: 'Saw an eagle near the trailhead',
    updated_at: '2026-06-23T20:00:00.000Z',
  }, { now: new Date(2026, 5, 23, 12, 0, 0, 0) });

  assert.equal(display.entry_type_label, 'Note');
  assert.equal(display.left_schedule_label, null);
  assert.equal(display.right_relative_label, null);
  assert.equal(display.has_date, false);
});

test('journal search filtering preserves display slots and newest-first order', () => {
  const items = [
    { id: 'old', kind: 'entry', entry_type: 'todo', status: 'open', title: 'Cancel old service', entry_date: '2026-07-16' },
    { id: 'new', kind: 'entry', entry_type: 'todo', status: 'open', title: 'Cancel newer service', entry_date: '2026-07-23' },
  ];

  const filtered = apply_journal_filters(items, {
    search_text: 'cancel',
    show_completed: true,
  });
  const displays = filtered.map((entry) => normalize_journal_entry_for_display(entry, {
    now: new Date(2026, 5, 23, 12, 0, 0, 0),
  }));

  assert.deepEqual(filtered.map((entry) => entry.id), ['new', 'old']);
  assert.match(displays[0].left_schedule_label, /Jul 23, 2026/);
  assert.equal(displays[0].right_relative_label, 'in 30 days');
  assert.match(displays[1].left_schedule_label, /Jul 16, 2026/);
  assert.equal(displays[1].right_relative_label, 'in 23 days');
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

test('formats multi-day Journal events as an inclusive date range without a fake time', () => {
  const due_shape = {
    due_date: '2026-08-08',
    due_end_date: '2026-08-10',
  };
  const expected = `${format_date_only('2026-08-08')} – ${format_date_only('2026-08-10')}`;

  assert.equal(format_journal_entry_date_label(due_shape), expected);
  assert.equal(format_journal_schedule_label(due_shape), expected);
  assert.equal(normalize_journal_entry_for_display({
    kind: 'entry',
    entry_type: 'event',
    title: 'Packrafting trip',
    entry_date: '2026-08-08',
    end_date: '2026-08-10',
  }).left_schedule_label, expected);
  assert.doesNotMatch(expected, /08:00|8:00/);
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
