import { problem, integer, choose, number_field, expression_field, set_field, interval_field, choice_field } from './core.js';

// Keep examples and their solutions together: a new set of coefficients is drawn
// on every visit, while only the stable concept id is used for learning progress.
const n = (rng, low = 1, high = 9) => integer(rng, low, high);
const nonzero = rng => choose(rng, [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6]);
const signed = value => value < 0 ? `- ${-value}` : `+ ${value}`;
const linear = (a, b, variable = 'x') => `${a}${variable} ${signed(b)}`;
const factor = root => `(x ${signed(-root)})`;
const choices = values => values.map(value => ({ value, label: value }));
const step = (text, latex) => latex ? { text, latex } : { text };
const concept = (id, chapter, section, title, generate) => ({ id: `algebra_${id}`, chapter, section, title, generate });
const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a);
const fraction = (a, b) => {
    if (b < 0) { a = -a; b = -b; }
    const divisor = gcd(a, b);
    return b / divisor === 1 ? `${a / divisor}` : `\\frac{${a / divisor}}{${b / divisor}}`;
};

export const concepts = [
    concept('1_1_order_operations', 1, '1.1', 'Order of operations with real numbers', rng => {
        const a = n(rng), b = n(rng, 2, 8), c = n(rng, 1, 5), d = n(rng, 2, 4);
        return problem('Evaluate using the order of operations.', `${a}-${b}(${c}-${d})^2`, [number_field('answer', 'Value', a - b * (c - d) ** 2)], [
            step('Evaluate the parentheses first.', `${c}-${d}=${c - d}`),
            step('Square the result, then multiply.', `${b}(${c - d})^2=${b * (c - d) ** 2}`),
            step('Subtract.', `${a}-${b * (c - d) ** 2}=${a - b * (c - d) ** 2}`),
        ]);
    }),
    concept('1_1_fraction_operations', 1, '1.1', 'Signed fractions and real-number arithmetic', rng => {
        const a = nonzero(rng), b = n(rng, 2, 9), c = nonzero(rng), d = n(rng, 2, 9);
        return problem('Add. Use an exact fraction if the decimal does not terminate.', `\\frac{${a}}{${b}}+\\frac{${c}}{${d}}`, [number_field('answer', 'Sum', (a * d + c * b) / (b * d))], [
            step('Use a common denominator.', `\\frac{${a * d}}{${b * d}}+\\frac{${c * b}}{${b * d}}`),
            step('Add the numerators and simplify.', `\\frac{${a * d + c * b}}{${b * d}}=${fraction(a * d + c * b, b * d)}`),
        ]);
    }),
    concept('1_1_number_sets', 1, '1.1', 'Classifying real numbers', rng => {
        const kind = n(rng, 0, 3), a = n(rng, 2, 9);
        const expressions = [`${a}`, `${-a}`, `\\frac{${2 * a + 1}}{2}`, `\\sqrt{${choose(rng, [2, 3, 5, 7])}}`];
        const labels = ['Natural number', 'Integer, but not whole', 'Rational, but not integer', 'Irrational'];
        return problem('Choose the most specific classification.', expressions[kind], [choice_field('answer', 'Classification', labels[kind], choices(labels))], [
            step(['Positive counting numbers are natural numbers.', 'Negative whole-number values are integers, but are not whole numbers.', 'This quotient of integers is rational and has a nonzero fractional part.', 'The square root of a positive nonsquare integer is irrational.'][kind]),
        ]);
    }),
    concept('1_1_set_operations', 1, '1.1', 'Unions and intersections of real intervals', rng => {
        const a = n(rng, -8, -3), b = a + n(rng, 1, 3), c = b + n(rng, 1, 3), d = c + n(rng, 1, 3);
        return problem('Find the union and intersection of these intervals.', `A=[${a},${c}),\\qquad B=(${b},${d}]`, [interval_field('union', 'A ∪ B', `[${a},${d}]`), interval_field('intersection', 'A ∩ B', `(${b},${c})`)], [
            step('The union includes every number belonging to either interval.', `A\\cup B=[${a},${d}]`),
            step('The intersection includes only numbers belonging to both intervals; neither overlap endpoint is included.', `A\\cap B=(${b},${c})`),
        ]);
    }),
    concept('1_2_exponent_laws', 1, '1.2', 'Product, quotient, and power rules', rng => {
        const a = n(rng, 2, 5), b = n(rng, 2, 5), c = n(rng, 1, 4), d = n(rng, 1, 4);
        return problem('For x ≠ 0, simplify to a single power of x. Enter the exponent.', `\\frac{(x^{${a}})^{${b}}x^{${c}}}{x^{${d}}}`, [number_field('answer', 'Exponent', a * b + c - d)], [
            step('Multiply exponents for a power of a power.', `(x^{${a}})^{${b}}=x^{${a * b}}`),
            step('Add exponents when multiplying and subtract when dividing.', `x^{${a * b}+${c}-${d}}=x^{${a * b + c - d}}`),
        ]);
    }),
    concept('1_2_negative_exponents', 1, '1.2', 'Zero and negative exponents', rng => {
        const a = n(rng, 2, 7), b = n(rng, 1, 3), c = n(rng, 2, 8);
        return problem('Evaluate exactly, using a fraction if needed.', `${a}^{-${b}}+${c}^{0}`, [number_field('answer', 'Value', 1 + a ** -b)], [
            step('A nonzero base to the zero power is 1; a negative power gives a reciprocal.', `${a}^{-${b}}=\\frac{1}{${a ** b}},\\qquad ${c}^{0}=1`),
            step('Add the two values.', `\\frac{1}{${a ** b}}+1=\\frac{${a ** b + 1}}{${a ** b}}`),
        ]);
    }),
    concept('1_2_scientific_notation', 1, '1.2', 'Scientific notation', rng => {
        const a = n(rng, 2, 9), b = n(rng, 2, 9), p = n(rng, -5, 6), q = n(rng, -5, 6);
        const shift = a * b >= 10 ? 1 : 0;
        return problem('Multiply and write the result as a × 10ⁿ, with 1 ≤ a < 10.', `(${a}\\times 10^{${p}})(${b}\\times 10^{${q}})`, [number_field('coefficient', 'a', a * b / 10 ** shift), number_field('exponent', 'n', p + q + shift)], [
            step('Multiply the coefficients and add the powers of ten.', `${a * b}\\times10^{${p + q}}`),
            step('Normalize the coefficient.', `${a * b / 10 ** shift}\\times10^{${p + q + shift}}`),
        ]);
    }),
    concept('1_3_simplify_radicals', 1, '1.3', 'Simplifying square roots', rng => {
        const a = n(rng, 2, 9), b = choose(rng, [2, 3, 5, 6, 7, 10]);
        return problem('Write the simplified radical in the form a√b, with b square-free.', `\\sqrt{${a * a * b}}`, [number_field('coefficient', 'a', a), number_field('radicand', 'b', b)], [
            step('Factor out the largest perfect square.', `\\sqrt{${a * a * b}}=\\sqrt{${a * a}\\cdot${b}}`),
            step('Take its square root.', `${a}\\sqrt{${b}}`),
        ]);
    }),
    concept('1_3_rational_exponents', 1, '1.3', 'Rational exponents and roots', rng => {
        const a = n(rng, 2, 5), root = choose(rng, [2, 3]), power = root === 2 ? 3 : 2;
        return problem('Evaluate.', `(${a ** root})^{${fraction(power, root)}}`, [number_field('answer', 'Value', a ** power)], [
            step('The denominator of the exponent is the root; the numerator is the power.', `(\\sqrt[${root}]{${a ** root}})^{${power}}`),
            step('Evaluate the root, then the power.', `${a}^{${power}}=${a ** power}`),
        ]);
    }),
    concept('1_3_radical_operations', 1, '1.3', 'Combining like radicals', rng => {
        const a = n(rng, 2, 6), b = n(rng, 2, 6), radicand = choose(rng, [2, 3, 5, 7]);
        return problem('Simplify to c√d, with d square-free.', `\\sqrt{${a * a * radicand}}+\\sqrt{${b * b * radicand}}`, [number_field('coefficient', 'c', a + b), number_field('radicand', 'd', radicand)], [
            step('Simplify each radical.', `${a}\\sqrt{${radicand}}+${b}\\sqrt{${radicand}}`),
            step('Add coefficients of the same radical.', `${a + b}\\sqrt{${radicand}}`),
        ]);
    }),
    concept('1_3_rationalize', 1, '1.3', 'Rationalizing a denominator', rng => {
        const a = n(rng, 1, 9), b = choose(rng, [2, 3, 5, 7]);
        return problem('Rationalize the denominator. Write c√b, and enter the coefficient c as an exact fraction if needed.', `\\frac{${a}}{\\sqrt{${b}}}`, [number_field('coefficient', 'c', a / b), number_field('radicand', 'b', b)], [
            step('Multiply top and bottom by the radical.', `\\frac{${a}}{\\sqrt{${b}}}\\cdot\\frac{\\sqrt{${b}}}{\\sqrt{${b}}}`),
            step('The denominator is now rational.', `\\frac{${a}\\sqrt{${b}}}{${b}}=${fraction(a, b)}\\sqrt{${b}}`),
        ]);
    }),
    concept('1_3_radical_conjugates', 1, '1.3', 'Rationalizing with radical conjugates', rng => {
        const a = n(rng, 2, 5), b = choose(rng, [2, 3, 5, 7]), denominator = a * a - b;
        return problem(`Rationalize the denominator. Write the result as c + d√${b}, with rational coefficients c and d.`, `\\frac{1}{${a}+\\sqrt{${b}}}`, [number_field('constant', 'c', a / denominator), number_field('coefficient', 'd', -1 / denominator)], [
            step('Multiply numerator and denominator by the conjugate.', `\\frac{${a}-\\sqrt{${b}}}{(${a}+\\sqrt{${b}})(${a}-\\sqrt{${b}})}`),
            step('The difference-of-squares product removes the radical from the denominator.', `\\frac{${a}-\\sqrt{${b}}}{${a * a}-${b}}=\\frac{${a}-\\sqrt{${b}}}{${denominator}}`),
        ]);
    }),
    concept('1_4_polynomial_addition', 1, '1.4', 'Adding and subtracting polynomials', rng => {
        const a = nonzero(rng), b = nonzero(rng), c = nonzero(rng), d = nonzero(rng), e = nonzero(rng), f = nonzero(rng);
        const expected = `${a - d}x^2+${b - e}x+${c - f}`;
        return problem('Subtract and combine like terms.', `(${a}x^2 ${signed(b)}x ${signed(c)})-(${d}x^2 ${signed(e)}x ${signed(f)})`, [expression_field('answer', 'Polynomial', expected, { form: 'expanded' })], [
            step('Distribute the subtraction to every term of the second polynomial.'),
            step('Combine coefficients of equal powers.', `${a - d}x^2 ${signed(b - e)}x ${signed(c - f)}`),
        ]);
    }),
    concept('1_4_polynomial_multiplication', 1, '1.4', 'Multiplying polynomials', rng => {
        const a = n(rng, 2, 5), b = nonzero(rng), c = nonzero(rng), d = nonzero(rng);
        return problem('Multiply and write an expanded polynomial.', `(${linear(a, b)})(x^2 ${signed(c)}x ${signed(d)})`, [expression_field('answer', 'Expanded polynomial', `${a}x^3+${a * c + b}x^2+${a * d + b * c}x+${b * d}`, { form: 'expanded' })], [
            step('Distribute each term of the first factor.', `${a}x(x^2 ${signed(c)}x ${signed(d)})+(${b})(x^2 ${signed(c)}x ${signed(d)})`),
            step('Combine like terms.', `${a}x^3 ${signed(a * c + b)}x^2 ${signed(a * d + b * c)}x ${signed(b * d)}`),
        ]);
    }),
    concept('1_4_special_products', 1, '1.4', 'Squares of binomials', rng => {
        const a = n(rng, 1, 5), b = nonzero(rng);
        return problem('Expand the square of the binomial.', `(${linear(a, b)})^2`, [expression_field('answer', 'Expanded polynomial', `${a * a}x^2+${2 * a * b}x+${b * b}`, { form: 'expanded' })], [
            step('Use the square-of-a-sum formula, including the middle term.', '(u+v)^2=u^2+2uv+v^2'),
            step('Substitute and simplify.', `${a * a}x^2 ${signed(2 * a * b)}x+${b * b}`),
        ]);
    }),
    concept('1_5_gcf', 1, '1.5', 'Factoring out a greatest common factor', rng => {
        const a = n(rng, 2, 9), b = n(rng, 1, 8), power = n(rng, 1, 3);
        return problem('Factor completely over the integers.', `${a}x^{${power + 1}}+${a * b}x^{${power}}`, [expression_field('answer', 'Factored expression', `${a}x^${power}(x+${b})`, { form: 'factored', primitive_factors: true })], [
            step('Find the greatest common numerical and variable factors.', `\\operatorname{GCF}=${a}x^{${power}}`),
            step('Divide each term by the common factor.', `${a}x^{${power}}(x+${b})`),
        ]);
    }),
    concept('1_5_grouping', 1, '1.5', 'Factoring by grouping', rng => {
        const a = n(rng, 1, 6), b = n(rng, 1, 7);
        return problem('Factor completely by grouping.', `x^3+${a}x^2+${b}x+${a * b}`, [expression_field('answer', 'Factored expression', `(x+${a})(x^2+${b})`, { form: 'factored' })], [
            step('Group the first two and last two terms.', `x^2(x+${a})+${b}(x+${a})`),
            step('Factor out the common binomial.', `(x+${a})(x^2+${b})`),
            step('The remaining sum of a square and a positive constant has no real linear factors.'),
        ]);
    }),
    concept('1_5_monic_trinomials', 1, '1.5', 'Factoring monic quadratic trinomials', rng => {
        const a = nonzero(rng), b = nonzero(rng);
        return problem('Factor completely over the integers.', `x^2 ${signed(a + b)}x ${signed(a * b)}`, [expression_field('answer', 'Factored expression', `(x+${a})(x+${b})`, { form: 'factored', primitive_factors: true })], [
            step(`Find two integers with product ${a * b} and sum ${a + b}.`, `${a}\\cdot(${b})=${a * b},\\qquad ${a}+(${b})=${a + b}`),
            step('Use these as the binomial constants.', `(x ${signed(a)})(x ${signed(b)})`),
        ]);
    }),
    concept('1_5_nonmonic_trinomials', 1, '1.5', 'Factoring nonmonic quadratic trinomials', rng => {
        const a = choose(rng, [2, 3, 5]), b = choose(rng, [-1, 1]), c = nonzero(rng);
        return problem('Factor completely over the integers.', `${a}x^2 ${signed(a * c + b)}x ${signed(b * c)}`, [expression_field('answer', 'Factored expression', `(${a}x+${b})(x+${c})`, { form: 'factored', primitive_factors: true })], [
            step('Split the middle term into terms whose coefficient product is the leading coefficient times the constant.', `${a}x^2+(${a * c})x+(${b})x+(${b * c})`),
            step('Group terms and take out the common binomial.', `${a}x(x ${signed(c)})+(${b})(x ${signed(c)})`),
            step('The factorization is complete.', `(${linear(a, b)})(x ${signed(c)})`),
        ]);
    }),
    concept('1_5_difference_squares', 1, '1.5', 'Factoring a difference of squares', rng => {
        const a = n(rng, 1, 5), b = choose(rng, Array.from({ length: 9 }, (_, index) => index + 1).filter(value => gcd(a, value) === 1));
        return problem('Factor completely over the integers.', `${a * a}x^2-${b * b}`, [expression_field('answer', 'Factored expression', `(${a}x-${b})(${a}x+${b})`, { form: 'factored', primitive_factors: true })], [
            step('Recognize the difference of two squares.', `(${a}x)^2-${b}^2`),
            step('Use the conjugate factors.', `(${a}x-${b})(${a}x+${b})`),
        ]);
    }),
    concept('1_5_sum_difference_cubes', 1, '1.5', 'Factoring sums and differences of cubes', rng => {
        const a = n(rng, 1, 6), sign = choose(rng, [-1, 1]);
        return problem('Factor completely over the integers.', `x^3 ${signed(sign * a ** 3)}`, [expression_field('answer', 'Factored expression', `(x+${sign * a})(x^2+${-sign * a}x+${a * a})`, { form: 'factored', primitive_factors: true })], [
            step('Use the sum or difference of cubes identity.', sign === 1 ? 'u^3+v^3=(u+v)(u^2-uv+v^2)' : 'u^3-v^3=(u-v)(u^2+uv+v^2)'),
            step('Substitute the cube root of the constant.', `(x ${signed(sign * a)})(x^2 ${signed(-sign * a)}x+${a * a})`),
        ]);
    }),
    concept('1_6_rational_simplification', 1, '1.6', 'Simplifying rational expressions and preserving restrictions', rng => {
        const a = n(rng, 1, 7), b = a + n(rng, 1, 5);
        return problem('Simplify the rational expression, and list every excluded x-value from the original denominator.', `\\frac{x^2 ${signed(-(a + b))}x+${a * b}}{x-${a}}`, [expression_field('expression', 'Simplified expression', `x-${b}`, { form: 'reduced' }), set_field('excluded', 'Excluded x-values', [a])], [
            step('Factor the numerator.', `\\frac{(x-${a})(x-${b})}{x-${a}}`),
            step('Cancel the common factor, preserving the original domain.', `x-${b},\\qquad x\\ne${a}`),
        ]);
    }),
    concept('1_6_rational_products', 1, '1.6', 'Multiplying and dividing rational expressions', rng => {
        const a = n(rng, 1, 4), b = a + n(rng, 1, 3), c = b + n(rng, 1, 3), divide = choose(rng, [false, true]);
        const rhs = divide ? `\\frac{x-${c}}{x-${b}}` : `\\frac{x-${b}}{x-${c}}`;
        return problem(`${divide ? 'Divide' : 'Multiply'} and simplify. Include all original restrictions, including where a divisor would be zero.`, `\\frac{x-${a}}{x-${b}}${divide ? '\\div' : '\\cdot'}${rhs}`, [expression_field('expression', 'Simplified expression', `(x-${a})/(x-${c})`, { form: 'reduced' }), set_field('excluded', 'Excluded x-values', [b, c])], [
            step(divide ? 'Invert the divisor and multiply.' : 'Multiply numerators and denominators.', `\\frac{(x-${a})(x-${b})}{(x-${b})(x-${c})}`),
            step('Cancel the common factor.', `\\frac{x-${a}}{x-${c}}`),
            step('Keep the original denominator and divisor restrictions.', `x\\ne${b},${c}`),
        ]);
    }),
    concept('1_6_rational_addition', 1, '1.6', 'Adding rational expressions with unlike denominators', rng => {
        const a = n(rng, 1, 5), b = a + n(rng, 1, 4), c = n(rng, 1, 5), d = n(rng, 1, 5);
        return problem('Combine into one fraction. List the excluded x-values.', `\\frac{${c}}{x-${a}}+\\frac{${d}}{x-${b}}`, [expression_field('expression', 'Combined expression', `(${c + d}x-${c * b + d * a})/((x-${a})(x-${b}))`, { form: 'combined' }), set_field('excluded', 'Excluded x-values', [a, b])], [
            step('Use the product of the distinct denominator factors as the common denominator.', `\\frac{${c}(x-${b})+${d}(x-${a})}{(x-${a})(x-${b})}`),
            step('Distribute and combine the numerator.', `\\frac{${c + d}x-${c * b + d * a}}{(x-${a})(x-${b})},\\quad x\\ne${a},${b}`),
        ]);
    }),
    concept('1_6_complex_fractions', 1, '1.6', 'Simplifying complex fractions', rng => {
        const a = n(rng, 1, 7), b = n(rng, 1, 7);
        return problem('Simplify this complex fraction and list all excluded x-values.', `\\frac{1+\\frac{${a}}{x}}{1-\\frac{${b}}{x}}`, [expression_field('expression', 'Simplified expression', `(x+${a})/(x-${b})`, { form: 'reduced' }), set_field('excluded', 'Excluded x-values', [0, b])], [
            step('The inner fractions require x ≠ 0; the full denominator also cannot be zero.', `x\\ne0,${b}`),
            step('Multiply the numerator and denominator by x.', `\\frac{x+${a}}{x-${b}}`),
        ]);
    }),

    concept('2_1_distance_midpoint', 2, '2.1', 'Distance and midpoint in the coordinate plane', rng => {
        const x = n(rng, -6, 6), y = n(rng, -6, 6), dx = nonzero(rng), dy = nonzero(rng);
        return problem('Find the distance and the midpoint between the two points. Enter an exact square root for the distance, or round it to at least 4 decimal places.', `A=(${x},${y}),\\quad B=(${x + dx},${y + dy})`, [number_field('distance', 'Distance', Math.hypot(dx, dy), { tolerance: 0.000051 }), number_field('midpoint_x', 'Midpoint x-coordinate', x + dx / 2), number_field('midpoint_y', 'Midpoint y-coordinate', y + dy / 2)], [
            step('Subtract coordinates and use the Pythagorean theorem.', `d=\\sqrt{(${dx})^2+(${dy})^2}=\\sqrt{${dx * dx + dy * dy}}`),
            step('Average each pair of coordinates.', `M=\\left(\\frac{${x}+(${x + dx})}{2},\\frac{${y}+(${y + dy})}{2}\\right)=(${x + dx / 2},${y + dy / 2})`),
        ]);
    }),
    concept('2_1_intercepts', 2, '2.1', 'Finding intercepts of a graph', rng => {
        const a = nonzero(rng), b = nonzero(rng), c = n(rng, 2, 12);
        return problem('Find the x-coordinate of the x-intercept and the y-coordinate of the y-intercept.', `${a}x ${signed(b)}y=${c}`, [number_field('x_intercept', 'x-intercept: x', c / a), number_field('y_intercept', 'y-intercept: y', c / b)], [
            step('Set y = 0 to find the x-intercept.', `${a}x=${c}\\quad\\Rightarrow\\quad x=${fraction(c, a)}`),
            step('Set x = 0 to find the y-intercept.', `${b}y=${c}\\quad\\Rightarrow\\quad y=${fraction(c, b)}`),
        ]);
    }),
    concept('2_1_graph_linear_equation', 2, '2.1', 'Graphing an equation through its intercepts', rng => {
        const x_intercept = nonzero(rng), y_intercept = nonzero(rng);
        return problem('Graph the line by placing A at its x-intercept and B at its y-intercept. Drag the points or enter their coordinates.', `${y_intercept}x ${signed(x_intercept)}y=${x_intercept * y_intercept}`, [number_field('x_a', 'A: x-coordinate', x_intercept), number_field('y_a', 'A: y-coordinate', 0), number_field('x_b', 'B: x-coordinate', 0), number_field('y_b', 'B: y-coordinate', y_intercept)], [
            step('For the x-intercept, set y = 0 and solve for x.', `A=(${x_intercept},0)`),
            step('For the y-intercept, set x = 0 and solve for y.', `B=(0,${y_intercept})`),
            step('The straight line through these two intercepts is the graph of the equation.'),
        ], { graph: { kind: 'line', points: [{ x_field: 'x_a', y_field: 'y_a', label: 'A' }, { x_field: 'x_b', y_field: 'y_b', label: 'B' }], min: -10, max: 10, step: 1 } });
    }),
    concept('2_2_linear_equations', 2, '2.2', 'Solving linear equations with distribution', rng => {
        const a = n(rng, 2, 7), c = n(rng, 1, a - 1), b = nonzero(rng), root = n(rng, -8, 8), d = (a - c) * root + a * b;
        return problem('Solve for x.', `${a}(x ${signed(b)})=${c}x ${signed(d)}`, [number_field('answer', 'x', root)], [
            step('Distribute and collect variable terms.', `${a}x ${signed(a * b)}=${c}x ${signed(d)}`),
            step('Move constants to the other side.', `${a - c}x=${d - a * b}`),
            step('Divide by the coefficient of x.', `x=${root}`),
        ]);
    }),
    concept('2_2_fraction_equations', 2, '2.2', 'Clearing denominators in linear equations', rng => {
        const a = n(rng, 2, 7), b = n(rng, 2, 7), c = nonzero(rng), root = n(rng, -9, 9), rhs = (root + c) / a + root / b;
        return problem('Solve the equation. Fractions are accepted.', `\\frac{x ${signed(c)}}{${a}}+\\frac{x}{${b}}=${fraction((root + c) * b + root * a, a * b)}`, [number_field('answer', 'x', root)], [
            step('Multiply every term by the product of the denominators.', `${b}(x ${signed(c)})+${a}x=${Math.round(rhs * a * b)}`),
            step('Collect x-terms and isolate x.', `${a + b}x=${(a + b) * root}\\quad\\Rightarrow\\quad x=${root}`),
        ]);
    }),
    concept('2_2_equation_classification', 2, '2.2', 'Identities and inconsistent equations', rng => {
        const a = n(rng, 2, 8), b = nonzero(rng), identity = choose(rng, [true, false]), offset = identity ? 0 : nonzero(rng);
        return problem('Determine the solution set.', `${a}(x ${signed(b)})=${a}x ${signed(a * b + offset)}`, [choice_field('answer', 'Solutions', identity ? 'All real numbers' : 'No solution', choices(['All real numbers', 'No solution', 'Exactly one solution']))], [
            step('Distribute and subtract the same x-term from both sides.', `${a * b}=${a * b + offset}`),
            step(identity ? 'This true statement holds for every real x.' : 'This contradiction cannot hold for any x.'),
        ]);
    }),
    concept('2_3_linear_models', 2, '2.3', 'Building linear equations from applications', rng => {
        const fee = n(rng, 5, 30), rate = n(rng, 2, 12), hours = n(rng, 2, 10), total = fee + rate * hours;
        return problem(`A rental costs $${fee} plus $${rate} per hour. The total charge is $${total}. Let x be the number of hours. Enter the cost expression in x, then solve for the hours.`, '', [expression_field('model', 'Cost expression', `${fee}+${rate}x`), number_field('hours', 'Hours rented', hours)], [
            step('Total cost equals the fixed fee plus the hourly charge.', `${fee}+${rate}x=${total}`),
            step('Subtract the fee and divide by the hourly rate.', `x=\\frac{${total}-${fee}}{${rate}}=${hours}`),
        ]);
    }),
    concept('2_3_mixture_models', 2, '2.3', 'Mixture applications', rng => {
        const low = choose(rng, [10, 20, 30]), high = low + choose(rng, [20, 30, 40]), a = n(rng, 2, 8), b = n(rng, 2, 8), total = a + b;
        return problem(`Mix ${total} liters of solution using a ${low}% solution and a ${high}% solution. The finished mixture must contain ${(low * a + high * b) / 100} liters of pure solute. How many liters of each should be used?`, '', [number_field('low_volume', `Liters of ${low}% solution`, a), number_field('high_volume', `Liters of ${high}% solution`, b)], [
            step('Let x be the volume of weaker solution; the other volume is the total minus x.', `${low / 100}x+${high / 100}(${total}-x)=${(low * a + high * b) / 100}`),
            step('Collect x-terms and solve.', `${(low - high) / 100}x=${(low - high) * a / 100}\\quad\\Rightarrow\\quad x=${a}`),
            step('Subtract from the total volume.', `${total}-${a}=${b}`),
        ]);
    }),
    concept('2_3_work_rate_models', 2, '2.3', 'Combined work-rate applications', rng => {
        const a = n(rng, 2, 10), b = n(rng, 2, 10);
        return problem(`One pump fills a tank in ${a} hours, and a second fills it in ${b} hours. How long do they take working together at constant rates?`, '', [number_field('answer', 'Hours', a * b / (a + b))], [
            step('Add the fractions of a tank filled per hour.', `r=\\frac1{${a}}+\\frac1{${b}}=\\frac{${a + b}}{${a * b}}`),
            step('Time is one tank divided by the combined rate.', `t=\\frac{${a * b}}{${a + b}}\\text{ hours}`),
        ]);
    }),
    concept('2_3_motion_models', 2, '2.3', 'Distance, speed, and time applications', rng => {
        const speed_a = n(rng, 3, 8) * 10, speed_b = n(rng, 3, 8) * 10, hours = n(rng, 2, 6), distance = (speed_a + speed_b) * hours;
        return problem(`Two travelers start ${distance} km apart at the same time and move toward each other. Their speeds are ${speed_a} km/h and ${speed_b} km/h. How long until they meet, and how far has the first traveler gone?`, '', [number_field('time', 'Time in hours', hours), number_field('distance', 'First traveler’s distance in km', speed_a * hours)], [
            step('The distances traveled add to the initial separation.', `${speed_a}t+${speed_b}t=${distance}`),
            step('Combine the closing speeds and solve for time.', `t=\\frac{${distance}}{${speed_a + speed_b}}=${hours}`),
            step('Use distance = speed × time for the first traveler.', `d=${speed_a}(${hours})=${speed_a * hours}\\text{ km}`),
        ]);
    }),
    concept('2_4_complex_addition', 2, '2.4', 'Adding and subtracting complex numbers', rng => {
        const a = nonzero(rng), b = nonzero(rng), c = nonzero(rng), d = nonzero(rng), sign = choose(rng, [-1, 1]);
        return problem('Combine and write the result as a + bi.', `(${a} ${signed(b)}i)${sign === 1 ? '+' : '-'}(${c} ${signed(d)}i)`, [number_field('real', 'a: real part', a + sign * c), number_field('imaginary', 'b: imaginary coefficient', b + sign * d)], [
            step(sign === 1 ? 'Group the real terms together and the imaginary terms together.' : 'Distribute the subtraction to both terms in the second number.'),
            step('Combine the two types of terms separately.', `${a + sign * c} ${signed(b + sign * d)}i`),
        ]);
    }),
    concept('2_4_complex_arithmetic', 2, '2.4', 'Multiplying complex numbers', rng => {
        const a = nonzero(rng), b = nonzero(rng), c = nonzero(rng), d = nonzero(rng);
        return problem('Multiply and write the result as a + bi.', `(${a} ${signed(b)}i)(${c} ${signed(d)}i)`, [number_field('real', 'a: real part', a * c - b * d), number_field('imaginary', 'b: imaginary coefficient', a * d + b * c)], [
            step('Distribute the factors.', `${a * c}+(${a * d + b * c})i+(${b * d})i^2`),
            step('Use i² = −1 and combine real terms.', `${a * c - b * d} ${signed(a * d + b * c)}i`),
        ]);
    }),
    concept('2_4_complex_division', 2, '2.4', 'Dividing complex numbers with conjugates', rng => {
        const a = nonzero(rng), b = nonzero(rng), c = nonzero(rng), d = nonzero(rng), denominator = c * c + d * d;
        return problem('Divide and write the result as a + bi. Fractions are accepted.', `\\frac{${a} ${signed(b)}i}{${c} ${signed(d)}i}`, [number_field('real', 'a: real part', (a * c + b * d) / denominator), number_field('imaginary', 'b: imaginary coefficient', (b * c - a * d) / denominator)], [
            step('Multiply numerator and denominator by the conjugate of the denominator.', `\\frac{(${a} ${signed(b)}i)(${c} ${signed(-d)}i)}{(${c} ${signed(d)}i)(${c} ${signed(-d)}i)}`),
            step('The denominator is the sum of two squares.', `\\frac{${a * c + b * d} ${signed(b * c - a * d)}i}{${denominator}}`),
        ]);
    }),
    concept('2_4_imaginary_powers', 2, '2.4', 'Powers of i and square roots of negative numbers', rng => {
        const exponent = n(rng, 5, 40), a = n(rng, 2, 9), remainder = exponent % 4;
        return problem('Simplify each expression. For the square root, use the principal square root.', `i^{${exponent}},\\qquad\\sqrt{${-a * a}}`, [choice_field('power', `i^${exponent}`, ['1', 'i', '-1', '-i'][remainder], choices(['1', 'i', '-1', '-i'])), number_field('root', 'Coefficient of i in the square root', a)], [
            step('Powers of i repeat every four powers.', `${exponent}\\equiv${remainder}\\pmod4\\quad\\Rightarrow\\quad i^{${exponent}}=${['1', 'i', '-1', '-i'][remainder]}`),
            step('Use the principal square root of −1.', `\\sqrt{${-a * a}}=${a}i`),
        ]);
    }),
    concept('2_5_quadratic_factoring', 2, '2.5', 'Solving quadratics by factoring', rng => {
        const a = nonzero(rng), b = nonzero(rng);
        return problem('Find every real solution. Enter each distinct solution once.', `x^2 ${signed(-(a + b))}x ${signed(a * b)}=0`, [set_field('answer', 'Solution set', [...new Set([a, b])])], [
            step('Factor the quadratic.', `${factor(a)}${factor(b)}=0`),
            step('By the zero-product property, at least one factor is zero.', `x=${a}\\quad\\text{or}\\quad x=${b}`),
        ]);
    }),
    concept('2_5_completing_square', 2, '2.5', 'Solving quadratics by completing the square', rng => {
        const h = nonzero(rng), k = choose(rng, [2, 3, 5, 6, 7, 8, 10]);
        return problem('Complete the square, then solve over the reals. Enter exact square-root expressions, or round each solution to at least 4 decimal places.', `x^2 ${signed(-2 * h)}x=${k - h * h}`, [number_field('added', 'Number added to both sides', h * h), set_field('answer', 'Solution set', [h - Math.sqrt(k), h + Math.sqrt(k)], { tolerance: 0.000051 })], [
            step('Add the square of half the x-coefficient to both sides.', `x^2 ${signed(-2 * h)}x+${h * h}=${k}`),
            step('Rewrite the perfect square and take both square roots.', `(x ${signed(-h)})^2=${k}\\quad\\Rightarrow\\quad x=${h}\\pm\\sqrt{${k}}`),
        ]);
    }),
    concept('2_5_quadratic_formula', 2, '2.5', 'The quadratic formula and discriminant', rng => {
        const a = n(rng, 1, 5), b = nonzero(rng), c = -n(rng, 1, 7), discriminant = b * b - 4 * a * c;
        return problem('Use the quadratic formula to find all real solutions. Use exact sqrt(...) expressions, or round each solution to at least 4 decimal places.', `${a}x^2 ${signed(b)}x ${signed(c)}=0`, [number_field('discriminant', 'Discriminant', discriminant), set_field('answer', 'Solution set', [(-b - Math.sqrt(discriminant)) / (2 * a), (-b + Math.sqrt(discriminant)) / (2 * a)], { tolerance: 0.000051 })], [
            step('Identify a, b, and c, then compute the discriminant.', `b^2-4ac=(${b})^2-4(${a})(${c})=${discriminant}`),
            step('Substitute into the quadratic formula.', `x=\\frac{${-b}\\pm\\sqrt{${discriminant}}}{${2 * a}}`),
        ]);
    }),
    concept('2_5_complex_quadratics', 2, '2.5', 'Quadratics with complex solutions', rng => {
        const a = nonzero(rng), b = n(rng, 1, 7);
        return problem('Write the two solutions as a ± bi, with b positive.', `x^2 ${signed(-2 * a)}x+${a * a + b * b}=0`, [number_field('real', 'a', a), number_field('imaginary', 'b (positive)', b)], [
            step('Complete the square.', `(x ${signed(-a)})^2=${-b * b}`),
            step('Take both complex square roots.', `x=${a}\\pm${b}i`),
        ]);
    }),
    concept('2_6_rational_equations', 2, '2.6', 'Rational equations and excluded solutions', rng => {
        const a = n(rng, 1, 6), b = a + n(rng, 1, 5), excluded = choose(rng, [true, false]), rhs = excluded ? a + b : a + b + n(rng, 1, 5), candidate = rhs - a;
        return problem('Solve over the reals, checking the original denominator. An empty solution set is allowed.', `\\frac{(x+${a})(x-${b})}{x-${b}}=${rhs}`, [set_field('answer', 'Solution set', excluded ? [] : [candidate])], [
            step('The original denominator excludes one value.', `x\\ne${b}`),
            step('For allowed x, cancel the common factor and solve.', `x+${a}=${rhs}\\quad\\Rightarrow\\quad x=${candidate}`),
            step(excluded ? 'The candidate is excluded from the original equation, so there is no solution.' : 'The candidate is permitted and satisfies the original equation.'),
        ]);
    }),
    concept('2_6_radical_equations', 2, '2.6', 'Radical equations and extraneous roots', rng => {
        const k = n(rng, 2, 6), shift = n(rng, -5, 5), constant = k * k - k + shift;
        return problem('Solve over the reals. Check every candidate in the original equation.', `\\sqrt{x ${signed(constant)}}=x ${signed(shift)}`, [set_field('answer', 'Solution set', [k - shift])], [
            step('Let u = x plus the constant on the right. The right side must be nonnegative.', `u=x ${signed(shift)},\\qquad u\\ge0`),
            step('Square both sides and rearrange.', `u^2-u-${k * k - k}=0\\quad\\Rightarrow\\quad (u-${k})(u+${k - 1})=0`),
            step('Reject the negative value of u, which cannot equal a square root.', `u=${k}\\quad\\Rightarrow\\quad x=${k - shift}`),
            step('Check in the original equation.', `\\sqrt{${k * k}}=${k}`),
        ]);
    }),
    concept('2_6_quadratic_form', 2, '2.6', 'Equations quadratic in form', rng => {
        const a = n(rng, 1, 4), b = a + n(rng, 1, 3), p = a * a, q = b * b;
        return problem('Find all real solutions using a substitution.', `x^4-${p + q}x^2+${p * q}=0`, [set_field('answer', 'Solution set', [-b, -a, a, b])], [
            step('Let u = x² and factor the resulting quadratic.', `u^2-${p + q}u+${p * q}=(u-${p})(u-${q})=0`),
            step('Substitute x² back for u, and take both square roots.', `x^2=${p}\\text{ or }${q}\\quad\\Rightarrow\\quad x=\\pm${a},\\pm${b}`),
        ]);
    }),
    concept('2_6_absolute_equations', 2, '2.6', 'Absolute-value equations', rng => {
        const a = n(rng, 1, 5), b = nonzero(rng), c = n(rng, 1, 10);
        return problem('Find all real solutions.', `|${linear(a, b)}|=${c}`, [set_field('answer', 'Solution set', [(-c - b) / a, (c - b) / a])], [
            step('Split into the two possible signs of the inside expression.', `${linear(a, b)}=${c}\\quad\\text{or}\\quad${linear(a, b)}=${-c}`),
            step('Solve both linear equations.', `x=${fraction(c - b, a)}\\quad\\text{or}\\quad x=${fraction(-c - b, a)}`),
        ]);
    }),
    concept('2_7_linear_inequalities', 2, '2.7', 'Linear inequalities and sign reversal', rng => {
        const a = -n(rng, 1, 7), b = nonzero(rng), root = n(rng, -8, 8), inclusive = choose(rng, [true, false]), rhs = a * root + b;
        return problem('Solve and enter the solution in interval notation.', `${linear(a, b)}${inclusive ? '\\le' : '<'}${rhs}`, [interval_field('answer', 'Solution interval', `${inclusive ? '[' : '('}${root},inf)`)], [
            step('Subtract the constant from both sides.', `${a}x${inclusive ? '\\le' : '<'}${a * root}`),
            step('Divide by a negative number and reverse the inequality.', `x${inclusive ? '\\ge' : '>'}${root}`),
            step('The solution extends from the boundary to positive infinity.', `${inclusive ? '[' : '('}${root},\\infty)`),
        ]);
    }),
    concept('2_7_compound_inequalities', 2, '2.7', 'Compound inequalities and intersections', rng => {
        const low = n(rng, -7, 2), high = low + n(rng, 2, 8), a = n(rng, 1, 5), b = nonzero(rng);
        return problem('Solve the compound inequality. Enter one interval.', `${a * low + b}<${linear(a, b)}\\le${a * high + b}`, [interval_field('answer', 'Solution interval', `(${low},${high}]`)], [
            step('Subtract the same constant from all three parts.', `${a * low}<${a}x\\le${a * high}`),
            step('Divide all three parts by the positive coefficient.', `${low}<x\\le${high}`),
            step('Use an open endpoint for < and a closed endpoint for ≤.', `(${low},${high}]`),
        ]);
    }),
    concept('2_7_absolute_inequalities', 2, '2.7', 'Absolute-value inequalities and unions', rng => {
        const center = n(rng, -6, 6), radius = n(rng, 1, 6), outside = choose(rng, [true, false]);
        const expected = outside ? `(-inf,${center - radius}] U [${center + radius},inf)` : `(${center - radius},${center + radius})`;
        return problem('Solve and use interval notation. Separate intervals in a union with U.', `|x ${signed(-center)}|${outside ? '\\ge' : '<'}${radius}`, [interval_field('answer', 'Solution interval or union', expected)], [
            step(outside ? 'A distance at least the radius means the point is on either outside ray.' : 'A distance less than the radius places the point between the two boundaries.'),
            step('Write the corresponding inequalities.', outside ? `x\\le${center - radius}\\quad\\text{or}\\quad x\\ge${center + radius}` : `${center - radius}<x<${center + radius}`),
        ]);
    }),

    concept('3_1_function_evaluation', 3, '3.1', 'Function notation and evaluation', rng => {
        const a = nonzero(rng), b = nonzero(rng), c = nonzero(rng), x = n(rng, -5, 5);
        return problem('Evaluate the function at the given input.', `f(x)=${a}x^2 ${signed(b)}x ${signed(c)},\\qquad f(${x})=?`, [number_field('answer', `f(${x})`, a * x * x + b * x + c)], [
            step('Replace every occurrence of x with the input.', `f(${x})=${a}(${x})^2+(${b})(${x})+(${c})`),
            step('Evaluate powers and products before adding.', `f(${x})=${a * x * x + b * x + c}`),
        ]);
    }),
    concept('3_1_function_relations', 3, '3.1', 'Recognizing functions from ordered pairs', rng => {
        const x = n(rng, -6, 4), y = n(rng, -6, 5), is_function = choose(rng, [true, false]);
        const pairs = [[x, y], [x + 1, y + 2], [is_function ? x + 2 : x, y + 4]];
        return problem('Does this relation define y as a function of x?', `\\{${pairs.map(pair => `(${pair.join(',')})`).join(',')}\\}`, [choice_field('answer', 'Is this a function?', is_function ? 'Yes' : 'No', choices(['Yes', 'No']))], [
            step('A function assigns exactly one output to each input.'),
            step(is_function ? 'Each input occurs once, so the relation is a function.' : `The input ${x} has two different outputs (${y} and ${y + 4}), so this is not a function.`),
        ]);
    }),
    concept('3_1_piecewise_evaluation', 3, '3.1', 'Evaluating piecewise-defined functions', rng => {
        const boundary = n(rng, -3, 3), input = boundary + choose(rng, [-2, -1, 0, 1, 2]), a = n(rng, 2, 5), b = nonzero(rng), left = input < boundary;
        return problem('Use the branch whose condition contains the input.', `f(x)=\\begin{cases}${linear(a, b)}&x<${boundary}\\\\x^2 ${signed(b)}&x\\ge${boundary}\\end{cases},\\qquad f(${input})=?`, [number_field('answer', `f(${input})`, left ? a * input + b : input ** 2 + b)], [
            step(`Since ${input} ${left ? '<' : '≥'} ${boundary}, use the ${left ? 'first' : 'second'} branch.`),
            step('Substitute into that branch only.', left ? `f(${input})=${a}(${input})+(${b})=${a * input + b}` : `f(${input})=(${input})^2+(${b})=${input ** 2 + b}`),
        ]);
    }),
    concept('3_2_rational_domain', 3, '3.2', 'Domains of rational functions', rng => {
        const a = n(rng, -7, 1), b = a + n(rng, 2, 8);
        return problem('Find the domain. Give a union of intervals.', `f(x)=\\frac{x ${signed(-a)}}{(x ${signed(-a)})(x ${signed(-b)})}`, [interval_field('answer', 'Domain', `(-inf,${a}) U (${a},${b}) U (${b},inf)`)], [
            step('Both original denominator factors must be nonzero.', `x\\ne${a},${b}`),
            step('Canceling a factor does not put its excluded input back into the domain.'),
            step('Split the real number line at both excluded values.', `(-\\infty,${a})\\cup(${a},${b})\\cup(${b},\\infty)`),
        ]);
    }),
    concept('3_2_radical_domain', 3, '3.2', 'Domains with radicals and denominators', rng => {
        const a = n(rng, -6, 3), b = a + n(rng, 1, 7);
        return problem('Find the real domain. Account for both the square root and the denominator.', `f(x)=\\frac{\\sqrt{x ${signed(-a)}}}{x ${signed(-b)}}`, [interval_field('answer', 'Domain', `[${a},${b}) U (${b},inf)`)], [
            step('The radicand must be nonnegative.', `x ${signed(-a)}\\ge0\\quad\\Rightarrow\\quad x\\ge${a}`),
            step('The denominator excludes its zero.', `x\\ne${b}`),
            step('Intersect these requirements.', `[${a},${b})\\cup(${b},\\infty)`),
        ]);
    }),
    concept('3_2_function_range', 3, '3.2', 'Ranges of quadratic functions', rng => {
        const a = nonzero(rng), h = n(rng, -5, 5), k = n(rng, -7, 7);
        return problem('Find the range of the function over all real inputs.', `f(x)=${a}(x ${signed(-h)})^2 ${signed(k)}`, [interval_field('answer', 'Range', a > 0 ? `[${k},inf)` : `(-inf,${k}]`)], [
            step('A square is nonnegative and is zero when x equals the horizontal shift.', `(x ${signed(-h)})^2\\ge0`),
            step(a > 0 ? `The positive leading coefficient gives a minimum output of ${k}.` : `The negative leading coefficient gives a maximum output of ${k}.`),
        ]);
    }),
    concept('3_3_average_rate', 3, '3.3', 'Average rate of change', rng => {
        const a = nonzero(rng), b = nonzero(rng), x_1 = n(rng, -5, 2), x_2 = x_1 + n(rng, 1, 6), y_1 = a * x_1 ** 2 + b, y_2 = a * x_2 ** 2 + b;
        return problem('Find the average rate of change over the given interval.', `f(x)=${a}x^2 ${signed(b)},\\qquad [${x_1},${x_2}]`, [number_field('answer', 'Average rate of change', (y_2 - y_1) / (x_2 - x_1))], [
            step('Evaluate the function at both endpoints.', `f(${x_1})=${y_1},\\quad f(${x_2})=${y_2}`),
            step('Divide the change in output by the change in input.', `\\frac{f(${x_2})-f(${x_1})}{${x_2}-(${x_1})}=\\frac{${y_2 - y_1}}{${x_2 - x_1}}=${(y_2 - y_1) / (x_2 - x_1)}`),
        ]);
    }),
    concept('3_3_difference_quotient', 3, '3.3', 'Simplifying the difference quotient', rng => {
        const a = nonzero(rng), b = nonzero(rng), c = nonzero(rng);
        return problem('Simplify the difference quotient for h ≠ 0. Your answer may contain x and h.', `f(x)=${a}x^2 ${signed(b)}x ${signed(c)},\\qquad\\frac{f(x+h)-f(x)}{h}`, [expression_field('answer', 'Simplified difference quotient', `${2 * a}x+${a}h+${b}`, { form: 'reduced' })], [
            step('Substitute x + h and subtract the original function.', `\\frac{${a}(x+h)^2+(${b})(x+h)+(${c})-(${a}x^2+(${b})x+(${c}))}{h}`),
            step('Expand and cancel matching terms in the numerator.', `\\frac{${2 * a}xh+${a}h^2+${b}h}{h}`),
            step('Factor out h and cancel it, using h ≠ 0.', `${2 * a}x ${signed(a)}h ${signed(b)}`),
        ]);
    }),
    concept('3_3_increase_decrease', 3, '3.3', 'Increasing and decreasing intervals', rng => {
        const a = nonzero(rng), h = n(rng, -7, 7), k = n(rng, -6, 6);
        return problem('Give the open intervals where this parabola is increasing and decreasing.', `f(x)=${a}(x ${signed(-h)})^2 ${signed(k)}`, [interval_field('increasing', 'Increasing on', a > 0 ? `(${h},inf)` : `(-inf,${h})`), interval_field('decreasing', 'Decreasing on', a > 0 ? `(-inf,${h})` : `(${h},inf)`)], [
            step('Locate the vertex and determine which way the parabola opens.', `V=(${h},${k}),\\quad a=${a}`),
            step(a > 0 ? 'Reading left to right, an upward-opening parabola falls toward its vertex and rises after it.' : 'Reading left to right, a downward-opening parabola rises toward its vertex and falls after it.'),
        ]);
    }),
    concept('3_3_even_odd', 3, '3.3', 'Even, odd, and neither symmetry', rng => {
        const a = nonzero(rng), b = nonzero(rng), kind = n(rng, 0, 2), labels = ['Even', 'Odd', 'Neither'];
        const formulas = [`${a}x^4 ${signed(b)}x^2`, `${a}x^3 ${signed(b)}x`, `${a}x^2 ${signed(b)}x`];
        return problem('Classify the function by symmetry.', `f(x)=${formulas[kind]}`, [choice_field('answer', 'Symmetry', labels[kind], choices(labels))], [
            step('Replace x with −x and compare the result with f(x) and −f(x).'),
            step(['Only even powers appear, so f(−x) = f(x): symmetry about the y-axis.', 'Only odd powers appear, so f(−x) = −f(x): symmetry about the origin.', 'Nonzero even and odd powers both appear, so neither identity holds.'][kind]),
        ]);
    }),
    concept('3_3_extrema', 3, '3.3', 'Absolute extrema on a closed interval', rng => {
        const h = n(rng, -3, 3), k = n(rng, -6, 6), left_distance = n(rng, 1, 3), right_distance = n(rng, 4, 6), a = choose(rng, [-2, -1, 1, 2]), low = h - left_distance, high = h + right_distance;
        const vertex_value = k, far_value = a * right_distance ** 2 + k;
        return problem('Find the absolute minimum and maximum values on this closed interval.', `f(x)=${a}(x ${signed(-h)})^2 ${signed(k)},\\qquad ${low}\\le x\\le${high}`, [number_field('minimum', 'Minimum value', Math.min(vertex_value, far_value)), number_field('maximum', 'Maximum value', Math.max(vertex_value, far_value))], [
            step('The vertex is inside the interval, so compare it with both endpoints.', `f(${h})=${k},\\quad f(${low})=${a * left_distance ** 2 + k},\\quad f(${high})=${far_value}`),
            step('The smallest and largest of these values are the absolute extrema.', `\\min=${Math.min(vertex_value, far_value)},\\qquad\\max=${Math.max(vertex_value, far_value)}`),
        ]);
    }),
    concept('3_4_composition_evaluation', 3, '3.4', 'Evaluating compositions of functions', rng => {
        const a = nonzero(rng), b = nonzero(rng), c = n(rng, -5, 5), x = n(rng, -4, 4), inner = x * x + c;
        return problem('Evaluate both compositions at the given input. The order matters.', `f(x)=${linear(a, b)},\\quad g(x)=x^2 ${signed(c)},\\quad x=${x}`, [number_field('f_after_g', `(f ∘ g)(${x})`, a * inner + b), number_field('g_after_f', `(g ∘ f)(${x})`, (a * x + b) ** 2 + c)], [
            step('For f ∘ g, evaluate g first and feed its output into f.', `g(${x})=${inner},\\quad f(${inner})=${a * inner + b}`),
            step('For g ∘ f, evaluate f first.', `f(${x})=${a * x + b},\\quad g(${a * x + b})=${(a * x + b) ** 2 + c}`),
        ]);
    }),
    concept('3_4_symbolic_composition', 3, '3.4', 'Forming a composite function', rng => {
        const a = n(rng, 2, 5), b = nonzero(rng), c = nonzero(rng);
        return problem('Find (f ∘ g)(x). An equivalent expanded or unexpanded expression is accepted.', `f(x)=x^2 ${signed(c)},\\quad g(x)=${linear(a, b)}`, [expression_field('answer', '(f ∘ g)(x)', `(${a}x+${b})^2+${c}`)], [
            step('Replace every x in the outer function with the entire inner function.', `f(g(x))=(${linear(a, b)})^2 ${signed(c)}`),
            step('If desired, expand and combine.', `${a * a}x^2 ${signed(2 * a * b)}x ${signed(b * b + c)}`),
        ]);
    }),
    concept('3_4_quotient_domain', 3, '3.4', 'Function operations and their domains', rng => {
        const a = n(rng, -5, 4), b = a + n(rng, 1, 5);
        return problem('Find f/g and its domain. Enter the domain as a union of intervals.', `f(x)=x ${signed(-a)},\\qquad g(x)=x ${signed(-b)}`, [expression_field('quotient', '(f/g)(x)', `(x-${a})/(x-${b})`), interval_field('domain', 'Domain', `(-inf,${b}) U (${b},inf)`)], [
            step('Divide the output expressions.', `\\left(\\frac fg\\right)(x)=\\frac{x ${signed(-a)}}{x ${signed(-b)}}`),
            step('Both functions are defined everywhere, but the divisor cannot equal zero.', `x\\ne${b}`),
        ]);
    }),
    concept('3_4_composite_domain', 3, '3.4', 'Domains of composite functions', rng => {
        const a = n(rng, 1, 5), b = n(rng, -6, 6);
        return problem('Find the domain of f ∘ g.', `f(x)=\\sqrt{x},\\qquad g(x)=${linear(a, b)}`, [interval_field('domain', 'Domain of f ∘ g', `[${-b / a},inf)`)], [
            step('The output of g must be a permitted input to the square root.', `${linear(a, b)}\\ge0`),
            step('Solve the inequality.', `x\\ge${fraction(-b, a)}`),
        ]);
    }),
    concept('3_5_transformed_points', 3, '3.5', 'Transforming points on a function graph', rng => {
        const x = n(rng, -4, 4), y = nonzero(rng), a = choose(rng, [-3, -2, -1, 2, 3]), b = choose(rng, [-2, -1, 2]), h = n(rng, -5, 5), k = n(rng, -5, 5);
        return problem(`The point (${x}, ${y}) lies on y = f(x). Find the corresponding point on y = g(x).`, `g(x)=${a}f\\left(${b}(x ${signed(-h)})\\right) ${signed(k)}`, [number_field('x', 'New x-coordinate', h + x / b), number_field('y', 'New y-coordinate', a * y + k)], [
            step('Set the new inside argument equal to the old input.', `${b}(x ${signed(-h)})=${x}\\quad\\Rightarrow\\quad x=${h + x / b}`),
            step('Apply the outside transformations to the old output.', `y=${a}(${y})+(${k})=${a * y + k}`),
        ]);
    }),
    concept('3_5_transformation_equations', 3, '3.5', 'Writing transformed function equations', rng => {
        const h = n(rng, 1, 6), k = n(rng, 1, 6), a = n(rng, 2, 5);
        return problem(`Start with f(x) = x². Shift right ${h}, stretch vertically by ${a}, reflect across the x-axis, then shift up ${k}. Write the resulting function.`, '', [expression_field('answer', 'g(x)', `-${a}(x-${h})^2+${k}`)], [
            step('A right shift replaces x by x minus the shift.', `(x-${h})^2`),
            step('Multiply the output to stretch and reflect, then add the vertical shift.', `g(x)=-${a}(x-${h})^2+${k}`),
        ]);
    }),
    concept('3_5_graph_parabola', 3, '3.5', 'Graphing a transformed quadratic', rng => {
        const a = choose(rng, [-3, -2, -1, 1, 2, 3]), h = n(rng, -4, 4), k = n(rng, -4, 4);
        return problem('Graph the parabola. Place V at the vertex and P on the curve exactly one unit to the right of V. Drag the points or enter coordinates.', `g(x)=${a}(x ${signed(-h)})^2 ${signed(k)}`, [number_field('vertex_x', 'V: x-coordinate', h), number_field('vertex_y', 'V: y-coordinate', k), number_field('point_x', 'P: x-coordinate', h + 1), number_field('point_y', 'P: y-coordinate', a + k)], [
            step('Read the horizontal and vertical shifts to find the vertex.', `V=(${h},${k})`),
            step('Move one unit to the right and evaluate the function there.', `g(${h + 1})=${a}(1)^2+(${k})=${a + k}`),
            step('The second point determines the opening and vertical scale.', `P=(${h + 1},${a + k})`),
        ], { graph: { kind: 'parabola', points: [{ x_field: 'vertex_x', y_field: 'vertex_y', label: 'V' }, { x_field: 'point_x', y_field: 'point_y', label: 'P' }], min: -10, max: 10, step: 1 } });
    }),
    concept('3_5_horizontal_scaling', 3, '3.5', 'Distinguishing horizontal and vertical scaling', rng => {
        const a = n(rng, 2, 6), horizontal = choose(rng, [true, false]);
        const labels = [`Horizontal compression by a factor of ${a}`, `Horizontal stretch by a factor of ${a}`, `Vertical stretch by a factor of ${a}`, `Vertical compression by a factor of ${a}`];
        return problem('Describe the transformation from y = f(x). Here, “compression by a factor of a” means coordinates are divided by a.', horizontal ? `g(x)=f(${a}x)` : `g(x)=${a}f(x)`, [choice_field('answer', 'Transformation', labels[horizontal ? 0 : 2], choices(labels))], [
            step(horizontal ? `To reach the same old input, the new x-coordinate must be divided by ${a}. This compresses horizontally.` : `Every old output is multiplied by ${a}. This stretches vertically.`),
        ]);
    }),
    concept('3_6_absolute_graph', 3, '3.6', 'Vertices and ranges of absolute-value functions', rng => {
        const a = nonzero(rng), h = n(rng, -6, 6), k = n(rng, -6, 6);
        return problem('Find the vertex and range of this absolute-value function.', `f(x)=${a}|x ${signed(-h)}| ${signed(k)}`, [number_field('vertex_x', 'Vertex x-coordinate', h), number_field('vertex_y', 'Vertex y-coordinate', k), interval_field('range', 'Range', a > 0 ? `[${k},inf)` : `(-inf,${k}]`)], [
            step('The inside absolute value reaches zero at the horizontal shift.', `V=(${h},${k})`),
            step(a > 0 ? 'The graph opens upward, so its vertex gives the minimum output.' : 'The graph opens downward, so its vertex gives the maximum output.'),
        ]);
    }),
    concept('3_6_absolute_intercepts', 3, '3.6', 'Intercepts of absolute-value functions', rng => {
        const a = n(rng, 1, 5), h = n(rng, -6, 6), radius = n(rng, 1, 5), k = -a * radius;
        return problem('Find all x-intercepts (give their x-values) and the y-intercept (give its y-value).', `f(x)=${a}|x ${signed(-h)}| ${signed(k)}`, [set_field('x_intercepts', 'x-values at x-intercepts', [h - radius, h + radius]), number_field('y_intercept', 'y-value at y-intercept', a * Math.abs(h) + k)], [
            step('Set the output to zero and isolate the absolute value.', `|x ${signed(-h)}|=${radius}\\quad\\Rightarrow\\quad x=${h - radius},${h + radius}`),
            step('Substitute x = 0 for the y-intercept.', `f(0)=${a}|${-h}| ${signed(k)}=${a * Math.abs(h) + k}`),
        ]);
    }),
    concept('3_6_absolute_piecewise', 3, '3.6', 'Writing absolute value as a piecewise function', rng => {
        const a = n(rng, 1, 5), h = n(rng, -6, 6), k = nonzero(rng);
        return problem(`Write the two linear formulas for this absolute-value function. Use x < ${h} for the left branch and x ≥ ${h} for the right branch.`, `f(x)=${a}|x ${signed(-h)}| ${signed(k)}`, [expression_field('left', `Formula when x < ${h}`, `${-a}x+${a * h + k}`), expression_field('right', `Formula when x ≥ ${h}`, `${a}x+${-a * h + k}`)], [
            step('An absolute value negates its inside expression when that expression is negative.'),
            step('Write the left branch.', `-${a}(x ${signed(-h)}) ${signed(k)}=${-a}x ${signed(a * h + k)}`),
            step('Write the right branch.', `${a}(x ${signed(-h)}) ${signed(k)}=${a}x ${signed(-a * h + k)}`),
        ]);
    }),
    concept('3_7_linear_inverse', 3, '3.7', 'Finding an inverse function', rng => {
        const a = nonzero(rng), b = nonzero(rng);
        return problem('Find the inverse function.', `f(x)=${linear(a, b)}`, [expression_field('answer', 'f⁻¹(x)', `(x-${b})/${a}`)], [
            step('Write y = f(x), then interchange x and y.', `x=${a}y ${signed(b)}`),
            step('Solve for y.', `y=\\frac{x ${signed(-b)}}{${a}}`),
            step('This expression is the inverse.', `f^{-1}(x)=\\frac{x ${signed(-b)}}{${a}}`),
        ]);
    }),
    concept('3_7_inverse_verification', 3, '3.7', 'Verifying inverse functions by composition', rng => {
        const a = n(rng, 2, 6), b = nonzero(rng), correct = choose(rng, [true, false]), offset = correct ? b : b + n(rng, 1, 4);
        return problem('Are f and g inverse functions? Verify by composing them.', `f(x)=${linear(a, b)},\\qquad g(x)=\\frac{x ${signed(-offset)}}{${a}}`, [expression_field('composition', '(f ∘ g)(x)', `x+${b - offset}`), choice_field('answer', 'Are they inverses?', correct ? 'Yes' : 'No', choices(['Yes', 'No']))], [
            step('Substitute g(x) into f and simplify.', `f(g(x))=${a}\\left(\\frac{x ${signed(-offset)}}{${a}}\\right) ${signed(b)}=x ${signed(b - offset)}`),
            step(correct ? 'The reverse composition also equals x, so the functions undo each other.' : 'The composition is not the identity, so the functions are not inverses.'),
        ]);
    }),
    concept('3_7_restricted_inverse', 3, '3.7', 'Restricting a quadratic domain to obtain an inverse', rng => {
        const h = n(rng, -5, 5), k = n(rng, -6, 6), right = choose(rng, [true, false]), offset = n(rng, 1, 6), target = k + offset * offset;
        return problem(`The domain of f is restricted as shown. Find the domain of f⁻¹ and evaluate f⁻¹(${target}).`, `f(x)=(x ${signed(-h)})^2 ${signed(k)},\\qquad x${right ? '\\ge' : '\\le'}${h}`, [interval_field('domain', 'Domain of f⁻¹', `[${k},inf)`), number_field('value', `f⁻¹(${target})`, h + (right ? offset : -offset))], [
            step('The inverse domain is the range of the original function.', `\\operatorname{Dom}(f^{-1})=[${k},\\infty)`),
            step(`Solve for the original input, taking the ${right ? 'positive' : 'negative'} square-root branch to respect its restricted domain.`, `f^{-1}(x)=${h}${right ? '+' : '-'}\\sqrt{x ${signed(-k)}}`),
            step('Evaluate at the requested input.', `f^{-1}(${target})=${h}${right ? '+' : '-'}${offset}=${h + (right ? offset : -offset)}`),
        ]);
    }),
];
