import { problem, integer, choose, number_field, expression_field, interval_field, choice_field } from './core.js';

// Generated values and explanations remain in memory; persistence is per concept.
const concept = (section, key, title, generate) => ({ id: `algebra_${section.replace('.', '_')}_${key}`, chapter: Number(section.split('.')[0]), section, title, generate });
const nz = (rng, low = 1, high = 6) => integer(rng, low, high) * choose(rng, [-1, 1]);
const term = value => value < 0 ? `- ${Math.abs(value)}` : `+ ${value}`;
const shifted = (variable, value) => value === 0 ? variable : `(${variable} ${term(-value)})`;
const matrix = rows => `\\begin{pmatrix}${rows.map(row => row.join('&')).join('\\\\')}\\end{pmatrix}`;
const cells = rows => rows.flatMap((row, i) => row.map((value, j) => number_field(`r${i + 1}c${j + 1}`, `Row ${i + 1}, column ${j + 1}`, value)));
const matrix_problem = (prompt, latex, rows, steps) => problem(prompt, latex, cells(rows), steps, { layout: 'matrix', matrix_columns: rows[0].length });
const factorial = n => { let result = 1; for (let k = 2; k <= n; k += 1) result *= k; return result; };
const combination = (n, k) => factorial(n) / factorial(k) / factorial(n - k);
const conic_choices = ['ellipse', 'hyperbola', 'parabola'].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }));

