import assert from 'node:assert/strict';
import test from 'node:test';

import { list_calendar_range } from '../functions/_lib/calendar_repository.mjs';
import {
  create_fitness_exercise,
  create_fitness_workout,
  format_scheduled_workout_for_calendar_day_data,
  list_scheduled_workouts,
  normalize_exercise_name,
  schedule_fitness_workout,
  scheduled_workout_end_time,
} from '../functions/_lib/fitness_repository.mjs';
import { FakeD1 } from './fake_d1.mjs';

async function seed_exercise(db, name = 'Bench Press') {
  return create_fitness_exercise(db, 'test-user', { name }, new Date('2026-06-01T00:00:00.000Z'));
}

async function seed_workout(db) {
  const bench = await seed_exercise(db, 'Bench Press');
  const row = await seed_exercise(db, 'Bent-Over Row');
  return create_fitness_workout(db, 'test-user', {
    name: 'Push Pull',
    exercises: [
      { exercise_id: bench.id, sets: 3, reps: 8 },
      { exercise_id: row.id, sets: 4, reps: 10 },
    ],
  }, new Date('2026-06-01T00:00:00.000Z'));
}

test('exercise names normalize duplicate punctuation, case, and whitespace', async () => {
  assert.equal(normalize_exercise_name('  Pull-Up  '), 'pull up');
  assert.equal(normalize_exercise_name('PULL   up'), 'pull up');
  assert.equal(normalize_exercise_name('Sit-Up'), 'sit up');

  const db = new FakeD1();
  const first = await create_fitness_exercise(db, 'test-user', { name: 'Pull-Up' });
  const duplicate = await create_fitness_exercise(db, 'test-user', { name: 'pull up' });

  assert.equal(duplicate.id, first.id);
  assert.equal(db.fitness_exercises.size, 1);
});

test('workout creation validates name, rows, existing exercises, sets, and reps', async () => {
  const db = new FakeD1();
  const exercise = await seed_exercise(db);

  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', { name: '', exercises: [{ exercise_id: exercise.id, sets: 3, reps: 8 }] }),
    /Workout name is required/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', { name: 'Empty', exercises: [] }),
    /at least one exercise/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', { name: 'Missing', exercises: [{ exercise_id: 999, sets: 3, reps: 8 }] }),
    /existing exercise/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', { name: 'Bad sets', exercises: [{ exercise_id: exercise.id, sets: 0, reps: 8 }] }),
    /sets must be a positive integer/,
  );
  await assert.rejects(
    () => create_fitness_workout(db, 'test-user', { name: 'Bad reps', exercises: [{ exercise_id: exercise.id, sets: 3, reps: 1.5 }] }),
    /reps must be a positive integer/,
  );

  const workout = await create_fitness_workout(db, 'test-user', {
    name: 'Strength',
    exercises: [{ exercise_id: exercise.id, sets: 3, reps: 8 }],
  });
  assert.equal(workout.name, 'Strength');
  assert.deepEqual(workout.exercises.map((row) => [row.exercise_name, row.sets, row.reps]), [
    ['Bench Press', 3, 8],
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
  assert.deepEqual(calendar_item, {
    id: scheduled.id,
    type: 'workout',
    kind: 'workout',
    title: 'Workout: Push Pull',
    name: 'Push Pull',
    workout_id: workout.id,
    scheduled_date: '2026-06-20',
    date: '2026-06-20',
    start_time: '07:00',
    end_time: '08:00',
    duration_minutes: 60,
    notes: null,
    completed_at: null,
    exercises: listed.exercises,
  });
});

test('calendar range includes scheduled workouts separately from todos and entries', async () => {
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
  assert.equal(days[0].todos.length, 0);
  assert.equal(days[0].entries.length, 0);
});
