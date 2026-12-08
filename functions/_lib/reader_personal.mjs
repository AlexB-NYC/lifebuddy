import { algebra_chapters, algebra_concepts } from '../../public/js/mathematics/catalog.js';
import { load_conjugation_overrides } from './spanish_conjugation_repository.mjs';
import { generate_spanish_conjugations, get_spanish_verb } from './spanish_conjugations.mjs';

function section(label, from, fields, order, where = 'user_id = ?1') {
  return { label, from, fields, order, where };
}

async function conjugations(db, owner_id, url, page) {
  const { results } = await db.prepare(`
    SELECT id, front, conjugations_unlocked, inverse_conjugations_unlocked
    FROM knowledge_flash_cards WHERE user_id = ?1 AND subject = 'spanish'
      AND (conjugations_unlocked = 1 OR inverse_conjugations_unlocked = 1)
    ORDER BY id LIMIT 51 OFFSET ?2
  `).bind(owner_id, (page - 1) * 50).all();
  const verbs = results.map(row => get_spanish_verb(row.front)?.infinitive);
  const overrides = await load_conjugation_overrides(db, verbs.filter(Boolean));
  return results.map((row, i) => ({
    parent_card_id: row.id,
    infinitive: row.front,
    normal_unlocked: Boolean(row.conjugations_unlocked),
    inverse_unlocked: Boolean(row.inverse_conjugations_unlocked),
    forms: generate_spanish_conjugations(verbs[i], overrides.get(verbs[i])),
  }));
}

// The normal mathematics GET writes chapter unlocks. Read saved progress and
// apply the same defaults that the practice screen shows for unstarted concepts.
async function algebra_progress(db, owner_id, url, page) {
  const start = (page - 1) * 50;
  const catalog = algebra_concepts.slice(start, start + 51);
  if (!catalog.length) return [];
  const { results } = await db.prepare(`
    SELECT concept_id, category, correct_streak, incorrect_streak FROM knowledge_mathematics_progress
    WHERE user_id = ?1 AND subject = 'algebra' AND concept_id IN (SELECT value FROM json_each(?2))
  `).bind(owner_id, JSON.stringify(catalog.map(concept => concept.id))).all();
  const progress = new Map(results.map(row => [row.concept_id, row]));
  return catalog.map(({ id, chapter, section, title }) => ({
    chapter, section, title, concept_id: id, category: 0, correct_streak: 0, incorrect_streak: 0,
    ...progress.get(id),
  }));
}

async function chapters(db, owner_id, url, page) {
  if (page !== 1) return [];
  const saved = await db.prepare(`
    SELECT unlocked_chapter FROM knowledge_mathematics_subject_progress
    WHERE user_id = ?1 AND subject = 'algebra'
  `).bind(owner_id).first();
  return algebra_chapters.map(({ id, title, pdf_url }) => ({
    chapter: id, title, unlocked: id <= (saved?.unlocked_chapter || 1),
    pdf_url: '/reader/references/' + pdf_url.split('/').pop(),
  }));
}

const nutrients = 'calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg';

// Platform logs include unstructured Telegram text, parser details and system
// events. Only known operation names and structured metadata on owned rows are
// appropriate here. Historical and future event payloads stay private.
const log_operations = [
  'telegram.command.detected', 'telegram.command.handled', 'telegram.command.unknown',
  'telegram.finance.create.error', 'telegram.finance.create.start', 'telegram.finance.create.success',
  'telegram.finance.matched', 'telegram.finance.parse_failed',
  'telegram.journal.create.error', 'telegram.journal.create.start', 'telegram.journal.create.success',
  'telegram.parser.error', 'telegram.parser.result', 'telegram.parser.route', 'telegram.pending.matched',
  'telegram.route.selected', 'telegram.workout.lookup', 'telegram.workout.matched',
  'telegram.workout.parse.result', 'telegram.workout.parse.start',
  'telegram.workout.schedule.error', 'telegram.workout.schedule.start', 'telegram.workout.schedule.success',
];
const safe_log_operations = log_operations.map(operation => "'" + operation + "'").join(', ');

