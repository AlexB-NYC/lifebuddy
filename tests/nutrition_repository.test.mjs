import assert from 'node:assert/strict';
import test from 'node:test';

import {
  archive_nutrition_food,
  create_nutrition_food,
  create_nutrition_log_entry,
  create_nutrition_meal_plan,
  list_nutrition_foods,
  list_nutrition_log_entries,
  list_nutrition_meal_plans,
  mark_meal_plan_eaten,
  normalize_brand,
  normalize_food_name,
  nutrition_totals_for_entries,
  validate_meal_type,
  validate_nutrition_date,
} from '../functions/_lib/nutrition_repository.mjs';
import { FakeD1 } from './fake_d1.mjs';

const NOW = new Date('2026-06-22T12:00:00.000Z');

test('nutrition normalization and validation keep food search stable', () => {
  assert.equal(normalize_food_name('  Crème brûlée!!  '), 'creme brulee');
  assert.equal(normalize_brand('  ACME Foods  '), 'acme foods');
  assert.equal(validate_nutrition_date('2026-06-22'), '2026-06-22');
  assert.equal(validate_meal_type('Snack'), 'snack');
  assert.throws(() => validate_nutrition_date('2026-02-31'), /real calendar date/);
  assert.throws(() => validate_meal_type('brunch'), /Meal type/);
});

test('nutrition foods can be created, searched, and archived without removing old data', async () => {
  const db = new FakeD1();
  const yogurt = await create_nutrition_food(db, 'test-user', {
    name: 'Greek Yogurt',
    brand: 'North Star',
    serving_amount: 170,
    serving_unit: 'g',
    calories: 120,
    protein_g: 18,
    carbs_g: 6,
    fat_g: 0,
  }, NOW);

  assert.equal(yogurt.normalized_name, 'greek yogurt');
  assert.equal((await list_nutrition_foods(db, 'test-user', { q: 'greek' })).length, 1);

  await archive_nutrition_food(db, 'test-user', yogurt.id, NOW);
  assert.equal((await list_nutrition_foods(db, 'test-user')).length, 0);
  assert.equal((await list_nutrition_foods(db, 'test-user', { include_archived: true })).length, 1);
});

test('nutrition log snapshots saved food macros and aggregates daily totals', async () => {
  const db = new FakeD1();
  const oats = await create_nutrition_food(db, 'test-user', {
    name: 'Oats',
    serving_unit: 'serving',
    calories: 150,
    protein_g: 5,
    carbs_g: 27,
    fat_g: 3,
  }, NOW);

  const entry = await create_nutrition_log_entry(db, 'test-user', {
    food_id: oats.id,
    entry_date: '2026-06-22',
    meal_type: 'breakfast',
    serving_quantity: 2,
  }, NOW);

  assert.equal(entry.food_name, 'Oats');
  assert.equal(entry.calories, 300);
  assert.equal(entry.protein_g, 10);

  const manual = await create_nutrition_log_entry(db, 'test-user', {
    entry_date: '2026-06-22',
    meal_type: 'snack',
    food_name: 'Apple',
    serving_quantity: 1,
    calories: 95,
    protein_g: 0,
    carbs_g: 25,
    fat_g: 0,
  }, NOW);

  const entries = await list_nutrition_log_entries(db, 'test-user', { date: '2026-06-22' });
  assert.deepEqual(entries.map((item) => item.food_name), ['Oats', 'Apple']);
  assert.equal(nutrition_totals_for_entries(entries).calories, 395);
  assert.equal(manual.food_id, null);
});

test('meal plans copy planned items into logs once when marked eaten', async () => {
  const db = new FakeD1();
  const rice = await create_nutrition_food(db, 'test-user', {
    name: 'Rice Bowl',
    serving_unit: 'bowl',
    calories: 420,
    protein_g: 18,
    carbs_g: 58,
    fat_g: 12,
  }, NOW);
  const plan = await create_nutrition_meal_plan(db, 'test-user', {
    plan_date: '2026-06-23',
    meal_type: 'lunch',
    title: 'Work lunch',
    items: [{ food_id: rice.id, serving_quantity: 1 }],
  }, NOW);

  assert.equal(plan.items.length, 1);
  assert.equal(plan.items[0].food_name, 'Rice Bowl');

  const eaten = await mark_meal_plan_eaten(db, 'test-user', plan.id, NOW);
  assert.equal(eaten.plan.status, 'eaten');
  assert.equal(eaten.created_log_entries.length, 1);
  assert.equal(eaten.created_log_entries[0].source, 'meal_plan');

  const second = await mark_meal_plan_eaten(db, 'test-user', plan.id, NOW);
  assert.equal(second.created_log_entries.length, 0);

  const entries = await list_nutrition_log_entries(db, 'test-user', { date: '2026-06-23' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].food_name, 'Rice Bowl');
});

test('nutrition records are scoped by user', async () => {
  const db = new FakeD1();
  await create_nutrition_food(db, 'user-a', { name: 'Banana', calories: 100, protein_g: 1, carbs_g: 27, fat_g: 0 }, NOW);
  await create_nutrition_food(db, 'user-b', { name: 'Eggs', calories: 140, protein_g: 12, carbs_g: 1, fat_g: 10 }, NOW);

  assert.deepEqual((await list_nutrition_foods(db, 'user-a')).map((food) => food.name), ['Banana']);
  assert.deepEqual((await list_nutrition_foods(db, 'user-b')).map((food) => food.name), ['Eggs']);

  assert.deepEqual(await list_nutrition_meal_plans(db, 'user-a', { date: '2026-06-22' }), []);
});
