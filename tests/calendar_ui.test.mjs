import test from 'node:test';
import assert from 'node:assert/strict';
import { calendar_range_for_months, location_color } from '../public/js/calendar.js';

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
