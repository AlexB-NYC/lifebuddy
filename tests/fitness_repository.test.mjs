import assert from 'node:assert/strict';
import test from 'node:test';

import { list_calendar_range } from '../functions/_lib/calendar_repository.mjs';
import {
  create_fitness_exercise,
  create_fitness_workout,
  assert_workout_reference_allowed,
  delete_fitness_workout,
  delete_scheduled_workout,
  ensure_fitness_exercise_config_schema,
  format_scheduled_workout_for_calendar_day_data,
  format_workout_item_target,
  format_workout_summary_lines,
  get_fitness_workout,
  get_fitness_workout_by_id_including_archived,
  list_active_workout_references,
  list_fitness_exercises,
  list_fitness_workouts,
  list_scheduled_workouts,
  normalize_exercise_name,
  normalize_exercise_config,
  schedule_fitness_workout,
  scheduled_workout_end_time,
  update_scheduled_workout,
  update_fitness_workout,
  update_fitness_exercise,
  would_create_workout_cycle,
} from '../functions/_lib/fitness_repository.mjs';
import { FakeD1 } from './fake_d1.mjs';

function exercise_config(name) {
  if (/run/i.test(name)) return { show_duration: true, show_distance: true, default_distance_unit: 'km' };
  if (/bag|jump rope/i.test(name)) return { show_duration: true };
  if (/plank/i.test(name)) return { show_reps: true, show_duration: true };
  return { show_reps: true, show_sets: true };
}

async function seed_exercise(db, name = 'Bench Press', config = exercise_config(name)) {
  return create_fitness_exercise(db, 'test-user', { name, ...config }, new Date('2026-06-01T00:00:00.000Z'));
}

async function seed_exercises(db, names) {
  const exercises = {};
  for (const name of names) exercises[name] = await seed_exercise(db, name);
  return exercises;
}

async function seed_workout(db) {
  const exercises = await seed_exercises(db, ['Bench Press', 'Bent-Over Row']);
  return create_fitness_workout(db, 'test-user', {
    name: 'Push Pull',
    blocks: [
      {
        block_type: 'single',
        items: [{ exercise_id: exercises['Bench Press'].id, reps: 8, sets: 3 }],
      },
      {
        block_type: 'single',
        items: [{ exercise_id: exercises['Bent-Over Row'].id, reps: 10, sets: 4 }],
      },
    ],
  }, new Date('2026-06-01T00:00:00.000Z'));
}

async function seed_component_workouts(db) {
  const exercises = await seed_exercises(db, ['Push-Up', 'Bodyweight Squat', 'Leg Raise', 'Plank', 'Road Run', 'Heavy Bag']);
  const calisthenics = await create_fitness_workout(db, 'test-user', {
    name: 'Calisthenics',
    blocks: [{
      block_type: 'group',
      name: 'Calisthenics Circuit',
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [
        { exercise_id: exercises['Push-Up'].id, reps: 25 },
        { exercise_id: exercises['Bodyweight Squat'].id, reps: 40 },
        { exercise_id: exercises['Leg Raise'].id, reps: 15 },
      ],
    }],
  }, new Date('2026-06-01T00:00:00.000Z'));
  const isometrics = await create_fitness_workout(db, 'test-user', {
    name: 'Isometrics',
    blocks: [{
      block_type: 'single',
      items: [{ exercise_id: exercises.Plank.id, reps: 3, duration_seconds: 30 }],
    }],
  }, new Date('2026-06-01T00:00:00.000Z'));
  return { exercises, calisthenics, isometrics };
}

test('exercise names normalize duplicate punctuation, case, and whitespace', async () => {
  assert.equal(normalize_exercise_name('  Pull-Up  '), 'pull up');
  assert.equal(normalize_exercise_name('PULL   up'), 'pull up');
  assert.equal(normalize_exercise_name('Sit-Up'), 'sit up');

  const db = new FakeD1();
  const first = await create_fitness_exercise(db, 'test-user', { name: 'Pull-Up', show_reps: true });
  const duplicate = await create_fitness_exercise(db, 'test-user', { name: 'pull up' });

  assert.equal(duplicate.id, first.id);
  assert.equal(db.fitness_exercises.size, 1);
});

test('exercise config validation accepts target types and rejects invalid defaults', () => {
  assert.deepEqual(normalize_exercise_config({ show_reps: true, default_reps: 8 }), {
    show_reps: 1,
    show_duration: 0,
    show_distance: 0,
    show_sets: 0,
    show_delta: 0,
    default_reps: 8,
    default_duration_seconds: null,
    default_distance_value: null,
    default_distance_unit: 'km',
    default_sets: 1,
    default_reps_delta: null,
    default_duration_delta_seconds: null,
    default_distance_delta_value: null,
  });
  assert.equal(normalize_exercise_config({ show_duration: true }).show_duration, 1);
  assert.equal(normalize_exercise_config({ show_distance: true }).default_distance_unit, 'km');
  assert.equal(normalize_exercise_config({ show_reps: true, show_duration: true, show_distance: true, show_sets: true, default_sets: 3 }).default_sets, 3);
  assert.deepEqual(normalize_exercise_config({ show_duration: true, show_delta: true, default_duration_delta_seconds: -180 }), {
    show_reps: 0,
    show_duration: 1,
    show_distance: 0,
    show_sets: 0,
    show_delta: 1,
    default_reps: null,
    default_duration_seconds: null,
    default_distance_value: null,
    default_distance_unit: 'km',
    default_sets: 1,
    default_reps_delta: null,
    default_duration_delta_seconds: -180,
    default_distance_delta_value: null,
  });
  assert.throws(() => normalize_exercise_config({}), /enable reps, duration, or distance/i);
  assert.throws(() => normalize_exercise_config({ show_sets: true }), /enable reps, duration, or distance/i);
  assert.throws(() => normalize_exercise_config({ show_distance: true, default_distance_unit: 'yd' }), /default_distance_unit/);
  assert.throws(() => normalize_exercise_config({ show_duration: true, default_reps: 8 }), /default_reps requires show_reps/);
  assert.throws(() => normalize_exercise_config({ show_reps: true, default_duration_seconds: 30 }), /default_duration_seconds requires show_duration/);
  assert.throws(() => normalize_exercise_config({ show_reps: true, default_distance_value: 3 }), /default_distance_value requires show_distance/);
  assert.throws(() => normalize_exercise_config({ show_duration: true, default_duration_delta_seconds: -180 }), /default_duration_delta_seconds requires show_delta/);
  assert.throws(() => normalize_exercise_config({ show_reps: true, show_delta: true, default_duration_delta_seconds: -180 }), /default_duration_delta_seconds requires show_duration/);
  assert.throws(() => normalize_exercise_config({ show_reps: true, default_reps: 0 }), /default_reps must be a positive integer/);
  assert.throws(() => normalize_exercise_config({ show_duration: true, default_duration_seconds: 0 }), /default_duration_seconds must be a positive integer/);
  assert.throws(() => normalize_exercise_config({ show_distance: true, default_distance_value: -1 }), /default_distance_value must be a positive number/);
  assert.throws(() => normalize_exercise_config({ show_reps: true, show_sets: true, default_sets: 0 }), /sets must be a positive integer/);
  assert.throws(() => normalize_exercise_config({ show_reps: true, show_delta: true, default_reps_delta: 1.5 }), /default_reps_delta must be an integer/);
});

