import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequestGet as listExercises, onRequestPost as createExercise } from '../functions/api/fitness/exercises/index.js';
import { onRequestPatch as updateExercise } from '../functions/api/fitness/exercises/[id].js';
import { onRequestGet as listScheduled, onRequestPost as scheduleWorkout } from '../functions/api/fitness/scheduled-workouts/index.js';
import { onRequestDelete as deleteScheduledWorkout, onRequestPatch as updateScheduledWorkout } from '../functions/api/fitness/scheduled-workouts/[id].js';
import { onRequestGet as listWorkouts, onRequestPost as createWorkout } from '../functions/api/fitness/workouts/index.js';
import { onRequestDelete as deleteWorkout, onRequestPatch as updateWorkout } from '../functions/api/fitness/workouts/[id].js';
import { onRequestPost as confirmDeleteWorkout } from '../functions/api/fitness/workouts/[id]/delete.js';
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
    'Exercises',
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
  assert.equal(scheduled_body.data[0].workout.name, 'Conditioning Strength');
  assert.equal(scheduled_body.data[0].workout.blocks.length, 2);
});

test('fitness scheduled API moves a scheduled workout date without changing timing metadata', async () => {
  const db = new FakeD1();
  const run_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Road Run', show_distance: true, default_distance_unit: 'km' }), env: env(db) });
  const run = (await run_response.json()).data;
  const workout_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Morning Run',
      blocks: [{ block_type: 'single', items: [{ exercise_id: run.id, distance_value: 5, distance_unit: 'km' }] }],
    }),
    env: env(db),
  });
  const workout = (await workout_response.json()).data;
  const schedule_response = await scheduleWorkout({
    request: request('/api/fitness/scheduled-workouts', {
      workout_id: workout.id,
      scheduled_date: '2026-06-20',
      start_time: '07:30',
      duration_minutes: 75,
      notes: 'Keep easy',
    }),
    env: env(db),
  });
  const scheduled = (await schedule_response.json()).data;

  const update_response = await updateScheduledWorkout({
    request: request(`/api/fitness/scheduled-workouts/${scheduled.id}`, { scheduled_date: '2026-06-22' }, 'PATCH'),
    env: env(db),
    params: { id: String(scheduled.id) },
  });
  const updated = (await update_response.json()).data;
  assert.equal(update_response.status, 200);
  assert.equal(updated.scheduled_date, '2026-06-22');
  assert.equal(updated.start_time, '07:30');
  assert.equal(updated.end_time, '08:45');
  assert.equal(updated.duration_minutes, 75);
  assert.equal(updated.notes, 'Keep easy');
  assert.equal(updated.workout_id, workout.id);
  assert.equal(updated.workout_name, 'Morning Run');

  const scheduled_body = await (await listScheduled({
    request: request('/api/fitness/scheduled-workouts?start_date=2026-06-20&end_date=2026-06-22'),
    env: env(db),
  })).json();
  assert.deepEqual(scheduled_body.data.map((item) => [item.scheduled_date, item.start_time, item.end_time, item.duration_minutes, item.workout_name]), [
    ['2026-06-22', '07:30', '08:45', 75, 'Morning Run'],
  ]);

  const latest_sync = [...db.sync_changes.values()].at(-1);
  assert.equal(latest_sync.entity_type, 'fitness_scheduled_workout');
  assert.equal(latest_sync.operation, 'update');
  assert.deepEqual(JSON.parse(latest_sync.scope_json).dates, ['2026-06-20', '2026-06-22']);
});


test('fitness scheduled API updates only scheduled workout time and rejects explicitly empty start time', async () => {
  const db = new FakeD1();
  const exercise_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Road Run', show_duration: true }), env: env(db) });
  const exercise = (await exercise_response.json()).data;
  const workout_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Evening Run',
      blocks: [{ block_type: 'single', items: [{ exercise_id: exercise.id, duration_seconds: 1800 }] }],
    }),
    env: env(db),
  });
  const workout = (await workout_response.json()).data;
  const schedule_response = await scheduleWorkout({
    request: request('/api/fitness/scheduled-workouts', {
      workout_id: workout.id,
      scheduled_date: '2026-06-23',
      start_time: '18:00',
      duration_minutes: 45,
      notes: 'Tempo',
    }),
    env: env(db),
  });
  const scheduled = (await schedule_response.json()).data;

  const sync_count_after_create = db.sync_changes.size;
  const no_op_response = await updateScheduledWorkout({
    request: request(`/api/fitness/scheduled-workouts/${scheduled.id}`, { scheduled_date: '2026-06-23' }, 'PATCH'),
    env: env(db),
    params: { id: String(scheduled.id) },
  });
  const no_op = (await no_op_response.json()).data;
  assert.equal(no_op_response.status, 200);
  assert.equal(no_op.scheduled_date, '2026-06-23');
  assert.equal(no_op.start_time, '18:00');
  assert.equal(db.sync_changes.size, sync_count_after_create);

  const empty_time_response = await updateScheduledWorkout({
    request: request(`/api/fitness/scheduled-workouts/${scheduled.id}`, { start_time: '' }, 'PATCH'),
    env: env(db),
    params: { id: String(scheduled.id) },
  });
  assert.equal(empty_time_response.status, 400);

  const update_response = await updateScheduledWorkout({
    request: request(`/api/fitness/scheduled-workouts/${scheduled.id}`, { start_time: '19:15' }, 'PATCH'),
    env: env(db),
    params: { id: String(scheduled.id) },
  });
  const updated = (await update_response.json()).data;
  assert.equal(update_response.status, 200);
  assert.equal(updated.scheduled_date, '2026-06-23');
  assert.equal(updated.start_time, '19:15');
  assert.equal(updated.end_time, '20:00');
  assert.equal(updated.duration_minutes, 45);
  assert.equal(updated.notes, 'Tempo');
  assert.equal(updated.workout_id, workout.id);
  assert.equal(updated.workout_name, 'Evening Run');

  const latest_sync = [...db.sync_changes.values()].at(-1);
  assert.equal(latest_sync.entity_type, 'fitness_scheduled_workout');
  assert.equal(latest_sync.operation, 'update');
  assert.deepEqual(JSON.parse(latest_sync.scope_json).dates, ['2026-06-23']);
});

