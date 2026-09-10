import { algebra_chapters, algebra_concepts, generate_problem } from '../../public/js/mathematics/catalog.js';
import { grade_problem } from '../../public/js/mathematics/core.js';

const concepts_by_id = new Map(algebra_concepts.map((concept) => [concept.id, concept]));
const chapter_requirements = JSON.stringify(algebra_concepts.map(({ id, chapter }) => ({ id, chapter })));
const attempt_id_pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalize_mathematics_subject(value) {
  if (typeof value !== 'string' || value.trim().toLowerCase() !== 'algebra') {
    throw new Error('Mathematics subject must be algebra.');
  }
  return 'algebra';
}

function unlock_statement(db, user_id, subject) {
  // Check the currently unlocked chapter and any later completed chapters.
  // Earlier demotions must neither relock a chapter nor block future unlocks.
  return db.prepare(`
    WITH current_unlock AS (
      SELECT COALESCE((
        SELECT unlocked_chapter FROM knowledge_mathematics_subject_progress
        WHERE user_id = ?1 AND subject = ?2
      ), 1) AS unlocked_chapter
    ), requirements AS (
      SELECT json_extract(value, '$.id') AS concept_id,
        CAST(json_extract(value, '$.chapter') AS INTEGER) AS chapter
      FROM json_each(?3)
    ), mastery AS (
      SELECT requirements.chapter,
        MIN(COALESCE(progress.category, 0)) >= 3 AS memorized
      FROM requirements
      LEFT JOIN knowledge_mathematics_progress AS progress
        ON progress.user_id = ?1 AND progress.subject = ?2
          AND progress.concept_id = requirements.concept_id
      GROUP BY requirements.chapter
    )
    INSERT INTO knowledge_mathematics_subject_progress (user_id, subject, unlocked_chapter)
    SELECT ?1, ?2, COALESCE((
      SELECT MIN(chapter) FROM mastery, current_unlock
      WHERE chapter >= current_unlock.unlocked_chapter AND memorized = 0
    ), ?4)
    ON CONFLICT (user_id, subject) DO UPDATE SET
      unlocked_chapter = MAX(unlocked_chapter, excluded.unlocked_chapter)
  `).bind(user_id, subject, chapter_requirements, algebra_chapters.length);
}

function state_statements(db, user_id, subject) {
  return [
    db.prepare(`
      SELECT concept_id, category, correct_streak, incorrect_streak
      FROM knowledge_mathematics_progress
      WHERE user_id = ?1 AND subject = ?2 ORDER BY concept_id
    `).bind(user_id, subject),
    db.prepare(`
      SELECT unlocked_chapter FROM knowledge_mathematics_subject_progress
      WHERE user_id = ?1 AND subject = ?2
    `).bind(user_id, subject),
  ];
}

function state_result(subject, results) {
  return {
    subject,
    progress: results[0].results || [],
    unlocked_chapter: results[1].results?.[0]?.unlocked_chapter || 1,
  };
}

export async function get_mathematics_progress(db, user_id, requested_subject) {
  const subject = normalize_mathematics_subject(requested_subject);
  const results = await db.batch([
    unlock_statement(db, user_id, subject),
    ...state_statements(db, user_id, subject),
  ]);
  return state_result(subject, results.slice(1));
}

function validate_attempt(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid mathematics result payload.');
  }
  const subject = normalize_mathematics_subject(payload.subject);
  if (typeof payload.attempt_id !== 'string' || !attempt_id_pattern.test(payload.attempt_id)) {
    throw new Error('Attempt ID must be a UUID.');
  }
  const concept = concepts_by_id.get(payload.concept_id);
  if (!concept) throw new Error('Unknown algebra concept.');
  if (!Number.isInteger(payload.seed) || payload.seed < 0 || payload.seed > 0xffffffff) {
    throw new Error('Problem seed must be an unsigned 32-bit integer.');
  }
  if (!['answer', 'solution'].includes(payload.action)) {
    throw new Error('Result action must be answer or solution.');
  }
  if (payload.action === 'answer' && (!payload.answers || typeof payload.answers !== 'object'
    || Array.isArray(payload.answers) || Object.values(payload.answers).some((answer) => typeof answer !== 'string'))) {
    throw new Error('Answers must be an object containing text values.');
  }
  return { subject, concept, attempt_id: payload.attempt_id.toLowerCase() };
}