test('exercise repository creates, updates, and hides placeholder defaults', async () => {
  const db = new FakeD1();
  db.fitness_exercises.set(99, {
    id: 99,
    user_id: 'test-user',
    name: 'Seed Push-Up',
    normalized_name: 'seed push up',
    is_default: 1,
    show_reps: 0,
    show_duration: 0,
    show_distance: 0,
    show_sets: 0,
    default_reps: null,
    default_duration_seconds: null,
    default_distance_value: null,
    default_distance_unit: 'km',
    default_sets: 1,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  const road_run = await create_fitness_exercise(db, 'test-user', {
    name: 'Road Run',
    show_duration: true,
    show_distance: true,
    default_distance_unit: 'km',
  });
  assert.equal(road_run.show_distance, true);
  assert.equal(road_run.default_distance_unit, 'km');

  const updated = await update_fitness_exercise(db, 'test-user', road_run.id, {
    name: 'Road Run',
    show_distance: true,
    default_distance_value: 8,
    default_distance_unit: 'km',
  });
  assert.equal(updated.show_duration, false);
  assert.equal(updated.default_distance_value, 8);

  assert.deepEqual((await list_fitness_exercises(db, 'test-user')).map((exercise) => exercise.name), ['Road Run']);

  const converted = await create_fitness_exercise(db, 'test-user', {
    name: 'Seed Push-Up',
    show_reps: true,
  });
  assert.equal(converted.id, 99);
  assert.equal(converted.is_default, 0);
  assert.deepEqual((await list_fitness_exercises(db, 'test-user')).map((exercise) => exercise.name), ['Road Run', 'Seed Push-Up']);
});

test('exercise config schema repair adds missing columns and normalizes defaults', async () => {
  const db = new FakeD1();
  for (const column of [
    'show_reps',
    'show_duration',
    'show_distance',
    'show_sets',
    'show_delta',
    'default_reps',
    'default_duration_seconds',
    'default_distance_value',
    'default_distance_unit',
    'default_sets',
    'default_reps_delta',
    'default_duration_delta_seconds',
    'default_distance_delta_value',
  ]) {
    db.fitness_exercise_columns.delete(column);
  }
  db.fitness_exercises.set(7, {
    id: 7,
    user_id: 'test-user',
    name: 'Manual Exercise',
    normalized_name: 'manual exercise',
    is_default: 0,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  await ensure_fitness_exercise_config_schema(db);
  const exercises = await list_fitness_exercises(db, 'test-user');

  assert.equal(db.fitness_exercise_columns.has('show_reps'), true);
  assert.equal(db.fitness_exercise_columns.has('default_distance_unit'), true);
  assert.deepEqual(exercises.map((exercise) => exercise.name), ['Manual Exercise']);
  assert.deepEqual(exercises.map((exercise) => [
    exercise.show_reps,
    exercise.show_duration,
    exercise.show_distance,
    exercise.show_sets,
    exercise.show_delta,
    exercise.default_reps,
    exercise.default_duration_seconds,
    exercise.default_distance_value,
    exercise.default_distance_unit,
    exercise.default_sets,
    exercise.default_reps_delta,
    exercise.default_duration_delta_seconds,
    exercise.default_distance_delta_value,
  ]), [[false, false, false, false, false, null, null, null, 'km', 1, null, null, null]]);
});

test('valid single exercise blocks preserve sets and summary formatting', async () => {
  const db = new FakeD1();
  const exercises = await seed_exercises(db, ['Bench Press']);
  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Strength',
    blocks: [
      {
        block_type: 'single',
        items: [{ exercise_id: exercises['Bench Press'].id, reps: 8, sets: 3 }],
      },
    ],
  });

  assert.equal(workout.blocks.length, 1);
  assert.equal(workout.blocks[0].block_type, 'single');
  assert.deepEqual(workout.blocks[0].items.map((item) => [item.exercise_name, item.sets, item.reps, item.duration_seconds, item.distance_value]), [
    ['Bench Press', 3, 8, null, null],
  ]);
  assert.deepEqual(workout.summary_lines, ['Exercises', 'Bench Press — 3 sets × 8 reps']);
});

test('valid repeated group blocks preserve item order and hide default item sets', async () => {
  const db = new FakeD1();
  const exercises = await seed_exercises(db, ['Heavy Bag', 'Bodyweight Squat', 'Push-Up']);
  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Conditioning',
    blocks: [
      {
        block_type: 'group',
        name: 'Heavy Bag Circuit',
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [
          { exercise_id: exercises['Heavy Bag'].id, duration_seconds: 300 },
          { exercise_id: exercises['Bodyweight Squat'].id, reps: 40 },
          { exercise_id: exercises['Push-Up'].id, reps: 25, sets: 2 },
        ],
      },
    ],
  });

  assert.equal(workout.blocks[0].variation_mode, 'repeat');
  assert.deepEqual(workout.blocks[0].items.map((item) => [item.round_number, item.position, item.exercise_name, item.sets]), [
    [1, 1, 'Heavy Bag', 1],
    [1, 2, 'Bodyweight Squat', 1],
    [1, 3, 'Push-Up', 2],
  ]);
  assert.deepEqual(format_workout_summary_lines(workout), [
    '3 rounds of Heavy Bag Circuit',
    '5:00 Heavy Bag',
    '40 Bodyweight Squat',
    '2 sets × 25 Push-Up',
  ]);
  assert.equal(format_workout_item_target(workout.blocks[0].items[1], { show_sets: true }), '40 Bodyweight Squat');
  assert.equal(format_workout_item_target(workout.blocks[0].items[2], { show_sets: true }), '2 sets × 25 Push-Up');
});

test('simple repeated groups render as compact exercise lists with list-level sets', async () => {
  const db = new FakeD1();
  const exercises = await seed_exercises(db, ['Bodyweight Squat', 'Fist Push-Up']);
  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Calisthenics',
    blocks: [{
      block_type: 'group',
      name: null,
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [
        { exercise_id: exercises['Bodyweight Squat'].id, reps: 40 },
        { exercise_id: exercises['Fist Push-Up'].id, reps: 25 },
      ],
    }],
  });

  assert.equal(workout.blocks[0].block_type, 'group');
  assert.equal(workout.blocks[0].repeat_count, 3);
  assert.deepEqual(format_workout_summary_lines(workout), [
    'Exercises · 3 sets',
    'Bodyweight Squat — 40 reps',
    'Fist Push-Up — 25 reps',
  ]);
});

