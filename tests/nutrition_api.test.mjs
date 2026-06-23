import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequestGet as listFoods, onRequestPost as createFood } from '../functions/api/nutrition/foods/index.js';
import { onRequestDelete as archiveFood } from '../functions/api/nutrition/foods/[id].js';
import { onRequestGet as listLogs, onRequestPost as createLog } from '../functions/api/nutrition/logs/index.js';
import { onRequestDelete as deleteLog } from '../functions/api/nutrition/logs/[id].js';
import { onRequestGet as listPlans, onRequestPost as createPlan } from '../functions/api/nutrition/plans/index.js';
import { onRequestPatch as updatePlan, onRequestDelete as deletePlan } from '../functions/api/nutrition/plans/[id].js';
import { onRequestPost as eatPlan } from '../functions/api/nutrition/plans/[id]/eat.js';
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

test('nutrition food API creates, lists, searches, and archives foods', async () => {
  const db = new FakeD1();
  const created_response = await createFood({
    request: request('/api/nutrition/foods', {
      name: 'Protein Bar',
      brand: 'Trail',
      serving_unit: 'bar',
      calories: 210,
      protein_g: 20,
      carbs_g: 22,
      fat_g: 7,
    }),
    env: env(db),
  });
  const created = (await created_response.json()).data;
  assert.equal(created_response.status, 201);
  assert.equal(created.name, 'Protein Bar');

  const listed_response = await listFoods({ request: request('/api/nutrition/foods?q=protein'), env: env(db) });
  const listed = await listed_response.json();
  assert.deepEqual(listed.data.map((food) => food.name), ['Protein Bar']);

  const archived_response = await archiveFood({
    request: request(`/api/nutrition/foods/${created.id}`, null, 'DELETE'),
    env: env(db),
    params: { id: String(created.id) },
  });
  assert.equal(archived_response.status, 200);

  const active_response = await listFoods({ request: request('/api/nutrition/foods'), env: env(db) });
  assert.deepEqual((await active_response.json()).data, []);
});

test('nutrition log API creates manual and saved-food entries with totals', async () => {
  const db = new FakeD1();
  const food_response = await createFood({
    request: request('/api/nutrition/foods', {
      name: 'Cottage Cheese',
      serving_unit: 'cup',
      calories: 180,
      protein_g: 24,
      carbs_g: 8,
      fat_g: 5,
    }),
    env: env(db),
  });
  const food = (await food_response.json()).data;

  const log_response = await createLog({
    request: request('/api/nutrition/logs', {
      food_id: food.id,
      entry_date: '2026-06-22',
      meal_type: 'breakfast',
      serving_quantity: 2,
    }),
    env: env(db),
  });
  assert.equal(log_response.status, 201);

  await createLog({
    request: request('/api/nutrition/logs', {
      entry_date: '2026-06-22',
      meal_type: 'snack',
      food_name: 'Orange',
      serving_quantity: 1,
      calories: 80,
      protein_g: 1,
      carbs_g: 19,
      fat_g: 0,
    }),
    env: env(db),
  });

  const listed_response = await listLogs({ request: request('/api/nutrition/logs?date=2026-06-22'), env: env(db) });
  const listed = await listed_response.json();
  assert.equal(listed.data.entries.length, 2);
  assert.equal(listed.data.totals.calories, 440);

  const delete_response = await deleteLog({
    request: request(`/api/nutrition/logs/${listed.data.entries[0].id}`, null, 'DELETE'),
    env: env(db),
    params: { id: String(listed.data.entries[0].id) },
  });
  assert.equal(delete_response.status, 200);
});

test('nutrition plan API creates planned meals and marks them eaten once', async () => {
  const db = new FakeD1();
  const food_response = await createFood({
    request: request('/api/nutrition/foods', {
      name: 'Chicken Rice',
      serving_unit: 'plate',
      calories: 520,
      protein_g: 32,
      carbs_g: 58,
      fat_g: 14,
    }),
    env: env(db),
  });
  const food = (await food_response.json()).data;

  const plan_response = await createPlan({
    request: request('/api/nutrition/plans', {
      plan_date: '2026-06-23',
      meal_type: 'dinner',
      title: 'Dinner plan',
      items: [{ food_id: food.id, serving_quantity: 1 }],
    }),
    env: env(db),
  });
  const plan = (await plan_response.json()).data;
  assert.equal(plan_response.status, 201);
  assert.equal(plan.items.length, 1);

  const skip_response = await updatePlan({
    request: request(`/api/nutrition/plans/${plan.id}`, {
      plan_date: '2026-06-23',
      meal_type: 'dinner',
      title: 'Dinner plan',
      status: 'planned',
    }, 'PATCH'),
    env: env(db),
    params: { id: String(plan.id) },
  });
  assert.equal(skip_response.status, 200);

  const eaten_response = await eatPlan({
    request: request(`/api/nutrition/plans/${plan.id}/eat`, null, 'POST'),
    env: env(db),
    params: { id: String(plan.id) },
  });
  const eaten = await eaten_response.json();
  assert.equal(eaten.data.created_log_entries.length, 1);
  assert.equal(eaten.data.plan.status, 'eaten');

  const second_response = await eatPlan({
    request: request(`/api/nutrition/plans/${plan.id}/eat`, null, 'POST'),
    env: env(db),
    params: { id: String(plan.id) },
  });
  assert.equal((await second_response.json()).data.created_log_entries.length, 0);

  const listed_logs = await listLogs({ request: request('/api/nutrition/logs?date=2026-06-23'), env: env(db) });
  assert.equal((await listed_logs.json()).data.entries.length, 1);

  const listed_plans = await listPlans({ request: request('/api/nutrition/plans?date=2026-06-23'), env: env(db) });
  assert.equal((await listed_plans.json()).data.length, 1);

  const delete_response = await deletePlan({
    request: request(`/api/nutrition/plans/${plan.id}`, null, 'DELETE'),
    env: env(db),
    params: { id: String(plan.id) },
  });
  assert.equal(delete_response.status, 200);
});
