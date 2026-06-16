import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequestGet as listExercises, onRequestPost as createExercise } from '../functions/api/fitness/exercises/index.js';
import { onRequestPatch as updateExercise } from '../functions/api/fitness/exercises/[id].js';
import { onRequestGet as listScheduled, onRequestPost as scheduleWorkout } from '../functions/api/fitness/scheduled-workouts/index.js';
import { onRequestGet as listWorkouts, onRequestPost as createWorkout } from '../functions/api/fitness/workouts/index.js';
import { FakeD1 } from './fake_d1.mjs';

function env(db) {
  return { DB: db, DEFAULT_USER_ID: 'test-user' };
}

function request(path, body = null, method = 'POST') {
  return new Request(`https://example.com${path}`, body ? {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : undefined);
}

test('fitness API creates duplicate exercises idempotently', async () => {
  const db = new FakeD1();
  const first = await createExercise({ request: request('/api/fitness/exercises', { name: 'Pull-Up', show_reps: true }), env: env(db) });
  const duplicate = await createExercise({ request: request('/api/fitness/exercises', { name: 'pull up' }), env: env(db) });
  const listed = await listExercises({ request: request('/api/fitness/exercises'), env: env(db) });
  const first_body = await first.json();
  const duplicate_body = await duplicate.json();
  const listed_body = await listed.json();

  assert.equal(first.status, 201);
  assert.equal(duplicate.status, 201);
  assert.equal(first_body.data.id, duplicate_body.data.id);
  assert.deepEqual(listed_body.data.map((exercise) => exercise.name), ['Pull-Up']);
});

test('fitness API creates and updates exercise configuration', async () => {
  const db = new FakeD1();
  const created_response = await createExercise({
    request: request('/api/fitness/exercises', {
      name: 'Road Run',
      show_duration: true,
      show_distance: true,
      default_distance_unit: 'km',
    }),
    env: env(db),
  });
  const created = (await created_response.json()).data;
  assert.equal(created_response.status, 201);
  assert.equal(created.show_distance, true);
  assert.equal(created.default_distance_unit, 'km');

  const updated_response = await updateExercise({
    request: request(`/api/fitness/exercises/${created.id}`, {
      name: 'Road Run',
      show_distance: true,
      default_distance_value: 8,
      default_distance_unit: 'km',
    }, 'PATCH'),
    env: env(db),
    params: { id: String(created.id) },
  });
  const updated = (await updated_response.json()).data;
  assert.equal(updated_response.status, 200);
  assert.equal(updated.show_duration, false);
  assert.equal(updated.default_distance_value, 8);

  db.fitness_exercises.set(99, {
    id: 99,
    user_id: 'test-user',
    name: 'Seed Heavy Bag',
    normalized_name: 'seed heavy bag',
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
  const listed = await listExercises({ request: request('/api/fitness/exercises'), env: env(db) });
  const listed_body = await listed.json();
  assert.deepEqual(listed_body.data.map((exercise) => exercise.name), ['Road Run']);
});

test('fitness API creates block workouts and schedules them by date range', async () => {
  const db = new FakeD1();
  const bench_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Bench Press', show_reps: true, show_sets: true }), env: env(db) });
  const squat_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Bodyweight Squat', show_reps: true }), env: env(db) });
  const bag_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Heavy Bag', show_duration: true }), env: env(db) });
  const run_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Road Run', show_duration: true, show_distance: true, default_distance_unit: 'km' }), env: env(db) });
  const bench = (await bench_response.json()).data;
  const squat = (await squat_response.json()).data;
  const bag = (await bag_response.json()).data;
  const run = (await run_response.json()).data;

  const workout_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Conditioning Strength',
      blocks: [
        {
          block_type: 'group',
          name: 'Heavy Bag Circuit',
          variation_mode: 'repeat',
          repeat_count: 3,
          items: [
            { exercise_id: bag.id, duration_seconds: 300 },
            { exercise_id: squat.id, reps: 40 },
            { exercise_id: run.id, distance_value: 3, distance_unit: 'mi', duration_seconds: 2700 },
          ],
        },
        {
          block_type: 'single',
          items: [
            { exercise_id: bench.id, reps: 8, sets: 3 },
          ],
        },
      ],
    }),
    env: env(db),
  });
  const workout = (await workout_response.json()).data;
  assert.equal(workout_response.status, 201);
  assert.equal(workout.blocks.length, 2);
  assert.deepEqual(workout.summary_lines, [
    '3 rounds of Heavy Bag Circuit',
    '5:00 Heavy Bag',
    '40 Bodyweight Squat',
    '45:00 / 3 mi Road Run',
    'Bench Press — 3 sets × 8 reps',
  ]);

  const workouts_response = await listWorkouts({ request: request('/api/fitness/workouts'), env: env(db) });
  const workouts_body = await workouts_response.json();
  assert.equal(workouts_body.data[0].name, 'Conditioning Strength');
  assert.equal(workouts_body.data[0].blocks[0].items.length, 3);

  const schedule_response = await scheduleWorkout({
    request: request('/api/fitness/scheduled-workouts', {
      workout_id: workout.id,
      scheduled_date: '2026-06-20',
      start_time: '07:00',
      duration_minutes: 60,
    }),
    env: env(db),
  });
  assert.equal(schedule_response.status, 201);

  const scheduled_response = await listScheduled({
    request: request('/api/fitness/scheduled-workouts?start_date=2026-06-01&end_date=2026-06-30'),
    env: env(db),
  });
  const scheduled_body = await scheduled_response.json();
  assert.deepEqual(scheduled_body.data.map((item) => [item.scheduled_date, item.start_time, item.end_time, item.workout_name, item.summary_lines[0]]), [
    ['2026-06-20', '07:00', '08:00', 'Conditioning Strength', '3 rounds of Heavy Bag Circuit'],
  ]);
});

test('fitness scheduled API validates ranges and payloads', async () => {
  const db = new FakeD1();
  const bad_range = await listScheduled({
    request: request('/api/fitness/scheduled-workouts?start_date=2026-06-30&end_date=2026-06-01'),
    env: env(db),
  });
  assert.equal(bad_range.status, 400);

  const bad_payload = await scheduleWorkout({
    request: request('/api/fitness/scheduled-workouts', {
      workout_id: 999,
      scheduled_date: '2026-06-20',
      start_time: '07:00',
      duration_minutes: 60,
    }),
    env: env(db),
  });
  assert.equal(bad_payload.status, 400);
});