test('workout item deltas validate and format repeated exercise targets', async () => {
  const db = new FakeD1();
  const jump_rope = await seed_exercise(db, 'Jump Rope', {
    show_duration: true,
    show_delta: true,
    default_duration_seconds: 540,
    default_duration_delta_seconds: -180,
  });
  const pushups = await seed_exercise(db, 'Pushups', {
    show_reps: true,
    show_delta: true,
  });
  const run = await seed_exercise(db, 'Run', {
    show_distance: true,
    show_delta: true,
    default_distance_unit: 'km',
  });

  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Delta Set',
    blocks: [{
      block_type: 'group',
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [
        { exercise_id: jump_rope.id, duration_seconds: 540, duration_delta_seconds: -180 },
        { exercise_id: pushups.id, reps: 30, reps_delta: -5 },
        { exercise_id: run.id, distance_value: 3, distance_unit: 'km', distance_delta_value: 0.5 },
      ],
    }],
  });

  assert.deepEqual(workout.summary_lines, [
    'Exercises · 3 sets',
    'Jump Rope — 9:00 → 6:00 → 3:00',
    'Pushups — 30 reps → 25 reps → 20 reps',
    'Run — 3 km → 3.5 km → 4 km',
  ]);
  assert.deepEqual(workout.blocks[0].items.map((item) => [
    item.reps_delta,
    item.duration_delta_seconds,
    item.distance_delta_value,
  ]), [
    [null, -180, null],
    [-5, null, null],
    [null, null, 0.5],
  ]);

  const compact = await create_fitness_workout(db, 'test-user', {
    name: 'Long Delta Set',
    blocks: [{
      block_type: 'group',
      variation_mode: 'repeat',
      repeat_count: 8,
      items: [{ exercise_id: jump_rope.id, duration_seconds: 540, duration_delta_seconds: -30 }],
    }],
  });
  assert.deepEqual(compact.summary_lines, [
    'Exercises · 8 sets',
    'Jump Rope — 9:00, Δ -0:30/set',
  ]);

  await assert.rejects(() => create_fitness_workout(db, 'test-user', {
    name: 'Bad Duration Delta',
    blocks: [{
      block_type: 'group',
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [{ exercise_id: jump_rope.id, duration_seconds: 540, duration_delta_seconds: -300 }],
    }],
  }), /duration delta makes an effective target non-positive/i);

  await assert.rejects(() => create_fitness_workout(db, 'test-user', {
    name: 'Bad Reps Delta',
    blocks: [{
      block_type: 'group',
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [{ exercise_id: pushups.id, reps: 30, reps_delta: -15 }],
    }],
  }), /reps delta makes an effective target non-positive/i);

  await assert.rejects(() => create_fitness_workout(db, 'test-user', {
    name: 'Bad Distance Delta',
    blocks: [{
      block_type: 'group',
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [{ exercise_id: run.id, distance_value: 3, distance_unit: 'km', distance_delta_value: -1.5 }],
    }],
  }), /distance delta makes an effective target non-positive/i);

  await assert.rejects(() => create_fitness_workout(db, 'test-user', {
    name: 'Delta Without Target',
    blocks: [{
      block_type: 'single',
      items: [{ exercise_id: jump_rope.id, duration_delta_seconds: -30 }],
    }],
  }), /Every item must include reps, duration_seconds, or distance_value/);
});

test('updates existing workout in place with exercise-list set counts', async () => {
  const db = new FakeD1();
  const exercises = await seed_exercises(db, ['Bodyweight Squat', 'Fist Push-Up']);
  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Draft Calisthenics',
    blocks: [{ block_type: 'single', items: [{ exercise_id: exercises['Bodyweight Squat'].id, reps: 30 }] }],
  }, new Date('2026-06-01T00:00:00.000Z'));

  const updated = await update_fitness_workout(db, 'test-user', workout.id, {
    name: 'Calisthenics',
    notes: 'Do the full list three times',
    blocks: [{
      block_type: 'group',
      name: null,
      variation_mode: 'repeat',
      repeat_count: 3,
      items: [
        { exercise_id: exercises['Bodyweight Squat'].id, reps: 40 },
        { exercise_id: exercises['Fist Push-Up'].id, reps: 25 },
      ],
    }],
  }, new Date('2026-06-02T00:00:00.000Z'));

  assert.equal(updated.id, workout.id);
  assert.equal(updated.created_at, '2026-06-01T00:00:00.000Z');
  assert.equal(updated.updated_at, '2026-06-02T00:00:00.000Z');
  assert.equal(updated.name, 'Calisthenics');
  assert.equal(updated.notes, 'Do the full list three times');
  assert.deepEqual(format_workout_summary_lines(updated), [
    'Exercises · 3 sets',
    'Bodyweight Squat — 40 reps',
    'Fist Push-Up — 25 reps',
  ]);
  assert.equal(db.fitness_workouts.size, 1);
});

test('updates named repeat and varied-round group workouts', async () => {
  const db = new FakeD1();
  const exercises = await seed_exercises(db, ['Heavy Bag', 'Jump Rope', 'Push-Up']);
  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Conditioning',
    blocks: [{ block_type: 'single', items: [{ exercise_id: exercises['Push-Up'].id, reps: 10 }] }],
  });

  const updated = await update_fitness_workout(db, 'test-user', workout.id, {
    name: 'Conditioning',
    blocks: [
      {
        block_type: 'group',
        name: 'Heavy Bag Circuit',
        variation_mode: 'repeat',
        repeat_count: 2,
        items: [{ exercise_id: exercises['Heavy Bag'].id, duration_seconds: 300 }],
      },
      {
        block_type: 'group',
        name: 'Jump Rope Ladder',
        variation_mode: 'rounds',
        repeat_count: 2,
        rounds: [
          { round_number: 1, items: [{ exercise_id: exercises['Jump Rope'].id, duration_seconds: 540 }] },
          { round_number: 2, items: [{ exercise_id: exercises['Jump Rope'].id, duration_seconds: 360 }] },
        ],
      },
    ],
  });

  assert.equal(updated.id, workout.id);
  assert.deepEqual(updated.blocks.map((block) => [block.block_type, block.name, block.repeat_count, block.variation_mode]), [
    ['group', 'Heavy Bag Circuit', 2, 'repeat'],
    ['group', 'Jump Rope Ladder', 2, 'rounds'],
  ]);
  assert.deepEqual(format_workout_summary_lines(updated), [
    '2 rounds of Heavy Bag Circuit',
    '5:00 Heavy Bag',
    'Round 1',
    '9:00 Jump Rope',
    'Round 2',
    '6:00 Jump Rope',
  ]);
});

