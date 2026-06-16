import assert from 'node:assert/strict';
import test from 'node:test';

import {
  format_duration_seconds,
  format_single_block_summary,
  format_workout_item_target,
  format_workout_summary_lines,
  parse_duration_input,
} from '../public/js/health.js';

test('fitness duration parsing treats bare numbers as minutes', () => {
  assert.equal(parse_duration_input('5'), 300);
  assert.equal(parse_duration_input('5:00'), 300);
  assert.equal(parse_duration_input('1:30'), 90);
  assert.equal(parse_duration_input('90 seconds'), 90);
  assert.equal(parse_duration_input('45 minutes'), 2700);
  assert.equal(format_duration_seconds(300), '5:00');
  assert.equal(format_duration_seconds(540), '9:00');
  assert.equal(format_duration_seconds(60), '1:00');
  assert.throws(() => parse_duration_input('0'));
  assert.throws(() => parse_duration_input('1:99'));
});

test('fitness preview formatting handles singles, groups, and item-level sets', () => {
  const bench = { exercise_name: 'Bench Press', reps: 8, sets: 3 };
  const bag = { exercise_name: 'Heavy Bag', duration_seconds: 300, sets: 1 };
  const pushup = { exercise_name: 'Push-Up', reps: 25, sets: 2 };
  const run = { exercise_name: 'Run', distance_value: 3, distance_unit: 'mi', sets: 1 };
  const plank = { exercise_name: 'Plank', duration_seconds: 30, reps: 3, sets: 1 };

  assert.equal(format_single_block_summary({ block_type: 'single', items: [bench] }), 'Bench Press - 3 sets x 8 reps');
  assert.equal(format_single_block_summary({ block_type: 'single', items: [run] }), 'Run - 3 miles');
  assert.equal(format_workout_item_target(bag, { show_sets: true }), '5:00 Heavy Bag');
  assert.equal(format_workout_item_target(pushup, { show_sets: true }), '2 sets x 25 Push-Up');
  assert.equal(format_workout_item_target(plank, { show_sets: true }), '0:30 x 3 reps Plank');

  assert.deepEqual(format_workout_summary_lines({
    blocks: [
      { block_type: 'single', items: [bench] },
      {
        block_type: 'group',
        name: 'Heavy Bag Circuit',
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [bag, pushup, run, plank],
      },
      {
        block_type: 'group',
        name: 'Jump Rope Ladder',
        variation_mode: 'rounds',
        repeat_count: 2,
        rounds: [
          { round_number: 1, items: [{ exercise_name: 'Jump Rope', duration_seconds: 540, sets: 1 }] },
          { round_number: 2, items: [{ exercise_name: 'Jump Rope', duration_seconds: 360, sets: 1 }] },
        ],
      },
    ],
  }), [
    'Bench Press - 3 sets x 8 reps',
    '3 rounds of Heavy Bag Circuit',
    '5:00 Heavy Bag',
    '2 sets x 25 Push-Up',
    '3 miles Run',
    '0:30 x 3 reps Plank',
    'Round 1',
    '9:00 Jump Rope',
    'Round 2',
    '6:00 Jump Rope',
  ]);
});
