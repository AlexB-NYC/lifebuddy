// Shared by the browser and Pages Functions. Student input is parsed, never executed.
export function seeded_random(seed) {
    let state = Number(seed) >>> 0;
    return () => {
        state += 0x6d2b79f5;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

export const integer = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
export const choose = (rng, values) => values[integer(rng, 0, values.length - 1)];
export const signed = (value) => value < 0 ? `- ${Math.abs(value)}` : `+ ${value}`;
export const number_field = (id, label, expected, options = {}) => ({ id, label, kind: 'number', expected, tolerance: 1e-9, ...options });
export const expression_field = (id, label, expected, options = {}) => ({ id, label, kind: 'expression', expected, ...options });
export const set_field = (id, label, expected, options = {}) => ({ id, label, kind: 'set', expected, ...options });
export const interval_field = (id, label, expected, options = {}) => ({ id, label, kind: 'interval', expected, ...options });
export const choice_field = (id, label, expected, choices, options = {}) => ({ id, label, kind: 'choice', expected, choices, ...options });
export const problem = (prompt, latex, fields, steps, extras = {}) => ({ prompt, latex, fields, steps, ...extras });

class InputError extends Error {}
const fail = (message = 'Use a supported mathematical expression, such as 3/4, sqrt(2), or x^2.') => { throw new InputError(message); };

function group_at(text, start, open = '{', close = '}') {
    if (text[start] !== open) fail('A fraction, root, or exponent is incomplete.');
    let depth = 1;
    for (let index = start + 1; index < text.length; index += 1) {
        if (text[index] === open) depth += 1;
        if (text[index] === close) depth -= 1;
        if (!depth) return [text.slice(start + 1, index), index + 1];
    }
    fail('Close all parentheses and braces before checking your answer.');
}

function normalize_math(value, depth = 0) {
    if (depth > 24) fail('This answer is nested too deeply.');
    let source = String(value ?? '').trim();
    if (!source) fail('Enter an answer first.');
    if (source.length > 2048) fail('This answer is too long.');
    source = source.replace(/\\(?:left|right|displaystyle|textstyle)\s*/g, '')
        .replace(/\\(?:,|;|!|quad|qquad| )/g, ' ')
        .replace(/−/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
        .replace(/[π]/g, 'pi').replace(/²/g, '^2').replace(/³/g, '^3')
        .replace(/\\(?:cdot|times)/g, '*').replace(/\\div/g, '/')
        .replace(/\\pi\b/g, 'pi').replace(/\\exponentialE\b/g, 'e')
        .replace(/\\imaginaryI\b/g, 'i').replace(/\\infty\b/g, 'inf')
        .replace(/\\(?:operatorname|mathrm|text)\{(sqrt|ln|log|sin|cos|tan|exp|abs|e|i)\}/g, '$1')
        .replace(/\\(?:lvert|rvert|vert)/g, '|');
    let output = '';
    for (let index = 0; index < source.length;) {
        if (source[index] !== '\\') { output += source[index++]; continue; }
        const command = source.slice(index).match(/^\\([A-Za-z]+)/)?.[1];
        if (!command) fail();
        index += command.length + 1;
        while (source[index] === ' ') index += 1;
        if (['frac', 'dfrac', 'tfrac'].includes(command)) {
            const [numerator, after_numerator] = group_at(source, index);
            index = after_numerator;
            while (source[index] === ' ') index += 1;
            const [denominator, after_denominator] = group_at(source, index);
            index = after_denominator;
            output += `((${normalize_math(numerator, depth + 1)})/(${normalize_math(denominator, depth + 1)}))`;
        } else if (command === 'sqrt') {
            let root = '2';
            if (source[index] === '[') [root, index] = group_at(source, index, '[', ']');
            while (source[index] === ' ') index += 1;
            const [radicand, after_radicand] = group_at(source, index);
            index = after_radicand;
            output += `root((${normalize_math(radicand, depth + 1)}),(${normalize_math(root, depth + 1)}))`;
        } else if (['ln', 'log', 'sin', 'cos', 'tan', 'exp'].includes(command)) {
            let base;
            if (command === 'log' && source[index] === '_') {
                index += 1;
                if (source[index] === '{') [base, index] = group_at(source, index);
                else { base = source[index]; index += 1; }
                while (source[index] === ' ') index += 1;
                const open = source[index];
                const [argument, after_argument] = group_at(source, index, open, open === '(' ? ')' : '}');
                index = after_argument;
                output += `log((${normalize_math(argument, depth + 1)}),(${normalize_math(base, depth + 1)}))`;
            } else output += command;
        } else fail(`The command \\${command} is not supported here.`);
    }
    return output.replace(/[{}]/g, (brace) => brace === '{' ? '(' : ')').replace(/√/g, 'sqrt');
}

function parse_math(value) {
    const source = normalize_math(value);
    const tokens = [];
    for (let index = 0; index < source.length;) {
        const rest = source.slice(index);
        if (/^\s/.test(rest)) { index += 1; continue; }
        const match = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|^[A-Za-z]+|^[+*/^(),!|\-]/);
        if (!match) fail('Use mathematical notation only; check for an unfinished or unsupported symbol.');
        if (/^[A-Za-z]{2,}$/.test(match[0]) && !['sqrt', 'root', 'ln', 'log', 'exp', 'sin', 'cos', 'tan', 'abs', 'pi'].includes(match[0]) && [...match[0]].every((letter) => 'xyztnrabchkuvwsmpqei'.includes(letter))) tokens.push(...match[0]);
        else tokens.push(match[0]);
        index += match[0].length;
        if (tokens.length > 512) fail('This answer has too many terms.');
    }
    let position = 0;
    let depth = 0;
    const peek = () => tokens[position];
    const take = () => tokens[position++];
    const functions = new Set(['sqrt', 'root', 'ln', 'log', 'exp', 'sin', 'cos', 'tan', 'abs']);
    const symbols = new Set(['x', 'y', 'z', 't', 'n', 'r', 'a', 'b', 'c', 'h', 'k', 'u', 'v', 'w', 's', 'm', 'p', 'q', 'pi', 'e', 'i']);
    const atom_start = (token) => token === '(' || /^[.\dA-Za-z]/.test(token || '');
    function expression(minimum = 0) {
        depth += 1;
        if (depth > 40) fail('This answer is nested too deeply.');
        let node;
        const token = take();
        if (token === '+' || token === '-') node = { type: 'unary', op: token, value: expression(25) };
        else if (token === '(' || token === '|') {
            node = expression();
            if (take() !== (token === '(' ? ')' : '|')) fail('Close all parentheses before checking your answer.');
            if (token === '|') node = { type: 'call', name: 'abs', args: [node] };
        } else if (/^(?:\d|\.)/.test(token || '')) node = { type: 'number', value: token };
        else if (functions.has(token)) {
            const args = [];
            if (peek() === '(') {
                take();
                args.push(expression());
                while (peek() === ',') { take(); args.push(expression()); }
                if (take() !== ')') fail('Close the function parentheses.');
            } else args.push(expression(25));
            if (args.length !== 1 && !(args.length === 2 && ['root', 'log'].includes(token))) fail('Check the number of function arguments.');
            node = { type: 'call', name: token, args };
        } else if (symbols.has(token)) node = { type: 'symbol', name: token };
        else fail('Check the expression. Supported variables include x, y, z, t, and n.');
        while (position < tokens.length) {
            const next = peek();
            if (next === '!') { if (40 < minimum) break; take(); node = { type: 'call', name: 'factorial', args: [node] }; continue; }
            const implicit = atom_start(next);
            const op = implicit ? '*' : next;
            const precedence = { '+': 10, '-': 10, '*': 20, '/': 20, '^': 30 }[op];
            if (precedence === undefined || precedence < minimum) break;
            if (!implicit) take();
            node = { type: 'binary', op, left: node, right: expression(op === '^' ? precedence : precedence + 1) };
        }
        depth -= 1;
        return node;
    }
    const tree = expression();
    if (position !== tokens.length) fail('Check commas, parentheses, and the answer format.');
    return tree;
}

const complex = (real, imaginary = 0) => ({ real, imaginary });
function numeric(node) {
    let result;
    if (node.type === 'number') result = complex(Number(node.value));
    else if (node.type === 'symbol') {
        if (node.name === 'i') result = complex(0, 1);
        else if (node.name === 'pi') result = complex(Math.PI);
        else if (node.name === 'e') result = complex(Math.E);
        else fail('Enter a numerical answer for this field.');
    } else if (node.type === 'unary') {
        result = numeric(node.value);
        if (node.op === '-') result = complex(-result.real, -result.imaginary);
    } else if (node.type === 'binary') {
        const a = numeric(node.left);
        const b = numeric(node.right);
        if (node.op === '+') result = complex(a.real + b.real, a.imaginary + b.imaginary);
        if (node.op === '-') result = complex(a.real - b.real, a.imaginary - b.imaginary);
        if (node.op === '*') result = complex(a.real * b.real - a.imaginary * b.imaginary, a.real * b.imaginary + a.imaginary * b.real);
        if (node.op === '/') {
            const denominator = b.real ** 2 + b.imaginary ** 2;
            result = complex((a.real * b.real + a.imaginary * b.imaginary) / denominator, (a.imaginary * b.real - a.real * b.imaginary) / denominator);
        }
        if (node.op === '^') {
            if (b.imaginary || Math.abs(b.real) > 1000) fail('Use a real exponent of reasonable size.');
            if (!a.imaginary && (a.real >= 0 || Number.isInteger(b.real))) result = complex(a.real ** b.real);
            else {
                const magnitude = Math.hypot(a.real, a.imaginary) ** b.real;
                const angle = Math.atan2(a.imaginary, a.real) * b.real;
                result = complex(magnitude * Math.cos(angle), magnitude * Math.sin(angle));
            }
        }
    } else {
        const args = node.args.map(numeric);
        if (args.some((arg) => arg.imaginary !== 0)) fail('Use real inputs for this function.');
        const [a, b] = args.map((arg) => arg.real);
        switch (node.name) {
        case 'sqrt': result = a < 0 ? complex(0, Math.sqrt(-a)) : complex(Math.sqrt(a)); break;
        case 'root': {
            if (!Number.isInteger(b) || b < 1 || b > 100) fail('The root index must be a positive integer at most 100.');
            result = b % 2 && a < 0 ? complex(-((-a) ** (1 / b))) : a < 0 ? complex(0, Math.sqrt(-a)) : complex(a ** (1 / b));
            if (a < 0 && b % 2 === 0 && b !== 2) fail('Write this complex root using real and imaginary parts.');
            break;
        }
        case 'ln': result = complex(Math.log(a)); break;
        case 'log': result = complex(b === undefined ? Math.log10(a) : Math.log(a) / Math.log(b)); if (b !== undefined && (b <= 0 || b === 1)) fail('A logarithm base must be positive and different from 1.'); break;
        case 'exp': result = complex(Math.exp(a)); break;
        case 'sin': result = complex(Math.sin(a)); break;
        case 'cos': result = complex(Math.cos(a)); break;
        case 'tan': result = complex(Math.tan(a)); break;
        case 'abs': result = complex(Math.abs(a)); break;
        case 'factorial': {
            if (!Number.isInteger(a) || a < 0 || a > 170) fail('Factorials require an integer from 0 to 170.');
            let total = 1;
            for (let value = 2; value <= a; value += 1) total *= value;
            result = complex(total);
            break;
        }
        default: fail();
        }
    }
    if (!result || !Number.isFinite(result.real) || !Number.isFinite(result.imaginary)) fail('The expression is undefined or too large.');
    return result;
}

// Graph controls use the same accepted numeric notation as answer checking.
export function evaluate_numeric_answer(value) {
    const result = numeric(parse_math(value));
    if (result.imaginary) fail('Enter a real coordinate.');
    return result.real;
}

function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; }
function rational(n, d = 1n) {
    if (!d) fail('Division by zero is undefined.');
    if (n.toString(2).length > 4096 || d.toString(2).length > 4096) fail('The coefficients are too large.');
    const common = gcd(n, d);
    return { n: n / common * (d < 0n ? -1n : 1n), d: (d < 0n ? -d : d) / common };
}
const zero = () => rational(0n);
const one = () => rational(1n);
const r_add = (a, b) => rational(a.n * b.d + b.n * a.d, a.d * b.d);
const r_mul = (a, b) => rational(a.n * b.n, a.d * b.d);
const r_neg = (a) => ({ n: -a.n, d: a.d });
const r_div = (a, b) => rational(a.n * b.d, a.d * b.n);
function decimal_rational(value) {
    const match = String(value).match(/^(\d+(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?$/);
    if (!match) fail();
    const exponent = Number(match[2] || 0);
    if (Math.abs(exponent) > 100 || match[1].length > 100) fail('The coefficient is too large.');
    const decimals = match[1].split('.')[1]?.length || 0;
    const scale = decimals - exponent;
    return scale >= 0 ? rational(BigInt(match[1].replace('.', '')), 10n ** BigInt(scale)) : rational(BigInt(match[1].replace('.', '')) * 10n ** BigInt(-scale));
}
const constant = (value = one()) => new Map(value.n ? [['', value]] : []);
const p_add = (a, b) => {
    const output = new Map(a);
    for (const [key, value] of b) { const sum = r_add(output.get(key) || zero(), value); if (sum.n) output.set(key, sum); else output.delete(key); }
    if (output.size > 256) fail('This polynomial has too many terms.');
    return output;
};
const p_neg = (a) => new Map([...a].map(([key, value]) => [key, r_neg(value)]));
function p_mul(a, b) {
    if (a.size * b.size > 16384) fail('This polynomial is too large to compare.');
    let output = new Map();
    for (const [key_a, value_a] of a) for (const [key_b, value_b] of b) {
        const key = (key_a + key_b).split('').sort().join('');
        if (key.length > 64) fail('This polynomial degree is too large.');
        output = p_add(output, new Map([[key, r_mul(value_a, value_b)]]));
    }
    return output;
}
function p_power(value, exponent) {
    let result = constant();
    for (let index = 0; index < exponent; index += 1) result = p_mul(result, value);
    return result;
}
const p_equal = (a, b) => a.size === b.size && [...a].every(([key, value]) => value.n === b.get(key)?.n && value.d === b.get(key)?.d);
const scalar = (poly) => poly.size === 0 ? zero() : poly.size === 1 && poly.has('') ? poly.get('') : null;
function polynomial_fraction(node) {
    if (node.type === 'number') return { n: constant(decimal_rational(node.value)), d: constant() };
    if (node.type === 'symbol') {
        if (['e', 'pi', 'i'].includes(node.name)) fail('This symbolic expression needs a different answer form.');
        return { n: new Map([[node.name, one()]]), d: constant() };
    }
    if (node.type === 'unary') { const value = polynomial_fraction(node.value); return { n: node.op === '-' ? p_neg(value.n) : value.n, d: value.d }; }
    if (node.type === 'call') {
        const value = numeric(node);
        if (value.imaginary || !Number.isSafeInteger(value.real)) fail('Use rational coefficients for this symbolic answer.');
        return { n: constant(rational(BigInt(value.real))), d: constant() };
    }
    const a = polynomial_fraction(node.left);
    const b = polynomial_fraction(node.right);
    if (node.op === '+') return { n: p_add(p_mul(a.n, b.d), p_mul(b.n, a.d)), d: p_mul(a.d, b.d) };
    if (node.op === '-') return { n: p_add(p_mul(a.n, b.d), p_neg(p_mul(b.n, a.d))), d: p_mul(a.d, b.d) };
    if (node.op === '*') return { n: p_mul(a.n, b.n), d: p_mul(a.d, b.d) };
    if (node.op === '/') { if (!b.n.size) fail('Division by zero is undefined.'); return { n: p_mul(a.n, b.d), d: p_mul(a.d, b.n) }; }
    if (node.op === '^') {
        const numerator = scalar(b.n);
        const denominator = scalar(b.d);
        if (!numerator || !denominator) fail('A polynomial exponent must be an integer.');
        const value = r_div(numerator, denominator);
        if (value.d !== 1n || value.n < -16n || value.n > 16n) fail('Use an integer exponent between -16 and 16.');
        const exponent = Number(value.n);
        if (exponent < 0 && !a.n.size) fail('Division by zero is undefined.');
        return exponent >= 0 ? { n: p_power(a.n, exponent), d: p_power(a.d, exponent) } : { n: p_power(a.d, -exponent), d: p_power(a.n, -exponent) };
    }
    fail();
}

function factor_keys(node) {
    if (node.type === 'unary') return factor_keys(node.value);
    if (node.type === 'binary' && node.op === '*') {
        const left = factor_keys(node.left);
        const right = factor_keys(node.right);
        return left && right ? [...left, ...right] : null;
    }
    if (node.type === 'binary' && node.op === '^') {
        const exponent = numeric(node.right);
        if (exponent.imaginary || !Number.isInteger(exponent.real) || exponent.real < 0 || exponent.real > 16) return null;
        const factors = factor_keys(node.left);
        return factors && Array.from({ length: exponent.real }, () => factors).flat();
    }
    const value = polynomial_fraction(node);
    if (!scalar(value.d)) return null;
    if (scalar(value.n)) return [];
    const terms = [...value.n].sort(([a], [b]) => b.length - a.length || a.localeCompare(b));
    const leading = terms[0][1];
    return [terms.map(([key, coefficient]) => { const normalized = r_div(coefficient, leading); return `${key}:${normalized.n}/${normalized.d}`; }).join(';')];
}

function primitive_factors(node) {
    if (node.type === 'unary') return primitive_factors(node.value);
    if (node.type === 'binary' && node.op === '*') return primitive_factors(node.left) && primitive_factors(node.right);
    if (node.type === 'binary' && node.op === '^') return primitive_factors(node.left);
    const value = polynomial_fraction(node);
    if (scalar(value.n)) return true;
    const denominator = scalar(value.d);
    if (!denominator) return false;
    let common = 0n;
    for (const coefficient of value.n.values()) {
        const normalized = r_div(coefficient, denominator);
        if (normalized.d !== 1n) return false;
        common = gcd(common, normalized.n);
    }
    return common === 1n;
}

function expanded(node) {
    if (node.type === 'binary' && ['+', '-'].includes(node.op)) return expanded(node.left) && expanded(node.right);
    if (node.type === 'unary') return polynomial_fraction(node.value).n.size <= 1 && expanded(node.value);
    const value = polynomial_fraction(node);
    if (!scalar(value.d) || value.n.size > 1) return false;
    if (node.type === 'binary') return [node.left, node.right].every((part) => polynomial_fraction(part).n.size <= 1 && expanded(part));
    return true;
}

const numeric_equal = (a, b, tolerance = 1e-9) => Math.abs(a.real - b.real) <= tolerance && Math.abs(a.imaginary - b.imaginary) <= tolerance;
const contains_variable = (node) => node.type === 'symbol' ? !['pi', 'e', 'i'].includes(node.name) : node.type === 'binary' ? contains_variable(node.left) || contains_variable(node.right) : node.type === 'unary' ? contains_variable(node.value) : node.type === 'call' ? node.args.some(contains_variable) : false;

function split_top_level(source, separators = [',', ';']) {
    let depth = 0;
    let start = 0;
    const parts = [];
    for (let index = 0; index < source.length; index += 1) {
        if ('([{'.includes(source[index])) depth += 1;
        if (')]}'.includes(source[index])) depth -= 1;
        if (separators.includes(source[index]) && depth === 0) { parts.push(source.slice(start, index)); start = index + 1; }
    }
    parts.push(source.slice(start));
    return parts;
}
function numeric_set(value) {
    if (Array.isArray(value)) {
        if (value.length > 64) fail('Use at most 64 values in an answer set.');
        const values = value.map((item) => numeric(parse_math(item)));
        return values.filter((item, index) => !values.slice(0, index).some((other) => numeric_equal(item, other)));
    }
    let source = String(value ?? '').trim().replace(/\\(?:left|right)/g, '').replace(/\\[{}]/g, (brace) => brace.slice(1));
    if (source.length > 2048) fail('This answer is too long.');
    if (/^(?:∅|\\emptyset|\\varnothing|\{\}|none|no solutions?|empty set)$/i.test(source)) return [];
    if (source.startsWith('{') && source.endsWith('}')) source = source.slice(1, -1);
    if (!source.trim()) fail('Enter each value, separated by commas, or select no solutions.');
    const entries = split_top_level(source).flatMap((item) => {
        const normalized = item.replace(/\\pm/g, '±');
        if (!normalized.includes('±')) return [normalized];
        if (normalized.split('±').length !== 2) fail('Use a separate entry for each solution.');
        return [normalized.replace('±', '+'), normalized.replace('±', '-')];
    });
    if (entries.length > 64) fail('Use at most 64 values in an answer set.');
    const values = entries.map((item) => numeric(parse_math(item)));
    return values.filter((value, index) => !values.slice(0, index).some((other) => numeric_equal(value, other)));
}

function intervals(value) {
    if (String(value ?? '').length > 2048) fail('This answer is too long.');
    let source = String(value ?? '').trim().replace(/\\(?:left|right)/g, '').replace(/\\(?:,|;|!|quad|qquad)/g, ' ')
        .replace(/\\infty|∞/g, 'inf').replace(/−/g, '-').replace(/\\cup|∪|\bU\b|\bunion\b/gi, 'U');
    if (/^(?:∅|\\emptyset|\\varnothing|\{\}|none|no solutions?|empty set)$/i.test(source)) return [];
    if (/^(?:R|ℝ|\\mathbb\{R\}|all real(?: numbers)?)$/i.test(source)) source = '(-inf,inf)';
    if (!source) fail('Enter an interval, such as (-inf, 2] U [5, inf).');
    const result = source.split('U').map((part) => {
        const match = part.trim().match(/^([[(])(.*)([)\]])$/);
        if (!match) fail('Use interval notation, such as (-inf, 2] U [5, inf).');
        const bounds = split_top_level(match[2]);
        if (bounds.length !== 2) fail('Each interval needs two endpoints.');
        const endpoint = (input) => {
            const text = input.trim();
            if (/^-\s*(?:inf|infinity)$/i.test(text)) return -Infinity;
            if (/^\+?\s*(?:inf|infinity)$/i.test(text)) return Infinity;
            const number = numeric(parse_math(text));
            if (number.imaginary) fail('Interval endpoints must be real.');
            return number.real;
        };
        const low = endpoint(bounds[0]);
        const high = endpoint(bounds[1]);
        const low_closed = match[1] === '[';
        const high_closed = match[3] === ']';
        if (low > high || low === Infinity || high === -Infinity || (!Number.isFinite(low) && low_closed) || (!Number.isFinite(high) && high_closed)) fail('Check interval order and use parentheses at infinity.');
        return { low, high, low_closed, high_closed };
    }).filter((range) => range.low !== range.high || (range.low_closed && range.high_closed)).sort((a, b) => a.low - b.low || Number(b.low_closed) - Number(a.low_closed));
    const merged = [];
    for (const current of result) {
        const last = merged.at(-1);
        if (!last || current.low > last.high || (current.low === last.high && !current.low_closed && !last.high_closed)) merged.push({ ...current });
        else if (current.high > last.high) { last.high = current.high; last.high_closed = current.high_closed; }
        else if (current.high === last.high) last.high_closed ||= current.high_closed;
    }
    return merged;
}

function check_field(field, answer) {
    if (answer === undefined || answer === null || typeof answer === 'string' && !answer.trim()) fail(`Enter an answer for ${field.label || 'every field'}.`);
    if (field.kind === 'choice') {
        if (!field.choices.some((choice) => String(choice.value) === String(answer))) fail('Choose one of the available answers.');
        return String(answer) === String(field.expected);
    }
    if (field.kind === 'number') {
        const received = numeric(parse_math(answer));
        const expected = numeric(parse_math(field.expected));
        if (received.imaginary || expected.imaginary) fail('Enter a real number for this field.');
        return numeric_equal(received, expected, field.tolerance ?? 1e-9);
    }
    if (field.kind === 'set') {
        const received = numeric_set(answer);
        const expected = numeric_set(field.expected);
        return received.length === expected.length && expected.every((value) => received.some((other) => numeric_equal(value, other, field.tolerance ?? 1e-9)));
    }
    if (field.kind === 'interval') {
        const received = intervals(answer);
        const expected = intervals(field.expected);
        const equal_endpoint = (a, b) => a === b || Math.abs(a - b) <= (field.tolerance ?? 1e-9);
        return received.length === expected.length && received.every((range, index) => {
            const other = expected[index];
            return equal_endpoint(range.low, other.low) && equal_endpoint(range.high, other.high) && range.low_closed === other.low_closed && range.high_closed === other.high_closed;
        });
    }
    if (field.kind === 'expression') {
        const received_node = parse_math(answer);
        const expected_node = parse_math(field.expected);
        if (!contains_variable(received_node) && !contains_variable(expected_node)) return numeric_equal(numeric(received_node), numeric(expected_node), field.tolerance ?? 1e-9);
        const received = polynomial_fraction(received_node);
        const expected = polynomial_fraction(expected_node);
        if (!p_equal(p_mul(received.n, expected.d), p_mul(expected.n, received.d))) return false;
        if (field.form === 'expanded') return expanded(received_node);
        if (field.form === 'combined') {
            let root = received_node;
            while (root.type === 'unary') root = root.value;
            if (root.type !== 'binary' || root.op !== '/') return false;
            if (!scalar(polynomial_fraction(root.left).d) || !scalar(polynomial_fraction(root.right).d)) return false;
        }
        if (field.form === 'reduced' || field.form === 'combined') {
            // Generated answers supply the reduced degree. This catches remaining
            // polynomial common factors without trying to factor arbitrary input.
            const degree = (poly) => Math.max(0, ...[...poly.keys()].map((key) => key.length));
            return degree(received.n) <= degree(expected.n) && degree(received.d) <= degree(expected.d);
        }
        if (field.form === 'factored') {
            const actual_factors = factor_keys(received_node);
            const expected_factors = factor_keys(expected_node);
            if (field.primitive_factors && !primitive_factors(received_node)) return false;
            return actual_factors !== null && expected_factors !== null && JSON.stringify(actual_factors.sort()) === JSON.stringify(expected_factors.sort());
        }
        return true;
    }
    fail('This problem uses an unsupported answer format.');
}

export function grade_problem(current_problem, answers) {
    if (!current_problem?.fields?.length || !answers || typeof answers !== 'object' || Array.isArray(answers)) return { status: 'invalid', message: 'Enter an answer for every field.' };
    let correct = true;
    let invalid_message;
    for (const field of current_problem.fields) {
        try { if (!check_field(field, answers[field.id])) correct = false; }
        catch (error) { invalid_message ||= error instanceof InputError ? error.message : 'This answer could not be checked. Please use the requested format.'; }
    }
    if (invalid_message) return { status: 'invalid', message: invalid_message };
    return { status: correct ? 'correct' : 'incorrect' };
}