test('valid varied-round group blocks require and preserve each round', async () => {
  const db = new FakeD1();
  const exercises = await seed_exercises(db, ['Jump Rope', 'Push-Up']);
  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Jump Rope Ladder',
    blocks: [
      {
        block_type: 'group',
        name: 'Jump Rope Ladder',
        variation_mode: 'rounds',
        repeat_count: 3,
        rounds: [
          {
            round_number: 1,
            items: [
              { exercise_id: exercises['Jump Rope'].id, duration_seconds: 540 },
              { exercise_id: exercises['Push-Up'].id, reps: 25 },
            ],
          },
          {
            round_number: 2,
            items: [
              { exercise_id: exercises['Jump Rope'].id, duration_seconds: 360 },
              { exercise_id: exercises['Push-Up'].id, reps: 25 },
            ],
          },
          {
            round_number: 3,
            items: [
              { exercise_id: exercises['Jump Rope'].id, duration_seconds: 180 },
              { exercise_id: exercises['Push-Up'].id, reps: 25 },
            ],
          },
        ],
      },
    ],
  });

  assert.deepEqual(workout.blocks[0].rounds.map((round) => [round.round_number, round.items.length]), [
    [1, 2],
    [2, 2],
    [3, 2],
  ]);
  assert.deepEqual(format_workout_summary_lines(workout), [
    'Round 1',
    '9:00 Jump Rope',
    '25 Push-Up',
    'Round 2',
    '6:00 Jump Rope',
    '25 Push-Up',
    'Round 3',
    '3:00 Jump Rope',
    '25 Push-Up',
  ]);
});

test('items support distance and useful target combinations', async () => {
  const db = new FakeD1();
  const exercises = await seed_exercises(db, ['Run', 'Plank']);
  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Mixed Conditioning',
    blocks: [
      {
        block_type: 'single',
        items: [{ exercise_id: exercises.Run.id, distance_value: 3, distance_unit: 'mi', duration_seconds: 2700, sets: 1 }],
      },
      {
        block_type: 'group',
        name: 'Core',
        variation_mode: 'repeat',
        repeat_count: 2,
        items: [
          { exercise_id: exercises.Plank.id, duration_seconds: 30, reps: 3 },
          { exercise_id: exercises.Run.id, distance_value: 400, distance_unit: 'm' },
        ],
      },
    ],
  });

  assert.deepEqual(format_workout_summary_lines(workout), [
    'Exercises',
    'Run — 45:00 / 3 mi',
    '2 rounds of Core',
    '3 reps × 0:30 Plank',
    '400 m Run',
  ]);
  assert.deepEqual(workout.blocks[0].items.map((item) => [item.distance_value, item.distance_unit, item.reps, item.duration_seconds]), [
    [3, 'mi', null, 2700],
  ]);
  assert.deepEqual(workout.blocks[1].items.map((item) => [item.exercise_name, item.duration_seconds, item.reps, item.distance_value, item.distance_unit]), [
    ['Plank', 30, 3, null, null],
    ['Run', null, null, 400, 'm'],
  ]);
});

test('workout_ref blocks can compose saved workouts and resolve nested summaries', async () => {
  const db = new FakeD1();
  const { calisthenics, isometrics } = await seed_component_workouts(db);

  const bodyweight = await create_fitness_workout(db, 'test-user', {
    name: 'Bodyweight Maintenance',
    blocks: [
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      { block_type: 'workout_ref', referenced_workout_id: isometrics.id },
    ],
  }, new Date('2026-06-01T00:00:00.000Z'));

  assert.deepEqual(bodyweight.blocks.map((block) => [block.block_type, block.referenced_workout_name]), [
    ['workout_ref', 'Calisthenics'],
    ['workout_ref', 'Isometrics'],
  ]);
  assert.equal(bodyweight.blocks[0].included_workout.name, 'Calisthenics');
  assert.deepEqual(format_workout_summary_lines(bodyweight), [
    'Calisthenics',
    '  3 rounds of Calisthenics Circuit',
    '  25 Push-Up',
    '  40 Bodyweight Squat',
    '  15 Leg Raise',
    'Isometrics',
    '  Exercises',
    '  Plank — 3 reps × 0:30',
  ]);

  const listed = await list_fitness_workouts(db, 'test-user');
  const listed_bodyweight = listed.find((workout) => workout.id === bodyweight.id);
  assert.equal(listed_bodyweight.blocks[0].referenced_workout_name, 'Calisthenics');
  assert.equal(listed_bodyweight.blocks[0].included_workout.name, 'Calisthenics');
});

test('mixed workout_ref, single, and group blocks save without copying child workouts', async () => {
  const db = new FakeD1();
  const { exercises, calisthenics, isometrics } = await seed_component_workouts(db);

  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Otto Lake Conditioning (full)',
    blocks: [
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      {
        block_type: 'single',
        items: [{ exercise_id: exercises['Road Run'].id, distance_value: 5, distance_unit: 'km' }],
      },
      {
        block_type: 'group',
        name: 'Tire Dummy Rounds',
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [{ exercise_id: exercises['Heavy Bag'].id, duration_seconds: 180 }],
      },
      { block_type: 'workout_ref', referenced_workout_id: isometrics.id },
    ],
  }, new Date('2026-06-01T00:00:00.000Z'));

  assert.deepEqual(workout.blocks.map((block) => block.block_type), ['workout_ref', 'single', 'group', 'workout_ref']);
  assert.equal(workout.blocks[0].items.length, 0);
  assert.equal(workout.blocks[0].included_workout.id, calisthenics.id);
  assert.deepEqual(format_workout_summary_lines(workout), [
    'Calisthenics',
    '  3 rounds of Calisthenics Circuit',
    '  25 Push-Up',
    '  40 Bodyweight Squat',
    '  15 Leg Raise',
    'Exercises',
    'Road Run — 5 km',
    '3 rounds of Tire Dummy Rounds',
    '3:00 Heavy Bag',
    'Isometrics',
    '  Exercises',
    '  Plank — 3 reps × 0:30',
  ]);
});

test('updates workouts with included workout blocks and keeps references live', async () => {
  const db = new FakeD1();
  const { exercises, calisthenics, isometrics } = await seed_component_workouts(db);
  const parent = await create_fitness_workout(db, 'test-user', {
    name: 'Bodyweight Maintenance',
    blocks: [{ block_type: 'workout_ref', referenced_workout_id: calisthenics.id }],
  });

  const updated_parent = await update_fitness_workout(db, 'test-user', parent.id, {
    name: 'Bodyweight Maintenance',
    notes: 'Components only',
    blocks: [
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      { block_type: 'workout_ref', referenced_workout_id: isometrics.id },
    ],
  });
  assert.equal(updated_parent.id, parent.id);
  assert.deepEqual(updated_parent.blocks.map((block) => [block.block_type, block.referenced_workout_name]), [
    ['workout_ref', 'Calisthenics'],
    ['workout_ref', 'Isometrics'],
  ]);

  await update_fitness_workout(db, 'test-user', calisthenics.id, {
    name: 'Calisthenics',
    blocks: [{
      block_type: 'group',
      name: 'Calisthenics Circuit',
      variation_mode: 'repeat',
      repeat_count: 4,
      items: [
        { exercise_id: exercises['Push-Up'].id, reps: 30 },
        { exercise_id: exercises['Bodyweight Squat'].id, reps: 45 },
      ],
    }],
  });
  const refreshed_parent = await get_fitness_workout(db, 'test-user', parent.id);
  assert.deepEqual(format_workout_summary_lines(refreshed_parent).slice(0, 4), [
    'Calisthenics',
    '  4 rounds of Calisthenics Circuit',
    '  30 Push-Up',
    '  45 Bodyweight Squat',
  ]);
});