function receipt_statement(db, user_id, subject, attempt_id) {
  return db.prepare(`
    SELECT concept_id, seed, result FROM knowledge_mathematics_attempts
    WHERE user_id = ?1 AND subject = ?2 AND attempt_id = ?3
  `).bind(user_id, subject, attempt_id);
}

function check_receipt(receipt, payload) {
  if (receipt.concept_id !== payload.concept_id || receipt.seed !== payload.seed) {
    throw new Error('Attempt ID already belongs to a different problem.');
  }
}

export async function record_mathematics_result(db, user_id, payload) {
  const { subject, concept, attempt_id } = validate_attempt(payload);
  const state = await get_mathematics_progress(db, user_id, subject);
  if (concept.chapter > state.unlocked_chapter) throw new Error('This chapter is still locked.');
  const existing_receipt = await receipt_statement(db, user_id, subject, attempt_id).first();
  if (existing_receipt) {
    check_receipt(existing_receipt, payload);
    const latest_state = await get_mathematics_progress(db, user_id, subject);
    return { ...latest_state, status: existing_receipt.result, duplicate: true };
  }

  // Regenerate and grade on the server; a client cannot submit its own verdict.
  const verdict = payload.action === 'solution'
    ? { status: 'incorrect', message: 'The worked solution counts as one incorrect answer.' }
    : grade_problem(generate_problem(concept.id, payload.seed), payload.answers);
  if (verdict.status === 'invalid') return { ...state, ...verdict };
  if (!['correct', 'incorrect'].includes(verdict.status)) throw new Error('Unable to check this answer.');

  // D1 batches execute sequentially in one transaction. changes() refers to the
  // immediately preceding receipt INSERT, so only its winning request advances
  // progress. Progress and permanent unlocks commit together, even with retries
  // or concurrent tabs. No generated problem or submitted answer is stored.
  const results = await db.batch([
    db.prepare(`
      INSERT INTO knowledge_mathematics_attempts (user_id, subject, attempt_id, concept_id, seed, result)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      ON CONFLICT (user_id, subject, attempt_id) DO NOTHING
    `).bind(user_id, subject, attempt_id, concept.id, payload.seed, verdict.status),
    db.prepare(`
      INSERT INTO knowledge_mathematics_progress
        (user_id, subject, concept_id, category, correct_streak, incorrect_streak)
      SELECT ?1, ?2, ?3, 0, CASE WHEN ?4 = 'correct' THEN 1 ELSE 0 END,
        CASE WHEN ?4 = 'incorrect' THEN 1 ELSE 0 END
      WHERE changes() = 1
      ON CONFLICT (user_id, subject, concept_id) DO UPDATE SET
        category = CASE
          WHEN ?4 = 'correct' AND correct_streak = 2 THEN MIN(category + 1, 5)
          WHEN ?4 = 'incorrect' AND incorrect_streak = 2 THEN MAX(category - 1, 0)
          ELSE category END,
        correct_streak = CASE
          WHEN ?4 = 'correct' AND correct_streak < 2 THEN correct_streak + 1 ELSE 0 END,
        incorrect_streak = CASE
          WHEN ?4 = 'incorrect' AND incorrect_streak < 2 THEN incorrect_streak + 1 ELSE 0 END
    `).bind(user_id, subject, concept.id, verdict.status),
    unlock_statement(db, user_id, subject),
    ...state_statements(db, user_id, subject),
    receipt_statement(db, user_id, subject, attempt_id),
  ]);
  const receipt = results[5].results[0];
  check_receipt(receipt, payload);
  const duplicate = Number(results[0].meta?.changes) === 0;
  return {
    ...state_result(subject, results.slice(3, 5)),
    status: receipt.result,
    ...(duplicate ? { duplicate: true } : verdict.message ? { message: verdict.message } : {}),
  };
}
