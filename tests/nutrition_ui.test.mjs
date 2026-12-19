import assert from 'node:assert/strict';
import test from 'node:test';
import { nutrition_day } from '../public/js/nutrition_utils.js';

import {
  format_nutrition_number,
  meal_type_label,
  nutrition_totals_summary,
} from '../public/js/nutrition.js';

test('nutrition UI helpers format meal labels and macro totals', () => {
  assert.equal(meal_type_label('breakfast'), 'Breakfast');
  assert.equal(meal_type_label('snack'), 'Snack');
  assert.equal(format_nutrition_number(120), '120');
  assert.equal(format_nutrition_number(12.34), '12.3');
  assert.deepEqual(nutrition_totals_summary({
    calories: '250',
    protein_g: '20',
    carbs_g: '30',
    fat_g: '8',
  }), {
    calories: 250,
    protein_g: 20,
    carbs_g: 30,
    fat_g: 8,
  });
});

test('planned foods count at mealtime, excluding skips and meals already copied into logs', () => {
  const date = '2026-12-20';
  const snack = { plan_date: date, plan_time: '15:00', status: 'planned', items: [{ calories: 105 }, { calories: 62 }] };
  const plans = [snack, { ...snack, status: 'skipped' }, { ...snack, status: 'eaten' }];
  const logs = [{ entry_date: date, entry_time: '12:00', calories: 300 }];
  const before = nutrition_day(plans, logs, { date, time: '14:59' });
  assert.equal(before.consumed.calories, 300);
  assert.equal(before.projected.calories, 467);
  assert.equal(nutrition_day(plans, logs, { date, time: '15:00' }).consumed.calories, 467);
  assert.equal(snack.status, 'planned');
});
