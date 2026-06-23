import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calendar_background_for_day,
  explicit_or_inherited_location,
  normalize_location_key,
  normalize_user_settings,
} from '../public/js/settings.js';

const settings = normalize_user_settings({
  appearance: 'dark',
  calendar: {
    normal_day_color: '#111827',
    work_shift_color: '#14532D',
    display_location: false,
    location_colors: [
      { location: 'Healy, AK', color: '#7F1D1D' },
    ],
  },
});

test('calendar_background_for_day applies deterministic priority', () => {
  assert.deepEqual(calendar_background_for_day({
    effective_location: 'Healy, AK',
    location_source: 'inherited',
    work_shifts: [{}],
  }, settings), {
    color: '#14532D',
    source: 'work',
  });

  assert.deepEqual(calendar_background_for_day({
    effective_location: 'Healy, AK',
    location_source: 'inherited',
  }, settings), {
    color: '#7F1D1D',
    source: 'location',
    location: 'Healy, AK',
  });

  assert.deepEqual(calendar_background_for_day({
    effective_location: 'Home',
    location_source: 'default',
  }, settings), {
    color: '#111827',
    source: 'normal',
  });
});

test('explicit_or_inherited_location ignores default Home and returns user-set locations', () => {
  assert.equal(explicit_or_inherited_location({ effective_location: 'Home', location_source: 'default' }), null);
  assert.equal(explicit_or_inherited_location({ effective_location: 'Healy, AK', location_source: 'inherited' }), 'Healy, AK');
  assert.equal(explicit_or_inherited_location({ location: 'Hanoi' }), 'Hanoi');
});

test('frontend settings normalization keeps only valid location rules', () => {
  const normalized = normalize_user_settings({
    appearance: 'light',
    calendar: {
      normal_day_color: '#ffffff',
      work_shift_color: '#dcfce7',
      location_colors: [
        { location: '  Healy,   AK ', color: '#7f1d1d' },
        { location: '', color: '#ffffff' },
        { location: 'Hanoi', color: 'red' },
      ],
    },
  });

  assert.equal(normalized.appearance, 'light');
  assert.equal(normalized.calendar.normal_day_color, '#FFFFFF');
  assert.equal(normalized.calendar.display_location, false);
  assert.equal(normalized.calendar.location_colors.length, 1);
  assert.equal(normalized.calendar.location_colors[0].location_key, 'healy, ak');
  assert.equal(normalize_location_key('  Healy,   AK  '), 'healy, ak');
});

test('frontend settings normalization preserves display location only when true', () => {
  assert.equal(normalize_user_settings().calendar.display_location, false);
  assert.equal(normalize_user_settings({ calendar: { display_location: true } }).calendar.display_location, true);
  assert.equal(normalize_user_settings({ calendar: { display_location: 'true' } }).calendar.display_location, false);
});

test('frontend settings normalization preserves valid journal snooze defaults', () => {
  assert.deepEqual(normalize_user_settings().journal.default_snooze, {
    mode: 'for',
    unit: 'days',
    amount: 1,
  });
  assert.deepEqual(normalize_user_settings({
    journal: {
      default_snooze: {
        mode: 'until',
        unit: 'hours',
        amount: 6,
      },
    },
  }).journal.default_snooze, {
    mode: 'until',
    unit: 'hours',
    amount: 6,
  });
  assert.deepEqual(normalize_user_settings({
    journal: {
      default_snooze: {
        mode: 'later',
        unit: 'weeks',
        amount: -1,
      },
    },
  }).journal.default_snooze, {
    mode: 'for',
    unit: 'days',
    amount: 1,
  });
  assert.deepEqual(normalize_user_settings({
    journal: {
      default_snooze: {
        mode: 'for',
        unit: 'days',
        amount: 400,
      },
    },
  }).journal.default_snooze, {
    mode: 'for',
    unit: 'days',
    amount: 1,
  });
});
