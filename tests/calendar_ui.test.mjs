import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CALENDAR_LOCATION,
  calendar_range_for_months,
  day_detail_sections,
  display_location_for_day,
  location_color,
  should_extend_scroll_bottom,
  should_extend_scroll_top,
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

test('scroll threshold helpers detect top and bottom extension points', () => {
  assert.equal(should_extend_scroll_top({ scroll_top: 40, client_height: 100 }), true);
  assert.equal(should_extend_scroll_top({ scroll_top: 60, client_height: 100 }), false);
  assert.equal(should_extend_scroll_bottom({ scroll_top: 910, client_height: 100, scroll_height: 1000 }), true);
  assert.equal(should_extend_scroll_bottom({ scroll_top: 700, client_height: 100, scroll_height: 1000 }), false);
});

test('display_location_for_day falls back to default Home location', () => {
  assert.equal(DEFAULT_CALENDAR_LOCATION, 'Home');
  assert.equal(display_location_for_day({ location: null }), 'Home');
  assert.equal(display_location_for_day({ location: 'Auckland' }), 'Auckland');
});

test('day_detail_sections includes active sections and quiet future placeholders', () => {
  const sections = day_detail_sections({
    date: '2026-06-10',
    location: null,
    entries: [
      { kind: 'activity', title: 'Training' },
      { kind: 'transport', title: 'Flight' },
    ],
    todos: [{ title: 'Pack' }],
    notes: 'Bring jacket',
  });

  assert.deepEqual(sections.map((section) => section.title), [
    'Location',
    'Activities',
    'Travel / Transport',
    'Stay / Lodging',
    'Todos',
    'Notes',
    'Finance / Budget',
    'Bookings / Confirmations',
  ]);
  assert.equal(sections.find((section) => section.id === 'location').items[0], 'Home');
  assert.equal(sections.find((section) => section.id === 'finance').future, true);
  assert.equal(sections.find((section) => section.id === 'bookings').future, true);
});
