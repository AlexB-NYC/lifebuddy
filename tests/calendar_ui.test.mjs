import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CALENDAR_LOCATION,
  calendar_range_for_months,
  calendar_cell_location,
  day_detail_sections,
  display_location_for_day,
  finance_balance_for_day,
  lodging_items_for_day,
  location_source_for_day,
  location_color,
  should_extend_scroll_bottom,
  should_extend_scroll_top,
  weekday_short_label,
  whats_going_on_items,
} from '../public/js/calendar.js';

test('location_color is deterministic for the same location', () => {
  assert.deepEqual(location_color('Hanoi'), location_color('Hanoi'));
  assert.notEqual(location_color('Hanoi').background, location_color('Auckland').background);
});

test('location_color returns neutral treatment for missing location', () => {
  const color = location_color('');
  assert.equal(color.is_neutral, true);
  assert.match(color.background, /rgba/);
});

test('calendar_range_for_months returns inclusive month start and end dates', () => {
  const range = calendar_range_for_months(new Date(2026, 5, 1), new Date(2026, 7, 1));
  assert.deepEqual(range, {
    start: '2026-06-01',
    end: '2026-08-31',
  });
});

test('weekday_short_label maps JavaScript weekdays to mobile labels', () => {
  assert.equal(weekday_short_label(new Date(2026, 5, 7)), 'Su');
  assert.equal(weekday_short_label(new Date(2026, 5, 8)), 'Mo');
  assert.equal(weekday_short_label(new Date(2026, 5, 9)), 'Tu');
  assert.equal(weekday_short_label(new Date(2026, 5, 10)), 'We');
  assert.equal(weekday_short_label(new Date(2026, 5, 11)), 'Th');
  assert.equal(weekday_short_label(new Date(2026, 5, 12)), 'Fr');
  assert.equal(weekday_short_label(new Date(2026, 5, 13)), 'Sa');
});

test('scroll threshold helpers detect top and bottom extension points', () => {
  assert.equal(should_extend_scroll_top({ scroll_top: 40, client_height: 100 }), true);
  assert.equal(should_extend_scroll_top({ scroll_top: 60, client_height: 100 }), false);
  assert.equal(should_extend_scroll_bottom({ scroll_top: 910, client_height: 100, scroll_height: 1000 }), true);
  assert.equal(should_extend_scroll_bottom({ scroll_top: 700, client_height: 100, scroll_height: 1000 }), false);
});

test('display_location_for_day falls back to default Home location', () => {
  assert.equal(DEFAULT_CALENDAR_LOCATION, 'Home');
  assert.equal(display_location_for_day({ location: null }), 'Home');
  assert.equal(display_location_for_day({ effective_location: 'Anchorage', location: null }), 'Anchorage');
  assert.equal(display_location_for_day({ location: 'Auckland' }), 'Auckland');
  assert.equal(location_source_for_day({ explicit_location: 'Auckland', effective_location: 'Auckland' }), 'explicit');
  assert.equal(location_source_for_day({ explicit_location: null, effective_location: 'Auckland' }), 'inherited');
  assert.equal(location_source_for_day({ explicit_location: null, effective_location: 'Home' }), 'default');
  assert.equal(calendar_cell_location({ explicit_location: null, effective_location: 'Home', location_source: 'default' }), null);
  assert.equal(calendar_cell_location({ explicit_location: null, effective_location: 'Healy, AK', location_source: 'inherited' }), 'Healy, AK');
});

test('day_detail_sections combines activities and todos and collapses transport and lodging into travel', () => {
  const sections = day_detail_sections({
    date: '2026-06-10',
    location: null,
    lodging: { name: 'Cabin', type: 'stay' },
    entries: [
      { kind: 'activity', title: 'Training' },
      { kind: 'transport', title: 'Flight' },
      { kind: 'lodging', title: 'Backup hotel' },
    ],
    todos: [{ title: 'Pack' }],
    notes: 'Bring jacket',
  });

  assert.deepEqual(sections.map((section) => section.title), [
    "What's going on?",
    'Travel',
    'Notes',
    'Finance / Budget',
  ]);
  assert.equal(sections.find((section) => section.id === 'whats-going-on').items.length, 2);
  assert.equal(sections.find((section) => section.id === 'travel').collapsed, true);
  assert.equal(sections.find((section) => section.id === 'travel').items.length, 3);
  assert.deepEqual(lodging_items_for_day({
    lodging: { name: 'Cabin', type: 'stay' },
    entries: [{ kind: 'lodging', title: 'Backup hotel' }],
  }).map((item) => item.name || item.title), ['Cabin', 'Backup hotel']);
  assert.equal(sections.find((section) => section.id === 'finance').future, true);
});

test('finance_balance_for_day returns projected balance metadata by date', () => {
  const store = {
    finance_balances_by_date: new Map([
      ['2026-06-10', { date: '2026-06-10', balance_cents: 123456, balance: '$1,234.56' }],
    ]),
  };

  assert.deepEqual(finance_balance_for_day(store, '2026-06-10'), {
    date: '2026-06-10',
    balance_cents: 123456,
    balance: '$1,234.56',
  });
  assert.equal(finance_balance_for_day(store, '2026-06-11'), null);
});

test('whats_going_on_items orders timed activities and todos before untimed items', () => {
  const items = whats_going_on_items({
    entries: [
      { kind: 'activity', title: 'Untimed training' },
      { kind: 'activity', title: 'Morning training', start_time: '09:00' },
    ],
    todos: [
      { title: 'Late todo', due_time: '18:00' },
      { title: 'Untimed todo' },
    ],
  });

  assert.deepEqual(items.map((item) => item.label), [
    '09:00 Morning training',
    'Late todo',
    'Untimed training',
    'Untimed todo',
  ]);
});
