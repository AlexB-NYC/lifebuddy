import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { algebra_concepts, generate_problem } from '../public/js/mathematics/catalog.js';
import { get_mathematics_progress, record_mathematics_result } from '../functions/_lib/mathematics_repository.mjs';

const migration = readFileSync(new URL('../migrations/0041_mathematics_progress.sql', import.meta.url), 'utf8');

function create_database(context) {
  const sqlite = new DatabaseSync(':memory:');
  context.after(() => sqlite.close());
  sqlite.exec(migration);
  const db = {
    fail_at: -1,
    prepare(sql) {
      return { bind(...values) {
        assert.ok(values.length <= 100, 'stay within the D1 parameter limit');
        return {
          sql, values,
          async first() { return sqlite.prepare(sql).get(...values) || null; },
        };
      } };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(({ sql, values }, index) => {
          if (index === db.fail_at) throw new Error('simulated transaction failure');
          const statement = sqlite.prepare(sql);
          if (statement.columns().length) return { results: statement.all(...values).map((row) => ({ ...row })), meta: {} };
          const result = statement.run(...values);
          return { results: [], meta: { changes: Number(result.changes) } };
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { db, sqlite };
}

const first_concept = algebra_concepts.find((concept) => concept.chapter === 1);
const second_concept = algebra_concepts.find((concept) => concept.chapter === 1 && concept.id !== first_concept.id);

function payload(concept = first_concept, fields = {}) {
  return { subject: 'algebra', attempt_id: randomUUID(), concept_id: concept.id, seed: 42, action: 'solution', ...fields };
}

function correct_payload(concept = first_concept, fields = {}) {
  const attempt = payload(concept, { action: 'answer', ...fields });
  const problem = generate_problem(attempt.concept_id, attempt.seed);
  attempt.answers = Object.fromEntries(problem.fields.map((field) => [field.id, String(field.expected)]));
  return attempt;
}

function progress_for(state, concept = first_concept) {
  return state.progress.find((row) => row.concept_id === concept.id)
    || { concept_id: concept.id, category: 0, correct_streak: 0, incorrect_streak: 0 };
}

function seed_progress(sqlite, concept, fields = {}, user_id = 'alex') {
  const row = { category: 0, correct_streak: 0, incorrect_streak: 0, ...fields };
  sqlite.prepare(`INSERT INTO knowledge_mathematics_progress
    (user_id, subject, concept_id, category, correct_streak, incorrect_streak)
    VALUES (?, 'algebra', ?, ?, ?, ?)
    ON CONFLICT (user_id, subject, concept_id) DO UPDATE SET
      category = excluded.category, correct_streak = excluded.correct_streak,
      incorrect_streak = excluded.incorrect_streak`)
    .run(user_id, concept.id, row.category, row.correct_streak, row.incorrect_streak);
}

test('migration matches documented tables and stores no generated content', (context) => {
  const { sqlite } = create_database(context);
  const documented = new DatabaseSync(':memory:');
  context.after(() => documented.close());
  const schema = readFileSync(new URL('../docs/database_schema.sql', import.meta.url), 'utf8');
  for (const table of ['knowledge_mathematics_progress', 'knowledge_mathematics_subject_progress', 'knowledge_mathematics_attempts']) {
    const statement = schema.match(new RegExp(`CREATE TABLE ${table}\\s*\\([^;]+;`));
    assert.ok(statement, table);
    documented.exec(statement[0]);
    assert.deepEqual(documented.prepare(`PRAGMA table_info(${table})`).all(), sqlite.prepare(`PRAGMA table_info(${table})`).all());
  }
  assert.deepEqual(sqlite.prepare('PRAGMA table_info(knowledge_mathematics_attempts)').all().map((row) => row.name),
    ['user_id', 'subject', 'attempt_id', 'concept_id', 'seed', 'result']);
});

test('streaks survive interleaved concepts, promote every three correct, and clear the opposite streak', async (context) => {
  const { db } = create_database(context);
  assert.deepEqual(await get_mathematics_progress(db, 'alex', 'Algebra'), { subject: 'algebra', progress: [], unlocked_chapter: 1 });
  let state;
  for (let index = 0; index < 9; index += 1) {
    state = await record_mathematics_result(db, 'alex', correct_payload());
    assert.equal(state.status, 'correct');
    assert.equal(progress_for(state).category, Math.floor((index + 1) / 3));
    assert.equal(progress_for(state).correct_streak, (index + 1) % 3);
    await record_mathematics_result(db, 'alex', payload(second_concept));
  }
  assert.equal(progress_for(state).category, 3);
  for (let index = 0; index < 3; index += 1) state = await record_mathematics_result(db, 'alex', payload());
  assert.deepEqual(progress_for(state), { concept_id: first_concept.id, category: 2, correct_streak: 0, incorrect_streak: 0 });
  state = await record_mathematics_result(db, 'alex', correct_payload());
  assert.equal(progress_for(state).correct_streak, 1);
  state = await record_mathematics_result(db, 'alex', payload());
  assert.equal(progress_for(state).correct_streak, 0);
  assert.equal(progress_for(state).incorrect_streak, 1);
  state = await record_mathematics_result(db, 'alex', correct_payload());
  assert.equal(progress_for(state).incorrect_streak, 0);
  assert.equal(progress_for(state).correct_streak, 1);
});

test('Learning and Known are bounded and boundary streaks reset after three', async (context) => {
  const { db, sqlite } = create_database(context);
  seed_progress(sqlite, first_concept, { incorrect_streak: 2 });
  let result = await record_mathematics_result(db, 'alex', payload());
  assert.equal(progress_for(result).category, 0);
  assert.equal(progress_for(result).incorrect_streak, 0);
  seed_progress(sqlite, first_concept, { category: 4, correct_streak: 2 });
  result = await record_mathematics_result(db, 'alex', correct_payload());
  assert.equal(progress_for(result).category, 5);
  assert.equal(progress_for(result).correct_streak, 0);
  for (let index = 0; index < 3; index += 1) result = await record_mathematics_result(db, 'alex', correct_payload());
  assert.equal(progress_for(result).category, 5);
  assert.equal(progress_for(result).correct_streak, 0);
});

test('solution reveals and duplicate retries contribute one result, including concurrent submissions', async (context) => {
  const { db, sqlite } = create_database(context);
  const attempt = payload();
  const results = await Promise.all(Array.from({ length: 8 }, () => record_mathematics_result(db, 'alex', attempt)));
  for (const result of results) {
    assert.equal(result.status, 'incorrect');
    assert.equal(progress_for(result).incorrect_streak, 1);
  }
  assert.equal(results.filter((result) => result.duplicate).length, 7);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM knowledge_mathematics_attempts').get().count, 1);
  const retry = await record_mathematics_result(db, 'alex', correct_payload(first_concept, { attempt_id: attempt.attempt_id }));
  assert.equal(retry.status, 'incorrect');
  assert.equal(retry.duplicate, true);
  assert.equal(progress_for(retry).incorrect_streak, 1);
  await assert.rejects(record_mathematics_result(db, 'alex', { ...attempt, seed: 43 }), /different problem/);
  const correct_attempt = correct_payload();
  const correct = await record_mathematics_result(db, 'alex', correct_attempt);
  const reveal = await record_mathematics_result(db, 'alex', { ...correct_attempt, action: 'solution' });
  assert.equal(reveal.status, 'correct');
  assert.equal(reveal.duplicate, true);
  assert.deepEqual(reveal.progress, correct.progress);
});

test('concurrent distinct attempts all advance without lost updates', async (context) => {
  const { db } = create_database(context);
  await Promise.all(Array.from({ length: 9 }, () => record_mathematics_result(db, 'alex', correct_payload())));
  const state = await get_mathematics_progress(db, 'alex', 'algebra');
  assert.equal(progress_for(state).category, 3);
  assert.equal(progress_for(state).correct_streak, 0);
});

test('a retry finding a newly committed receipt returns progress after that result', async (context) => {
  const { db } = create_database(context);
  const attempt = correct_payload();
  const original_prepare = db.prepare;
  let injected = false;
  db.prepare = (sql) => {
    const prepared = original_prepare.call(db, sql);
    return { bind(...values) {
      const statement = prepared.bind(...values);
      if (sql.includes('SELECT concept_id, seed, result')) {
        const original_first = statement.first;
        statement.first = async () => {
          if (!injected) {
            injected = true;
            await record_mathematics_result(db, 'alex', attempt);
          }
          return original_first();
        };
      }
      return statement;
    } };
  };
  const retry = await record_mathematics_result(db, 'alex', attempt);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.status, 'correct');
  assert.equal(progress_for(retry).correct_streak, 1);
});

test('invalid answers leave streaks and attempt identity available for correction', async (context) => {
  const { db, sqlite } = create_database(context);
  const attempt = correct_payload();
  const invalid = await record_mathematics_result(db, 'alex', { ...attempt, answers: {} });
  assert.equal(invalid.status, 'invalid');
  assert.deepEqual(invalid.progress, []);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM knowledge_mathematics_attempts').get().count, 0);
  const corrected = await record_mathematics_result(db, 'alex', attempt);
  assert.equal(corrected.status, 'correct');
  assert.equal(progress_for(corrected).correct_streak, 1);
});

test('all chapter concepts must be Memorized; unlock survives earlier demotions and allows later chapters', async (context) => {
  const { db, sqlite } = create_database(context);
  const chapter_one = algebra_concepts.filter((concept) => concept.chapter === 1);
  const chapter_two = algebra_concepts.filter((concept) => concept.chapter === 2);
  for (const concept of chapter_one) seed_progress(sqlite, concept, { category: 3 });
  seed_progress(sqlite, first_concept, { category: 2, correct_streak: 2 });
  assert.equal((await get_mathematics_progress(db, 'alex', 'algebra')).unlocked_chapter, 1);
  await assert.rejects(record_mathematics_result(db, 'alex', payload(chapter_two[0])), /still locked/);
  let result = await record_mathematics_result(db, 'alex', correct_payload());
  assert.equal(result.unlocked_chapter, 2);
  for (let index = 0; index < 3; index += 1) result = await record_mathematics_result(db, 'alex', payload());
  assert.equal(progress_for(result).category, 2);
  assert.equal(result.unlocked_chapter, 2);
  for (const concept of chapter_two) seed_progress(sqlite, concept, { category: 3 });
  assert.equal((await get_mathematics_progress(db, 'alex', 'algebra')).unlocked_chapter, 3);
  assert.equal((await get_mathematics_progress(db, 'another-user', 'algebra')).unlocked_chapter, 1);
});

test('user progress and duplicate receipts are isolated; reading the book/state does not alter streaks', async (context) => {
  const { db } = create_database(context);
  const attempt = correct_payload();
  const first = await record_mathematics_result(db, 'alex', attempt);
  const other = await record_mathematics_result(db, 'someone-else', { ...attempt, action: 'solution' });
  assert.equal(progress_for(other).incorrect_streak, 1);
  for (let index = 0; index < 3; index += 1) {
    assert.deepEqual(await get_mathematics_progress(db, 'alex', 'algebra'), {
      subject: first.subject, progress: first.progress, unlocked_chapter: first.unlocked_chapter,
    });
  }
});

test('a failed batch rolls back both the receipt and progress', async (context) => {
  const { db, sqlite } = create_database(context);
  const original_batch = db.batch;
  db.batch = async function (statements) {
    db.fail_at = statements.length === 6 ? 2 : -1;
    return original_batch.call(db, statements);
  };
  const attempt = correct_payload();
  await assert.rejects(record_mathematics_result(db, 'alex', attempt), /simulated transaction failure/);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM knowledge_mathematics_attempts').get().count, 0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM knowledge_mathematics_progress').get().count, 0);
  db.batch = original_batch;
  db.fail_at = -1;
  const retry = await record_mathematics_result(db, 'alex', attempt);
  assert.equal(retry.status, 'correct');
  assert.equal(progress_for(retry).correct_streak, 1);
});