test('fitness scheduled API deletes only the scheduled workout instance', async () => {
  const db = new FakeD1();
  const run_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Road Run', show_distance: true, default_distance_unit: 'km' }), env: env(db) });
  const run = (await run_response.json()).data;
  const workout_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Morning Run',
      blocks: [{ block_type: 'single', items: [{ exercise_id: run.id, distance_value: 5, distance_unit: 'km' }] }],
    }),
    env: env(db),
  });
  const workout = (await workout_response.json()).data;
  const schedule_response = await scheduleWorkout({
    request: request('/api/fitness/scheduled-workouts', {
      workout_id: workout.id,
      scheduled_date: '2026-06-20',
      start_time: '07:30',
      duration_minutes: 75,
      notes: 'Keep easy',
    }),
    env: env(db),
  });
  const scheduled = (await schedule_response.json()).data;

  const delete_response = await deleteScheduledWorkout({
    request: request(`/api/fitness/scheduled-workouts/${scheduled.id}`, null, 'DELETE'),
    env: env(db),
    params: { id: String(scheduled.id) },
  });
  const delete_body = await delete_response.json();
  assert.equal(delete_response.status, 200);
  assert.deepEqual(delete_body.data, {
    ok: true,
    id: scheduled.id,
    scheduled_date: '2026-06-20',
  });

  const scheduled_body = await (await listScheduled({
    request: request('/api/fitness/scheduled-workouts?start_date=2026-06-20&end_date=2026-06-20'),
    env: env(db),
  })).json();
  assert.deepEqual(scheduled_body.data, []);

  const workouts_body = await (await listWorkouts({ request: request('/api/fitness/workouts'), env: env(db) })).json();
  assert.deepEqual(workouts_body.data.map((item) => item.name), ['Morning Run']);

  const missing_response = await deleteScheduledWorkout({
    request: request('/api/fitness/scheduled-workouts/999', null, 'DELETE'),
    env: env(db),
    params: { id: '999' },
  });
  assert.equal(missing_response.status, 404);
});

test('fitness API creates, lists, and schedules composite workout references', async () => {
  const db = new FakeD1();
  const push_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Push-Up', show_reps: true }), env: env(db) });
  const plank_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Plank', show_reps: true, show_duration: true }), env: env(db) });
  const push = (await push_response.json()).data;
  const plank = (await plank_response.json()).data;

  const calisthenics_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Calisthenics',
      blocks: [{ block_type: 'single', items: [{ exercise_id: push.id, reps: 25 }] }],
    }),
    env: env(db),
  });
  const isometrics_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Isometrics',
      blocks: [{ block_type: 'single', items: [{ exercise_id: plank.id, reps: 3, duration_seconds: 30 }] }],
    }),
    env: env(db),
  });
  const calisthenics = (await calisthenics_response.json()).data;
  const isometrics = (await isometrics_response.json()).data;

  const composite_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Bodyweight Maintenance',
      blocks: [
        { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
        { block_type: 'workout_ref', referenced_workout_id: isometrics.id },
      ],
    }),
    env: env(db),
  });
  const composite = (await composite_response.json()).data;
  assert.equal(composite_response.status, 201);
  assert.deepEqual(composite.blocks.map((block) => [block.block_type, block.referenced_workout_name]), [
    ['workout_ref', 'Calisthenics'],
    ['workout_ref', 'Isometrics'],
  ]);
  assert.deepEqual(composite.summary_lines, [
    'Calisthenics',
    '  Exercises',
    '  Push-Up — 25 reps',
    'Isometrics',
    '  Exercises',
    '  Plank — 3 reps × 0:30',
  ]);

  const workouts_body = await (await listWorkouts({ request: request('/api/fitness/workouts'), env: env(db) })).json();
  const listed_composite = workouts_body.data.find((workout) => workout.id === composite.id);
  assert.equal(listed_composite.blocks[0].included_workout.name, 'Calisthenics');

  const schedule_response = await scheduleWorkout({
    request: request('/api/fitness/scheduled-workouts', {
      workout_id: composite.id,
      scheduled_date: '2026-06-20',
      start_time: '07:00',
      duration_minutes: 45,
    }),
    env: env(db),
  });
  assert.equal(schedule_response.status, 201);
  const scheduled_body = await (await listScheduled({
    request: request('/api/fitness/scheduled-workouts?start_date=2026-06-20&end_date=2026-06-20'),
    env: env(db),
  })).json();
  assert.deepEqual(scheduled_body.data.map((item) => item.workout_name), ['Bodyweight Maintenance']);
});

