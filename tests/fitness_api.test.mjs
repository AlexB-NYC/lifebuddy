import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequestGet as listExercises, onRequestPost as createExercise } from '../functions/api/fitness/exercises/index.js';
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
  const first = await createExercise({ request: request('/api/fitness/exercises', { name: 'Pull-Up' }), env: env(db) });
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

test('fitness API creates workouts and schedules them by date range', async () => {
  const db = new FakeD1();
  const bench_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Bench Press' }), env: env(db) });
  const squat_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Squat' }), env: env(db) });
  const bench = (await bench_response.json()).data;
  const squat = (await squat_response.json()).data;

  const workout_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Strength',
      exercises: [
        { exercise_id: bench.id, sets: 3, reps: 8 },
        { exercise_id: squat.id, sets: 5, reps: 5 },
      ],
    }),
    env: env(db),
  });
  const workout = (await workout_response.json()).data;
  assert.equal(workout_response.status, 201);
  assert.equal(workout.exercises.length, 2);

  const workouts_response = await listWorkouts({ request: request('/api/fitness/workouts'), env: env(db) });
  const workouts_body = await workouts_response.json();
  assert.equal(workouts_body.data[0].name, 'Strength');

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
  assert.deepEqual(scheduled_body.data.map((item) => [item.scheduled_date, item.start_time, item.end_time, item.workout_name]), [
    ['2026-06-20', '07:00', '08:00', 'Strength'],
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
