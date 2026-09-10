import test from 'node:test';
import assert from 'node:assert/strict';
import { concepts } from '../public/js/mathematics/algebra_7_9.js';
import { seeded_random, grade_problem } from '../public/js/mathematics/core.js';

const generate = (id, seed) => concepts.find(item => item.id === `algebra_${id}`).generate(seeded_random(seed));
const answer = (current, id) => current.fields.find(field => field.id === id).expected;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const first_matrix = latex => latex.match(/\\begin\{pmatrix\}([\s\S]*?)\\end\{pmatrix\}/)[1].split('\\\\').map(row => row.split('&').map(Number));

test('generated inverse matrices multiply the displayed original to the identity', () => {
  for (let seed = 0; seed < 25; seed += 1) {
    const current = generate('7_7_matrix_inverse', seed), original = first_matrix(current.latex);
    const inverse = [[answer(current, 'r1c1'), answer(current, 'r1c2')], [answer(current, 'r2c1'), answer(current, 'r2c2')]];
    for (let i = 0; i < 2; i += 1) for (let j = 0; j < 2; j += 1) close(original[i][0] * inverse[0][j] + original[i][1] * inverse[1][j], i === j ? 1 : 0);
  }
});

test('row-echelon answers retain the original system solution and demand every augmented entry', () => {
  for (let seed = 0; seed < 25; seed += 1) {
    const current = generate('7_6_row_echelon', seed), original = first_matrix(current.latex);
    const z = answer(current, 'r3c4'), y = answer(current, 'r2c4') - answer(current, 'r2c3') * z;
    const x = answer(current, 'r1c4') - answer(current, 'r1c2') * y - answer(current, 'r1c3') * z;
    for (const [a, b, c, rhs] of original) close(a*x + b*y + c*z, rhs);
    assert.equal(answer(current, 'r3c1'), 0);
    assert.equal(answer(current, 'r3c2'), 0);
    const submitted = Object.fromEntries(current.fields.map(field => [field.id, String(field.expected)]));
    submitted.r3c4 = String(z + 1);
    assert.equal(grade_problem(current, submitted).status, 'incorrect');
  }
});

test('dependent probability answers match exhaustive ordered draws from individual marbles', () => {
  for (let seed = 0; seed < 20; seed += 1) {
    const current = generate('9_7_without_replacement', seed);
    const [, red_text, blue_text] = current.prompt.match(/contains (\d+) red and (\d+) blue/);
    const red = Number(red_text), total = red + Number(blue_text);
    let favorable = 0, possible = 0;
    for (let first = 0; first < total; first += 1) for (let second = 0; second < total; second += 1) {
      if (first === second) continue;
      possible += 1;
      if (first < red && second < red) favorable += 1;
    }
    close(answer(current, 'probability'), favorable / possible);
  }
});

test('combination probabilities match enumerated unordered subsets', () => {
  for (let seed = 0; seed < 12; seed += 1) {
    const current = generate('9_7_combination_probability', seed);
    const [, count_text, red_text, blue_text, wanted_text] = current.prompt.match(/Choose (\d+) marbles at once from (\d+) red and (\d+) blue.*exactly (\d+) red/);
    const count = Number(count_text), red = Number(red_text), total = red + Number(blue_text), wanted = Number(wanted_text);
    let favorable = 0, possible = 0;
    const visit = (start, remaining, chosen_red) => {
      if (!remaining) { possible += 1; if (chosen_red === wanted) favorable += 1; return; }
      for (let index = start; index <= total - remaining; index += 1) visit(index + 1, remaining - 1, chosen_red + Number(index < red));
    };
    visit(0, count, 0);
    close(answer(current, 'probability'), favorable / possible);
  }
});

test('ordinary annuity answers match growing the balance before each end-of-period deposit', () => {
  for (let seed = 0; seed < 20; seed += 1) {
    const current = generate('9_4_annuity', seed);
    const [, deposit_text, periods_text, percent_text] = current.prompt.match(/Deposit \$(\d+).*for (\d+) years.*earning (\d+)%/);
    const deposit = Number(deposit_text), periods = Number(periods_text), rate = Number(percent_text) / 100;
    let balance = 0;
    for (let year = 0; year < periods; year += 1) balance = balance * (1 + rate) + deposit;
    close(answer(current, 'balance'), balance);
    assert.equal(grade_problem(current, { balance: balance.toFixed(2) }).status, 'correct');
    assert.equal(grade_problem(current, { balance: (balance + 0.02).toFixed(2) }).status, 'incorrect');
  }
});
