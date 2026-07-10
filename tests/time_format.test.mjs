import assert from 'node:assert/strict';
import test from 'node:test';
import { format_hhmm_for_user, parse_time_input_to_hhmm } from '../public/js/date_utils.js';
import { normalize_hhmm } from '../functions/_lib/time_format.mjs';
import { FakeD1 } from './fake_d1.mjs';
import { load_user_settings, save_user_settings } from '../functions/_lib/settings_repository.mjs';

test('frontend time helpers format and parse user clock times', () => {
  assert.equal(format_hhmm_for_user('00:00', 'ampm'), '12:00 AM');
  assert.equal(format_hhmm_for_user('12:00', 'ampm'), '12:00 PM');
  assert.equal(format_hhmm_for_user('13:05', 'ampm'), '1:05 PM');
  assert.equal(format_hhmm_for_user('09:00', '24h'), '09:00');
  assert.equal(format_hhmm_for_user(null, 'ampm'), null);
  assert.equal(parse_time_input_to_hhmm('9a'), '09:00');
  assert.equal(parse_time_input_to_hhmm('9:30p'), '21:30');
  assert.equal(parse_time_input_to_hhmm('H:MM'), null);
  assert.equal(parse_time_input_to_hhmm('9:00'), '09:00');
  assert.equal(parse_time_input_to_hhmm('noon'), '12:00');
  assert.equal(parse_time_input_to_hhmm('midnight'), '00:00');
  assert.equal(parse_time_input_to_hhmm('0814'), '08:14');
  assert.equal(parse_time_input_to_hhmm('814'), '08:14');
  assert.equal(parse_time_input_to_hhmm('2154'), '21:54');
  assert.equal(parse_time_input_to_hhmm('1130'), '11:30');
  assert.equal(parse_time_input_to_hhmm('814a'), '08:14');
  assert.equal(parse_time_input_to_hhmm('0814a'), '08:14');
  assert.equal(parse_time_input_to_hhmm('814p'), '20:14');
  assert.equal(parse_time_input_to_hhmm('0814p'), '20:14');
  assert.equal(parse_time_input_to_hhmm('1130pm'), '23:30');
  assert.equal(parse_time_input_to_hhmm('1200a'), '00:00');
  assert.equal(parse_time_input_to_hhmm('1200p'), '12:00');
  for (const invalid of ['2400', '2360', '1261', '9999']) assert.equal(parse_time_input_to_hhmm(invalid), null);
});

test('backend settings default and persist time_format', async () => {
  const db = new FakeD1();
  const defaults = await load_user_settings(db, 'u1');
  assert.equal(defaults.time_format, 'ampm');
  const saved = await save_user_settings(db, 'u1', { time_format: '24h' });
  assert.equal(saved.time_format, '24h');
  const reloaded = await load_user_settings(db, 'u1');
  assert.equal(reloaded.time_format, '24h');
  await assert.rejects(() => save_user_settings(db, 'u1', { time_format: 'bad' }), /Time format/);
});

test('backend HH:MM normalizer zero pads and rejects impossible times', () => {
  assert.equal(normalize_hhmm('9:00'), '09:00');
  assert.equal(normalize_hhmm('23:59'), '23:59');
  assert.throws(() => normalize_hhmm('9pm'), /HH:MM/);
  assert.throws(() => normalize_hhmm('24:00'), /HH:MM/);
});