test('scheduled workout resolution uses updated template values', async () => {
  const db = new FakeD1();
  const exercises = await seed_exercises(db, ['Bench Press']);
  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Strength',
    blocks: [{ block_type: 'single', items: [{ exercise_id: exercises['Bench Press'].id, reps: 8, sets: 3 }] }],
  });
  await schedule_fitness_workout(db, 'test-user', {
    workout_id: workout.id,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 60,
  });

  await update_fitness_workout(db, 'test-user', workout.id, {
    name: 'Strength Updated',
    blocks: [{ block_type: 'single', items: [{ exercise_id: exercises['Bench Press'].id, reps: 10, sets: 4 }] }],
  });
  const [scheduled] = await list_scheduled_workouts(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-20',
  });
  assert.equal(scheduled.workout_name, 'Strength Updated');
  assert.equal(scheduled.workout.name, 'Strength Updated');
  assert.equal(scheduled.workout.blocks.length, 1);
  assert.equal(scheduled.workout.blocks[0].items[0].reps, 10);
  assert.deepEqual(scheduled.summary_lines, [
    'Exercises',
    'Bench Press — 4 sets × 10 reps',
  ]);
});

test('workout update rejects nonexistent archived self and indirect cycle payloads', async () => {
  const db = new FakeD1();
  const { calisthenics } = await seed_component_workouts(db);
  const wrapper = await create_fitness_workout(db, 'test-user', {
    name: 'Wrapper',
    blocks: [{ block_type: 'workout_ref', referenced_workout_id: calisthenics.id }],
  });

  await assert.rejects(
    () => update_fitness_workout(db, 'test-user', 999, { name: 'Missing', blocks: [] }),
    /Workout not found/,
  );
  await assert.rejects(
    () => update_fitness_workout(db, 'test-user', calisthenics.id, {
      name: 'Self',
      blocks: [{ block_type: 'workout_ref', referenced_workout_id: calisthenics.id }],
    }),
    /cannot include itself/,
  );
  await assert.rejects(
    () => update_fitness_workout(db, 'test-user', calisthenics.id, {
      name: 'Cycle',
      blocks: [{ block_type: 'workout_ref', referenced_workout_id: wrapper.id }],
    }),
    /would create a cycle/,
  );

  await delete_fitness_workout(db, 'test-user', wrapper.id, { now: new Date('2026-06-02T00:00:00.000Z') });
  await assert.rejects(
    () => update_fitness_workout(db, 'test-user', wrapper.id, {
      name: 'Archived',
      blocks: [{ block_type: 'workout_ref', referenced_workout_id: calisthenics.id }],
    }),
    /deleted workout/,
  );
});

test('deleting an unreferenced workout soft archives it while scheduled instances still render', async () => {
  const db = new FakeD1();
  const workout = await seed_workout(db);
  await schedule_fitness_workout(db, 'test-user', {
    workout_id: workout.id,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 60,
  });

  const result = await delete_fitness_workout(db, 'test-user', workout.id, {
    now: new Date('2026-06-02T00:00:00.000Z'),
  });
  assert.deepEqual(result.updated_workouts, []);
  assert.equal(result.archived_at, '2026-06-02T00:00:00.000Z');

  const archived = await get_fitness_workout_by_id_including_archived(db, 'test-user', workout.id);
  assert.equal(archived.archived_at, '2026-06-02T00:00:00.000Z');
  assert.deepEqual((await list_fitness_workouts(db, 'test-user')).map((item) => item.name), []);

  const scheduled = await list_scheduled_workouts(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-20',
  });
  assert.equal(scheduled[0].workout.archived_at, '2026-06-02T00:00:00.000Z');
  assert.equal(scheduled[0].workout.blocks.length, 2);
  assert.deepEqual(scheduled.map((item) => [item.workout_name, item.summary_lines[0]]), [
    ['Push Pull', 'Exercises'],
  ]);
  await assert.rejects(
    () => schedule_fitness_workout(db, 'test-user', {
      workout_id: workout.id,
      scheduled_date: '2026-06-21',
      start_time: '07:00',
      duration_minutes: 60,
    }),
    /existing workout/,
  );
});

test('initial delete of a referenced workout returns reference blockers', async () => {
  const db = new FakeD1();
  const { calisthenics, isometrics } = await seed_component_workouts(db);
  await create_fitness_workout(db, 'test-user', {
    name: 'Bodyweight Maintenance',
    blocks: [
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      { block_type: 'workout_ref', referenced_workout_id: isometrics.id },
    ],
  });

  const references = await list_active_workout_references(db, 'test-user', calisthenics.id);
  assert.deepEqual(references, [{ id: 3, name: 'Bodyweight Maintenance', reference_count: 2 }]);
  await assert.rejects(
    () => delete_fitness_workout(db, 'test-user', calisthenics.id),
    (error) => {
      assert.equal(error.code, 'WORKOUT_REFERENCED');
      assert.equal(error.status, 409);
      assert.deepEqual(error.referenced_by.map((parent) => [parent.name, parent.reference_count]), [
        ['Bodyweight Maintenance', 2],
      ]);
      return true;
    },
  );
});

test('delete_references removes include blocks, renumbers parents, and can leave an empty workout', async () => {
  const db = new FakeD1();
  const { exercises, calisthenics } = await seed_component_workouts(db);
  const mixed_parent = await create_fitness_workout(db, 'test-user', {
    name: 'Otto Lake Conditioning (full)',
    blocks: [
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      { block_type: 'single', items: [{ exercise_id: exercises['Road Run'].id, distance_value: 5, distance_unit: 'km' }] },
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
    ],
  });
  const empty_parent = await create_fitness_workout(db, 'test-user', {
    name: 'Calisthenics Only',
    blocks: [
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
    ],
  });

  const result = await delete_fitness_workout(db, 'test-user', calisthenics.id, {
    reference_action: 'delete_references',
    now: new Date('2026-06-02T00:00:00.000Z'),
  });
  assert.deepEqual(result.updated_workouts.map((workout) => [workout.name, workout.removed_references, workout.inserted_blocks]), [
    ['Otto Lake Conditioning (full)', 2, 0],
    ['Calisthenics Only', 2, 0],
  ]);

  const updated_mixed = await get_fitness_workout(db, 'test-user', mixed_parent.id);
  assert.deepEqual(updated_mixed.blocks.map((block) => [block.block_type, block.position]), [['single', 1]]);
  assert.deepEqual(format_workout_summary_lines(updated_mixed), ['Exercises', 'Road Run — 5 km']);

  const updated_empty = await get_fitness_workout(db, 'test-user', empty_parent.id);
  assert.deepEqual(updated_empty.blocks, []);
  assert.deepEqual(format_workout_summary_lines(updated_empty), []);
  assert.equal((await get_fitness_workout_by_id_including_archived(db, 'test-user', calisthenics.id)).archived_at, '2026-06-02T00:00:00.000Z');
});

