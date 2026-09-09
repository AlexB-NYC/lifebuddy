import test from 'node:test';
import assert from 'node:assert/strict';
import { grade_problem, evaluate_numeric_answer, seeded_random, integer, choose, number_field, expression_field, set_field, interval_field, choice_field, problem } from '../public/js/mathematics/core.js';

const grade = (field, answer) => grade_problem({ fields: [field] }, { [field.id]: answer }).status;
const number = (expected, options = {}) => number_field('answer', 'Answer', expected, options);
const expression = (expected, options = {}) => expression_field('answer', 'Answer', expected, options);

test('numeric grading accepts ordinary and MathLive expressions', () => {
    for (const [expected, input] of [
        [0.5, '1/2'], [0.5, String.raw`\frac{1}{2}`], [0.75, String.raw`\dfrac{3}{4}`],
        [2, String.raw`\sqrt{\frac{16}{4}}`], [3, String.raw`\sqrt[3]{27}`], [-3, String.raw`\sqrt[3]{-27}`],
        [Math.PI / 2, String.raw`\frac{\pi}{2}`], [Math.E, String.raw`\exponentialE`],
        [300, String.raw`3\times10^{2}`], [4, '-2^2+8'], [0.125, '2^-3'],
        [3, String.raw`\log_{2}\left(8\right)`], [2, String.raw`\log 100`],
        [1, String.raw`\ln\left(\exponentialE\right)`], [1, String.raw`\sin\left(\frac{\pi}{2}\right)`],
        [120, '5!'], [7, '|-7|'], [1, '1.'],
    ]) assert.equal(grade(number(expected), input), 'correct', input);
});

test('numeric tolerance is absolute, including for large answers', () => {
    assert.equal(grade(number(1 / 3, { tolerance: 0.005 }), '0.33'), 'correct');
    assert.equal(grade(number(1 / 3, { tolerance: 0.005 }), '0.32'), 'incorrect');
    assert.equal(grade(number(1e9), '1000000001'), 'incorrect');
    assert.equal(grade(number(2), '3'), 'incorrect');
});

test('unsafe, malformed, unsupported, and undefined input leaves progress unchanged', () => {
    for (const input of ['', ' ', '1/', '\\frac{1}', '2(', '1/0', 'log(-1)', 'log(8,1)',
        'globalThis.hacked=1', 'constructor.constructor("return 3")()', '2;3', 'Infinity',
        'x+1', 'NaN', 'a'.repeat(3000), 'sqrt(']) assert.equal(grade(number(2), input), 'invalid', input);
    assert.equal(globalThis.hacked, undefined);
});

test('rational polynomial comparison is exact and handles implicit products', () => {
    for (const [expected, input] of [
        ['x^2+2*x+1', '(x+1)^2'], ['x+1', '(x^2-1)/(x-1)'],
        ['0.3*x', '0.1x+0.2x'], ['(x+2)/(2*x+4)', '1/2'],
        ['x*y+x^2', 'xy+x^2'], ['x*y*z', 'xyz'], ['-x^2', '-(x^2)'],
        ['x/2', String.raw`\frac{x}{2}`], ['x+1', '1.x+1.'],
    ]) assert.equal(grade(expression(expected), input), 'correct', `${expected} vs ${input}`);
    assert.equal(grade(expression('x^2+2*x+1'), 'x^2+2*x+2'), 'incorrect');
    // Agreement at several small sample points cannot establish an identity.
    assert.equal(grade(expression('x'), 'x+x*(x-1)*(x+1)*(x-2)*(x+2)'), 'incorrect');
    assert.equal(grade(expression('x/3'), '0.3333333333x'), 'incorrect');
});

test('factoring checks the requested decomposition as well as equivalence', () => {
    const field = expression('2*(x-1)*(x+1)', { form: 'factored' });
    for (const input of ['2(x+1)(x-1)', '-2(1-x)(x+1)', '(2x+2)(x-1)']) assert.equal(grade(field, input), 'correct', input);
    for (const input of ['2x^2-2', '2(x^2-1)', '1*(2*x^2-2)']) assert.equal(grade(field, input), 'incorrect', input);
    assert.equal(grade(expression('(x-2)^2', { form: 'factored' }), '(x-2)(x-2)'), 'correct');
    assert.equal(grade(expression('x^2*(x+1)', { form: 'factored' }), 'x*x*(x+1)'), 'correct');
    assert.equal(grade(expression('(x/2)*(x+1)', { form: 'factored' }), '0.5x(x+1)'), 'correct');
    assert.equal(grade(field, '(2*(x^3-x))/x'), 'incorrect');
});

test('complete integer factorization also extracts each numeric common factor', () => {
    const field = expression('2x(x+1)', { form: 'factored', primitive_factors: true });
    assert.equal(grade(field, 'x(2x+2)'), 'incorrect');
    assert.equal(grade(field, '2x(x+1)'), 'correct');
    assert.equal(grade(field, '-2(-x)(1+x)'), 'correct');
    assert.equal(grade(expression('(2x+1)(x+2)', { form: 'factored', primitive_factors: true }), '2(x+1/2)(x+2)'), 'incorrect');
    assert.equal(grade(expression('(2x+1)(x+2)', { form: 'factored', primitive_factors: true }), '(x+2)(1+2x)'), 'correct');
});

test('expanded form requires a sum of monomials', () => {
    const field = expression('x^2+2*x+1', { form: 'expanded' });
    assert.equal(grade(field, '1+2x+x^2'), 'correct');
    assert.equal(grade(field, '(x+1)^2'), 'incorrect');
    assert.equal(grade(field, 'x(x+2)+1'), 'incorrect');
    assert.equal(grade(field, 'x^2+2*(x+0.5)'), 'incorrect');
});

