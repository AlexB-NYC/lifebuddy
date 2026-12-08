import assert from 'node:assert/strict';
import test from 'node:test';
import { personal_sections } from '../functions/_lib/reader_personal.mjs';
import { reader_fixture } from './reader_fixture.mjs';
import { seed_personal } from './reader_personal_fixture.mjs';

test('personal reader pages select owned records and suppress foreign references and diagnostics', async (t) => {
  const { db, sqlite, close } = reader_fixture();
  t.after(close);
  seed_personal(sqlite);
  sqlite.exec('PRAGMA query_only = ON');
  const records = {};
  for (const [slug, section] of Object.entries(personal_sections)) {
    const owner_id = 'sample-owner';
    const rows = section.read
      ? await section.read(db, owner_id, new URL('https://preview.example/reader'), 1)
      : (await db.prepare(`SELECT ${section.fields} FROM ${section.from}
          WHERE ${section.where} ORDER BY ${section.order} LIMIT 51`).bind(owner_id).all()).results;
    assert(rows.length > 0, slug);
    assert.doesNotMatch(JSON.stringify(rows), /sample-other|private-object-key|excluded diagnostic/, slug);
    records[slug] = rows;
  }

  assert.equal(records['workout-blocks'][0].referenced_workout_id, null);
  assert.equal(records['workout-items'][0].exercise_id, null);
  assert.equal(records['workout-exercises'][0].exercise_id, null);
  assert.equal(records['scheduled-workouts'][0].workout_id, null);
  assert.equal(records['food-log'][0].food_id, null);
  assert.equal(records['meal-plan-items'][0].food_id, null);
  assert.equal(records['nutrition-totals'][0].calories, 1);
  assert.deepEqual(records.conjugations.map(row => row.parent_card_id), [4101]);
  assert(records.conjugations[0].forms.some(form => form.front === 'tengo'));
  assert.deepEqual(records['conjugation-progress'].map(row => row.flash_card_id), [4101]);
  assert.equal(records['algebra-progress'][0].category, 1);
  assert.equal(records['algebra-chapters'].length, 9);
  assert.equal(records['algebra-chapters'].filter(row => row.unlocked).length, 1);
  assert.equal(records['account-activity'].length, 1);
  assert.equal(records['account-activity'][0].operation, 'telegram.journal.create.success');
});
