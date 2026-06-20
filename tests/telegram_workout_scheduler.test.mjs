import test from 'node:test';
import assert from 'node:assert/strict';

import {
  is_workouts_command,
  parse_workout_schedule_message,
} from '../functions/_lib/telegram_workout_scheduler.mjs';

test('telegram workout schedule parser matches direct workout commands', () => {
  for (const text of [
    'Workout 3 Saturday at 3pm',
    'Workout 3 on Saturday at 3pm',
    'Workout #3 Saturday at 3pm',
    'Workout #3 on Saturday at 3pm',
    'Do workout 3 Saturday at 3pm',
    'Do workout #3 on Saturday at 3pm',
    'workout 3 saturday at 3pm',
    'WORKOUT #3 SATURDAY AT 3PM',
    'DO WORKOUT #3 SATURDAY AT 3PM',
  ]) {
    const parsed = parse_workout_schedule_message(text);
    assert.equal(parsed.matched, true, text);
    assert.equal(parsed.workout_number, 3, text);
    assert.match(parsed.date_time_text, /Saturday|saturday|SATURDAY/, text);
  }
});

test('telegram workout schedule parser limits bare numbers to pending flows', () => {
  assert.equal(parse_workout_schedule_message('3 Saturday at 3pm').matched, false);
  assert.equal(parse_workout_schedule_message('3').matched, false);

  assert.deepEqual(parse_workout_schedule_message('3 Saturday at 3pm', { allow_bare_number: true }), {
    matched: true,
    workout_number: 3,
    date_time_text: 'Saturday at 3pm',
    direct: false,
  });
  assert.deepEqual(parse_workout_schedule_message('3 on Saturday at 3pm', { allow_bare_number: true }), {
    matched: true,
    workout_number: 3,
    date_time_text: 'on Saturday at 3pm',
    direct: false,
  });
  assert.deepEqual(parse_workout_schedule_message('3', { allow_bare_number: true }), {
    matched: true,
    workout_number: 3,
    date_time_text: '',
    direct: false,
  });
});

test('telegram workout parser does not match finance text and recognizes command', () => {
  assert.equal(parse_workout_schedule_message('spent $14 on 3 Bears (Groceries)').matched, false);
  assert.equal(is_workouts_command('/workouts'), true);
  assert.equal(is_workouts_command('/workouts@lifebuddy_bot'), true);
});
