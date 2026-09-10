import {
  problem, integer, choose, number_field, expression_field, set_field,
  interval_field, choice_field,
} from './core.js';

// Problems and their worked solutions are generated in memory. Only the stable
// concept IDs participate in persisted learning progress.
const nonzero = (rng, minimum = -5, maximum = 5) => {
  let value = 0;
  while (value === 0) value = integer(rng, minimum, maximum);
  return value;
};
const term = (value) => value < 0 ? `- ${Math.abs(value)}` : `+ ${value}`;
const shifted = (value, variable = 'x') => value === 0 ? variable : `${variable} ${term(-value)}`;
const decimal = (value, places = 4) => Number(value.toFixed(places));
const rational_latex = (value) => {
  if (Number.isInteger(value)) return String(value);
  for (let denominator = 2; denominator <= 120; denominator += 1) {
    const numerator = Math.round(value * denominator);
    if (Math.abs(numerator / denominator - value) < 1e-10) return `${numerator < 0 ? '-' : ''}\\frac{${Math.abs(numerator)}}{${denominator}}`;
  }
  return String(value);
};
const n = (id, label, expected, options = {}) => number_field(id, label, expected, options);
const c = (id, chapter, section, title, generate) => ({ id: `algebra_${id}`, chapter, section, title, generate });
const polynomial = (coefficients) => coefficients.map((value, index) => {
  const power = coefficients.length - index - 1;
  if (value === 0) return '';
  const magnitude = Math.abs(value);
  const body = power === 0 ? `${magnitude}` : `${magnitude === 1 ? '' : magnitude}x${power === 1 ? '' : `^${power}`}`;
  return `${value < 0 ? '-' : '+'}${body}`;
}).join('').replace(/^\+/, '') || '0';
const excluded = (values) => {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  return [`(-infinity, ${sorted[0]})`, ...sorted.slice(1).map((value, index) => `(${sorted[index]}, ${value})`), `(${sorted.at(-1)}, infinity)`].join(' U ');
};
const least_squares = (points) => {
  const count = points.length;
  const mean_x = points.reduce((sum, point) => sum + point[0], 0) / count;
  const mean_y = points.reduce((sum, point) => sum + point[1], 0) / count;
  const sxx = points.reduce((sum, point) => sum + (point[0] - mean_x) ** 2, 0);
  const sxy = points.reduce((sum, point) => sum + (point[0] - mean_x) * (point[1] - mean_y), 0);
  const syy = points.reduce((sum, point) => sum + (point[1] - mean_y) ** 2, 0);
  const slope = sxy / sxx;
  return { slope, intercept: mean_y - slope * mean_x, mean_x, mean_y, sxx, sxy, correlation: sxy / Math.sqrt(sxx * syy) };
};
const data_latex = (points, x_label = 'x', y_label = 'y') => `\\begin{array}{c|${'r'.repeat(points.length)}}${x_label}&${points.map((point) => point[0]).join('&')}\\\\${y_label}&${points.map((point) => point[1]).join('&')}\\end{array}`;
const regression_steps = (fit) => [
  { text: 'Compute the means of the explanatory and response values.', latex: `\\bar{x}=${decimal(fit.mean_x)},\\quad \\bar{y}=${decimal(fit.mean_y)}` },
  { text: 'Use centered sums to find the least-squares slope.', latex: `m=\\frac{\\sum(x_i-\\bar{x})(y_i-\\bar{y})}{\\sum(x_i-\\bar{x})^2}=\\frac{${decimal(fit.sxy)}}{${decimal(fit.sxx)}}=${decimal(fit.slope)}` },
  { text: 'The fitted line passes through the mean point.', latex: `b=\\bar{y}-m\\bar{x}=${decimal(fit.intercept)}` },
];