export const concepts = [
  concept('7.1', 'substitution', 'Solve two-variable systems by substitution', rng => {
    const x = integer(rng, -5, 5), y = integer(rng, -5, 5), m = integer(rng, 1, 4), b = y - m * x, total = 2 * x + y;
    return problem('Solve the system by substitution.', `\\begin{cases}y=${m}x ${term(b)}\\\\2x+y=${total}\\end{cases}`, [number_field('x', 'x', x), number_field('y', 'y', y)], [
      { text: 'Substitute the first expression for y into the second equation.', latex: `2x+${m}x ${term(b)}=${total}` },
      { text: 'Collect the x terms and isolate x.', latex: `${m + 2}x=${total - b}\\quad\\Rightarrow\\quad x=${x}` },
      { text: 'Use the first equation to find y.', latex: `y=${m}(${x}) ${term(b)}=${y}` }
    ]);
  }),
  concept('7.1', 'elimination', 'Solve two-variable systems by elimination', rng => {
    const x = integer(rng, -6, 6), y = integer(rng, -6, 6), a = integer(rng, 1, 4), b = integer(rng, 1, 4), c = integer(rng, 1, 4);
    const p = a * x + b * y, q = c * x - b * y;
    return problem('Solve the system by eliminating a variable.', `\\begin{cases}${a}x+${b}y=${p}\\\\${c}x-${b}y=${q}\\end{cases}`, [number_field('x', 'x', x), number_field('y', 'y', y)], [
      { text: 'Add the equations so the y terms cancel.', latex: `${a + c}x=${p + q}` },
      { text: 'Divide, then substitute into the first equation.', latex: `x=${x},\\qquad ${b}y=${p} - ${a}(${x})=${b * y}` },
      { text: 'Check the pair in both original equations.', latex: `(x,y)=(${x},${y})` }
    ]);
  }),
  concept('7.1', 'solution_count', 'Identify inconsistent and dependent systems', rng => {
    const a = integer(rng, 1, 5), b = nz(rng), c = integer(rng, -8, 8), scale = integer(rng, 2, 4), dependent = rng() < 0.5, offset = dependent ? 0 : integer(rng, 1, 5);
    return problem('How many solutions does this system have?', `\\begin{cases}${a}x ${term(b)}y=${c}\\\\${scale * a}x ${term(scale * b)}y=${scale * c + offset}\\end{cases}`, [choice_field('count', 'Solution count', dependent ? 'infinite' : 'none', [{ value: 'none', label: 'No solution' }, { value: 'one', label: 'Exactly one' }, { value: 'infinite', label: 'Infinitely many' }])], [
      { text: `Subtract ${scale} times the first equation from the second.`, latex: `0=${offset}` },
      { text: dependent ? 'This identity means both equations describe the same line, with infinitely many solutions.' : 'The contradiction means the lines are parallel and distinct: there is no solution.' }
    ]);
  }),
  concept('7.1', 'model', 'Model a two-variable application', rng => {
    const adult_price = integer(rng, 12, 20), child_price = integer(rng, 5, 10), adults = integer(rng, 5, 18), children = integer(rng, 4, 15), total = adults + children, revenue = adult_price * adults + child_price * children;
    return problem(`A venue sells ${total} tickets: adult tickets cost $${adult_price}, child tickets cost $${child_price}. Revenue is $${revenue}. How many of each were sold?`, '', [number_field('adults', 'Adult tickets', adults), number_field('children', 'Child tickets', children)], [
      { text: 'Let a and c be the adult and child ticket counts.', latex: `a+c=${total},\\qquad ${adult_price}a+${child_price}c=${revenue}` },
      { text: 'Subtract the all-child cost from the revenue.', latex: `(${adult_price}-${child_price})a=${revenue}-${child_price}(${total})=${(adult_price - child_price) * adults}` },
      { text: 'Find the adult count, then subtract it from the total.', latex: `a=${adults},\\qquad c=${total}-${adults}=${children}` }
    ]);
  }),
  concept('7.2', 'three_variables', 'Solve systems with three variables', rng => {
    const x = integer(rng, -4, 4), y = integer(rng, -4, 4), z = integer(rng, -4, 4), a = x + y + z, b = 2 * x + 3 * y + z, c = x + 2 * y + 3 * z;
    return problem('Solve this three-variable system.', `\\begin{cases}x+y+z=${a}\\\\2x+3y+z=${b}\\\\x+2y+3z=${c}\\end{cases}`, [number_field('x', 'x', x), number_field('y', 'y', y), number_field('z', 'z', z)], [
      { text: 'Subtract twice equation 1 from equation 2; subtract equation 1 from equation 3.', latex: `y-z=${b - 2 * a},\\qquad y+2z=${c - a}` },
      { text: 'Subtract the new first equation from the second.', latex: `3z=${c - a - (b - 2 * a)}\\quad\\Rightarrow\\quad z=${z}` },
      { text: 'Back-substitute for y and x.', latex: `y=${b - 2 * a}+(${z})=${y},\\qquad x=${a}-(${y})-(${z})=${x}` }
    ]);
  }),
  concept('7.3', 'nonlinear_system', 'Intersect a line and a parabola', rng => {
    const r1 = integer(rng, -5, 0), r2 = integer(rng, 1, 5), a = r1 + r2, b = -r1 * r2;
    return problem('Find both intersections. Enter the point with the smaller x-coordinate first.', `\\begin{cases}y=x^2\\\\y=${a}x ${term(b)}\\end{cases}`, [number_field('x1', 'Smaller x', r1), number_field('y1', 'Its y-coordinate', r1 * r1), number_field('x2', 'Larger x', r2), number_field('y2', 'Its y-coordinate', r2 * r2)], [
      { text: 'Equate the two expressions for y and move all terms to one side.', latex: `x^2 ${term(-a)}x ${term(-b)}=0` },
      { text: 'Factor and apply the zero-product rule.', latex: `${shifted('x', r1)}${shifted('x', r2)}=0\\quad\\Rightarrow\\quad x=${r1},${r2}` },
      { text: 'Square each x-coordinate to find its y-coordinate.', latex: `(${r1},${r1 * r1}),\\quad(${r2},${r2 * r2})` }
    ]);
  }),
  concept('7.3', 'nonlinear_inequalities', 'Find the shared region of nonlinear inequalities', rng => {
    const radius = integer(rng, 2, 5), x = integer(rng, -radius + 1, radius - 1), cap = radius * radius, lower = x * x;
    return problem(`The shared region is above or on the parabola and below the horizontal line. At x = ${x}, give all permitted y-values in interval notation.`, `y\\ge x^2,\\qquad y<${cap}`, [interval_field('range', 'Permitted y-values', `[${lower},${cap})`)], [
      { text: 'The parabola is a solid lower boundary; the horizontal line is a dashed upper boundary.' },
      { text: 'Substitute the specified x-coordinate into the parabola.', latex: `y\\ge(${x})^2=${lower}` },
      { text: 'Intersect this lower bound with the strict upper bound.', latex: `y\\in[${lower},${cap})` }
    ]);
  }),
  concept('7.4', 'partial_distinct', 'Decompose distinct linear factors', rng => {
    const a = integer(rng, 1, 4), b = integer(rng, 5, 8), A = nz(rng, 1, 5), B = nz(rng, 1, 5), p = A + B, q = -A * b - B * a;
    return problem('Find the partial-fraction coefficients A and B.', `\\frac{${p}x ${term(q)}}{(x-${a})(x-${b})}=\\frac{A}{x-${a}}+\\frac{B}{x-${b}}`, [number_field('A', 'A', A), number_field('B', 'B', B)], [
      { text: 'Multiply by the common denominator.', latex: `${p}x ${term(q)}=A(x-${b})+B(x-${a})` },
      { text: `Set x = ${a} to isolate A.`, latex: `${p * a + q}=A(${a - b})\\quad\\Rightarrow\\quad A=${A}` },
      { text: `Set x = ${b} to isolate B.`, latex: `${p * b + q}=B(${b - a})\\quad\\Rightarrow\\quad B=${B}` }
    ]);
  }),
  concept('7.4', 'partial_repeated', 'Decompose repeated linear factors', rng => {
    const a = integer(rng, 1, 5), A = nz(rng, 1, 5), B = nz(rng, 1, 7), q = B - A * a;
    return problem('Include a term for each power of the repeated factor. Find A and B.', `\\frac{${A}x ${term(q)}}{(x-${a})^2}=\\frac{A}{x-${a}}+\\frac{B}{(x-${a})^2}`, [number_field('A', 'A', A), number_field('B', 'B', B)], [
      { text: 'Clear the denominator.', latex: `${A}x ${term(q)}=A(x-${a})+B` },
      { text: 'Match the coefficient of x, then the constant term.', latex: `A=${A},\\qquad -${a}A+B=${q}` },
      { text: 'Solve the constant equation for B.', latex: `B=${q}+${a}(${A})=${B}` }
    ]);
  }),
  concept('7.4', 'partial_irreducible', 'Decompose an irreducible quadratic factor', rng => {
    const a = integer(rng, 1, 4), d = integer(rng, 1, 5), A = nz(rng, 1, 4), B = nz(rng, 1, 4), C = nz(rng, 1, 4), p = A + B, q = C - a * B, r = A * d - a * C;
    return problem('Use a linear numerator over the irreducible quadratic. Find A, B and C.', `\\frac{${p}x^2 ${term(q)}x ${term(r)}}{(x-${a})(x^2+${d})}=\\frac{A}{x-${a}}+\\frac{Bx+C}{x^2+${d}}`, [number_field('A', 'A', A), number_field('B', 'B', B), number_field('C', 'C', C)], [
      { text: 'Clear the denominators and expand.', latex: `${p}x^2 ${term(q)}x ${term(r)}=A(x^2+${d})+(Bx+C)(x-${a})` },
      { text: `Substitute x = ${a} to find A.`, latex: `A=\\frac{${p * a * a + q * a + r}}{${a * a + d}}=${A}` },
      { text: 'Match coefficients of x² and x.', latex: `B=${p}-(${A})=${B},\\qquad C=${q}+${a}(${B})=${C}` }
    ]);
  }),
  concept('7.5', 'matrix_addition', 'Add and scale matrices', rng => {
    const A = Array.from({ length: 2 }, () => [integer(rng, -5, 5), integer(rng, -5, 5)]), B = Array.from({ length: 2 }, () => [integer(rng, -5, 5), integer(rng, -5, 5)]), k = nz(rng, 2, 4), result = A.map((row, i) => row.map((value, j) => k * value + B[i][j]));
    return matrix_problem('Compute the resulting matrix.', `${k}${matrix(A)}+${matrix(B)}`, result, [
      { text: 'Multiply every entry of the first matrix by the scalar.', latex: `${matrix(A.map(row => row.map(value => k * value)))}` },
      { text: 'Add entries in the same row and column.', latex: `${matrix(result)}` }
    ]);
  }),
  concept('7.5', 'matrix_multiplication', 'Multiply matrices using row-column products', rng => {
    const A = Array.from({ length: 2 }, () => [integer(rng, -4, 4), integer(rng, -4, 4)]), B = Array.from({ length: 2 }, () => [integer(rng, -4, 4), integer(rng, -4, 4)]), result = A.map(row => [row[0] * B[0][0] + row[1] * B[1][0], row[0] * B[0][1] + row[1] * B[1][1]]);
    return matrix_problem('Compute AB. Use a row of A and a column of B for each entry.', `A=${matrix(A)},\\qquad B=${matrix(B)}`, result, [
      { text: 'The first entry is row 1 of A dotted with column 1 of B.', latex: `c_{11}=(${A[0][0]})(${B[0][0]})+(${A[0][1]})(${B[1][0]})=${result[0][0]}` },
      { text: 'Repeat the row-column dot product for all four positions.', latex: `AB=${matrix(result)}` }
    ]);
  }),
  concept('7.6', 'row_operation', 'Perform a Gaussian elimination row operation', rng => {
    const a = integer(rng, 2, 5), b = nz(rng, 1, 4), c = integer(rng, -7, 7), d = integer(rng, -5, 5), e = integer(rng, -7, 7), rows = [[1, b, c], [a, d, e]], result = [[1, b, c], [0, d - a * b, e - a * c]];
    return matrix_problem('Enter the entire augmented matrix after the indicated row operation.', `${matrix(rows)},\\qquad R_2\\leftarrow R_2-${a}R_1`, result, [
      { text: 'Leave row 1 unchanged and subtract the indicated multiple from every entry of row 2.', latex: `R_2=[${a},${d},${e}]-${a}[1,${b},${c}]` },
      { text: 'The first entry in row 2 becomes zero; the augmented entry changes as well.', latex: `${matrix(result)}` }
    ]);
  }),
  concept('7.6', 'row_echelon', 'Reach row-echelon form with Gaussian elimination', rng => {
    const a = nz(rng, 1, 3), b = nz(rng, 1, 3), x = integer(rng, -4, 4), y = integer(rng, -4, 4), z = integer(rng, -4, 4), row1 = [1, a, b, x + a * y + b * z], row2 = [0, 1, a, y + a * z], row3 = [0, b, 1 + a * b, b * y + (1 + a * b) * z], result = [row1, row2, [0, 0, 1, z]];
    return matrix_problem('Eliminate the entry below the second pivot. Enter the complete new augmented matrix.', `${matrix([row1, row2, row3])},\\qquad R_3\\leftarrow R_3-(${b})R_2`, result, [
      { text: 'Keep the first two rows and subtract the multiple of row 2 from row 3.' },
      { text: 'The third coefficient becomes 1 and its right-hand side becomes z.', latex: `${matrix(result)}` },
      { text: 'The resulting upper-triangular system can be solved by back-substitution.', latex: `z=${z},\\quad y=${y},\\quad x=${x}` }
    ]);
  }),
  concept('7.7', 'matrix_inverse', 'Find the inverse of a two-by-two matrix', rng => {
    const a = integer(rng, 1, 4), b = nz(rng, 1, 4), c = nz(rng, 1, 4), d = (b * c === a * a ? a + 1 : a), det = a * d - b * c, rows = [[a, b], [c, d]], inverse = [[d / det, -b / det], [-c / det, a / det]];
    return matrix_problem('Find the inverse matrix. Exact fractions are accepted.', `A=${matrix(rows)}`, inverse, [
      { text: 'Compute the determinant; it must be nonzero.', latex: `\\det A=(${a})(${d})-(${b})(${c})=${det}` },
      { text: 'Swap the diagonal entries, negate the off-diagonal entries, and divide by the determinant.', latex: `A^{-1}=\\frac{1}{${det}}${matrix([[d, -b], [-c, a]])}` }
    ]);
  }),
  concept('7.7', 'inverse_system', 'Solve a system by multiplying by an inverse', rng => {
    const a = integer(rng, 1, 4), x = integer(rng, -5, 5), y = integer(rng, -5, 5), p = x + a * y, q = x + (a + 1) * y;
    return problem('Write X = A⁻¹b and solve the system.', `${matrix([[1, a], [1, a + 1]])}${matrix([['x'], ['y']])}=${matrix([[p], [q]])}`, [number_field('x', 'x', x), number_field('y', 'y', y)], [
      { text: 'The determinant is 1, so the inverse has integer entries.', latex: `A^{-1}=${matrix([[a + 1, -a], [-1, 1]])}` },
      { text: 'Multiply the inverse by the right-hand-side vector.', latex: `X=${matrix([[a + 1, -a], [-1, 1]])}${matrix([[p], [q]])}=${matrix([[x], [y]])}` }
    ]);
  }),
  concept('7.8', 'determinant', 'Evaluate a three-by-three determinant', rng => {
    const rows = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => integer(rng, -4, 4))), [[a,b,c],[d,e,f],[g,h,i]] = rows, m1 = e*i-f*h, m2 = d*i-f*g, m3 = d*h-e*g, det = a*m1-b*m2+c*m3;
    return problem('Find the determinant by expansion along the first row.', `\\det ${matrix(rows)}`, [number_field('det', 'Determinant', det)], [
      { text: 'Compute the three two-by-two minors.', latex: `M_{11}=${m1},\\quad M_{12}=${m2},\\quad M_{13}=${m3}` },
      { text: 'Use the alternating signs +, −, + along the first row.', latex: `\\det A=(${a})(${m1})-(${b})(${m2})+(${c})(${m3})=${det}` }
    ]);
  }),
  concept('7.8', 'cramers_rule', 'Use Cramer’s rule and replacement determinants', rng => {
    const a = integer(rng, 1, 4), x = integer(rng, -5, 5), y = integer(rng, -5, 5), p = a * x + y;
    const c = a === 1 ? 1 : a + 1, rhs = c * x + 2 * y, determinant = 2 * a - c, Dx = 2 * p - rhs, Dy = a * rhs - c * p;
    return problem('Use Cramer’s rule. Enter the coefficient determinant, the x replacement determinant, and x.', `\\begin{cases}${a}x+y=${p}\\\\${c}x+2y=${rhs}\\end{cases}`, [number_field('D', 'D', determinant), number_field('Dx', 'Dₓ', Dx), number_field('x', 'x', x)], [
      { text: 'Compute the coefficient determinant.', latex: `D=(${a})(2)-(1)(${c})=${determinant}` },
      { text: 'Replace the x column by the constants and compute its determinant.', latex: `D_x=(${p})(2)-(1)(${rhs})=${Dx}` },
      { text: 'Divide the replacement determinant by the coefficient determinant.', latex: `x=\\frac{D_x}{D}=${x}\\qquad(D_y=${Dy},\\ y=${y})` }
    ]);
  }),
  concept('8.1', 'ellipse_parameters', 'Find ellipse centers, axes, and foci', rng => {
    const h = integer(rng, -4, 4), k = integer(rng, -4, 4), [a,b,c] = choose(rng, [[5,3,4],[5,4,3],[13,5,12]]), horizontal = rng() < 0.5;
    return problem('Find the center, semimajor axis a, semiminor axis b, and focal distance c.', `\\frac{${shifted('x', h)}^2}{${horizontal ? a*a : b*b}}+\\frac{${shifted('y', k)}^2}{${horizontal ? b*b : a*a}}=1`, [number_field('h', 'Center x', h), number_field('k', 'Center y', k), number_field('a', 'Semimajor axis a', a), number_field('b', 'Semiminor axis b', b), number_field('c', 'Focal distance c', c)], [
      { text: 'Read the center from the translations. The larger denominator is a².', latex: `(h,k)=(${h},${k}),\\quad a=${a},\\quad b=${b}` },
      { text: 'For an ellipse, the focal distance satisfies c² = a² − b².', latex: `c=\\sqrt{${a*a}-${b*b}}=${c}` },
      { text: `The major axis is ${horizontal ? 'horizontal' : 'vertical'}; place the foci c units from the center along it.`, latex: horizontal ? `F_1=(${h-c},${k}),\\quad F_2=(${h+c},${k})` : `F_1=(${h},${k-c}),\\quad F_2=(${h},${k+c})` }
    ]);
  }),
  concept('8.1', 'ellipse_equation', 'Write an ellipse equation from its geometry', rng => {
    const h = integer(rng, -3, 3), k = integer(rng, -3, 3), a = integer(rng, 4, 7), b = integer(rng, 1, 3);
    return problem(`An ellipse is centered at (${h}, ${k}), with horizontal semimajor axis ${a} and vertical semiminor axis ${b}. Enter the left side of its standard equation, equal to 1.`, '', [expression_field('equation', 'Left side ( = 1 )', `(x-(${h}))^2/${a*a}+(y-(${k}))^2/${b*b}`)], [
      { text: 'Subtract the center coordinates, and square each semiaxis to form the denominators.' },
      { text: 'The horizontal major axis places a² under the x term.', latex: `\\frac{${shifted('x', h)}^2}{${a*a}}+\\frac{${shifted('y', k)}^2}{${b*b}}=1` }
    ]);
  }),
  concept('8.1', 'complete_squares', 'Put a conic into standard form by completing squares', rng => {
    const h = nz(rng,1,4), k = nz(rng,1,4), a = integer(rng,2,5), b = integer(rng,1,a-1), A = b*b, C = a*a, rhs = a*a*b*b-A*h*h-C*k*k;
    return problem('Complete both squares. Find the center and the two denominators in standard form.', `${A}x^2 ${term(-2*A*h)}x+${C}y^2 ${term(-2*C*k)}y=${rhs}\\quad\\longrightarrow\\quad\\frac{(x-h)^2}{u}+\\frac{(y-k)^2}{v}=1`, [number_field('h','Center x',h),number_field('k','Center y',k),number_field('u','Denominator u',a*a),number_field('v','Denominator v',b*b)], [
      {text:'Factor the squared-term coefficients, then add the squares of half the linear coefficients inside each group.',latex:`${A}(x^2 ${term(-2*h)}x+${h*h})+${C}(y^2 ${term(-2*k)}y+${k*k})=${rhs}+${A*h*h}+${C*k*k}`},
      {text:'Rewrite the groups as squares.',latex:`${A}${shifted('x',h)}^2+${C}${shifted('y',k)}^2=${a*a*b*b}`},
      {text:'Divide every term by the right-hand side.',latex:`\\frac{${shifted('x',h)}^2}{${a*a}}+\\frac{${shifted('y',k)}^2}{${b*b}}=1`}
    ]);
  }),
  concept('8.2', 'hyperbola_parameters', 'Find hyperbola focal distances and asymptotes', rng => {
    const [a,b,c] = choose(rng, [[3,4,5],[4,3,5],[5,12,13]]), h = integer(rng, -3, 3), k = integer(rng, -3, 3);
    return problem('Find the focal distance c and the positive asymptote slope.', `\\frac{${shifted('x', h)}^2}{${a*a}}-\\frac{${shifted('y', k)}^2}{${b*b}}=1`, [number_field('c', 'Focal distance c', c), number_field('slope', 'Positive asymptote slope', b/a)], [
      { text: 'For a hyperbola, add the squared semiaxes to find c².', latex: `c=\\sqrt{${a*a}+${b*b}}=${c}` },
      { text: 'The positive x² term gives a horizontal transverse axis. Asymptote slopes are ±b/a.', latex: `y ${term(-k)}=\\pm\\frac{${b}}{${a}}${shifted('x', h)}` },
      { text: 'The foci lie on the horizontal transverse axis.', latex: `(${h-c},${k}),\\quad(${h+c},${k})` }
    ]);
  }),
  concept('8.2', 'hyperbola_equation', 'Write a hyperbola equation from vertices and foci', rng => {
    const [a,b,c] = choose(rng, [[3,4,5],[4,3,5],[5,12,13]]), h = integer(rng, -3, 3), k = integer(rng, -3, 3);
    return problem(`A hyperbola has center (${h}, ${k}), a vertex at (${h}, ${k+a}), and a focus at (${h}, ${k+c}). Enter the left side of the standard equation, equal to 1.`, '', [expression_field('equation', 'Left side ( = 1 )', `(y-(${k}))^2/${a*a}-(x-(${h}))^2/${b*b}`)], [
      { text: 'The vertex and focus are above the center, so the transverse axis is vertical.', latex: `a=${a},\\quad c=${c}` },
      { text: 'Use c² = a² + b² to find b².', latex: `b^2=${c*c}-${a*a}=${b*b}` },
      { text: 'The y term is positive for a vertical hyperbola.', latex: `\\frac{${shifted('y', k)}^2}{${a*a}}-\\frac{${shifted('x', h)}^2}{${b*b}}=1` }
    ]);
  }),
  concept('8.3', 'parabola_focus', 'Find the focus and directrix of a parabola', rng => {
    const h = integer(rng, -4, 4), k = integer(rng, -4, 4), p = nz(rng, 1, 4);
    return problem('Find the focus and the directrix y-coordinate.', `${shifted('x', h)}^2=${4*p}${shifted('y', k)}`, [number_field('fx', 'Focus x', h), number_field('fy', 'Focus y', k+p), number_field('directrix', 'Directrix: y =', k-p)], [
      { text: 'Match the equation to (x − h)² = 4p(y − k).', latex: `(h,k)=(${h},${k}),\\quad p=\\frac{${4*p}}4=${p}` },
      { text: 'The focus is p units along the axis from the vertex; the directrix is p units in the opposite direction.', latex: `F=(${h},${k+p}),\\qquad y=${k-p}` }
    ]);
  }),
  concept('8.3', 'parabola_equation', 'Write a parabola equation from focus and directrix', rng => {
    const h = integer(rng, -4, 4), k = integer(rng, -4, 4), p = nz(rng, 1, 4);
    return problem(`A parabola has focus (${h+p}, ${k}) and directrix x = ${h-p}. Write x as an expression in y.`, 'x=\\,?', [expression_field('equation', 'x =', `(y-(${k}))^2/(${4*p})+(${h})`)], [
      { text: 'The vertex is halfway between the focus and the directrix, on the horizontal axis.', latex: `(h,k)=(${h},${k}),\\qquad p=${p}` },
      { text: 'Use the horizontal standard form.', latex: `${shifted('y', k)}^2=${4*p}${shifted('x', h)}` },
      { text: 'Solve for x.', latex: `x=\\frac{${shifted('y', k)}^2}{${4*p}} ${term(h)}` }
    ]);
  }),
  concept('8.4', 'classify_conic', 'Classify conics using the discriminant', rng => {
    const type = choose(rng, ['ellipse','hyperbola','parabola']), a = integer(rng, 1, 5), c = type === 'hyperbola' ? -integer(rng, 1, 5) : type === 'parabola' ? 0 : integer(rng, 1, 5), b = 0, d = b*b - 4*a*c;
    const latex = type === 'parabola' ? `${a}x^2-y=0` : `${a}x^2 ${term(c)}y^2=1`;
    return problem('Classify the nondegenerate conic and compute B² − 4AC.', latex, [number_field('discriminant', 'B² − 4AC', d), choice_field('type', 'Conic', type, conic_choices)], [
      { text: 'Read A, B and C from Ax² + Bxy + Cy² + Dx + Ey + F = 0.', latex: `A=${a},\\quad B=${b},\\quad C=${c}` },
      { text: 'A negative discriminant gives an ellipse (including circles), zero a parabola, and positive a hyperbola.', latex: `B^2-4AC=${d}` }
    ]);
  }),
  concept('8.4', 'rotate_coordinates', 'Transform coordinates through rotated axes', rng => {
    const angle = choose(rng, [30,45,60]), xp = integer(rng, -5, 5), yp = integer(rng, -5, 5), theta = angle*Math.PI/180, x = xp*Math.cos(theta)-yp*Math.sin(theta), y = xp*Math.sin(theta)+yp*Math.cos(theta);
    return problem(`The axes rotate counterclockwise by ${angle}°. The new coordinates are (x′, y′) = (${xp}, ${yp}). Find the original coordinates. Enter exact values or round to three decimals.`, `x=x'\\cos\\theta-y'\\sin\\theta,\\qquad y=x'\\sin\\theta+y'\\cos\\theta`, [number_field('x', 'Original x', x, {tolerance:0.00051}), number_field('y', 'Original y', y, {tolerance:0.00051})], [
      { text: 'Substitute the angle and new coordinates into the transformation.', latex: `x=(${xp})\\cos ${angle}^\\circ-(${yp})\\sin ${angle}^\\circ` },
      { text: 'Compute the original y-coordinate using the other transformation.', latex: `y=(${xp})\\sin ${angle}^\\circ+(${yp})\\cos ${angle}^\\circ` },
      { text: 'Evaluate the trigonometric values.', latex: `(x,y)\\approx(${x.toFixed(3)},${y.toFixed(3)})` }
    ]);
  }),
  concept('8.4', 'remove_cross_term', 'Remove an xy term by rotating axes', rng => {
    const a = integer(rng, 2, 5), b = integer(rng, 1, a-1), rhs = integer(rng, 6, 20);
    return problem('Rotate axes by 45° using x = (x′ − y′)/√2, y = (x′ + y′)/√2. Find the coefficients in the transformed equation.', `${a}x^2+${2*b}xy+${a}y^2=${rhs}\\quad\\longrightarrow\\quad A'x'^2+C'y'^2=${rhs}`, [number_field('A', 'A′ (x′² coefficient)', a+b), number_field('C', 'C′ (y′² coefficient)', a-b)], [
      { text: 'Substitute the rotation formulas. The sum x² + y² remains x′² + y′².', latex: `xy=\\frac{x'^2-y'^2}{2}` },
      { text: 'Combine the squared-coordinate coefficients.', latex: `${a}(x'^2+y'^2)+${b}(x'^2-y'^2)=${rhs}` },
      { text: 'The cross term has disappeared.', latex: `${a+b}x'^2+${a-b}y'^2=${rhs}` }
    ]);
  }),
  concept('8.5', 'polar_conic', 'Read eccentricity and directrix from a polar conic', rng => {
    const numerator = integer(rng, 2, 5), denominator = choose(rng, [2,3,4]), directrix = integer(rng, 2, 8), e = numerator/denominator, type = numerator === denominator ? 'parabola' : numerator < denominator ? 'ellipse' : 'hyperbola';
    return problem('For this polar conic with a focus at the pole, find its eccentricity, positive directrix x-coordinate, and type.', `r=\\frac{${numerator*directrix}}{${denominator}+${numerator}\\cos\\theta}`, [number_field('e', 'Eccentricity e', e), number_field('d', 'Directrix: x =', directrix), choice_field('type', 'Conic', type, conic_choices)], [
      { text: 'Divide numerator and denominator by the constant denominator term.', latex: `r=\\frac{${numerator*directrix}/${denominator}}{1+(${numerator}/${denominator})\\cos\\theta}` },
      { text: 'Compare with r = ed/(1 + e cos θ). The plus sign corresponds to the directrix x = d.', latex: `e=\\frac{${numerator}}{${denominator}},\\qquad d=${directrix}` },
      { text: 'Eccentricity below 1 gives an ellipse, equal to 1 a parabola, and above 1 a hyperbola.' }
    ]);
  }),
  concept('8.5', 'polar_equation', 'Construct a polar conic from focus and directrix', rng => {
    const d = integer(rng, 2, 7), e_num = integer(rng, 1, 4), e_den = integer(rng, 2, 4), negative = rng() < 0.5;
    return problem(`A conic has a focus at the pole, eccentricity ${e_num}/${e_den}, and directrix y = ${negative ? -d : d}. Choose the denominator sign and fill the numerator in r = N/(1 ± e sin θ).`, `r=\\frac{N}{1\\mathbin{\\pm}\\frac{${e_num}}{${e_den}}\\sin\\theta}`, [number_field('N', 'Numerator N', d*e_num/e_den), choice_field('sign', 'Denominator sign', negative ? 'minus' : 'plus', [{ value:'plus', label:'+' },{ value:'minus',label:'−' }])], [
      { text: 'The numerator is e times the positive distance from the pole to the directrix.', latex: `ed=\\frac{${e_num}}{${e_den}}(${d})=\\frac{${e_num*d}}{${e_den}}` },
      { text: negative ? 'For y = −d, use 1 − e sin θ.' : 'For y = d, use 1 + e sin θ.', latex: `r=\\frac{${e_num*d}}{${e_den}${negative ? '-' : '+'}${e_num}\\sin\\theta}` }
    ]);
  }),
  concept('9.1', 'sequence_notation', 'Evaluate explicit sequence notation', rng => {
    const a = nz(rng, 1, 4), b = integer(rng, -5, 5), n = integer(rng, 3, 8), answer = a*n*n+b;
    return problem(`Find term a_${n}. Indexing starts at n = 1.`, `a_n=${a}n^2 ${term(b)}`, [number_field('term', `a_${n}`, answer)], [
      { text: 'Replace n with the requested index.', latex: `a_{${n}}=${a}(${n})^2 ${term(b)}` },
      { text: 'Square first, multiply, then add the constant.', latex: `a_{${n}}=${answer}` }
    ]);
  }),
  concept('9.1', 'recursive_sequence', 'Generate terms from a recurrence', rng => {
    const first = integer(rng, 1, 5), k = integer(rng, 1, 3), b = integer(rng, -2, 4), a2 = k*first+b, a3 = k*a2+b, a4 = k*a3+b;
    return problem('Use the recurrence to compute a₄.', `a_1=${first},\\qquad a_n=${k}a_{n-1} ${term(b)}\\quad(n\\ge2)`, [number_field('a4', 'a₄', a4)], [
      { text: 'Apply the recurrence successively; the input is the previous term, not its index.', latex: `a_2=${k}(${first}) ${term(b)}=${a2}` },
      { text: 'Use a₂ to find a₃.', latex: `a_3=${k}(${a2}) ${term(b)}=${a3}` },
      { text: 'Use a₃ to find a₄.', latex: `a_4=${k}(${a3}) ${term(b)}=${a4}` }
    ]);
  }),
  concept('9.2', 'arithmetic_nth', 'Find an arithmetic sequence’s nth term', rng => {
    const a = integer(rng, -8, 8), d = nz(rng, 1, 6), n = integer(rng, 8, 20), answer = a+(n-1)*d;
    return problem(`Find term a_${n} of this arithmetic sequence.`, `${a},\\ ${a+d},\\ ${a+2*d},\\ldots`, [number_field('difference','Common difference',d),number_field('term',`a_${n}`,answer)], [
      { text: 'Subtract consecutive terms to find the common difference.', latex: `d=(${a+d})-(${a})=${d}` },
      { text: 'From the first term to the nth term there are n − 1 increments.', latex: `a_n=a_1+(n-1)d` },
      { text: 'Substitute the requested index.', latex: `a_{${n}}=${a}+(${n}-1)(${d})=${answer}` }
    ]);
  }),
  concept('9.2', 'arithmetic_missing', 'Recover an arithmetic sequence from two terms', rng => {
    const first = integer(rng, -7, 7), d = nz(rng, 1, 5), j = integer(rng, 2, 5), k = j+integer(rng, 2, 5), aj = first+(j-1)*d, ak = first+(k-1)*d;
    return problem('Find the first term and the common difference.', `a_{${j}}=${aj},\\qquad a_{${k}}=${ak}`, [number_field('first','a₁',first),number_field('difference','Common difference',d)], [
      { text: 'Divide the change in term values by the change in indices.', latex: `d=\\frac{${ak}-(${aj})}{${k}-${j}}=${d}` },
      { text: 'Work backward from the earlier known term to index 1.', latex: `a_1=${aj}-(${j}-1)(${d})=${first}` }
    ]);
  }),
  concept('9.3', 'geometric_nth', 'Find a geometric sequence’s nth term', rng => {
    const a = nz(rng, 1, 5), r = choose(rng, [-3,-2,2,3]), n = integer(rng, 4, 7), result = a*r**(n-1);
    return problem(`Find term a_${n} of the geometric sequence.`, `${a},\\ ${a*r},\\ ${a*r*r},\\ldots`, [number_field('ratio','Common ratio',r),number_field('term',`a_${n}`,result)], [
      { text: 'Divide a term by its nonzero predecessor to find the common ratio.', latex: `r=\\frac{${a*r}}{${a}}=${r}` },
      { text: 'Use aₙ = a₁rⁿ⁻¹, retaining the sign of the ratio.', latex: `a_{${n}}=${a}(${r})^{${n-1}}=${result}` }
    ]);
  }),
  concept('9.4', 'sigma', 'Evaluate a finite sum in sigma notation', rng => {
    const a = integer(rng, 1, 4), b = integer(rng, -3, 5), lower = integer(rng, 1, 3), upper = lower+integer(rng, 3, 7), count = upper-lower+1, sum = count*(a*lower+b+a*upper+b)/2;
    return problem('Evaluate the sum, including both endpoints.', `\\sum_{k=${lower}}^{${upper}}(${a}k ${term(b)})`, [number_field('sum','Sum',sum)], [
      { text: 'Count the included indices.', latex: `N=${upper}-${lower}+1=${count}` },
      { text: 'The summands form an arithmetic sequence. Multiply their count by the average of the first and last.', latex: `S=\\frac{${count}}2[(${a*lower+b})+(${a*upper+b})]=${sum}` }
    ]);
  }),
  concept('9.4', 'arithmetic_sum', 'Sum a finite arithmetic series', rng => {
    const a = integer(rng, 1, 10), d = integer(rng, 1, 6), n = integer(rng, 8, 25), last = a+(n-1)*d, sum = n*(a+last)/2;
    return problem(`Find the sum of the first ${n} terms.`, `${a}+${a+d}+${a+2*d}+\\cdots`, [number_field('sum','Sum',sum)], [
      { text: 'Find the last included term.', latex: `a_{${n}}=${a}+(${n}-1)(${d})=${last}` },
      { text: 'Pair terms from the beginning and end: each pair has the same total.', latex: `S_{${n}}=\\frac{${n}}2(${a}+${last})=${sum}` }
    ]);
  }),
  concept('9.4', 'geometric_sum', 'Sum a finite geometric series', rng => {
    const a = integer(rng, 1, 5), r = choose(rng, [-3,-2,2,3]), n = integer(rng, 4, 7), sum = a*(1-r**n)/(1-r);
    return problem(`Find the sum of the first ${n} terms of the geometric sequence.`, `a_1=${a},\\qquad r=${r}`, [number_field('sum','Finite sum',sum)], [
      { text: 'For r ≠ 1, subtract rSₙ from Sₙ to cancel the middle terms.', latex: `S_n=\\frac{a_1(1-r^n)}{1-r}` },
      { text: 'Substitute the term count, which is n rather than n − 1 in this formula.', latex: `S_{${n}}=\\frac{${a}(1-(${r})^{${n}})}{1-(${r})}=${sum}` }
    ]);
  }),
  concept('9.4', 'infinite_sum', 'Test convergence and sum an infinite geometric series', rng => {
    const a = integer(rng, 1, 9), den = integer(rng, 2, 5), negative = rng() < 0.5, r = (negative ? -1 : 1)/den, sum = a/(1-r);
    return problem('Find the sum of this infinite geometric series.', `${a}${negative ? '-' : '+'}\\frac{${a}}{${den}}+\\frac{${a}}{${den*den}}+\\cdots`, [number_field('sum','Infinite sum',sum)], [
      { text: 'The common ratio has absolute value less than 1, so the series converges.', latex: `r=${negative ? '-' : ''}\\frac1{${den}},\\qquad |r|<1` },
      { text: 'Apply the infinite geometric-series formula.', latex: `S=\\frac{a_1}{1-r}=\\frac{${a}}{1-(${negative ? '-' : ''}1/${den})}=\\frac{${a*den}}{${den-(negative ? -1 : 1)}}` }
    ]);
  }),
  concept('9.4', 'series_convergence', 'Recognize divergent geometric series', rng => {
    const r = choose(rng, [-3,-2,-1,0.25,0.5,0.75,1,2,3]), a = integer(rng, 1, 7), converges = Math.abs(r)<1;
    return problem('Does this infinite geometric series have a finite sum?', `\\sum_{k=0}^{\\infty}${a}(${r})^k`, [choice_field('convergence','Convergence',converges?'yes':'no',[{value:'yes',label:'Converges'},{value:'no',label:'Diverges'}])], [
      { text: 'An infinite geometric series with a nonzero first term converges exactly when |r| < 1.', latex: `|r|=${Math.abs(r)}` },
      { text: converges ? 'The ratio meets this condition, so the series converges.' : 'The ratio fails this condition, so the series diverges.' }
    ]);
  }),
  concept('9.4', 'annuity', 'Use a geometric series for an annuity', rng => {
    const deposit = integer(rng, 1, 5)*100, percent = integer(rng, 1, 5), periods = integer(rng, 3, 8), rate = percent/100, value = deposit*((1+rate)**periods-1)/rate;
    return problem(`Deposit $${deposit} at the END of each year for ${periods} years into an account earning ${percent}% annually. Find the balance immediately after the last deposit, rounded to the nearest cent.`, '', [number_field('balance','Balance ($)',value,{tolerance:0.0051})], [
      { text: 'The final deposit earns no interest yet; earlier deposits form a geometric series.', latex: `FV=${deposit}[1+${1+rate}+\\cdots+(${1+rate})^{${periods-1}}]` },
      { text: 'Sum the series using the number of deposits.', latex: `FV=${deposit}\\frac{(${1+rate})^{${periods}}-1}{${rate}}\\approx ${value.toFixed(2)}` }
    ]);
  }),
  concept('9.5', 'counting', 'Apply the multiplication principle', rng => {
    const letters = integer(rng, 3, 7), digits = integer(rng, 3, 9), repeat = rng()<0.5, result = letters*(repeat?letters:letters-1)*digits;
    return problem(`A code has two letters followed by one digit. There are ${letters} available letters and ${digits} available digits. Letters ${repeat?'may repeat':'may not repeat'}. How many codes are possible?`, '', [number_field('count','Number of codes',result)], [
      { text: `The first letter has ${letters} choices; the second has ${repeat?letters:letters-1}.` },
      { text: 'Multiply the number of choices for each position.', latex: `${letters}\\times${repeat?letters:letters-1}\\times${digits}=${result}` }
    ]);
  }),
  concept('9.5', 'permutations', 'Count ordered selections with permutations', rng => {
    const n = integer(rng, 6, 12), k = integer(rng, 2, 4), count = factorial(n)/factorial(n-k);
    return problem(`From ${n} different contestants, how many ways can ${k} distinct ranked prizes be awarded if nobody receives more than one prize?`, '', [number_field('count','Ordered selections',count)], [
      { text: 'The prizes are ranked, so order matters. Choices decrease after every award.' },
      { text: 'Use the permutation formula.', latex: `P(${n},${k})=\\frac{${n}!}{(${n}-${k})!}=${count}` }
    ]);
  }),
  concept('9.5', 'combinations', 'Count unordered selections with combinations', rng => {
    const n = integer(rng, 7, 14), k = integer(rng, 2, 5), count = combination(n,k);
    return problem(`How many committees of ${k} people can be chosen from ${n} people? A committee has no distinct roles.`, '', [number_field('count','Committees',count)], [
      { text: 'Only the selected members matter; their order does not. Divide ordered selections by k!.' },
      { text: 'Use the combination formula.', latex: `\\binom{${n}}{${k}}=\\frac{${n}!}{${k}!(${n}-${k})!}=${count}` }
    ]);
  }),
  concept('9.5', 'repeated_permutations', 'Count arrangements with repeated objects', rng => {
    const a = integer(rng, 2, 4), b = integer(rng, 2, 4), n = a+b+1, count = factorial(n)/factorial(a)/factorial(b);
    return problem(`How many distinct arrangements can be made from ${a} identical A tiles, ${b} identical B tiles, and one C tile?`, '', [number_field('count','Distinct arrangements',count)], [
      { text: 'Start with all n! labeled arrangements, then remove permutations of indistinguishable tiles.' },
      { text: 'Divide by a factorial for each repeated kind.', latex: `\\frac{${n}!}{${a}!${b}!1!}=${count}` }
    ]);
  }),
  concept('9.6', 'binomial_coefficient', 'Find a coefficient with the binomial theorem', rng => {
    const n = integer(rng, 4, 8), k = integer(rng, 1, n-1), b = nz(rng,1,3), coefficient = combination(n,k)*b**k;
    return problem(`Find the coefficient of x^${n-k} in the expansion.`, `(x ${term(b)})^{${n}}`, [number_field('coefficient','Coefficient',coefficient)], [
      { text: 'The general term chooses k copies of the constant and n − k copies of x.', latex: `T_{k+1}=\\binom{${n}}k x^{${n}-k}(${b})^k` },
      { text: `To obtain x^${n-k}, use k = ${k}. Keep the sign of the constant.`, latex: `\\binom{${n}}{${k}}(${b})^{${k}}=${coefficient}` }
    ]);
  }),
  concept('9.6', 'binomial_expand', 'Expand a binomial completely', rng => {
    const n = choose(rng,[3,4]), b = nz(rng,1,3), terms = Array.from({length:n+1},(_,k)=>`${combination(n,k)*b**k}*x^${n-k}`), expected = terms.join('+');
    return problem('Expand the binomial completely and combine like terms.', `(x ${term(b)})^{${n}}`, [expression_field('expansion','Expanded polynomial',expected,{form:'expanded'})], [
      { text: 'Use the binomial coefficients for this power.', latex: `\\left[${Array.from({length:n+1},(_,k)=>combination(n,k)).join(',')}\\right]` },
      { text: 'For term k + 1, multiply the binomial coefficient by xⁿ⁻ᵏ and the kth power of the constant.', latex: `\\sum_{k=0}^{${n}}\\binom{${n}}k x^{${n}-k}(${b})^k` },
      { text: 'Calculate each coefficient.', latex: Array.from({length:n+1},(_,k)=>`${k>0?term(combination(n,k)*b**k):combination(n,k)*b**k}${n-k>0?`x${n-k>1?`^{${n-k}}`:''}`:''}`).join(' ') }
    ]);
  }),
  concept('9.7', 'probability', 'Compute probability from equally likely outcomes', rng => {
    const red = integer(rng,2,8), blue = integer(rng,2,8), green = integer(rng,2,8), total = red+blue+green;
    return problem(`A bag has ${red} red, ${blue} blue, and ${green} green marbles. One marble is drawn uniformly at random. Find the probability it is red or blue.`, '', [number_field('probability','P(red or blue)',(red+blue)/total)], [
      { text: 'A single marble cannot be both red and blue, so these events are mutually exclusive.', latex: `P(R\\cup B)=P(R)+P(B)` },
      { text: 'Divide the favorable count by the total count.', latex: `P(R\\cup B)=\\frac{${red}+${blue}}{${total}}=\\frac{${red+blue}}{${total}}` }
    ]);
  }),
  concept('9.7', 'complement', 'Use complements to find at-least-one probabilities', rng => {
    const faces = choose(rng,[4,6,8]), throws = integer(rng,2,4), probability = 1-((faces-1)/faces)**throws;
    return problem(`Roll a fair ${faces}-sided die ${throws} independent times. What is the probability of rolling its maximum face at least once? Give an exact fraction or round to four decimals.`, '', [number_field('probability','Probability',probability,{tolerance:0.000051})], [
      { text: 'The complement is getting no maximum face on any roll.', latex: `P(\\text{no maximum})=\\left(\\frac{${faces-1}}{${faces}}\\right)^{${throws}}` },
      { text: 'Subtract the complement from 1.', latex: `P(\\text{at least one})=1-\\left(\\frac{${faces-1}}{${faces}}\\right)^{${throws}}\\approx ${probability.toFixed(4)}` }
    ]);
  }),
  concept('9.7', 'without_replacement', 'Compute dependent draw probabilities', rng => {
    const red = integer(rng,3,9), blue = integer(rng,3,9), total = red+blue, probability = red/total*(red-1)/(total-1);
    return problem(`A bag contains ${red} red and ${blue} blue marbles. Draw two WITHOUT replacement. What is the probability both are red?`, '', [number_field('probability','P(two red)',probability)], [
      { text: 'Find the chance that the first draw is red.', latex: `P(R_1)=\\frac{${red}}{${total}}` },
      { text: 'After a red draw, one red marble and one total marble have been removed.', latex: `P(R_2\\mid R_1)=\\frac{${red-1}}{${total-1}}` },
      { text: 'Multiply the first probability by the conditional second probability.', latex: `P(R_1\\cap R_2)=\\frac{${red}\\cdot${red-1}}{${total}\\cdot${total-1}}` }
    ]);
  }),
  concept('9.7', 'conditional', 'Find conditional probability from a two-way count', rng => {
    const both = integer(rng,3,12), a_only = integer(rng,3,12), b_only = integer(rng,3,12), neither = integer(rng,3,12), total = both+a_only+b_only+neither;
    return problem(`Of ${total} students, ${both} study both art and music, ${a_only} only art, ${b_only} only music, and ${neither} neither. Given that a randomly chosen student studies music, what is the probability they study art?`, '', [number_field('probability','P(art | music)',both/(both+b_only))], [
      { text: 'The condition restricts the sample space to music students.', latex: `n(M)=${both}+${b_only}=${both+b_only}` },
      { text: 'Of those music students, the ones who also study art are the intersection.', latex: `P(A\\mid M)=\\frac{n(A\\cap M)}{n(M)}=\\frac{${both}}{${both+b_only}}` }
    ]);
  }),
  concept('9.7', 'combination_probability', 'Use combinations to count probability outcomes', rng => {
    const red = integer(rng,4,8), blue = integer(rng,4,8), count = integer(rng,2,4), wanted = integer(rng,1,count-1), favorable = combination(red,wanted)*combination(blue,count-wanted), total = combination(red+blue,count);
    return problem(`Choose ${count} marbles at once from ${red} red and ${blue} blue marbles. What is the probability of choosing exactly ${wanted} red? Each individual marble is equally likely to be selected.`, '', [number_field('probability','Probability',favorable/total)], [
      { text: 'Count all unordered selections of the required size.', latex: `\\binom{${red+blue}}{${count}}=${total}` },
      { text: 'Choose the required red marbles and the remaining blue marbles.', latex: `\\binom{${red}}{${wanted}}\\binom{${blue}}{${count-wanted}}=${favorable}` },
      { text: 'Divide favorable selections by all equally likely selections.', latex: `P=\\frac{${favorable}}{${total}}` }
    ]);
  }),
];
