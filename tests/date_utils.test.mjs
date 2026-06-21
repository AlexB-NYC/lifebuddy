import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convert_zoned_datetime_to_app_timezone,
  normalize_time_zone_alias,
  zoned_local_datetime_to_utc,
} from '../functions/_lib/date_utils.mjs';

test('normalizes supported timezone aliases', () => {
  assert.equal(normalize_time_zone_alias('NY time'), 'America/New_York');
  assert.equal(normalize_time_zone_alias('Alaska'), 'America/Anchorage');
  assert.equal(normalize_time_zone_alias('PDT'), 'America/Los_Angeles');
  assert.equal(normalize_time_zone_alias('GMT'), 'UTC');
  assert.equal(normalize_time_zone_alias('AZ time'), 'America/Phoenix');
  assert.equal(normalize_time_zone_alias('Phoenix'), 'America/Phoenix');
  assert.equal(normalize_time_zone_alias('London time'), 'Europe/London');
  assert.equal(normalize_time_zone_alias('Dubai'), 'Asia/Dubai');
  assert.equal(normalize_time_zone_alias('Tokyo'), 'Asia/Tokyo');
  assert.equal(normalize_time_zone_alias('US time'), null);
});

test('converts summer daylight saving time between New York and Anchorage', () => {
  const converted = convert_zoned_datetime_to_app_timezone({
    date: '2026-06-08',
    time: '15:00',
    source_timezone: 'America/New_York',
    app_timezone: 'America/Anchorage',
  });

  assert.equal(converted.due_date, '2026-06-08');
  assert.equal(converted.due_time, '11:00');
  assert.equal(converted.due_at_utc, '2026-06-08T19:00:00.000Z');
});

test('zoned local datetime conversion does not use server-local timezone', () => {
  const utc = zoned_local_datetime_to_utc({
    date: '2026-06-08',
    time: '07:00',
    timezone: 'America/Anchorage',
  });

  assert.equal(utc.toISOString(), '2026-06-08T15:00:00.000Z');
});
