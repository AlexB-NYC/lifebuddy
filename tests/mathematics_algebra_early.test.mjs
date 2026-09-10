import test from 'node:test';
import assert from 'node:assert/strict';
import { concepts } from '../public/js/mathematics/algebra_1_3.js';
import { grade_problem, seeded_random } from '../public/js/mathematics/core.js';

const generate = (id, seed) => concepts.find(concept => concept.id === `algebra_${id}`).generate(seeded_random(seed));
const read_signed = (sign, magnitude) => (sign === '-' ? -1 : 1) * Number(magnitude);
const expected_answers = problem => Object.fromEntries(problem.fields.map(field => [field.id, Array.isArray(field.expected) ? `{${field.expected.join(',')}}` : String(field.expected)]));

test('radical equations retain exactly the original valid root after squaring', () => {
    for (let seed = 0; seed < 40; seed += 1) {
        const problem = generate('2_6_radical_equations', seed);
        const match = problem.latex.match(/^\\sqrt\{x ([+-]) (\d+)\}=x ([+-]) (\d+)$/);
        assert.ok(match, problem.latex);
        const constant = read_signed(match[1], match[2]);
        const shift = read_signed(match[3], match[4]);
        const [root] = problem.fields[0].expected;
        assert.equal(Math.sqrt(root + constant), root + shift, problem.latex);
        // Squaring gives x² + (2s−1)x + s²−c = 0; the other
        // candidate follows independently from the sum of those roots.
        const other_root = 1 - 2 * shift - root;
        assert.equal((other_root + shift) ** 2, other_root + constant);
        assert.ok(other_root + shift < 0);
        assert.equal(grade_problem(problem, { answer: `{${root},${other_root}}` }).status, 'incorrect');
        assert.equal(grade_problem(problem, { answer: `${root}` }).status, 'correct');
    }
});

test('rational equations distinguish an excluded candidate from a valid solution', () => {
    const seen = new Set();
    for (let seed = 0; seed < 40; seed += 1) {
        const problem = generate('2_6_rational_equations', seed);
        const match = problem.latex.match(/^\\frac\{\(x\+(\d+)\)\(x-(\d+)\)\}\{x-\d+\}=(\d+)$/);
        assert.ok(match, problem.latex);
        const a = Number(match[1]), excluded = Number(match[2]), rhs = Number(match[3]);
        const candidate = rhs - a;
        if (candidate === excluded) {
            assert.deepEqual(problem.fields[0].expected, []);
            assert.equal(grade_problem(problem, { answer: String(candidate) }).status, 'incorrect');
            seen.add('excluded');
        } else {
            assert.equal((candidate + a) * (candidate - excluded) / (candidate - excluded), rhs);
            assert.deepEqual(problem.fields[0].expected, [candidate]);
            seen.add('valid');
        }
    }
    assert.deepEqual(seen, new Set(['excluded', 'valid']));
});

test('rational tasks require cancellation or combination instead of a copy of the prompt', () => {
    for (const id of ['1_6_rational_simplification', '1_6_rational_products', '1_6_complex_fractions', '1_6_rational_addition']) {
        for (const seed of [0, 1, 19, 101]) {
            const problem = generate(id, seed);
            const answers = expected_answers(problem);
            assert.equal(grade_problem(problem, answers).status, 'correct', `${id}: reduced answer`);
            answers.expression = problem.latex;
            assert.equal(grade_problem(problem, answers).status, 'incorrect', `${id}: copied prompt`);
        }
    }
});

test('complex conjugate division reconstructs the original numerator', () => {
    for (let seed = 0; seed < 40; seed += 1) {
        const problem = generate('2_4_complex_division', seed);
        const match = problem.latex.match(/^\\frac\{(-?\d+) ([+-]) (\d+)i\}\{(-?\d+) ([+-]) (\d+)i\}$/);
        assert.ok(match, problem.latex);
        const a = Number(match[1]), b = read_signed(match[2], match[3]);
        const c = Number(match[4]), d = read_signed(match[5], match[6]);
        const real = problem.fields[0].expected, imaginary = problem.fields[1].expected;
        assert.ok(Math.abs(real * c - imaginary * d - a) < 1e-10);
        assert.ok(Math.abs(real * d + imaginary * c - b) < 1e-10);
    }
});

test('complete integer factoring requires extracting the numerical common factor', () => {
    const problem = generate('1_5_gcf', 101);
    const match = problem.fields[0].expected.match(/^(\d+)x\^(\d+)\(x\+(\d+)\)$/);
    assert.ok(match);
    const a = Number(match[1]), power = Number(match[2]), b = Number(match[3]);
    assert.equal(grade_problem(problem, { answer: `x^${power}(${a}x+${a * b})` }).status, 'incorrect');
    assert.equal(grade_problem(problem, { answer: `${a}(x+${b})x^${power}` }).status, 'correct');
});

test('irrational solutions honor the stated four-decimal precision', () => {
    const problem = generate('2_5_completing_square', 101);
    const answers = expected_answers(problem);
    const roots = problem.fields.find(field => field.id === 'answer').expected;
    answers.answer = roots.map(root => root.toFixed(4)).join(',');
    assert.equal(grade_problem(problem, answers).status, 'correct');
    answers.answer = roots.map(root => root.toFixed(2)).join(',');
    assert.equal(grade_problem(problem, answers).status, 'incorrect');
});

test('graph tasks produce coordinates on the displayed equation inside the graph bounds', () => {
    for (let seed = 0; seed < 30; seed += 1) {
        const line = generate('2_1_graph_linear_equation', seed);
        const line_match = line.latex.match(/^(-?\d+)x ([+-]) (\d+)y=(-?\d+)$/);
        const a = Number(line_match[1]), b = read_signed(line_match[2], line_match[3]), c = Number(line_match[4]);
        const line_values = Object.fromEntries(line.fields.map(field => [field.id, field.expected]));
        for (const point of line.graph.points) assert.equal(a * line_values[point.x_field] + b * line_values[point.y_field], c);

        const parabola = generate('3_5_graph_parabola', seed);
        const match = parabola.latex.match(/^g\(x\)=(-?\d+)\(x ([+-]) (\d+)\)\^2 ([+-]) (\d+)$/);
        const scale = Number(match[1]), shift = read_signed(match[2], match[3]), offset = read_signed(match[4], match[5]);
        const values = Object.fromEntries(parabola.fields.map(field => [field.id, field.expected]));
        for (const point of parabola.graph.points) {
            const x = values[point.x_field], y = values[point.y_field];
            assert.equal(scale * (x + shift) ** 2 + offset, y);
            assert.ok(x >= parabola.graph.min && x <= parabola.graph.max);
            assert.ok(y >= parabola.graph.min && y <= parabola.graph.max);
        }
        assert.equal(values.point_x, values.vertex_x + 1);
    }
});
