import { validate_fitness_date } from './fitness_repository.mjs';

export async function list_weight_entries(db, user_id) {
  const { results } = await db.prepare(`
    SELECT id, entry_date, weight_kg FROM weight_entries
    WHERE user_id = ?1 ORDER BY entry_date, id
  `).bind(user_id).all();
  return results;
}

export async function create_weight_entry(db, user_id, { entry_date, weight_kg }) {
  if (typeof entry_date !== 'string') throw new Error('Date is required.');
  validate_fitness_date(entry_date, 'Date');
  if (!Number.isFinite(weight_kg) || weight_kg <= 0) throw new Error('Weight must be a positive number.');
  const { meta } = await db.prepare(`
    INSERT INTO weight_entries (user_id, entry_date, weight_kg)
    VALUES (?1, ?2, ?3)
  `).bind(user_id, entry_date, weight_kg).run();
  return { id: meta.last_row_id, entry_date, weight_kg };
}

export async function delete_weight_entry(db, user_id, id) {
  const entry_id = Number(id);
  if (!Number.isSafeInteger(entry_id) || entry_id < 1) throw new Error('Invalid weight entry ID.');
  const { meta } = await db.prepare(`
    DELETE FROM weight_entries WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, entry_id).run();
  return meta.changes ? { id: entry_id } : null;
}
