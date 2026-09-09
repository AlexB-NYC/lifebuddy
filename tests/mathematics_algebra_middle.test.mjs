import test from 'node:test';
import assert from 'node:assert/strict';
import { concepts } from '../public/js/mathematics/algebra_4_6.js';
import { seeded_random, grade_problem } from '../public/js/mathematics/core.js';

const generate = (id, seed) => concepts.find((concept) => concept.id === `algebra_${id}`).generate(seeded_random(seed));
const answer = (current, id) => current.fields.find((field) => field.id === id).expected;
const close = (actual, expected, epsilon = 1e-8) => assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} should equal ${expected}`);

// These checks independently reconstruct the math from the student-visible
// equations and tables, rather than trusting generated expected answers.
function evaluate_polynomial(source, x) {
  const terms = source.replaceAll(' ', '').match(/[+-]?[^+-]+/g) || [];
  return terms.reduce((total, term) => {
    const match = term.match(/^([+-]?\d*)x(?:\^(\d+))?$/);
    if (!match) return total + Number(term);
    const coefficient = ['', '+'].includes(match[1]) ? 1 : match[1] === '-' ? -1 : Number(match[1]);
    return total + coefficient * x ** Number(match[2] || 1);
  }, 0);
}
function data_points(latex) {
  const body = latex.match(/\\begin\{array\}\{[^}]+\}([\s\S]*?)\\end\{array\}/)?.[1];
  assert.ok(body, 'Expected a visible data table');
  const [x_row, y_row] = body.split('\\\\');
  const xs = x_row.split('&').slice(1).map(Number), ys = y_row.split('&').slice(1).map(Number);
  return xs.map((x, index) => [x, ys[index]]);
}
function normal_equation_fit(points) {
  const count = points.length;
  const sx = points.reduce((total, [x]) => total + x, 0), sy = points.reduce((total, [, y]) => total + y, 0);
  const sxx = points.reduce((total, [x]) => total + x * x, 0), sxy = points.reduce((total, [x, y]) => total + x * y, 0);
  const slope = (count * sxy - sx * sy) / (count * sxx - sx * sx);
  return { slope, intercept: (sy - slope * sx) / count };
}

test('regression parameters are fitted to the displayed data, including rounded observations', () => {
  for (let seed = 0; seed < 30; seed += 1) {
    const linear = generate('4_3_linear_regression', seed), linear_fit = normal_equation_fit(data_points(linear.latex));
    close(answer(linear, 'slope'), linear_fit.slope);
    close(answer(linear, 'intercept'), linear_fit.intercept);
    const exponential = generate('6_8_exponential_regression', seed);
    const exponential_fit = normal_equation_fit(data_points(exponential.latex).map(([x, y]) => [x, Math.log(y)]));
    close(answer(exponential, 'a'), Math.exp(exponential_fit.intercept));
    close(answer(exponential, 'b'), Math.exp(exponential_fit.slope));
    const logarithmic = generate('6_8_logarithmic_regression', seed);
    const logarithmic_fit = normal_equation_fit(data_points(logarithmic.latex).map(([x, y]) => [Math.log(x), y]));
    close(answer(logarithmic, 'a'), logarithmic_fit.intercept);
    close(answer(logarithmic, 'b'), logarithmic_fit.slope);
    const logistic = generate('6_8_logistic_regression', seed), capacity = Number(logistic.prompt.match(/K = (\d+)/)[1]);
    const logistic_fit = normal_equation_fit(data_points(logistic.latex).map(([x, y]) => [x, Math.log(capacity / y - 1)]));
    close(answer(logistic, 'a'), Math.exp(logistic_fit.intercept));
    close(answer(logistic, 'rate'), -logistic_fit.slope);
  }
});

test('polynomial division and the remainder theorem satisfy the displayed dividend', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const current = generate('5_4_polynomial_division', seed);
    const [dividend, divisor] = current.latex.match(/^\\frac\{(.+)\}\{(.+)\}$/).slice(1);
    const quotient = answer(current, 'quotient').replaceAll('*', '').replaceAll('(', '').replaceAll(')', '').replaceAll('+-', '-');
    for (const x of [-3, -1, 0, 2, 6]) close(evaluate_polynomial(dividend, x), evaluate_polynomial(divisor, x) * evaluate_polynomial(quotient, x) + answer(current, 'remainder'));
    const synthetic = generate('5_4_synthetic_remainder', seed), root = Number(synthetic.prompt.match(/x − \((-?\d+)\)/)[1]);
    close(answer(synthetic, 'remainder'), evaluate_polynomial(synthetic.latex.slice(5), root));
  }
});

test('all generated cubic zeros satisfy the displayed polynomial and exhaust its degree', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const current = generate('5_5_polynomial_zeros', seed), zeros = answer(current, 'zeros');
    assert.equal(new Set(zeros).size, 3);
    for (const root of zeros) close(evaluate_polynomial(current.latex.slice(5), root), 0);
  }
});

test('rational holes and poles are distinct and the hole agrees with the canceled expression', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const current = generate('5_6_rational_domain_holes', seed);
    const factors = [...current.latex.matchAll(/\((x [+-] \d+)\)/g)].map((match) => match[1]);
    assert.equal(factors.length, 4);
    const hole = answer(current, 'hole_x'), pole = answer(current, 'asymptote');
    assert.notEqual(hole, pole);
    close(evaluate_polynomial(factors[0], hole), 0);
    close(evaluate_polynomial(factors[2], hole), 0);
    close(evaluate_polynomial(factors[3], pole), 0);
    close(answer(current, 'hole_y'), evaluate_polynomial(factors[1], hole) / evaluate_polynomial(factors[3], hole));
    const answers = Object.fromEntries(current.fields.map((field) => [field.id, String(field.expected)]));
    answers.domain = `(-infinity, ${pole}) U (${pole}, infinity)`;
    assert.equal(grade_problem(current, answers).status, 'incorrect', 'Canceling the hole must not restore its domain point');
  }
});

test('radical equations reject the candidate introduced by squaring', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const current = generate('5_7_radical_extraneous', seed), match = current.latex.match(/^\\sqrt\{x ([+-]) (\d+)\}=x-(\d+)$/);
    assert.ok(match);
    const constant = Number(match[2]) * (match[1] === '-' ? -1 : 1), offset = Number(match[3]);
    const roots = answer(current, 'solutions');
    assert.equal(roots.length, 1);
    close(Math.sqrt(roots[0] + constant), roots[0] - offset);
    const extraneous = 2 * offset + 1 - roots[0];
    assert.ok(extraneous < offset);
    assert.equal(grade_problem(current, { solutions: [roots[0], extraneous].join(',') }).status, 'incorrect');
  }
});