test('keep_standalone replaces references with cloned standalone blocks and preserves item values', async () => {
  const db = new FakeD1();
  const { exercises, calisthenics } = await seed_component_workouts(db);
  const parent = await create_fitness_workout(db, 'test-user', {
    name: 'Otto Lake Conditioning (full)',
    blocks: [
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      { block_type: 'single', items: [{ exercise_id: exercises['Road Run'].id, distance_value: 8, distance_unit: 'km' }] },
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
    ],
  });

  const result = await delete_fitness_workout(db, 'test-user', calisthenics.id, {
    reference_action: 'keep_standalone',
    now: new Date('2026-06-02T00:00:00.000Z'),
  });
  assert.deepEqual(result.updated_workouts.map((workout) => [workout.name, workout.removed_references, workout.inserted_blocks]), [
    ['Otto Lake Conditioning (full)', 2, 2],
  ]);

  const updated = await get_fitness_workout(db, 'test-user', parent.id);
  assert.deepEqual(updated.blocks.map((block) => [block.block_type, block.name, block.repeat_count, block.variation_mode, block.referenced_workout_id]), [
    ['group', 'Calisthenics Circuit', 3, 'repeat', null],
    ['single', null, 1, 'repeat', null],
    ['group', 'Calisthenics Circuit', 3, 'repeat', null],
  ]);
  assert.deepEqual(updated.blocks[0].items.map((item) => [item.exercise_name, item.reps, item.sets]), [
    ['Push-Up', 25, 1],
    ['Bodyweight Squat', 40, 1],
    ['Leg Raise', 15, 1],
  ]);
  assert.deepEqual(format_workout_summary_lines(updated), [
    '3 rounds of Calisthenics Circuit',
    '25 Push-Up',
    '40 Bodyweight Squat',
    '15 Leg Raise',
    'Exercises',
    'Road Run — 8 km',
    '3 rounds of Calisthenics Circuit',
    '25 Push-Up',
    '40 Bodyweight Squat',
    '15 Leg Raise',
  ]);
});

test('keep_standalone expands nested references and rejects corrupted cycles without archiving', async () => {
  const db = new FakeD1();
  const { calisthenics } = await seed_component_workouts(db);
  const wrapper = await create_fitness_workout(db, 'test-user', {
    name: 'Calisthenics Wrapper',
    blocks: [{ block_type: 'workout_ref', referenced_workout_id: calisthenics.id }],
  });
  const parent = await create_fitness_workout(db, 'test-user', {
    name: 'Parent',
    blocks: [{ block_type: 'workout_ref', referenced_workout_id: wrapper.id }],
  });

  await delete_fitness_workout(db, 'test-user', wrapper.id, {
    reference_action: 'keep_standalone',
    now: new Date('2026-06-02T00:00:00.000Z'),
  });
  const updated_parent = await get_fitness_workout(db, 'test-user', parent.id);
  assert.deepEqual(updated_parent.blocks.map((block) => [block.block_type, block.name]), [
    ['group', 'Calisthenics Circuit'],
  ]);

  const bad_db = new FakeD1();
  const { calisthenics: bad_calisthenics } = await seed_component_workouts(bad_db);
  const bad_wrapper = await create_fitness_workout(bad_db, 'test-user', {
    name: 'Bad Wrapper',
    blocks: [{ block_type: 'workout_ref', referenced_workout_id: bad_calisthenics.id }],
  });
  await create_fitness_workout(bad_db, 'test-user', {
    name: 'Bad Parent',
    blocks: [{ block_type: 'workout_ref', referenced_workout_id: bad_wrapper.id }],
  });
  const calisthenics_block = [...bad_db.fitness_workout_blocks.values()]
    .find((block) => Number(block.workout_id) === Number(bad_calisthenics.id));
  Object.assign(calisthenics_block, {
    block_type: 'workout_ref',
    referenced_workout_id: bad_wrapper.id,
    name: null,
  });

  await assert.rejects(
    () => delete_fitness_workout(bad_db, 'test-user', bad_wrapper.id, { reference_action: 'keep_standalone' }),
    /cycle/,
  );
  assert.equal((await get_fitness_workout_by_id_including_archived(bad_db, 'test-user', bad_wrapper.id)).archived_at, null);
});

test('workout_ref validation rejects missing, foreign, nonexistent, item, and cycle payloads', async () => {
  const db = new FakeD1();
  const { calisthenics } = await seed_component_workouts(db);
  const other_exercise = await create_fitness_exercise(db, 'other-user', { name: 'Other Push-Up', show_reps: true });
  const other_workout = await create_fitness_workout(db, 'other-user', {
    name: 'Other Workout',
    blocks: [{ block_type: 'single', items: [{ exercise_id: other_exercise.id, reps: 10 }] }],
  });

  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Missing Reference',
      blocks: [{ block_type: 'workout_ref' }],
    }),
    /referenced_workout_id must be a positive integer/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Nonexistent Reference',
      blocks: [{ block_type: 'workout_ref', referenced_workout_id: 999 }],
    }),
    /Referenced workout not found/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Foreign Reference',
      blocks: [{ block_type: 'workout_ref', referenced_workout_id: other_workout.id }],
    }),
    /Referenced workout not found/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Reference With Items',
      blocks: [{ block_type: 'workout_ref', referenced_workout_id: calisthenics.id, items: [{ exercise_id: 1, reps: 1 }] }],
    }),
    /must not contain items/,
  );
  await assert.rejects(
    () => assert_workout_reference_allowed(db, 'test-user', {
      parent_workout_id: calisthenics.id,
      referenced_workout_id: calisthenics.id,
    }),
    /cannot include itself/,
  );
});

test('workout reference cycle helpers reject indirect cycles and display corrupted cycles safely', async () => {
  const db = new FakeD1();
  const { calisthenics } = await seed_component_workouts(db);
  const wrapper = await create_fitness_workout(db, 'test-user', {
    name: 'Wrapper',
    blocks: [{ block_type: 'workout_ref', referenced_workout_id: calisthenics.id }],
  });

  assert.equal(await would_create_workout_cycle(db, 'test-user', {
    workout_id: calisthenics.id,
    referenced_workout_ids: [wrapper.id],
  }), true);
  await assert.rejects(
    () => assert_workout_reference_allowed(db, 'test-user', {
      parent_workout_id: calisthenics.id,
      referenced_workout_id: wrapper.id,
      referenced_workout_ids: [wrapper.id],
    }),
    /would create a cycle/,
  );

  const calisthenics_block = [...db.fitness_workout_blocks.values()]
    .find((block) => Number(block.workout_id) === Number(calisthenics.id));
  Object.assign(calisthenics_block, {
    block_type: 'workout_ref',
    referenced_workout_id: wrapper.id,
    name: null,
  });
  const corrupted = await get_fitness_workout(db, 'test-user', calisthenics.id);
  assert.ok(format_workout_summary_lines(corrupted).some((line) => /Circular workout reference/.test(line)));
});

