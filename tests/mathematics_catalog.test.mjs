import assert from 'node:assert/strict';
import test from 'node:test';
import { algebra_chapters, algebra_concepts, generate_problem } from '../public/js/mathematics/catalog.js';
import { grade_problem } from '../public/js/mathematics/core.js';

test('Algebra covers every section of the supplied nine-chapter outline', () => {
  const section_counts = [6, 7, 7, 3, 8, 8, 8, 5, 7];
  const expected_sections = section_counts.flatMap((count, chapter) =>
    Array.from({ length: count }, (_, section) => `${chapter + 1}.${section + 1}`));
  assert.deepEqual([...new Set(algebra_concepts.map((concept) => concept.section))].sort(), expected_sections.sort());
  assert.equal(new Set(algebra_concepts.map((concept) => concept.id)).size, algebra_concepts.length);
  assert.equal(algebra_chapters.length, 9);
  for (const concept of algebra_concepts) {
    assert.equal(Number(concept.section.split('.')[0]), concept.chapter);
    assert.ok(concept.title.trim());
  }
});

function expected_answers(problem) {
  return Object.fromEntries(problem.fields.map((field) => [field.id,
    field.kind === 'set' ? (field.expected.length ? field.expected.join(', ') : 'none') : String(field.expected),
  ]));
}

test('Every generated family has reproducible, finite, gradable answers and worked steps', () => {
  for (const concept of algebra_concepts) {
    for (const seed of [0, 1, 19, 101, 1024, 65535, 2147483647, 4294967295]) {
      const problem = generate_problem(concept.id, seed);
      const context = `${concept.id}, seed ${seed}`;
      assert.deepEqual(generate_problem(concept.id, seed), problem, context);
      assert.ok(problem.prompt && problem.fields.length && problem.steps.length >= 1, context);
      assert.equal(new Set(problem.fields.map((field) => field.id)).size, problem.fields.length, context);
      for (const field of problem.fields) {
        const numbers = Array.isArray(field.expected) ? field.expected : [field.expected];
        for (const value of numbers) if (typeof value === 'number') assert.ok(Number.isFinite(value), context);
      }
      const result = grade_problem(problem, expected_answers(problem));
      assert.equal(result.status, 'correct', `${context}: ${JSON.stringify(result)}`);
      assert.equal(grade_problem(problem, {}).status, 'invalid', context);
    }
  }
});

test('Problem identities reject unknown concepts and invalid seeds', () => {
  assert.throws(() => generate_problem('unknown', 1));
  for (const seed of [-1, 0.5, NaN, Infinity, '1', 4294967296]) {
    assert.throws(() => generate_problem(algebra_concepts[0].id, seed));
  }
});