export const concepts = [
  c('4_1_graph_line', 4, '4.1', 'Graphing a line from its equation', (rng) => {
    const m = choose(rng, [-2, -1, 1, 2]), b = integer(rng, -3, 3);
    return problem('Graph the line by placing its y-intercept and its point at x = 2. Drag the points or enter their coordinates.', `y=${m}x ${term(b)}`, [
      n('x_1', 'First point x-coordinate (y-intercept)', 0), n('y_1', 'First point y-coordinate', b),
      n('x_2', 'Second point x-coordinate', 2), n('y_2', 'Second point y-coordinate', 2 * m + b),
    ], [
      { text: 'Set x to zero to locate the y-intercept.', latex: `y=${m}(0) ${term(b)}=${b}\\quad\\Rightarrow\\quad (0,${b})` },
      { text: 'Set x to 2 and evaluate y to locate the second point.', latex: `y=${m}(2) ${term(b)}=${2 * m + b}\\quad\\Rightarrow\\quad (2,${2 * m + b})` },
      { text: 'Draw the straight line through these two distinct points.' },
    ], { graph: { kind: 'line', points: [{ x_field: 'x_1', y_field: 'y_1', label: 'Y-intercept' }, { x_field: 'x_2', y_field: 'y_2', label: 'Point at x = 2' }], min: -8, max: 8, step: 1 } });
  }),
  c('5_1_graph_parabola', 5, '5.1', 'Graphing a parabola in vertex form', (rng) => {
    const a = choose(rng, [-2, -1, 1, 2]), h = integer(rng, -3, 3), k = integer(rng, -3, 3);
    return problem('Graph the parabola by placing its vertex and the curve point one unit to the right of the vertex. Drag the points or enter their coordinates.', `f(x)=${a}(${shifted(h)})^2 ${term(k)}`, [
      n('vertex_x', 'Vertex x-coordinate', h), n('vertex_y', 'Vertex y-coordinate', k),
      n('point_x', 'Curve point x-coordinate', h + 1), n('point_y', 'Curve point y-coordinate', k + a),
    ], [
      { text: 'Read the vertex (h, k) from a(x − h)² + k.', latex: `V=(${h},${k})` },
      { text: 'Move one unit right from h. The squared expression is then 1.', latex: `f(${h + 1})=${a}(1)^2 ${term(k)}=${a + k}` },
      { text: `The second point sets the width and the ${a > 0 ? 'upward' : 'downward'} opening of the parabola.`, latex: `P=(${h + 1},${a + k})` },
    ], { graph: { kind: 'parabola', points: [{ x_field: 'vertex_x', y_field: 'vertex_y', label: 'Vertex' }, { x_field: 'point_x', y_field: 'point_y', label: 'Curve point' }], min: -8, max: 8, step: 1 } });
  }),
  c('4_1_slope', 4, '4.1', 'Slope and rate of change', (rng) => {
    const x_1 = integer(rng, -6, 2), y_1 = integer(rng, -8, 8);
    const dx = integer(rng, 2, 6), dy = nonzero(rng, -9, 9);
    return problem('Find the slope of the line through these points.', `(${x_1},${y_1}),\\quad (${x_1 + dx},${y_1 + dy})`, [n('slope', 'Slope', dy / dx)], [
      { text: 'Slope is the change in y divided by the change in x.', latex: 'm=\\frac{y_2-y_1}{x_2-x_1}' },
      { text: 'Subtract in the same order in numerator and denominator.', latex: `m=\\frac{${y_1 + dy}-(${y_1})}{${x_1 + dx}-(${x_1})}=\\frac{${dy}}{${dx}}` },
    ]);
  }),
  c('4_1_line_equation', 4, '4.1', 'Equations of lines', (rng) => {
    const m = nonzero(rng), b = integer(rng, -8, 8), x_1 = integer(rng, -4, 4), x_2 = x_1 + integer(rng, 1, 5);
    return problem('Write the line as y = an expression in x.', `(${x_1},${m * x_1 + b}),\\quad (${x_2},${m * x_2 + b})`, [expression_field('equation', 'y =', `${m}*x+(${b})`)], [
      { text: 'Calculate the slope from the two points.', latex: `m=\\frac{${m * x_2 + b}-(${m * x_1 + b})}{${x_2}-(${x_1})}=${m}` },
      { text: 'Substitute either point into y = mx + b and solve for b.', latex: `b=${m * x_1 + b}-(${m})(${x_1})=${b}` },
      { text: 'Use the resulting slope and intercept.', latex: `y=${m}x ${term(b)}` },
    ]);
  }),
  c('4_1_parallel_perpendicular', 4, '4.1', 'Parallel and perpendicular lines', (rng) => {
    const original_m = nonzero(rng), x = integer(rng, -4, 4), y = integer(rng, -6, 6);
    const perpendicular = choose(rng, [true, false]), m = perpendicular ? -1 / original_m : original_m;
    let original_b = integer(rng, -5, 5);
    if (!perpendicular && original_b === y - m * x) original_b += 1;
    return problem(`Find the slope and y-intercept of the line ${perpendicular ? 'perpendicular' : 'parallel'} to the given line through the given point.`, `y=${original_m}x ${term(original_b)},\\quad P=(${x},${y})`, [n('slope', 'Slope m', m), n('intercept', 'y-intercept b', y - m * x)], [
      { text: perpendicular ? 'Perpendicular nonvertical lines have slopes whose product is −1.' : 'Parallel lines have equal slopes.', latex: `m=${perpendicular ? `-\\frac{1}{${original_m}}` : original_m}` },
      { text: 'The required line passes through P, so substitute into y = mx + b.', latex: `b=${y}-\\left(${rational_latex(m)}\\right)(${x})=${rational_latex(y - m * x)}` },
    ]);
  }),
  c('4_2_linear_model', 4, '4.2', 'Building a linear model from observations', (rng) => {
    const rate = integer(rng, 2, 8), fee = integer(rng, 5, 30), hours_1 = integer(rng, 1, 3), hours_2 = hours_1 + integer(rng, 2, 5), target = hours_2 + integer(rng, 1, 4);
    return problem(`A rental costs $${fee + rate * hours_1} for ${hours_1} hours and $${fee + rate * hours_2} for ${hours_2} hours. Assume a fixed fee plus a constant hourly rate. Find the model and the cost for ${target} hours.`, 'C(h)=rh+b', [n('rate', 'Hourly rate r ($/hour)', rate), n('fee', 'Fixed fee b ($)', fee), n('cost', `Cost for ${target} hours ($)`, fee + rate * target)], [
      { text: 'The increase in cost divided by the increase in hours gives the hourly rate.', latex: `r=\\frac{${fee + rate * hours_2}-${fee + rate * hours_1}}{${hours_2}-${hours_1}}=${rate}` },
      { text: 'Subtract the hourly charges from one observed total to obtain the fixed fee.', latex: `b=${fee + rate * hours_1}-${rate}(${hours_1})=${fee}` },
      { text: 'Evaluate the model at the requested duration.', latex: `C(${target})=${rate}(${target})+${fee}=${fee + rate * target}` },
    ]);
  }),
  c('4_2_break_even', 4, '4.2', 'Break-even and profit models', (rng) => {
    const unit_cost = integer(rng, 3, 12), margin = integer(rng, 2, 8), quantity = integer(rng, 10, 40), fixed = margin * quantity;
    return problem(`A business pays $${fixed} in fixed costs plus $${unit_cost} per item. Each item sells for $${unit_cost + margin}. Find the break-even quantity and the profit from selling ${quantity + 10} items.`, 'P(q)=R(q)-C(q)', [n('quantity', 'Break-even quantity (items)', quantity), n('profit', 'Profit ($)', 10 * margin)], [
      { text: 'Revenue is price times quantity; cost includes both fixed and variable costs.', latex: `R(q)=${unit_cost + margin}q,\\quad C(q)=${fixed}+${unit_cost}q` },
      { text: 'Break-even means revenue equals cost.', latex: `${margin}q=${fixed}\\quad\\Rightarrow\\quad q=${quantity}` },
      { text: 'The profit model is contribution margin times quantity minus fixed cost.', latex: `P(${quantity + 10})=${margin}(${quantity + 10})-${fixed}=${10 * margin}` },
    ]);
  }),
  c('4_2_context_domain', 4, '4.2', 'Interpreting a linear model and its domain', (rng) => {
    const rate = integer(rng, 2, 9), duration = integer(rng, 8, 20), initial = rate * duration;
    return problem(`A tank initially holds ${initial} liters and drains at ${rate} liters per minute until empty. Find the physically meaningful time domain and the time when half the water remains.`, `V(t)=${initial}-${rate}t`, [interval_field('domain', 'Time domain (minutes)', `[0, ${duration}]`), n('half', 'Time to half-full (minutes)', duration / 2)], [
      { text: 'Time starts at zero and the model stops when the volume reaches zero.', latex: `${initial}-${rate}t=0\\quad\\Rightarrow\\quad t=${duration}` },
      { text: 'Include both the initial time and the instant when the tank empties.', latex: `0\\le t\\le ${duration}` },
      { text: 'Set the volume to half of its initial value.', latex: `${initial}-${rate}t=${initial / 2}\\quad\\Rightarrow\\quad t=${duration / 2}` },
    ]);
  }),
  c('4_3_linear_regression', 4, '4.3', 'Least-squares regression from data', (rng) => {
    const slope = integer(rng, 2, 6), intercept = integer(rng, 3, 12);
    const points = [1, 2, 3, 4, 5].map((x) => [x, slope * x + intercept + integer(rng, -2, 2)]), fit = least_squares(points);
    return problem('Fit the least-squares line y = mx + b to the data. Enter m and b rounded to three decimal places.', data_latex(points), [n('slope', 'Slope m', fit.slope, { tolerance: 0.00051 }), n('intercept', 'Intercept b', fit.intercept, { tolerance: 0.00051 })], regression_steps(fit));
  }),
  c('4_3_residual', 4, '4.3', 'Predictions and residuals', (rng) => {
    const slope = integer(rng, 2, 8), intercept = integer(rng, 5, 15), x = integer(rng, 3, 9), error = nonzero(rng, -6, 6), predicted = slope * x + intercept;
    return problem(`A fitted model is given. An observation at x = ${x} has y = ${predicted + error}. Find the predicted value and residual (observed minus predicted).`, `\\widehat{y}=${slope}x+${intercept}`, [n('prediction', 'Predicted y', predicted), n('residual', 'Residual', error)], [
      { text: 'Substitute the explanatory value into the fitted line.', latex: `\\widehat{y}=${slope}(${x})+${intercept}=${predicted}` },
      { text: 'Subtract the prediction from the observed value. A positive residual lies above the fitted line.', latex: `e=y-\\widehat{y}=${predicted + error}-${predicted}=${error}` },
    ]);
  }),
  c('4_3_correlation', 4, '4.3', 'Correlation and interpretation', (rng) => {
    const direction = choose(rng, [-1, 1]), slope = direction * integer(rng, 2, 5);
    const points = [1, 2, 3, 4, 5].map((x) => [x, 30 + slope * x + integer(rng, -2, 2)]), fit = least_squares(points);
    return problem('Compute the correlation coefficient r, rounded to three decimal places, and identify the direction of the linear association. Correlation alone does not establish causation.', data_latex(points), [n('correlation', 'Correlation r', fit.correlation, { tolerance: 0.00051 }), choice_field('direction', 'Association', direction > 0 ? 'positive' : 'negative', [{ value: 'positive', label: 'Positive' }, { value: 'negative', label: 'Negative' }, { value: 'none', label: 'No linear association' }])], [
      { text: 'Center the x and y values about their means.', latex: `\\bar{x}=${decimal(fit.mean_x)},\\quad\\bar{y}=${decimal(fit.mean_y)}` },
      { text: 'Normalize the centered cross-product sum by both spreads.', latex: `r=\\frac{\\sum(x_i-\\bar{x})(y_i-\\bar{y})}{\\sqrt{\\sum(x_i-\\bar{x})^2\\sum(y_i-\\bar{y})^2}}=${decimal(fit.correlation)}` },
      { text: `The ${direction > 0 ? 'positive' : 'negative'} sign means y tends to ${direction > 0 ? 'increase' : 'decrease'} as x increases.` },
    ]);
  }),

  c('5_1_vertex', 5, '5.1', 'Completing the square and the vertex', (rng) => {
    const a = choose(rng, [-3, -2, -1, 1, 2, 3]), h = nonzero(rng, -4, 4), k = integer(rng, -8, 8);
    return problem('Find the vertex and axis of symmetry by completing the square.', `f(x)=${polynomial([a, -2 * a * h, a * h * h + k])}`, [n('h', 'Vertex x-coordinate', h), n('k', 'Vertex y-coordinate', k), n('axis', 'Axis of symmetry: x =', h)], [
      { text: 'Factor the leading coefficient out of the quadratic and linear terms.', latex: `f(x)=${a}(x^2 ${term(-2 * h)}x) ${term(a * h * h + k)}` },
      { text: 'Add and subtract the square of half the coefficient of x inside the parentheses.', latex: `f(x)=${a}(${shifted(h)})^2 ${term(k)}` },
      { text: 'In vertex form a(x − h)² + k, the vertex is (h, k).', latex: `V=(${h},${k}),\\quad x=${h}` },
    ]);
  }),
  c('5_1_optimization', 5, '5.1', 'Quadratic optimization', (rng) => {
    const h = integer(rng, 3, 10), a = integer(rng, 1, 4), maximum = a * h * h + integer(rng, 10, 40);
    return problem('A projectile’s height h(t), in meters, is modeled below for times from launch until landing. Find the time of maximum height and the maximum height.', `h(t)=-${a}t^2+${2 * a * h}t+${maximum - a * h * h}`, [n('time', 'Time of maximum (seconds)', h), n('height', 'Maximum height (meters)', maximum)], [
      { text: 'The negative leading coefficient means the parabola opens downward, so its vertex is a maximum.', latex: `t=-\\frac{b}{2a}=-\\frac{${2 * a * h}}{2(-${a})}=${h}` },
      { text: 'Evaluate the height at the vertex time.', latex: `h(${h})=-${a}(${h})^2+${2 * a * h}(${h})+${maximum - a * h * h}=${maximum}` },
    ]);
  }),
  c('5_1_quadratic_intercepts_range', 5, '5.1', 'Quadratic intercepts and range', (rng) => {
    const h = integer(rng, -4, 4), distance = integer(rng, 1, 5), a = choose(rng, [-2, -1, 1, 2]), k = -a * distance ** 2;
    return problem('Find all real x-intercepts (enter their x-values) and the range of this quadratic.', `f(x)=${a}(${shifted(h)})^2 ${term(k)}`, [set_field('roots', 'x-intercepts', [h - distance, h + distance]), interval_field('range', 'Range', a > 0 ? `[${k}, infinity)` : `(-infinity, ${k}]`)], [
      { text: 'Set the function to zero and isolate the squared expression.', latex: `(${shifted(h)})^2=${distance ** 2}` },
      { text: 'Take both square-root signs to obtain both intercepts.', latex: `x=${h}\\pm ${distance}\\quad\\Rightarrow\\quad x=${h - distance},${h + distance}` },
      { text: `The vertex has y-coordinate ${k}; because the graph opens ${a > 0 ? 'up' : 'down'}, that is its ${a > 0 ? 'minimum' : 'maximum'}.`, latex: a > 0 ? `y\\ge ${k}` : `y\\le ${k}` },
    ]);
  }),
  c('5_2_degree_leading', 5, '5.2', 'Polynomial degree and leading coefficient', (rng) => {
    const a = nonzero(rng), b = integer(rng, 2, 5), p = integer(rng, 2, 4), q = integer(rng, 1, 3), r = integer(rng, 1, 3);
    return problem('Find the degree and leading coefficient without expanding the whole polynomial.', `f(x)=${a}x^{${p}}(${b}x+1)^{${q}}(x-2)^{${r}}`, [n('degree', 'Degree', p + q + r), n('leading', 'Leading coefficient', a * b ** q)], [
      { text: 'The leading term is the product of the leading terms of the factors.', latex: `${a}x^{${p}}(${b}x)^{${q}}x^{${r}}=${a * b ** q}x^{${p + q + r}}` },
      { text: 'Add the degrees and multiply the leading coefficients.', latex: `\\deg f=${p}+${q}+${r}=${p + q + r},\\quad a_n=${a * b ** q}` },
    ]);
  }),
  c('5_2_end_behavior', 5, '5.2', 'End behavior of power and polynomial functions', (rng) => {
    const degree = integer(rng, 3, 8), leading = nonzero(rng), lower = integer(rng, -9, 9);
    const right = leading > 0 ? 'up' : 'down', left = degree % 2 === 0 ? right : right === 'up' ? 'down' : 'up';
    const options = [{ value: 'up', label: '+∞ (rises)' }, { value: 'down', label: '−∞ (falls)' }];
    return problem('Determine the behavior at each end of the graph.', `f(x)=${leading}x^{${degree}} ${term(lower)}x^2+1`, [choice_field('left', 'As x → −∞, f(x) →', left, options), choice_field('right', 'As x → +∞, f(x) →', right, options)], [
      { text: 'The leading term dominates when |x| is large.', latex: `f(x)\\sim ${leading}x^{${degree}}` },
      { text: `The degree is ${degree % 2 === 0 ? 'even, so both ends have the same direction' : 'odd, so the ends have opposite directions'}.` },
      { text: `The leading coefficient is ${leading > 0 ? 'positive' : 'negative'}, so the right end ${right === 'up' ? 'rises' : 'falls'}; the left end ${left === 'up' ? 'rises' : 'falls'}.` },
    ]);
  }),
  c('5_3_multiplicity', 5, '5.3', 'Zeros, multiplicity, and graph crossings', (rng) => {
    const r_1 = integer(rng, -5, -1), r_2 = integer(rng, 1, 5), m_1 = choose(rng, [1, 2, 3]), m_2 = choose(rng, [1, 2, 4]);
    const options = [{ value: 'cross', label: 'Crosses the x-axis' }, { value: 'touch', label: 'Touches and turns around' }];
    return problem('Use the factorization to identify the behavior at each zero.', `f(x)=(${shifted(r_1)})^{${m_1}}(${shifted(r_2)})^{${m_2}}`, [n('multiplicity_1', `Multiplicity at x = ${r_1}`, m_1), choice_field('behavior_1', `Behavior at x = ${r_1}`, m_1 % 2 ? 'cross' : 'touch', options), n('multiplicity_2', `Multiplicity at x = ${r_2}`, m_2), choice_field('behavior_2', `Behavior at x = ${r_2}`, m_2 % 2 ? 'cross' : 'touch', options)], [
      { text: 'Each factor x − r produces a zero r; its exponent is the multiplicity.', latex: `x=${r_1}\\text{ has multiplicity }${m_1},\\quad x=${r_2}\\text{ has multiplicity }${m_2}` },
      { text: 'An odd multiplicity changes sign and crosses the axis. An even multiplicity retains its sign and touches the axis.' },
    ]);
  }),
  c('5_3_construct_polynomial', 5, '5.3', 'Constructing a polynomial from zeros and a point', (rng) => {
    const r_1 = integer(rng, -5, -1), r_2 = integer(rng, 1, 5), a = nonzero(rng, -3, 3), y = -a * r_1 * r_2 ** 2;
    return problem(`Find a cubic polynomial that crosses at x = ${r_1}, touches at x = ${r_2}, and passes through (0, ${y}). Enter a factored expression.`, `f(0)=${y}`, [expression_field('polynomial', 'f(x) =', `${a}*(x-(${r_1}))*(x-(${r_2}))^2`, { form: 'factored' })], [
      { text: 'Crossing requires odd multiplicity; touching requires even multiplicity. The minimum degrees already total three.', latex: `f(x)=a(${shifted(r_1)})(${shifted(r_2)})^2` },
      { text: 'Use the y-intercept to solve for the leading scale factor.', latex: `${y}=a(${ -r_1})(${ -r_2})^2\\quad\\Rightarrow\\quad a=${a}` },
      { text: 'Substitute the scale factor into the factored model.', latex: `f(x)=${a}(${shifted(r_1)})(${shifted(r_2)})^2` },
    ]);
  }),
  c('5_4_polynomial_division', 5, '5.4', 'Polynomial long division', (rng) => {
    const root = nonzero(rng, -4, 4), a = nonzero(rng, -3, 3), b = integer(rng, -5, 5), d = integer(rng, -7, 7), remainder = nonzero(rng, -6, 6);
    const coefficients = [a, b - a * root, d - b * root, remainder - d * root];
    return problem('Divide the polynomial by the linear divisor. Enter the quotient in expanded form and the remainder separately.', `\\frac{${polynomial(coefficients)}}{${shifted(root)}}`, [expression_field('quotient', 'Quotient', `${a}*x^2+(${b})*x+(${d})`, { form: 'expanded' }), n('remainder', 'Remainder', remainder)], [
      { text: 'Divide the leading terms, then multiply the divisor by that term and subtract.', latex: `\\frac{${a}x^3}{x}=${a}x^2` },
      { text: 'The next leading term is obtained after the first subtraction.', latex: `\\frac{${b}x^2}{x}=${b}x` },
      { text: 'Repeat with the remaining linear term; the final constant is the remainder.', latex: `Q(x)=${polynomial([a, b, d])},\\quad R=${remainder}` },
      { text: 'Check using dividend = divisor × quotient + remainder.', latex: `${polynomial(coefficients)}=(${shifted(root)})(${polynomial([a, b, d])}) ${term(remainder)}` },
    ]);
  }),
  c('5_4_synthetic_remainder', 5, '5.4', 'Synthetic division and the remainder theorem', (rng) => {
    const a = nonzero(rng, -3, 3), b = integer(rng, -5, 5), d = integer(rng, -6, 6), e = integer(rng, -8, 8), root = nonzero(rng, -3, 3);
    const next = b + a * root, last = d + next * root, remainder = e + last * root;
    return problem(`Use synthetic division to find the remainder upon division by x − (${root}). Is that divisor a factor?`, `P(x)=${polynomial([a, b, d, e])}`, [n('remainder', 'Remainder', remainder), choice_field('factor', 'Is the divisor a factor?', remainder === 0 ? 'yes' : 'no', [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }])], [
      { text: `Use ${root} in synthetic division. Bring down the leading coefficient.`, latex: `${a}` },
      { text: 'Multiply the last result by the synthetic value and add the next coefficient, repeatedly.', latex: `${b}+(${root})(${a})=${next},\\quad ${d}+(${root})(${next})=${last},\\quad ${e}+(${root})(${last})=${remainder}` },
      { text: 'The last entry is P(r), the remainder. The divisor is a factor exactly when this is zero.', latex: `P(${root})=${remainder}` },
    ]);
  }),
  c('5_5_rational_zero_theorem', 5, '5.5', 'Rational zero theorem', (rng) => {
    const leading = choose(rng, [2, 3, 5]), constant = choose(rng, [2, 3, 4, 6]), middle = integer(rng, -8, 8), values = [];
    for (let p = 1; p <= constant; p += 1) if (constant % p === 0) for (let q = 1; q <= leading; q += 1) if (leading % q === 0) values.push(p / q, -p / q);
    const roots = [...new Set(values)].sort((a, b) => a - b);
    return problem('List all possible rational zeros according to the rational zero theorem. Include every candidate, even if it is not an actual zero.', `P(x)=${polynomial([leading, middle, constant])}`, [set_field('candidates', 'Possible rational zeros', roots)], [
      { text: 'For a reduced rational zero p/q, p divides the constant term and q divides the leading coefficient.', latex: `p\\mid ${constant},\\quad q\\mid ${leading}` },
      { text: 'Form both positive and negative ratios and remove duplicates.', latex: `\\left\\{${roots.map(rational_latex).join(',')}\\right\\}` },
      { text: 'These are candidates; the theorem does not assert that every candidate is a zero.' },
    ]);
  }),
  c('5_5_polynomial_zeros', 5, '5.5', 'Finding all real zeros of a cubic', (rng) => {
    const r_1 = integer(rng, -5, -1), r_2 = integer(rng, 1, 3), r_3 = integer(rng, 4, 7);
    const coefficients = [1, -(r_1 + r_2 + r_3), r_1 * r_2 + r_1 * r_3 + r_2 * r_3, -r_1 * r_2 * r_3];
    return problem(`Find all real zeros. One zero is ${r_1}; use division and then factor the quadratic.`, `P(x)=${polynomial(coefficients)}`, [set_field('zeros', 'Real zeros', [r_1, r_2, r_3])], [
      { text: 'The given zero produces a factor x − r. Divide it out.', latex: `P(x)=(${shifted(r_1)})(${polynomial([1, -(r_2 + r_3), r_2 * r_3])})` },
      { text: 'Factor the quotient using two numbers with the required sum and product.', latex: `P(x)=(${shifted(r_1)})(${shifted(r_2)})(${shifted(r_3)})` },
      { text: 'A product is zero when at least one factor is zero.', latex: `x\\in\\{${r_1},${r_2},${r_3}\\}` },
    ]);
  }),
  c('5_5_complex_conjugates', 5, '5.5', 'Complex conjugate zeros', (rng) => {
    const a = integer(rng, -4, 4), b = integer(rng, 1, 5);
    return problem(`A monic quadratic with real coefficients has zero ${a} + ${b}i. Find its real-coefficient polynomial in expanded form.`, 'P(x)=x^2+bx+c', [expression_field('polynomial', 'P(x) =', `x^2+(${-2 * a})*x+(${a * a + b * b})`, { form: 'expanded' })], [
      { text: 'Nonreal zeros of a real-coefficient polynomial come in conjugate pairs.', latex: `${a}+${b}i,\\quad ${a}-${b}i` },
      { text: 'Multiply the conjugate factors, using i² = −1.', latex: `P(x)=[(${shifted(a)})-${b}i][(${shifted(a)})+${b}i]=(${shifted(a)})^2+${b * b}` },
      { text: 'Expand and combine the real constants.', latex: `P(x)=${polynomial([1, -2 * a, a * a + b * b])}` },
    ]);
  }),
  c('5_6_rational_domain_holes', 5, '5.6', 'Rational domains, holes, and vertical asymptotes', (rng) => {
    const hole = integer(rng, -5, -1), pole = integer(rng, 1, 5), zero = integer(rng, 6, 9);
    return problem('Find the domain, the hole’s coordinates, and the vertical asymptote. A canceled factor remains excluded from the original domain.', `f(x)=\\frac{(${shifted(hole)})(${shifted(zero)})}{(${shifted(hole)})(${shifted(pole)})}`, [interval_field('domain', 'Domain', excluded([hole, pole])), n('hole_x', 'Hole x-coordinate', hole), n('hole_y', 'Hole y-coordinate', (hole - zero) / (hole - pole)), n('asymptote', 'Vertical asymptote: x =', pole)], [
      { text: 'Exclude every zero of the original denominator.', latex: `x\\ne ${hole},\\quad x\\ne ${pole}` },
      { text: 'Cancel the common factor only for allowed x-values.', latex: `f(x)=\\frac{${shifted(zero)}}{${shifted(pole)}}\\quad (x\\ne ${hole},${pole})` },
      { text: 'The canceled factor creates a hole. Evaluate the simplified expression at its x-coordinate.', latex: `y=\\frac{${hole}-${zero}}{${hole}-${pole}}=\\frac{${hole - zero}}{${hole - pole}}` },
      { text: 'The denominator factor that remains produces the vertical asymptote.', latex: `x=${pole}` },
    ]);
  }),
  c('5_6_horizontal_asymptote', 5, '5.6', 'Horizontal asymptotes and rational intercepts', (rng) => {
    const a = integer(rng, 2, 6), b = integer(rng, 1, 5), root = integer(rng, -5, -1), pole = integer(rng, 1, 5);
    return problem('Find the horizontal asymptote and both intercepts (enter the x- and y-intercept values).', `f(x)=\\frac{${a}(${shifted(root)})}{${b}(${shifted(pole)})}`, [n('horizontal', 'Horizontal asymptote: y =', a / b), n('x_intercept', 'x-intercept', root), n('y_intercept', 'y-intercept', a * root / (b * pole))], [
      { text: 'The numerator and denominator have equal degrees, so the horizontal asymptote is the ratio of leading coefficients.', latex: `y=\\frac{${a}}{${b}}` },
      { text: 'The numerator is zero at the x-intercept, with nonzero denominator.', latex: `x=${root}` },
      { text: 'The y-intercept is f(0).', latex: `f(0)=\\frac{${a}(${-root})}{${b}(${-pole})}=\\frac{${a * root}}{${b * pole}}` },
    ]);
  }),
  c('5_6_slant_asymptote', 5, '5.6', 'Slant asymptotes by division', (rng) => {
    const m = nonzero(rng, -4, 4), b = integer(rng, -5, 5), pole = nonzero(rng, -4, 4), remainder = nonzero(rng, -8, 8);
    return problem('Find the slant asymptote as an expression for y.', `f(x)=\\frac{${polynomial([m, b - m * pole, remainder - b * pole])}}{${shifted(pole)}}`, [expression_field('asymptote', 'y =', `${m}*x+(${b})`)], [
      { text: 'The numerator degree is one greater than the denominator degree. Divide to separate the linear quotient and remainder.', latex: `f(x)=${m}x ${term(b)}+\\frac{${remainder}}{${shifted(pole)}}` },
      { text: 'The remainder fraction tends to zero as x tends to either infinity.', latex: `y=${m}x ${term(b)}` },
    ]);
  }),
  c('5_7_radical_inverse', 5, '5.7', 'Inverses of square-root functions', (rng) => {
    const a = integer(rng, 1, 4), h = integer(rng, -5, 5), k = integer(rng, -5, 5);
    return problem('Find the inverse function and the domain of that inverse.', `f(x)=${a}\\sqrt{${shifted(h)}} ${term(k)}`, [expression_field('inverse', 'Inverse f⁻¹(x) =', `((x-(${k}))/${a})^2+(${h})`), interval_field('domain', 'Domain of f⁻¹', `[${k}, infinity)`)], [
      { text: 'Write y = f(x), isolate the square root, and square both sides.', latex: `\\frac{y-(${k})}{${a}}=\\sqrt{${shifted(h)}}\\quad\\Rightarrow\\quad x=\\left(\\frac{y-(${k})}{${a}}\\right)^2+(${h})` },
      { text: 'Swap the variable names to express the inverse.', latex: `f^{-1}(x)=\\left(\\frac{x-(${k})}{${a}}\\right)^2+(${h})` },
      { text: 'The original range becomes the inverse domain. The square root is nonnegative and a is positive.', latex: `x\\ge ${k}` },
    ]);
  }),
  c('5_7_restricted_quadratic_inverse', 5, '5.7', 'Restricting a quadratic to obtain an inverse', (rng) => {
    const h = integer(rng, -4, 4), k = integer(rng, -5, 5), right = choose(rng, [true, false]), distance = integer(rng, 2, 6), input = k + distance ** 2;
    return problem(`The quadratic is restricted to its ${right ? 'right' : 'left'} branch. Choose the correct inverse and evaluate it at ${input}.`, `f(x)=(${shifted(h)})^2 ${term(k)},\\quad x${right ? '\\ge' : '\\le'}${h}`, [choice_field('branch', 'Inverse formula', right ? 'plus' : 'minus', [{ value: 'plus', label: `${h} + √(x − (${k}))` }, { value: 'minus', label: `${h} − √(x − (${k}))` }]), n('value', `f⁻¹(${input})`, h + (right ? distance : -distance)), interval_field('domain', 'Domain of f⁻¹', `[${k}, infinity)`)], [
      { text: 'Solve y − k = (x − h)², then select the sign compatible with the restricted domain.', latex: `x=${h}${right ? '+' : '-'}\\sqrt{y-(${k})}` },
      { text: 'The original range is [k, ∞), which is the inverse domain.', latex: `f^{-1}(x)=${h}${right ? '+' : '-'}\\sqrt{x-(${k})},\\quad x\\ge ${k}` },
      { text: 'Evaluate the selected branch.', latex: `f^{-1}(${input})=${h}${right ? '+' : '-'}\\sqrt{${distance ** 2}}=${h + (right ? distance : -distance)}` },
    ]);
  }),
  c('5_7_radical_extraneous', 5, '5.7', 'Radical equations and extraneous solutions', (rng) => {
    const offset = integer(rng, 1, 5), valid = offset + integer(rng, 2, 5), constant = (valid - offset) ** 2 - valid;
    const other = 2 * offset + 1 - valid;
    return problem('Find every real solution of the radical equation. Check candidates in the original equation.', `\\sqrt{x ${term(constant)}}=x-${offset}`, [set_field('solutions', 'Real solutions', other >= offset ? [...new Set([valid, other])] : [valid])], [
      { text: 'The principal square root is nonnegative, so the right side must be nonnegative.', latex: `x\\ge ${offset}` },
      { text: 'Square both sides and collect terms.', latex: `x ${term(constant)}=(x-${offset})^2\\quad\\Rightarrow\\quad (${shifted(valid)})(${shifted(other)})=0` },
      { text: 'Check each candidate against the sign condition and substitute into the original equation.', latex: `x=${valid}${other >= offset && other !== valid ? `,\\ ${other}` : ''}` },
      { text: other < offset ? `The candidate ${other} makes the right side negative and is extraneous.` : 'Both listed candidates satisfy the original equation.' },
    ]);
  }),
  c('5_8_direct_variation', 5, '5.8', 'Direct and power variation', (rng) => {
    const power = choose(rng, [1, 2, 3]), k = integer(rng, 2, 7), x_1 = integer(rng, 2, 4), x_2 = x_1 + integer(rng, 1, 3);
    return problem(`y varies directly as ${power === 1 ? 'x' : `the ${power === 2 ? 'square' : 'cube'} of x`}. When x = ${x_1}, y = ${k * x_1 ** power}. Find the variation constant and y when x = ${x_2}.`, `y=kx^{${power}}`, [n('constant', 'Variation constant k', k), n('value', `y when x = ${x_2}`, k * x_2 ** power)], [
      { text: 'Substitute the known pair into the variation model to solve for k.', latex: `k=\\frac{${k * x_1 ** power}}{${x_1}^{${power}}}=${k}` },
      { text: 'Use the same constant with the new x-value.', latex: `y=${k}(${x_2})^{${power}}=${k * x_2 ** power}` },
    ]);
  }),
  c('5_8_inverse_variation', 5, '5.8', 'Inverse variation', (rng) => {
    const power = choose(rng, [1, 2]), x_1 = integer(rng, 2, 5), x_2 = integer(rng, 6, 9), y_1 = integer(rng, 3, 12), k = y_1 * x_1 ** power;
    return problem(`y varies inversely as ${power === 1 ? 'x' : 'the square of x'}. When x = ${x_1}, y = ${y_1}. Find k and y when x = ${x_2}.`, `y=\\frac{k}{x^{${power}}}`, [n('constant', 'Variation constant k', k), n('value', `y when x = ${x_2}`, k / x_2 ** power)], [
      { text: 'Multiply the known y-value by the required power of x.', latex: `k=${y_1}(${x_1})^{${power}}=${k}` },
      { text: 'Divide k by the corresponding power of the new x-value.', latex: `y=\\frac{${k}}{${x_2}^{${power}}}` },
    ]);
  }),
  c('5_8_joint_variation', 5, '5.8', 'Joint and combined variation', (rng) => {
    const k = integer(rng, 2, 6), x = integer(rng, 2, 5), z = integer(rng, 2, 4), w = integer(rng, 2, 5), x_2 = integer(rng, 3, 7), z_2 = integer(rng, 2, 5), w_2 = integer(rng, 2, 6);
    return problem(`y varies jointly as x and z² and inversely as w. When x = ${x}, z = ${z}, and w = ${w}, y = ${decimal(k * x * z ** 2 / w, 6)}. Find k, then y when x = ${x_2}, z = ${z_2}, and w = ${w_2}. Round the new y to three decimals.`, 'y=\\frac{kxz^2}{w}', [n('constant', 'Variation constant k', k, { tolerance: 0.00001 }), n('value', 'New y', k * x_2 * z_2 ** 2 / w_2, { tolerance: 0.00051 })], [
      { text: 'Solve the combined-variation model for its constant.', latex: `k=\\frac{yw}{xz^2}=${k}` },
      { text: 'Keep k fixed while substituting all three new inputs.', latex: `y=\\frac{${k}(${x_2})(${z_2})^2}{${w_2}}=${decimal(k * x_2 * z_2 ** 2 / w_2)}` },
    ]);
  }),

  c('6_1_exponential_rate', 6, '6.1', 'Exponential growth and decay factors', (rng) => {
    const percent = integer(rng, 2, 20), growth = choose(rng, [true, false]), initial = integer(rng, 2, 10) * 100, years = integer(rng, 2, 5), factor = 1 + (growth ? percent : -percent) / 100;
    return problem(`A quantity starts at ${initial} and ${growth ? 'grows' : 'decays'} by ${percent}% each year. Find its yearly multiplier and its value after ${years} years, rounded to two decimals.`, 'A(t)=A_0b^t', [n('factor', 'Multiplier b', factor), n('value', `Value after ${years} years`, initial * factor ** years, { tolerance: 0.0051 })], [
      { text: `For ${growth ? 'growth, add' : 'decay, subtract'} the decimal rate ${growth ? 'to' : 'from'} 1.`, latex: `b=1${growth ? '+' : '-'}\\frac{${percent}}{100}=${factor}` },
      { text: 'Apply the multiplier once per year.', latex: `A(${years})=${initial}(${factor})^{${years}}=${decimal(initial * factor ** years, 2)}` },
    ]);
  }),
  c('6_1_compound_interest', 6, '6.1', 'Compound interest', (rng) => {
    const principal = integer(rng, 2, 12) * 500, rate_percent = integer(rng, 3, 9), periods = choose(rng, [2, 4, 12]), years = integer(rng, 2, 8), amount = principal * (1 + rate_percent / 100 / periods) ** (periods * years);
    return problem(`An account starts with $${principal}, earns ${rate_percent}% annual interest compounded ${periods} times per year, and has no deposits or withdrawals. Find its value after ${years} years. Round to the nearest cent.`, 'A=P\\left(1+\\frac{r}{n}\\right)^{nt}', [n('amount', 'Account value ($)', amount, { tolerance: 0.0051 })], [
      { text: 'Convert the annual percentage to a decimal and divide it by the number of compounding periods.', latex: `\\frac{r}{n}=\\frac{${rate_percent / 100}}{${periods}}` },
      { text: 'There are nt compounding periods in the full interval.', latex: `nt=${periods}(${years})=${periods * years}` },
      { text: 'Substitute and round only the final amount.', latex: `A=${principal}\\left(1+\\frac{${rate_percent / 100}}{${periods}}\\right)^{${periods * years}}=${decimal(amount, 2)}` },
    ]);
  }),
  c('6_2_exponential_transformations', 6, '6.2', 'Exponential graph transformations', (rng) => {
    const a = choose(rng, [-3, -2, -1, 1, 2, 3]), base = integer(rng, 2, 4), h = integer(rng, -3, 3), k = integer(rng, -5, 5);
    return problem(`Find the horizontal asymptote, the range, and the function value at x = ${h}.`, `f(x)=${a}(${base})^{${shifted(h)}} ${term(k)}`, [n('asymptote', 'Horizontal asymptote: y =', k), interval_field('range', 'Range', a > 0 ? `(${k}, infinity)` : `(-infinity, ${k})`), n('value', `f(${h})`, a + k)], [
      { text: 'The parent exponential approaches zero, so a vertical shift moves the horizontal asymptote to y = k.', latex: `y=${k}` },
      { text: `An exponential is strictly positive; multiplying by ${a} places the graph ${a > 0 ? 'above' : 'below'} its asymptote.`, latex: a > 0 ? `f(x)>${k}` : `f(x)<${k}` },
      { text: 'At x = h the exponent is zero and the exponential equals 1.', latex: `f(${h})=${a}(${base})^0 ${term(k)}=${a + k}` },
    ]);
  }),
  c('6_2_exponential_from_points', 6, '6.2', 'An exponential function from graph points', (rng) => {
    const a = integer(rng, 1, 6), base = choose(rng, [0.5, 2, 3]), k = integer(rng, -4, 4);
    return problem(`An exponential graph has horizontal asymptote y = ${k} and passes through (0, ${a + k}) and (1, ${a * base + k}). Find a and b in the model.`, `f(x)=ab^x ${term(k)}`, [n('a', 'Scale factor a', a), n('b', 'Base b', base)], [
      { text: 'At x = 0, b⁰ = 1, so subtract the asymptote height to get a.', latex: `a=${a + k}-(${k})=${a}` },
      { text: 'At x = 1, subtract k and divide by a to recover the multiplier.', latex: `b=\\frac{${a * base + k}-(${k})}{${a}}=${base}` },
    ]);
  }),
  c('6_3_log_definition', 6, '6.3', 'Converting logarithmic and exponential form', (rng) => {
    const base = choose(rng, [2, 3, 4, 5]), exponent = integer(rng, -3, 4), value = base ** exponent;
    return problem('Evaluate the logarithm. Use the equivalent exponential equation.', `\\log_{${base}}\\left(${exponent < 0 ? `\\frac{1}{${base ** -exponent}}` : value}\\right)`, [n('value', 'Logarithm value', exponent)], [
      { text: 'A logarithm is the exponent needed on its base to obtain its argument.', latex: `\\log_{${base}}(${value})=y\\quad\\Longleftrightarrow\\quad ${base}^y=${value}` },
      { text: exponent < 0 ? 'Rewrite the fraction as a negative power of the base.' : 'Recognize the argument as a power of the base.', latex: `${base}^{${exponent}}=${value}\\quad\\Rightarrow\\quad y=${exponent}` },
    ]);
  }),
  c('6_3_log_domain', 6, '6.3', 'Domains of logarithmic expressions', (rng) => {
    const root = integer(rng, -6, 6), a = choose(rng, [-3, -2, -1, 1, 2, 3]);
    return problem('Find the real domain. A logarithm’s argument must be strictly positive.', `f(x)=\\ln\\left(${a}(${shifted(root)})\\right)`, [interval_field('domain', 'Domain', a > 0 ? `(${root}, infinity)` : `(-infinity, ${root})`)], [
      { text: 'Require the entire argument to be positive.', latex: `${a}(${shifted(root)})>0` },
      { text: a > 0 ? 'Divide by the positive coefficient.' : 'Dividing by a negative coefficient reverses the inequality.', latex: `x${a > 0 ? '>' : '<'}${root}` },
      { text: 'Exclude the endpoint because the logarithm of zero is undefined.' },
    ]);
  }),
  c('6_4_log_graph', 6, '6.4', 'Logarithmic graph transformations', (rng) => {
    const base = integer(rng, 2, 5), h = integer(rng, -4, 4), k = integer(rng, -4, 4), a = choose(rng, [-2, -1, 1, 2]);
    return problem(`Find the vertical asymptote, the domain, and the y-value at x = ${h + base}.`, `f(x)=${a}\\log_{${base}}(${shifted(h)}) ${term(k)}`, [n('asymptote', 'Vertical asymptote: x =', h), interval_field('domain', 'Domain', `(${h}, infinity)`), n('point', `f(${h + base})`, a + k)], [
      { text: 'The argument becomes zero at the vertical asymptote and must be positive on the domain.', latex: `x-${h}>0\\quad\\Rightarrow\\quad x>${h}` },
      { text: 'At the requested x-coordinate, the argument equals the base, whose logarithm is 1.', latex: `f(${h + base})=${a}\\log_{${base}}(${base}) ${term(k)}=${a + k}` },
    ]);
  }),
  c('6_4_log_inverse_points', 6, '6.4', 'Logarithmic and exponential inverse graphs', (rng) => {
    const base = integer(rng, 2, 4), x = integer(rng, 1, 3), shift = integer(rng, -3, 3), y = base ** x + shift;
    return problem(`The exponential function f contains the point (${x}, ${y}). Find the corresponding point on the inverse graph and the inverse graph’s vertical asymptote.`, `f(x)=${base}^x ${term(shift)}`, [n('point_x', 'Inverse point x-coordinate', y), n('point_y', 'Inverse point y-coordinate', x), n('asymptote', 'Inverse vertical asymptote: x =', shift)], [
      { text: 'An inverse graph reflects across y = x, so swap each point’s coordinates.', latex: `(${x},${y})\\longmapsto(${y},${x})` },
      { text: 'Solve the exponential equation for its input to obtain the inverse.', latex: `f^{-1}(x)=\\log_{${base}}(x-(${shift}))` },
      { text: 'The original horizontal asymptote y = k becomes the inverse vertical asymptote x = k.', latex: `x=${shift}` },
    ]);
  }),
  c('6_5_expand_logs', 6, '6.5', 'Expanding logarithms with product and power rules', (rng) => {
    const base = choose(rng, [2, 3, 5]), exponent = integer(rng, 1, 3), p = integer(rng, 2, 5), q = integer(rng, 2, 5);
    return problem('For x > 0 and y > 0, expand the logarithm in the displayed form and find A, B, and C.', `\\log_{${base}}\\left(\\frac{${base ** exponent}x^{${p}}}{y^{${q}}}\\right)=A+B\\log_{${base}}x+C\\log_{${base}}y`, [n('a', 'A', exponent), n('b', 'B', p), n('c', 'C', -q)], [
      { text: 'A quotient becomes a difference, and a product becomes a sum.', latex: `\\log_{${base}}(${base ** exponent})+\\log_{${base}}(x^{${p}})-\\log_{${base}}(y^{${q}})` },
      { text: 'Move exponents in front and evaluate the constant logarithm.', latex: `${exponent}+${p}\\log_{${base}}x-${q}\\log_{${base}}y` },
    ]);
  }),
  c('6_5_condense_logs', 6, '6.5', 'Condensing logarithms', (rng) => {
    const p = integer(rng, 2, 4), q = integer(rng, 1, 3), constant = integer(rng, 2, 8);
    return problem('For x > 0 and y > 0, condense the expression to one logarithm in the displayed form. Find C, m, and n.', `${p}\\ln x-${q}\\ln y+\\ln ${constant}=\\ln\\left(\\frac{Cx^m}{y^n}\\right)`, [n('constant', 'C', constant), n('m', 'm', p), n('n', 'n', q)], [
      { text: 'Use the power rule to put coefficients into exponents.', latex: `\\ln(x^{${p}})-\\ln(y^{${q}})+\\ln ${constant}` },
      { text: 'Use the product rule for addition and quotient rule for subtraction.', latex: `\\ln\\left(\\frac{${constant}x^{${p}}}{y^{${q}}}\\right)` },
    ]);
  }),
  c('6_5_change_base', 6, '6.5', 'Change of logarithm base', (rng) => {
    const base = integer(rng, 2, 9), value = integer(rng, 11, 50);
    return problem('Evaluate using the change-of-base formula. Round to four decimal places.', `\\log_{${base}}${value}`, [n('value', 'Value', Math.log(value) / Math.log(base), { tolerance: 0.000051 })], [
      { text: 'Use the same available logarithm base in the numerator and denominator.', latex: `\\log_{${base}}${value}=\\frac{\\ln ${value}}{\\ln ${base}}` },
      { text: 'Evaluate the ratio without rounding intermediate values.', latex: `\\frac{\\ln ${value}}{\\ln ${base}}=${decimal(Math.log(value) / Math.log(base))}` },
    ]);
  }),
  c('6_6_common_base_equations', 6, '6.6', 'Exponential equations with a common base', (rng) => {
    const base = choose(rng, [2, 3, 5]), a = integer(rng, 2, 5), b = integer(rng, -5, 5), x = integer(rng, -2, 5), exponent = a * x + b;
    return problem('Solve the exponential equation exactly.', `${base}^{${a}x ${term(b)}}=${base}^{${exponent}}`, [n('solution', 'x', x)], [
      { text: 'A positive base other than 1 defines a one-to-one function, so equal powers have equal exponents.', latex: `${a}x ${term(b)}=${exponent}` },
      { text: 'Solve the resulting linear equation.', latex: `x=\\frac{${exponent}-(${b})}{${a}}=${x}` },
    ]);
  }),
  c('6_6_log_solve_exponential', 6, '6.6', 'Solving exponential equations with logarithms', (rng) => {
    const base = choose(rng, [2, 3, 5, 7]), a = integer(rng, 2, 5), b = integer(rng, -5, 5), target = integer(rng, 11, 50), answer = (Math.log(target) / Math.log(base) - b) / a;
    return problem('Solve for x using logarithms. Round to four decimal places.', `${base}^{${a}x ${term(b)}}=${target}`, [n('solution', 'x', answer, { tolerance: 0.000051 })], [
      { text: 'Take the logarithm of both positive sides and use the power rule.', latex: `(${a}x ${term(b)})\\ln ${base}=\\ln ${target}` },
      { text: 'Divide by the log of the base, then solve the linear equation.', latex: `x=\\frac{\\ln(${target})/\\ln(${base})-(${b})}{${a}}=${decimal(answer)}` },
    ]);
  }),
  c('6_6_log_equation_domain', 6, '6.6', 'Logarithmic equations and domain checks', (rng) => {
    const a = integer(rng, 1, 5), valid = a + integer(rng, 1, 5), product = valid ** 2 - a ** 2;
    return problem('Find all real solutions. Enforce both logarithm domains before accepting candidates.', `\\ln(x-${a})+\\ln(x+${a})=\\ln ${product}`, [set_field('solutions', 'Real solutions', [valid])], [
      { text: 'Both arguments must be positive; together they require x > a.', latex: `x>${a}` },
      { text: 'Combine the logarithms and use the one-to-one property of ln.', latex: `\\ln((x-${a})(x+${a}))=\\ln ${product}\\quad\\Rightarrow\\quad x^2-${a ** 2}=${product}` },
      { text: 'Solving the squared equation gives two candidates, but the negative candidate violates the original domain.', latex: `x=\\pm ${valid}\\quad\\Rightarrow\\quad x=${valid}` },
    ]);
  }),
  c('6_7_continuous_growth', 6, '6.7', 'Continuous exponential growth', (rng) => {
    const initial = integer(rng, 2, 9) * 100, rate = integer(rng, 2, 9) / 100, years = integer(rng, 3, 12);
    return problem(`A population starts at ${initial} and grows continuously at ${(rate * 100).toFixed(0)}% per year. Find its size after ${years} years (nearest whole number) and its doubling time (two decimals).`, `P(t)=${initial}e^{${rate}t}`, [n('population', 'Population', initial * Math.exp(rate * years), { tolerance: 0.501 }), n('doubling', 'Doubling time (years)', Math.log(2) / rate, { tolerance: 0.0051 })], [
      { text: 'For continuous growth use e raised to the rate times elapsed time.', latex: `P(${years})=${initial}e^{${rate}(${years})}=${decimal(initial * Math.exp(rate * years), 2)}` },
      { text: 'To double, set P(t) = 2P₀ and divide by P₀.', latex: `2=e^{${rate}t}\\quad\\Rightarrow\\quad t=\\frac{\\ln 2}{${rate}}=${decimal(Math.log(2) / rate, 2)}` },
    ]);
  }),
  c('6_7_half_life', 6, '6.7', 'Half-life and exponential decay', (rng) => {
    const half_life = integer(rng, 2, 12), initial = integer(rng, 2, 8) * 100, time = half_life + integer(rng, 1, half_life * 2), amount = initial * 0.5 ** (time / half_life);
    return problem(`A sample initially has ${initial} grams and a half-life of ${half_life} years. Find the continuous decay constant k in A(t) = A₀e^(kt), to four decimals, and the mass after ${time} years, to two decimals.`, `A(t)=${initial}\\left(\\frac12\\right)^{t/${half_life}}`, [n('constant', 'Continuous decay constant k', Math.log(0.5) / half_life, { tolerance: 0.000051 }), n('mass', 'Remaining mass (grams)', amount, { tolerance: 0.0051 })], [
      { text: 'One half-life multiplies the mass by 1/2.', latex: `e^{${half_life}k}=\\frac12\\quad\\Rightarrow\\quad k=\\frac{\\ln(1/2)}{${half_life}}=${decimal(Math.log(0.5) / half_life)}` },
      { text: 'Use fractional half-lives when the elapsed time is not a whole multiple.', latex: `A(${time})=${initial}(1/2)^{${time}/${half_life}}=${decimal(amount, 2)}` },
    ]);
  }),
  c('6_7_newton_cooling', 6, '6.7', 'Newton’s law of cooling', (rng) => {
    const ambient = integer(rng, 18, 24), difference = integer(rng, 5, 8) * 10, half_time = integer(rng, 5, 12), target_difference = difference / choose(rng, [3, 4, 5]), time = -half_time * Math.log(target_difference / difference) / Math.log(2);
    return problem(`A drink starts at ${ambient + difference}°C in a ${ambient}°C room. Its temperature difference from the room halves every ${half_time} minutes. How long until it reaches ${decimal(ambient + target_difference, 6)}°C? Round to two decimals.`, `T(t)=${ambient}+${difference}e^{kt}`, [n('time', 'Time (minutes)', time, { tolerance: 0.0051 })], [
      { text: 'Apply the half-time to the temperature difference, not the absolute temperature.', latex: `k=\\frac{\\ln(1/2)}{${half_time}}` },
      { text: 'Subtract the room temperature and divide by the initial difference.', latex: `e^{kt}=\\frac{${decimal(target_difference, 6)}}{${difference}}` },
      { text: 'Take logarithms and divide by the decay constant.', latex: `t=\\frac{\\ln(${decimal(target_difference / difference, 6)})}{\\ln(1/2)/${half_time}}=${decimal(time, 2)}` },
    ]);
  }),
  c('6_7_logarithmic_scale', 6, '6.7', 'Logarithmic scales', (rng) => {
    const exponent = integer(rng, 3, 9), multiplier = choose(rng, [2, 3, 5]), concentration = multiplier * 10 ** -exponent, ph = -Math.log10(concentration);
    return problem('Find the pH of the solution from its hydrogen-ion concentration. Round to three decimal places.', `[H^+]=${multiplier}\\times10^{-${exponent}}\\text{ mol/L},\\quad\\mathrm{pH}=-\\log_{10}[H^+]`, [n('ph', 'pH', ph, { tolerance: 0.00051 })], [
      { text: 'Insert the concentration into the logarithmic definition.', latex: `\\mathrm{pH}=-\\log_{10}(${multiplier}\\times10^{-${exponent}})` },
      { text: 'Split the product and bring down the exponent.', latex: `\\mathrm{pH}=${exponent}-\\log_{10}${multiplier}=${decimal(ph, 3)}` },
    ]);
  }),
  c('6_8_exponential_regression', 6, '6.8', 'Fitting exponential models to data', (rng) => {
    const a = integer(rng, 3, 9), b = choose(rng, [1.2, 1.4, 1.6, 1.8]);
    const points = [0, 1, 2, 3, 4].map((x) => [x, decimal(a * b ** x * (1 + integer(rng, -3, 3) / 100), 2)]);
    const transformed = points.map(([x, y]) => [x, Math.log(y)]), fit = least_squares(transformed), fitted_a = Math.exp(fit.intercept), fitted_b = Math.exp(fit.slope);
    return problem('Fit y = abˣ using least-squares linear regression of ln(y) on x (natural logs). Fit the displayed rounded data; round a and b to three decimals.', data_latex(points), [n('a', 'a', fitted_a, { tolerance: 0.00051 }), n('b', 'b', fitted_b, { tolerance: 0.00051 })], [
      { text: 'Taking natural logs turns the exponential model into a line.', latex: '\\ln y=\\ln a+x\\ln b' },
      { text: 'Regress the transformed response ln(y) on x, using every displayed observation.', latex: `\\widehat{\\ln y}=${decimal(fit.intercept, 6)}+${decimal(fit.slope, 6)}x` },
      { text: 'Exponentiate the intercept and slope to recover the original model parameters.', latex: `a=e^{${decimal(fit.intercept, 6)}}=${decimal(fitted_a, 3)},\\quad b=e^{${decimal(fit.slope, 6)}}=${decimal(fitted_b, 3)}` },
    ]);
  }),
  c('6_8_logarithmic_regression', 6, '6.8', 'Fitting logarithmic models to data', (rng) => {
    const a = integer(rng, 2, 8), b = integer(rng, 2, 6);
    const points = [1, 2, 4, 8, 16].map((x) => [x, decimal(a + b * Math.log(x) + integer(rng, -2, 2) / 10, 2)]);
    const fit = least_squares(points.map(([x, y]) => [Math.log(x), y]));
    return problem('Fit y = a + b ln(x) by least squares, using u = ln(x) as the explanatory variable. Fit the displayed data and round a and b to three decimals.', data_latex(points), [n('a', 'a', fit.intercept, { tolerance: 0.00051 }), n('b', 'b', fit.slope, { tolerance: 0.00051 })], [
      { text: 'Transform x, leaving the response y unchanged.', latex: 'u=\\ln x,\\quad y=a+bu' },
      { text: 'Apply the least-squares formulas to the pairs (u, y).', latex: `b=\\frac{\\sum(u_i-\\bar{u})(y_i-\\bar{y})}{\\sum(u_i-\\bar{u})^2}=${decimal(fit.slope, 6)}` },
      { text: 'Recover the intercept, then write the logarithmic model in x.', latex: `a=\\bar{y}-b\\bar{u}=${decimal(fit.intercept, 6)},\\quad \\widehat{y}=${decimal(fit.intercept, 3)}+${decimal(fit.slope, 3)}\\ln x` },
    ]);
  }),
  c('6_8_logistic_regression', 6, '6.8', 'Fitting a logistic model with a known capacity', (rng) => {
    const capacity = integer(rng, 5, 15) * 100, a = integer(rng, 3, 8), rate = choose(rng, [0.3, 0.4, 0.5, 0.6]);
    const points = [0, 1, 2, 3, 4].map((x) => [x, decimal(capacity / (1 + a * Math.exp(-rate * x)), 2)]);
    const fit = least_squares(points.map(([x, y]) => [x, Math.log(capacity / y - 1)])), fitted_a = Math.exp(fit.intercept), fitted_rate = -fit.slope;
    return problem(`The carrying capacity is known to be K = ${capacity}. Fit y = K/(1 + Ae^(−rx)) by least-squares regression of z = ln(K/y − 1) on x. Fit the displayed data. Round A and r to three decimals.`, data_latex(points), [n('a', 'A', fitted_a, { tolerance: 0.00051 }), n('rate', 'r', fitted_rate, { tolerance: 0.00051 })], [
      { text: 'Rearrange the logistic equation before taking logarithms.', latex: '\\frac{K}{y}-1=Ae^{-rx}\\quad\\Rightarrow\\quad z=\\ln(K/y-1)=\\ln A-rx' },
      { text: 'Transform each displayed y-value using the given capacity and fit the resulting line.', latex: `\\widehat{z}=${decimal(fit.intercept, 6)} ${term(decimal(fit.slope, 6))}x` },
      { text: 'The intercept is ln A and the slope is −r.', latex: `A=e^{${decimal(fit.intercept, 6)}}=${decimal(fitted_a, 3)},\\quad r=${decimal(fitted_rate, 3)}` },
      { text: 'This estimates A and r for the supplied capacity; it does not estimate an unknown carrying capacity.' },
    ]);
  }),
  c('6_8_model_comparison', 6, '6.8', 'Comparing fitted models using residual error', (rng) => {
    const a = integer(rng, 2, 5), b = integer(rng, 2, 3), points = [0, 1, 2, 3].map((x) => [x, a * b ** x]), line = least_squares(points);
    const line_sse = points.reduce((sum, [x, y]) => sum + (y - (line.intercept + line.slope * x)) ** 2, 0);
    return problem('Compare the two specified models using the sum of squared residuals on the original y-scale. Enter the linear model’s SSE to two decimals and choose the better fit.', `${data_latex(points)}\\qquad L(x)=${decimal(line.slope)}x ${term(decimal(line.intercept))},\\quad E(x)=${a}(${b})^x`, [n('sse', 'Linear model SSE', line_sse, { tolerance: 0.0051 }), choice_field('best', 'Lower squared error', 'exponential', [{ value: 'linear', label: 'Linear model L' }, { value: 'exponential', label: 'Exponential model E' }, { value: 'equal', label: 'Equal error' }])], [
      { text: 'For each model, subtract its prediction from each observed y-value, square the residuals, and add.', latex: '\\mathrm{SSE}=\\sum_i(y_i-\\widehat{y}_i)^2' },
      { text: 'The linear predictions do not match all the observations.', latex: `\\mathrm{SSE}_L=${decimal(line_sse, 2)}` },
      { text: 'The supplied exponential model reproduces every observation.', latex: '\\mathrm{SSE}_E=0' },
      { text: 'The smaller original-scale squared error favors the exponential model for these data. This alone does not prove how it extrapolates.' },
    ]);
  }),
];