test('workout block validation rejects invalid nested payloads before insert', async () => {
  const db = new FakeD1();
  const exercise = await seed_exercise(db);
  const duration_exercise = await seed_exercise(db, 'Heavy Bag');
  const distance_exercise = await seed_exercise(db, 'Road Run');

  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', { name: 'Empty', blocks: [] }),
    /at least one block/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Bad single',
      blocks: [{ block_type: 'single', items: [
        { exercise_id: exercise.id, reps: 8 },
        { exercise_id: exercise.id, reps: 10 },
      ] }],
    }),
    /single block must contain exactly one item/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Bad group',
      blocks: [{ block_type: 'group', variation_mode: 'repeat', repeat_count: 3, items: [] }],
    }),
    /at least one item/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Missing round',
      blocks: [{
        block_type: 'group',
        variation_mode: 'rounds',
        repeat_count: 2,
        rounds: [{ round_number: 1, items: [{ exercise_id: exercise.id, reps: 8 }] }],
      }],
    }),
    /round 2/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Bad reps',
      blocks: [{ block_type: 'single', items: [{ exercise_id: exercise.id, reps: 1.5 }] }],
    }),
    /reps must be a positive integer/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Bad duration',
      blocks: [{ block_type: 'single', items: [{ exercise_id: duration_exercise.id, duration_seconds: 0 }] }],
    }),
    /duration_seconds must be a positive integer/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Missing target',
      blocks: [{ block_type: 'single', items: [{ exercise_id: exercise.id }] }],
    }),
    /reps, duration_seconds, or distance_value/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Bad distance',
      blocks: [{ block_type: 'single', items: [{ exercise_id: distance_exercise.id, distance_value: -1, distance_unit: 'mi' }] }],
    }),
    /distance_value must be a positive number/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Missing distance unit',
      blocks: [{ block_type: 'single', items: [{ exercise_id: distance_exercise.id, distance_value: 3 }] }],
    }),
    /distance_unit is required/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', {
      name: 'Bad distance unit',
      blocks: [{ block_type: 'single', items: [{ exercise_id: distance_exercise.id, distance_value: 3, distance_unit: 'yd' }] }],
    }),
    /distance_unit must be mi, km, or m/,
  );

  assert.equal(db.fitness_workouts.size, 0);
  assert.equal(db.fitness_workout_blocks.size, 0);
  assert.equal(db.fitness_workout_block_items.size, 0);
});

test('workout items ignore values hidden by exercise configuration', async () => {
  const db = new FakeD1();
  const exercise = await seed_exercise(db, 'Bench Press', { show_reps: true, show_sets: true });

  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Hidden values ignored',
    blocks: [{ block_type: 'single', items: [{ exercise_id: exercise.id, reps: 10, duration_seconds: 30, distance_value: 1, distance_unit: 'mi', sets: 2 }] }],
  });

  assert.deepEqual(workout.blocks[0].items.map((item) => [item.reps, item.duration_seconds, item.distance_value, item.sets]), [
    [10, null, null, 2],
  ]);
});

test('schedule validation rejects invalid dates times durations and midnight crossings', async () => {
  const db = new FakeD1();
  const workout = await seed_workout(db);

  assert.equal(scheduled_workout_end_time('07:00', 75), '08:15');

  for (const payload of [
    { workout_id: workout.id, scheduled_date: '2026-02-31', start_time: '07:00', duration_minutes: 60 },
    { workout_id: workout.id, scheduled_date: '2026-06-20', start_time: '7:00', duration_minutes: 60 },
    { workout_id: workout.id, scheduled_date: '2026-06-20', start_time: '07:00', duration_minutes: 0 },
    { workout_id: workout.id, scheduled_date: '2026-06-20', start_time: '23:30', duration_minutes: 60 },
    { workout_id: 999, scheduled_date: '2026-06-20', start_time: '07:00', duration_minutes: 60 },
  ]) {
    await assert.rejects(() => schedule_fitness_workout(db, 'test-user', payload));
  }
});

test('scheduled workouts format for calendar day payloads', async () => {
  const db = new FakeD1();
  const workout = await seed_workout(db);
  const scheduled = await schedule_fitness_workout(db, 'test-user', {
    workout_id: workout.id,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 60,
  });
  const [listed] = await list_scheduled_workouts(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-20',
  });
  const calendar_item = format_scheduled_workout_for_calendar_day_data(listed);

  assert.equal(scheduled.workout_name, 'Push Pull');
  assert.equal(calendar_item.type, 'workout');
  assert.equal(calendar_item.title, 'Workout: Push Pull');
  assert.equal(calendar_item.start_time, '07:00');
  assert.equal(calendar_item.end_time, '08:00');
  assert.equal(listed.workout.name, 'Push Pull');
  assert.equal(listed.workout.blocks.length, 2);
  assert.deepEqual(calendar_item.summary_lines, [
    'Exercises',
    'Bench Press — 3 sets × 8 reps',
    'Bent-Over Row — 4 sets × 10 reps',
  ]);
  assert.equal(calendar_item.blocks.length, 2);
});


test('updating a scheduled workout changes date and start time only for the occurrence', async () => {
  const db = new FakeD1();
  const workout = await seed_workout(db);
  const scheduled = await schedule_fitness_workout(db, 'test-user', {
    workout_id: workout.id,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 60,
  });

  const updated = await update_scheduled_workout(db, 'test-user', scheduled.id, {
    scheduled_date: '2026-06-22',
    start_time: '10:30',
  }, new Date('2026-06-02T00:00:00Z'));

  assert.equal(updated.scheduled_date, '2026-06-22');
  assert.equal(updated.start_time, '10:30');
  assert.equal(updated.end_time, '11:30');
  assert.equal(updated.duration_minutes, 60);
  assert.equal(updated.workout_id, workout.id);
  assert.equal(updated.workout_name, 'Push Pull');
  assert.equal((await get_fitness_workout(db, 'test-user', workout.id)).name, 'Push Pull');

  const listed = await list_scheduled_workouts(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-22',
  });
  assert.deepEqual(listed.map((item) => [item.scheduled_date, item.start_time, item.end_time]), [
    ['2026-06-22', '10:30', '11:30'],
  ]);

  const days = await list_calendar_range(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-22',
  });
  assert.equal(days.find((day) => day.date === '2026-06-20')?.workouts.length || 0, 0);
  assert.equal(days.find((day) => day.date === '2026-06-22').workouts[0].start_time, '10:30');

  const latest_sync = [...db.sync_changes.values()].at(-1);
  assert.equal(latest_sync.entity_type, 'fitness_scheduled_workout');
  assert.equal(latest_sync.operation, 'update');
  assert.deepEqual(JSON.parse(latest_sync.scope_json).dates, ['2026-06-20', '2026-06-22']);
});