test('reduced rational form rejects an uncancelled common factor', () => {
    const field = expression('x+1', { form: 'reduced' });
    assert.equal(grade(field, '(x^2-1)/(x-1)'), 'incorrect');
    assert.equal(grade(field, '(x+1)/1'), 'correct');
    assert.equal(grade(field, '(2*x+2)/2'), 'correct');
    assert.equal(grade(expression('2/x', { form: 'reduced' }), '1/x+1/x'), 'incorrect');
    assert.equal(grade(expression('2/x', { form: 'reduced' }), '4/(2*x)'), 'correct');
});

test('combined rational form requires a single fraction with polynomial parts', () => {
    const field = expression('(2x-3)/((x-1)(x-2))', { form: 'combined' });
    assert.equal(grade(field, '1/(x-1)+1/(x-2)'), 'incorrect');
    assert.equal(grade(field, '((x-2)+(x-1))/((x-1)(x-2))'), 'correct');
    assert.equal(grade(field, '-(3-2x)/(x^2-3x+2)'), 'correct');
    assert.equal(grade(field, '((2x-3)/x)/(((x-1)(x-2))/x)'), 'incorrect');
});

test('graph coordinate evaluation accepts the same safe numeric notation', () => {
    assert.equal(evaluate_numeric_answer(String.raw`\frac{3}{2}`), 1.5);
    assert.equal(evaluate_numeric_answer('2+1'), 3);
    assert.throws(() => evaluate_numeric_answer('2+'));
    assert.throws(() => evaluate_numeric_answer('i'));
    assert.throws(() => evaluate_numeric_answer('globalThis.x=3'));
});

test('complex answers and unordered solution sets compare by value', () => {
    assert.equal(grade(expression('3+2i'), String.raw`2\imaginaryI+3`), 'correct');
    assert.equal(grade(expression('-1'), 'i^2'), 'correct');
    assert.equal(grade(expression('2i'), String.raw`\sqrt{-4}`), 'correct');
    const field = set_field('answer', 'Solutions', [-2, 2]);
    for (const input of ['2,-2', '{-2,2}', String.raw`\left\{-2,2\right\}`, '±2', String.raw`\pm 2`, '2,-2,2']) assert.equal(grade(field, input), 'correct', input);
    assert.equal(grade(set_field('answer', 'Solutions', ['1-2i', '1+2i']), '1 ± 2i'), 'correct');
    assert.equal(grade(field, '2'), 'incorrect');
    assert.equal(grade(field, '2,-2,3'), 'incorrect');
    assert.equal(grade(set_field('answer', 'Solutions', []), 'none'), 'correct');
    assert.equal(grade(set_field('answer', 'Solutions', [2, 2]), '2'), 'correct');
});

test('interval unions retain open and closed endpoints', () => {
    const field = interval_field('answer', 'Solution', '(-inf,2] U [5,inf)');
    assert.equal(grade(field, String.raw`\left[5,\infty\right)\cup\left(-\infty,2\right]`), 'correct');
    assert.equal(grade(field, '(-∞,2] ∪ [5,∞)'), 'correct');
    assert.equal(grade(field, '(-inf,2) U [5,inf)'), 'incorrect');
    assert.equal(grade(field, '[-inf,2] U [5,inf)'), 'invalid');
    assert.equal(grade(interval_field('answer', 'Domain', '(-inf,inf)'), 'R'), 'correct');
    assert.equal(grade(interval_field('answer', 'Domain', '[0,3]'), '[2,3] U [0,2)'), 'correct');
    assert.equal(grade(interval_field('answer', 'Domain', '[0,3]'), '[0,2) U (2,3]'), 'incorrect');
    assert.equal(grade(interval_field('answer', 'Domain', '(1/2,3]'), String.raw`(\frac{1}{2},3]`), 'correct');
    assert.equal(grade(interval_field('answer', 'Domain', 'none'), '∅'), 'correct');
    assert.equal(grade(field, ''), 'invalid');
});

test('every field must be valid before the problem receives a result', () => {
    const current = problem('Solve', '', [number_field('x', 'x', 2), number_field('y', 'y', 3)], []);
    assert.equal(grade_problem(current, { x: '2', y: '3' }).status, 'correct');
    assert.equal(grade_problem(current, { x: '7', y: '3' }).status, 'incorrect');
    assert.equal(grade_problem(current, { x: '7', y: '' }).status, 'invalid');
    assert.equal(grade_problem(current, { y: '3' }).status, 'invalid');
    const choice = choice_field('answer', 'Behavior', 'rising', [{ value: 'rising', label: 'Rising' }, { value: 'falling', label: 'Falling' }]);
    assert.equal(grade(choice, 'rising'), 'correct');
    assert.equal(grade(choice, 'falling'), 'incorrect');
    assert.equal(grade(choice, 'unknown'), 'invalid');
});

test('seeded helpers are reproducible and respect bounds', () => {
    const a = seeded_random(123);
    const b = seeded_random(123);
    assert.deepEqual(Array.from({ length: 12 }, a), Array.from({ length: 12 }, b));
    const rng = seeded_random(456);
    for (let index = 0; index < 100; index += 1) {
        const value = integer(rng, -3, 3);
        assert.ok(Number.isInteger(value) && value >= -3 && value <= 3);
        assert.ok(['a', 'b'].includes(choose(rng, ['a', 'b'])));
    }
});
