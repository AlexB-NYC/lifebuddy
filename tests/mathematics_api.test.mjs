import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { onRequestGet } from '../functions/api/knowledge/mathematics/index.js';
import { onRequestPost } from '../functions/api/knowledge/mathematics/result.js';
import { algebra_concepts, generate_problem } from '../public/js/mathematics/catalog.js';

function create_database(context) {
  const sqlite = new DatabaseSync(':memory:');
  context.after(() => sqlite.close());
  sqlite.exec(readFileSync(new URL('../migrations/0041_mathematics_progress.sql', import.meta.url), 'utf8'));
  return {
    prepare(sql) {
      return { bind(...values) {
        return { sql, values, async first() { return sqlite.prepare(sql).get(...values) || null; } };
      } };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const result = statements.map(({ sql, values }) => {
          const statement = sqlite.prepare(sql);
          return statement.columns().length
            ? { results: statement.all(...values).map((row) => ({ ...row })), meta: {} }
            : { results: [], meta: { changes: Number(statement.run(...values).changes) } };
        });
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function context_for(db, request, user_id = 'authenticated-user') {
  return {
    env: db ? { DB: db, DEFAULT_USER_ID: 'default-user' } : {},
    data: { current_user: { id: user_id } },
    request,
  };
}

function answer_payload(overrides = {}) {
  const concept = algebra_concepts.find((entry) => entry.chapter === 1);
  const seed = 42;
  return {
    subject: 'algebra', attempt_id: randomUUID(), concept_id: concept.id, seed, action: 'answer',
    answers: Object.fromEntries(generate_problem(concept.id, seed).fields.map((field) => [field.id, String(field.expected)])),
    ...overrides,
  };
}

function post_context(db, payload, user_id) {
  return context_for(db, new Request('https://example.com/api/knowledge/mathematics/result', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  }), user_id);
}

const get_request = () => new Request('https://example.com/api/knowledge/mathematics?subject=Algebra');

test('mathematics API uses the authenticated user and returns the full progress shape', async (context) => {
  const db = create_database(context);
  const payload = answer_payload();
  const response = await onRequestPost(post_context(db, payload));
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.error, null);
  assert.equal(result.data.subject, 'algebra');
  assert.equal(result.data.status, 'correct');
  assert.equal(result.data.unlocked_chapter, 1);
  assert.deepEqual(result.data.progress, [{ concept_id: payload.concept_id, category: 0, correct_streak: 1, incorrect_streak: 0 }]);
  const same_user = await (await onRequestGet(context_for(db, get_request()))).json();
  assert.deepEqual(same_user.data.progress, result.data.progress);
  const other_user = await (await onRequestGet(context_for(db, get_request(), 'other-user'))).json();
  assert.deepEqual(other_user.data.progress, []);
});

test('mathematics API validates identity, seed, subject, action, answer shape, and locked concepts', async (context) => {
  const db = create_database(context);
  for (const overrides of [
    { subject: 'calculus' }, { attempt_id: 'invalid' }, { concept_id: 'made-up' },
    { seed: -1 }, { seed: 2 ** 32 }, { seed: '42' }, { seed: 1.5 },
    { action: 'book' }, { answers: [] }, { answers: { answer: 4 } },
    { concept_id: algebra_concepts.find((concept) => concept.chapter === 2).id },
  ]) {
    const response = await onRequestPost(post_context(db, answer_payload(overrides)));
    const result = await response.json();
    assert.equal(response.status, 400, JSON.stringify(overrides));
    assert.equal(result.success, false);
    assert.equal(result.data, null);
    assert.equal(typeof result.error, 'string');
  }
  const missing_subject = await onRequestGet(context_for(db, new Request('https://example.com/api/knowledge/mathematics')));
  assert.equal(missing_subject.status, 400);
  const state = await (await onRequestGet(context_for(db, get_request()))).json();
  assert.deepEqual(state.data.progress, []);
});

test('empty input is ungraded; a solution is incorrect regardless of client verdict; repeat reveal is idempotent', async (context) => {
  const db = create_database(context);
  const payload = answer_payload({ answers: {} });
  let result = await (await onRequestPost(post_context(db, payload))).json();
  assert.equal(result.data.status, 'invalid');
  assert.deepEqual(result.data.progress, []);
  const reveal = { ...payload, action: 'solution', correct: true, status: 'correct' };
  result = await (await onRequestPost(post_context(db, reveal))).json();
  assert.equal(result.data.status, 'incorrect');
  assert.equal(result.data.progress[0].incorrect_streak, 1);
  const duplicate = await (await onRequestPost(post_context(db, reveal))).json();
  assert.equal(duplicate.data.duplicate, true);
  assert.deepEqual(duplicate.data.progress, result.data.progress);
  const wrong = answer_payload({ correct: true, status: 'correct' });
  wrong.answers = Object.fromEntries(Object.entries(wrong.answers).map(([id, answer]) => [id, String(Number(answer) + 1)]));
  const checked = await (await onRequestPost(post_context(db, wrong))).json();
  assert.equal(checked.data.status, 'incorrect');
  assert.equal(checked.data.progress[0].incorrect_streak, 2);
});

test('mathematics API reports missing storage and malformed JSON without attempting to grade', async (context) => {
  assert.equal((await onRequestGet(context_for(null, get_request()))).status, 503);
  assert.equal((await onRequestPost(post_context(null, answer_payload()))).status, 503);
  const db = create_database(context);
  const request = new Request('https://example.com/api/knowledge/mathematics/result', { method: 'POST', body: '{' });
  const result = await onRequestPost(context_for(db, request));
  assert.equal(result.status, 400);
  assert.deepEqual(await result.json(), { success: false, data: null, error: 'Invalid request payload.' });
});