test('updating a scheduled workout validates payloads and rejects missing occurrences', async () => {
  const db = new FakeD1();
  const workout = await seed_workout(db);
  const scheduled = await schedule_fitness_workout(db, 'test-user', {
    workout_id: workout.id,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 90,
  });

  await assert.rejects(
    () => update_scheduled_workout(db, 'test-user', scheduled.id, { scheduled_date: '2026-02-31', start_time: '08:00' }),
    /valid calendar date/,
  );
  await assert.rejects(
    () => update_scheduled_workout(db, 'test-user', scheduled.id, { scheduled_date: '2026-06-21', start_time: '8:00' }),
    /start_time must be HH:MM/,
  );
  await assert.rejects(
    () => update_scheduled_workout(db, 'test-user', scheduled.id, { scheduled_date: '2026-06-21', start_time: '23:30' }),
    /end before midnight/,
  );
  await assert.rejects(
    () => update_scheduled_workout(db, 'test-user', 999, { scheduled_date: '2026-06-21', start_time: '08:00' }),
    /Scheduled workout not found/,
  );
});

test('deleting a scheduled workout removes only the scheduled occurrence', async () => {
  const db = new FakeD1();
  const workout = await seed_workout(db);
  const scheduled = await schedule_fitness_workout(db, 'test-user', {
    workout_id: workout.id,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 60,
  });

  const result = await delete_scheduled_workout(db, 'test-user', scheduled.id);
  assert.deepEqual(result, {
    ok: true,
    id: scheduled.id,
    scheduled_date: '2026-06-20',
  });

  const remaining = await list_scheduled_workouts(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-20',
  });
  assert.deepEqual(remaining, []);
  assert.equal((await get_fitness_workout(db, 'test-user', workout.id)).name, 'Push Pull');

  const days = await list_calendar_range(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-20',
  });
  assert.equal(days.some((day) => day.workouts.length > 0), false);

  const latest_sync = [...db.sync_changes.values()].at(-1);
  assert.equal(latest_sync.entity_type, 'fitness_scheduled_workout');
  assert.equal(latest_sync.entity_id, String(scheduled.id));
  assert.equal(latest_sync.operation, 'delete');
  assert.equal(JSON.parse(latest_sync.record_json).workout_name, 'Push Pull');
  assert.deepEqual(JSON.parse(latest_sync.scope_json).dates, ['2026-06-20']);

  await assert.rejects(
    () => delete_scheduled_workout(db, 'test-user', scheduled.id),
    /Scheduled workout not found/,
  );
});

test('scheduled workout listing handles missing workout templates safely', async () => {
  const db = new FakeD1();
  db.fitness_scheduled_workouts.set(1, {
    id: 1,
    user_id: 'test-user',
    workout_id: 999,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 30,
    notes: null,
    completed_at: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  const [listed] = await list_scheduled_workouts(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-20',
  });
  assert.equal(listed.workout_name, 'Workout');
  assert.equal(listed.workout_missing, true);
  assert.deepEqual(listed.workout.blocks, []);
  assert.deepEqual(listed.summary_lines, []);
});

test('scheduled composite workouts appear as one calendar item without scheduling children', async () => {
  const db = new FakeD1();
  const { calisthenics, isometrics } = await seed_component_workouts(db);
  const composite = await create_fitness_workout(db, 'test-user', {
    name: 'Bodyweight Maintenance',
    blocks: [
      { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      { block_type: 'workout_ref', referenced_workout_id: isometrics.id },
    ],
  });

  await schedule_fitness_workout(db, 'test-user', {
    workout_id: composite.id,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 45,
  });
  const listed = await list_scheduled_workouts(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-20',
  });

  assert.equal(listed.length, 1);
  assert.equal(listed[0].workout_name, 'Bodyweight Maintenance');
  assert.equal(listed[0].workout.name, 'Bodyweight Maintenance');
  assert.equal(listed[0].workout.blocks.length, 2);
  assert.deepEqual(listed.map((item) => item.workout_id), [composite.id]);
  assert.deepEqual(listed[0].summary_lines.slice(0, 2), [
    'Calisthenics',
    '  3 rounds of Calisthenics Circuit',
  ]);
});

test('calendar range includes scheduled workouts separately from Journal entries and calendar entries', async () => {
  const db = new FakeD1();
  const workout = await seed_workout(db);
  await schedule_fitness_workout(db, 'test-user', {
    workout_id: workout.id,
    scheduled_date: '2026-06-20',
    start_time: '07:00',
    duration_minutes: 60,
  });

  const days = await list_calendar_range(db, {
    user_id: 'test-user',
    start_date: '2026-06-20',
    end_date: '2026-06-20',
  });

  assert.equal(days.length, 1);
  assert.equal(days[0].workouts.length, 1);
  assert.equal(days[0].workouts[0].title, 'Workout: Push Pull');
  assert.equal(days[0].workouts[0].start_time, '07:00');
  assert.equal(days[0].workouts[0].end_time, '08:00');
  assert.deepEqual(days[0].workouts[0].summary_lines, [
    'Exercises',
    'Bench Press — 3 sets × 8 reps',
    'Bent-Over Row — 4 sets × 10 reps',
  ]);
  assert.equal(days[0].journal_entries.length, 0);
  assert.equal(days[0].journal_notes.length, 0);
  assert.equal(days[0].entries.length, 0);
});

test('fitness workout content queries stay within the D1 100-variable limit', async () => {
  const db = new FakeD1();
  const timestamp = '2026-06-01T00:00:00.000Z';
  for (let index = 1; index <= 101; index += 1) {
    db.fitness_workouts.set(index, {
      id: index,
      user_id: 'test-user',
      name: `Workout ${String(index).padStart(3, '0')}`,
      notes: null,
      archived_at: null,
      created_at: timestamp,
      updated_at: timestamp,
    });
  }

  const prepared_sql = [];
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    prepared_sql.push(sql);
    const variable_numbers = [...sql.matchAll(/\?(\d+)/g)].map((match) => Number(match[1]));
    if (variable_numbers.length) assert.ok(Math.max(...variable_numbers) <= 100, sql);
    return prepare(sql);
  };

  const workouts = await list_fitness_workouts(db, 'test-user');

  assert.equal(workouts.length, 101);
  assert.equal(prepared_sql.filter((sql) => sql.includes('FROM fitness_workout_blocks\n')).length, 3);
  assert.equal(prepared_sql.filter((sql) => sql.includes('FROM fitness_workout_block_items')).length, 3);
});
