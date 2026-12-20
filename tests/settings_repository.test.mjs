import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USER_SETTINGS,
  is_hex_color,
  load_user_settings,
  normalize_location_key,
  normalize_user_settings,
  save_user_settings,
} from '../functions/_lib/settings_repository.mjs';
import { FakeD1 } from './fake_d1.mjs';

test('load_user_settings returns defaults when no rows exist', async () => {
  const db = new FakeD1();
  const settings = await load_user_settings(db, 'default');

  assert.deepEqual(settings, {
    appearance: DEFAULT_USER_SETTINGS.appearance,
    time_format: DEFAULT_USER_SETTINGS.time_format,
    weight_unit: 'lbs',
    calendar: {
      normal_day_color: DEFAULT_USER_SETTINGS.calendar.normal_day_color,
      work_shift_color: DEFAULT_USER_SETTINGS.calendar.work_shift_color,
      display_location: false,
      display_notes: false,
      location_colors: [],
    },
    journal: {
      notes_immutable: false,
      default_snooze: {
        mode: 'for',
        unit: 'days',
        amount: 1,
      },
    },
  });
});

test('save_user_settings validates and persists calendar colors', async () => {
  const db = new FakeD1();
  const settings = await save_user_settings(db, 'default', {
    appearance: 'light',
    weight_unit: 'kg',
    calendar: {
      normal_day_color: '#ffffff',
      work_shift_color: '#14532d',
      display_location: true,
      location_colors: [
        { location: ' Healy, AK ', color: '#7f1d1d' },
        { location: 'healy, ak', color: '#1d4ed8' },
      ],
    },
  }, new Date('2026-06-10T12:00:00Z'));

  assert.equal(settings.appearance, 'light');
  assert.equal(settings.weight_unit, 'kg');
  assert.equal(settings.calendar.normal_day_color, '#FFFFFF');
  assert.equal(settings.calendar.work_shift_color, '#14532D');
  assert.equal(settings.calendar.display_location, true);
  assert.deepEqual(settings.calendar.location_colors, [
    { location: 'healy, ak', location_key: 'healy, ak', color: '#1D4ED8' },
  ]);

  assert.deepEqual(await load_user_settings(db, 'default'), settings);
});

test('normalize_user_settings rejects invalid appearance, colors, and locations', () => {
  assert.throws(() => normalize_user_settings({ appearance: 'sepia' }), /Appearance/);
  assert.throws(() => normalize_user_settings({ weight_unit: 'oz' }), /Weight unit/);
  assert.throws(() => normalize_user_settings({ calendar: { normal_day_color: 'red' } }), /Normal day color/);
  assert.throws(() => normalize_user_settings({ calendar: { display_location: 'yes' } }), /Display location/);
  assert.throws(() => normalize_user_settings({ calendar: { location_colors: [{ location: '', color: '#FFFFFF' }] } }), /Location name/);
  assert.throws(() => normalize_user_settings({ calendar: { location_colors: [{ location: 'Hanoi', color: 'blue' }] } }), /Location color/);
  assert.equal(is_hex_color('#AABBCC'), true);
  assert.equal(is_hex_color('#ABC'), false);
});

test('journal default snooze settings validate and persist', async () => {
  const db = new FakeD1();
  const settings = await save_user_settings(db, 'default', {
    journal: {
      notes_immutable: true,
      default_snooze: {
        mode: 'until',
        unit: 'hours',
        amount: 6,
      },
    },
  }, new Date('2026-06-10T12:00:00Z'));

  assert.deepEqual(settings.journal, {
    notes_immutable: true,
    default_snooze: {
      mode: 'until',
      unit: 'hours',
      amount: 6,
    },
  });
  assert.deepEqual((await load_user_settings(db, 'default')).journal, settings.journal);
  assert.throws(() => normalize_user_settings({ journal: { default_snooze: { mode: 'later' } } }), /Snooze mode/);
  assert.throws(() => normalize_user_settings({ journal: { default_snooze: { unit: 'weeks' } } }), /Snooze unit/);
  assert.throws(() => normalize_user_settings({ journal: { default_snooze: { amount: 0 } } }), /Snooze amount/);
});

test('normalize_location_key trims, lowercases, and collapses whitespace', () => {
  assert.equal(normalize_location_key('  Healy,   AK  '), 'healy, ak');
});