test('fitness API updates saved workout templates in place', async () => {
  const db = new FakeD1();
  const push_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Push-Up', show_reps: true }), env: env(db) });
  const squat_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Bodyweight Squat', show_reps: true }), env: env(db) });
  const push = (await push_response.json()).data;
  const squat = (await squat_response.json()).data;

  const created_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Draft',
      blocks: [{ block_type: 'single', items: [{ exercise_id: push.id, reps: 20 }] }],
    }),
    env: env(db),
  });
  const created = (await created_response.json()).data;

  const update_response = await updateWorkout({
    request: request(`/api/fitness/workouts/${created.id}`, {
      name: 'Calisthenics',
      notes: 'Updated in place',
      blocks: [{
        block_type: 'group',
        name: null,
        variation_mode: 'repeat',
        repeat_count: 3,
        items: [
          { exercise_id: squat.id, reps: 40 },
          { exercise_id: push.id, reps: 25 },
        ],
      }],
    }, 'PATCH'),
    env: env(db),
    params: { id: String(created.id) },
  });
  const updated = (await update_response.json()).data;
  assert.equal(update_response.status, 200);
  assert.equal(updated.id, created.id);
  assert.equal(updated.name, 'Calisthenics');
  assert.equal(updated.notes, 'Updated in place');
  assert.deepEqual(updated.summary_lines, [
    'Exercises · 3 sets',
    'Bodyweight Squat — 40 reps',
    'Push-Up — 25 reps',
  ]);

  const workouts_body = await (await listWorkouts({ request: request('/api/fitness/workouts'), env: env(db) })).json();
  assert.deepEqual(workouts_body.data.map((workout) => workout.name), ['Calisthenics']);
});

test('fitness API returns referenced delete blockers and confirms delete actions', async () => {
  const db = new FakeD1();
  const push_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Push-Up', show_reps: true }), env: env(db) });
  const squat_response = await createExercise({ request: request('/api/fitness/exercises', { name: 'Bodyweight Squat', show_reps: true }), env: env(db) });
  const push = (await push_response.json()).data;
  const squat = (await squat_response.json()).data;

  const calisthenics_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Calisthenics',
      blocks: [{
        block_type: 'group',
        name: 'Circuit',
        repeat_count: 3,
        items: [
          { exercise_id: push.id, reps: 25 },
          { exercise_id: squat.id, reps: 40 },
        ],
      }],
    }),
    env: env(db),
  });
  const calisthenics = (await calisthenics_response.json()).data;

  const parent_response = await createWorkout({
    request: request('/api/fitness/workouts', {
      name: 'Bodyweight Maintenance',
      blocks: [
        { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
        { block_type: 'workout_ref', referenced_workout_id: calisthenics.id },
      ],
    }),
    env: env(db),
  });
  const parent = (await parent_response.json()).data;

  const delete_response = await deleteWorkout({
    request: new Request(`https://example.com/api/fitness/workouts/${calisthenics.id}`, { method: 'DELETE' }),
    env: env(db),
    params: { id: String(calisthenics.id) },
  });
  const delete_body = await delete_response.json();
  assert.equal(delete_response.status, 409);
  assert.equal(delete_body.error, 'WORKOUT_REFERENCED');
  assert.deepEqual(delete_body.referenced_by.map((workout) => [workout.name, workout.reference_count]), [
    ['Bodyweight Maintenance', 2],
  ]);

  const confirm_response = await confirmDeleteWorkout({
    request: request(`/api/fitness/workouts/${calisthenics.id}/delete`, { reference_action: 'delete_references' }),
    env: env(db),
    params: { id: String(calisthenics.id) },
  });
  const confirm_body = await confirm_response.json();
  assert.equal(confirm_response.status, 200);
  assert.deepEqual(confirm_body.data.updated_workouts.map((workout) => [workout.name, workout.removed_references]), [
    ['Bodyweight Maintenance', 2],
  ]);

  const workouts_body = await (await listWorkouts({ request: request('/api/fitness/workouts'), env: env(db) })).json();
  assert.deepEqual(workouts_body.data.map((workout) => workout.name), ['Bodyweight Maintenance']);
  const updated_parent = workouts_body.data.find((workout) => workout.id === parent.id);
  assert.deepEqual(updated_parent.blocks, []);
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
