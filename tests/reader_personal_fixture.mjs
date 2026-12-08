// Two synthetic accounts with deliberately cross-linked exercises, workouts and
// foods. A missing/foreign reference must never add another person's record.
export function seed_personal(sqlite, owner_id = 'sample-owner', other_id = 'sample-other') {
  function insert(table, fields) {
    const keys = Object.keys(fields);
    const placeholders = keys.map(() => '?').join(', ');
    sqlite.prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`).run(...Object.values(fields));
  }

  const ids = [4101, 4102];
  const owners = [owner_id, other_id];
  const date = '2026-10-01';
  const timestamp = date + 'T12:00:00.000Z';
  const timestamps = { created_at: timestamp, updated_at: timestamp };
  sqlite.exec('BEGIN; PRAGMA defer_foreign_keys = ON;');
  try {
    for (const [index, id] of ids.entries()) {
      const user_id = owners[index];
      const owner = { user_id };
      const other = ids[1 - index];
      const name = user_id + ' example';
      insert('fitness_exercises', { id, ...owner, name, normalized_name: name });
      insert('fitness_workouts', { id, ...owner, name, notes: name });
      insert('fitness_workout_blocks', {
        id, workout_id: id, position: 1, block_type: 'workout_ref', referenced_workout_id: other, notes: name,
      });
      insert('fitness_workout_block_items', { id, block_id: id, position: 1, exercise_id: other, notes: name });
      insert('fitness_workout_exercises', {
        id, workout_id: id, exercise_id: other, position: 1, sets: 1, reps: 2, notes: name,
      });
      insert('fitness_scheduled_workouts', {
        id, ...owner, workout_id: other, scheduled_date: date, start_time: '10:00', notes: name,
      });
      insert('nutrition_foods', { id, ...owner, name, normalized_name: name, ...timestamps });
      insert('nutrition_log_entries', {
        id, ...owner, food_id: other, entry_date: date, meal_type: 'snack', food_name: name,
        notes: name, calories: index + 1, ...timestamps,
      });
      insert('nutrition_meal_plans', {
        id, ...owner, plan_date: date, meal_type: 'snack', title: name, notes: name, ...timestamps,
      });
      insert('nutrition_meal_plan_items', { id, plan_id: id, food_id: other, food_name: name, notes: name, ...timestamps });
      insert('knowledge_flash_cards', { id, ...owner, subject: 'spanish', front: 'tener', back: name, conjugations_unlocked: 1 });
      insert('knowledge_flash_card_conjugation_progress', { flash_card_id: id, tense: 'present', person: 'yo', direction: 'normal' });
      const algebra = { ...owner, subject: 'algebra' };
      const concept_id = 'algebra_1_1_order_operations';
      insert('knowledge_mathematics_progress', { ...algebra, concept_id, category: index + 1 });
      insert('knowledge_mathematics_subject_progress', { ...algebra, unlocked_chapter: index + 1 });
      insert('knowledge_mathematics_attempts', { ...algebra, attempt_id: name, concept_id, seed: 1, result: 'correct' });
      insert('user_files', {
        id: `f0000000-0000-4000-8000-00000000${id}`, ...owner,
        storage_key: `users/${user_id}/f0000000-0000-4000-8000-00000000${id}/text.txt`, original_filename: name + '.txt',
        safe_filename: 'text.txt', content_type: 'text/plain', size_bytes: 5, ...timestamps,
      });
      insert('platform_operation_logs', {
        id, ...owner, source: 'journal', operation: 'telegram.journal.create.success',
        message: 'excluded diagnostic message', details_json: '{"text":"excluded diagnostic payload"}',
      });
    }
    insert('knowledge_spanish_conjugation_overrides', { infinitive: 'tener', tense: 'present', person: 'yo', form: 'tengo' });
    sqlite.exec('COMMIT');
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}