export const personal_sections = {
  exercises: section('Fitness · Exercises', 'fitness_exercises',
    `id, name, is_default, show_reps, show_duration, show_distance, show_sets, show_delta,
     default_reps, default_duration_seconds, default_distance_value, default_distance_unit, default_sets,
     default_reps_delta, default_duration_delta_seconds, default_distance_delta_value, created_at, updated_at`,
    'name COLLATE NOCASE, id'),
  workouts: section('Fitness · Workouts', 'fitness_workouts',
    'id, name, notes, archived_at, created_at, updated_at', 'name COLLATE NOCASE, id'),
  'workout-blocks': section('Fitness · Workout blocks',
    `fitness_workout_blocks b JOIN fitness_workouts w ON w.id = b.workout_id
     LEFT JOIN fitness_workouts ref ON ref.id = b.referenced_workout_id AND ref.user_id = w.user_id`,
    `b.id, w.id AS workout_id, w.name AS workout, b.position, b.block_type, b.name, b.repeat_count,
     b.variation_mode, ref.id AS referenced_workout_id, ref.name AS referenced_workout,
     b.notes, b.created_at, b.updated_at`,
    'w.id, b.position, b.id', 'w.user_id = ?1'),
  'workout-items': section('Fitness · Workout block exercises',
    `fitness_workout_block_items i JOIN fitness_workout_blocks b ON b.id = i.block_id
     JOIN fitness_workouts w ON w.id = b.workout_id
     LEFT JOIN fitness_exercises e ON e.id = i.exercise_id AND e.user_id = w.user_id`,
    `i.id, w.id AS workout_id, w.name AS workout, b.id AS block_id, i.round_number, i.position,
     e.id AS exercise_id, e.name AS exercise, i.reps, i.duration_seconds, i.distance_value, i.distance_unit,
     i.sets, i.reps_delta, i.duration_delta_seconds, i.distance_delta_value, i.notes, i.created_at, i.updated_at`,
    'w.id, b.position, b.id, i.round_number, i.position, i.id', 'w.user_id = ?1'),
  'workout-exercises': section('Fitness · Legacy workout exercises',
    `fitness_workout_exercises x JOIN fitness_workouts w ON w.id = x.workout_id
     LEFT JOIN fitness_exercises e ON e.id = x.exercise_id AND e.user_id = w.user_id`,
    `x.id, w.id AS workout_id, w.name AS workout, e.id AS exercise_id, e.name AS exercise,
     x.position, x.sets, x.reps, x.notes, x.created_at, x.updated_at`,
    'w.id, x.position, x.id', 'w.user_id = ?1'),
  'scheduled-workouts': section('Fitness · Scheduled and completed workouts',
    'fitness_scheduled_workouts s LEFT JOIN fitness_workouts w ON w.id = s.workout_id AND w.user_id = s.user_id',
    `s.id, w.id AS workout_id, w.name AS workout, s.scheduled_date, s.start_time, s.duration_minutes,
     s.notes, s.completed_at, s.created_at, s.updated_at`,
    's.scheduled_date DESC, s.start_time, s.id', 's.user_id = ?1'),
  foods: section('Nutrition · Foods', 'nutrition_foods',
    `id, name, brand, serving_amount, serving_unit, ${nutrients}, notes, source, archived_at, created_at, updated_at`,
    'name COLLATE NOCASE, id'),
  'food-log': section('Nutrition · Food log',
    'nutrition_log_entries n LEFT JOIN nutrition_foods f ON f.id = n.food_id AND f.user_id = n.user_id',
    `n.id, n.entry_date, n.meal_type, f.id AS food_id, n.food_name, n.serving_quantity, n.serving_unit,
     n.calories, n.protein_g, n.carbs_g, n.fat_g, n.fiber_g, n.sugar_g, n.sodium_mg, n.notes, n.source,
     n.created_at, n.updated_at`,
    'n.entry_date DESC, n.id', 'n.user_id = ?1'),
  'nutrition-totals': section('Nutrition · Daily totals',
    `(SELECT user_id, entry_date, SUM(calories) AS calories, SUM(protein_g) AS protein_g,
      SUM(carbs_g) AS carbs_g, SUM(fat_g) AS fat_g, TOTAL(fiber_g) AS fiber_g,
      TOTAL(sugar_g) AS sugar_g, TOTAL(sodium_mg) AS sodium_mg
      FROM nutrition_log_entries WHERE user_id = ?1 GROUP BY user_id, entry_date) totals`,
    'entry_date, ' + nutrients, 'entry_date DESC'),
  'meal-plans': section('Nutrition · Meal plans', 'nutrition_meal_plans',
    'id, plan_date, meal_type, title, notes, status, eaten_at, created_at, updated_at', 'plan_date DESC, id'),
  'meal-plan-items': section('Nutrition · Meal plan items',
    `nutrition_meal_plan_items i JOIN nutrition_meal_plans p ON p.id = i.plan_id
     LEFT JOIN nutrition_foods f ON f.id = i.food_id AND f.user_id = p.user_id`,
    `i.id, p.id AS plan_id, p.title AS plan, p.plan_date, i.position, f.id AS food_id, i.food_name,
     i.serving_quantity, i.serving_unit, i.calories, i.protein_g, i.carbs_g, i.fat_g, i.fiber_g,
     i.sugar_g, i.sodium_mg, i.notes, i.created_at, i.updated_at`,
    'p.plan_date DESC, p.id, i.position, i.id', 'p.user_id = ?1'),
  'flash-cards': section('Knowledge · Flash cards', 'knowledge_flash_cards',
    `id, subject, front, back, snooze_stage, snoozed_until, snoozed_forever, last_snooze_option,
     conjugations_unlocked, inverse_snooze_stage, inverse_snoozed_until, inverse_snoozed_forever,
     inverse_last_snooze_option, inverse_conjugations_unlocked`, 'subject, id'),
  conjugations: { label: 'Knowledge · Unlocked Spanish conjugations', read: conjugations },
  'conjugation-progress': section('Knowledge · Conjugation progress',
    'knowledge_flash_card_conjugation_progress p JOIN knowledge_flash_cards c ON c.id = p.flash_card_id',
    `p.flash_card_id, c.front AS infinitive, p.tense, p.person, p.direction, p.snooze_stage,
     p.snoozed_until, p.snoozed_forever, p.last_snooze_option`,
    'p.flash_card_id, p.tense, p.person, p.direction', 'c.user_id = ?1'),
  'algebra-progress': { label: 'Knowledge · Algebra concept progress', read: algebra_progress },
  'algebra-chapters': { label: 'Knowledge · Algebra chapters and textbooks', read: chapters },
  'math-attempts': section('Knowledge · Mathematics practice history', 'knowledge_mathematics_attempts',
    'subject, concept_id, attempt_id, seed, result', 'subject, concept_id, attempt_id'),
  files: section('My Files · Uploads and text notes', 'user_files',
    'id, original_filename AS name, content_type, size_bytes, source, created_at, updated_at',
    'created_at DESC, id', "user_id = ?1 AND status = 'active'"),
  'account-activity': section('Platform logs · Account activity', 'platform_operation_logs',
    `created_at,
     CASE WHEN level IN ('debug','info','warn','error') THEN level ELSE 'other' END AS level,
     CASE WHEN source IN ('journal','telegram','finance','workout','calendar','api','db') THEN source ELSE 'other' END AS source,
     CASE WHEN operation IN (${safe_log_operations}) THEN operation ELSE 'other' END AS operation`, 'id DESC'),
};
