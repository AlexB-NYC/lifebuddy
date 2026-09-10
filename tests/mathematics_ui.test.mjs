import assert from 'node:assert/strict';
import test from 'node:test';
import {
  create_mathematics_store, pick_next_concept, next_mathematics_problem,
  submit_mathematics_attempt, render_mathematics_practice, load_mathlive,
} from '../public/js/mathematics.js';
import {
  create_knowledge_store, render_knowledge_screen, wire_knowledge_controls,
} from '../public/js/knowledge.js';
import { algebra_concepts } from '../public/js/mathematics/catalog.js';

function practice_store() {
  const store = create_mathematics_store();
  Object.assign(store, { loaded: true, renderer_ready: true });
  store.current = {
    concept: algebra_concepts[0], seed: 23, attempt_id: '38b42960-5198-4fd3-a558-4d1532cf5a01',
    problem: {
      prompt: 'Compute this expression.', latex: '1+1',
      fields: [{ id: 'answer', label: 'Your answer', kind: 'number', expected: 999123 }],
      steps: [{ text: 'Secret worked explanation', latex: '1+1=2' }],
    },
    answers: { answer: '2' }, scratch: '', result: null, show_solution: false,
    submitting: false, pending_payload: null, error: '', notice: '',
  };
  return store;
}

const result_data = (store, status = 'correct') => ({
  status, unlocked_chapter: 1,
  progress: [{ concept_id: store.current.concept.id, category: 0, correct_streak: status === 'correct' ? 1 : 0, incorrect_streak: status === 'incorrect' ? 1 : 0 }],
});

test('Mathematics has an Algebra subsection with its own practice screen', () => {
  const store = create_knowledge_store();
  store.screen = 'mathematics';
  assert.match(render_knowledge_screen(store), /data-math-action="open-algebra"/);
  assert.doesNotMatch(render_knowledge_screen(store), /coming soon/);
  store.screen = 'algebra';
  store.mathematics = practice_store();
  const html = render_knowledge_screen(store);
  assert.match(html, /data-math-answer-form/);
  assert.match(html, /<math-field/);
  assert.match(html, /<math-div/);
});

test('concept bags interleave independently and cover each eligible concept before reshuffling', () => {
  const store = create_mathematics_store();
  const concepts = ['a', 'b', 'c', 'd'].map((id) => ({ id, chapter: 1 }));
  const picked = Array.from({ length: 12 }, () => pick_next_concept(store, () => 0.4, concepts).id);
  assert.equal(new Set(picked.slice(0, 4)).size, 4);
  assert.equal(new Set(picked.slice(4, 8)).size, 4);
  assert.ok(picked.every((id, index) => index === 0 || id !== picked[index - 1]));
});

test('selection excludes Known and locked concepts and mixes current chapter with earlier review', () => {
  const store = create_mathematics_store();
  store.unlocked_chapter = 2;
  store.progress = [{ concept_id: 'known', category: 5 }];
  const concepts = [
    { id: 'review', chapter: 1 }, { id: 'known', chapter: 1 }, { id: 'locked', chapter: 3 },
    { id: 'current_a', chapter: 2 }, { id: 'current_b', chapter: 2 }, { id: 'current_c', chapter: 2 },
  ];
  const picked = Array.from({ length: 8 }, () => pick_next_concept(store, () => 0.3, concepts));
  assert.deepEqual(picked.map((concept) => concept.chapter), [2, 2, 2, 1, 2, 2, 2, 1]);
  assert.ok(picked.every((concept) => !['known', 'locked'].includes(concept.id)));
  store.progress = concepts.map((concept) => ({ concept_id: concept.id, category: 5 }));
  assert.equal(pick_next_concept(store, Math.random, concepts), null);
});

test('a sole current concept alternates with available earlier review instead of repeating', () => {
  const store = create_mathematics_store();
  store.unlocked_chapter = 2;
  const concepts = [{ id: 'old', chapter: 1 }, { id: 'new', chapter: 2 }];
  const picked = Array.from({ length: 10 }, () => pick_next_concept(store, () => 0, concepts).id);
  assert.ok(picked.every((id, index) => index === 0 || id !== picked[index - 1]));
});

test('network retries preserve the exact attempt and answer even if local input is changed', async () => {
  const store = practice_store();
  const calls = [];
  const api = { result: async (payload) => {
    calls.push(structuredClone(payload));
    if (calls.length === 1) throw new Error('Offline');
    return result_data(store);
  } };
  await submit_mathematics_attempt(store, 'answer', api);
  assert.match(store.current.error, /Retry/);
  assert.equal(store.current.result, null);
  assert.equal(next_mathematics_problem(store), false);
  store.current.answers.answer = '100';
  await submit_mathematics_attempt(store, 'solution', api);
  assert.deepEqual(calls[1], calls[0]);
  assert.equal(calls[1].answers.answer, '2');
  assert.equal(store.current.result, 'correct');
  assert.equal(store.current.show_solution, false);
  assert.equal(store.progress[0].correct_streak, 1);
});

test('How to solve waits for the saved incorrect result and does not count subsequent reveals', async () => {
  const store = practice_store();
  let resolve_result;
  let calls = 0;
  const api = { result: async (payload) => {
    calls += 1;
    assert.equal(payload.action, 'solution');
    return new Promise((resolve) => { resolve_result = resolve; });
  } };
  const request = submit_mathematics_attempt(store, 'solution', api);
  assert.equal(store.current.submitting, true);
  assert.equal(store.current.show_solution, false);
  assert.doesNotMatch(render_mathematics_practice(store), /Secret worked explanation/);
  await submit_mathematics_attempt(store, 'solution', api);
  assert.equal(calls, 1);
  resolve_result(result_data(store, 'incorrect'));
  await request;
  assert.equal(store.current.show_solution, true);
  assert.equal(store.progress[0].incorrect_streak, 1);
  assert.match(render_mathematics_practice(store), /Secret worked explanation/);
  await submit_mathematics_attempt(store, 'solution', api);
  await submit_mathematics_attempt(store, 'answer', api);
  assert.equal(calls, 1);
});

test('showing a solution after an already graded answer leaves that result unchanged', async () => {
  const store = practice_store();
  let calls = 0;
  const api = { result: async () => { calls += 1; return result_data(store); } };
  await submit_mathematics_attempt(store, 'answer', api);
  await submit_mathematics_attempt(store, 'solution', api);
  assert.equal(calls, 1);
  assert.equal(store.current.result, 'correct');
  assert.equal(store.current.show_solution, true);
});

test('empty, invalid, and unavailable-editor answers leave progress unchanged', async () => {
  const store = practice_store();
  let calls = 0;
  const api = { result: async () => { calls += 1; return { status: 'invalid', message: 'Close your parenthesis.' }; } };
  store.current.answers.answer = '';
  await submit_mathematics_attempt(store, 'answer', api);
  assert.equal(calls, 0);
  store.current.answers.answer = '(';
  await submit_mathematics_attempt(store, 'answer', api);
  assert.equal(calls, 1);
  assert.equal(store.current.pending_payload, null);
  assert.equal(store.current.result, null);
  assert.deepEqual(store.progress, []);
  store.renderer_ready = false;
  await submit_mathematics_attempt(store, 'solution', api);
  assert.equal(calls, 1);
});

test('book links open chapter PDFs without grading controls and solutions stay out of ungraded markup', () => {
  const store = practice_store();
  const html = render_mathematics_practice(store);
  assert.match(html, /href="\/resources\/mathematics\/algebra\/01_prerequisites\.pdf" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /How to solve · counts as incorrect/);
  assert.doesNotMatch(html, /Secret worked explanation|999123/);
  assert.doesNotMatch(html.match(/<a class="math-book-link"[\s\S]*?<\/a>/)[0], /data-math-action/);
});

test('renderer failure can retry its pinned script and only becomes usable after registration', async () => {
  const original_document = globalThis.document;
  const original_registry = globalThis.customElements;
  const original_element = globalThis.MathfieldElement;
  const scripts = [];
  let registered = false;
  globalThis.customElements = { get: () => registered };
  globalThis.MathfieldElement = {};
  globalThis.document = {
    createElement: () => ({ remove() { this.removed = true; } }),
    head: { appendChild: (script) => { scripts.push(script); } },
  };
  try {
    const first = load_mathlive();
    assert.match(scripts[0].src, /mathlive@0\.110\.0\/mathlive\.min\.js$/);
    scripts[0].onerror();
    await assert.rejects(first, /Unable to load/);
    assert.equal(scripts[0].removed, true);
    const second = load_mathlive();
    assert.equal(scripts.length, 2);
    registered = true;
    scripts[1].onload();
    await second;
    assert.match(globalThis.MathfieldElement.fontsDirectory, /mathlive@0\.110\.0\/fonts$/);
    assert.equal(globalThis.MathfieldElement.soundsDirectory, null);
  } finally {
    globalThis.document = original_document;
    globalThis.customElements = original_registry;
    globalThis.MathfieldElement = original_element;
  }
});

test('Back navigation during a pending answer preserves the result and reopening does not grade again', async () => {
  const original_document = globalThis.document;
  const original_window = globalThis.window;
  const original_fetch = globalThis.fetch;
  const listeners = {};
  const content = {
    innerHTML: '', querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (name, callback) => { (listeners[name] ||= []).push(callback); },
  };
  const status = { textContent: '', classList: { toggle() {} } };
  globalThis.document = {
    getElementById: (id) => id === 'knowledge-content' ? content : status,
    querySelector: () => null, addEventListener() {},
  };
  globalThis.window = { requestAnimationFrame: (callback) => callback() };
  const store = create_knowledge_store();
  store.screen = 'algebra';
  store.mathematics = practice_store();
  let calls = 0;
  let resolve_fetch;
  globalThis.fetch = async () => {
    calls += 1;
    return new Promise((resolve) => { resolve_fetch = resolve; });
  };
  try {
    wire_knowledge_controls(store);
    const submit = listeners.submit[0]({ target: { matches: () => true }, preventDefault() {} });
    const pending_id = store.mathematics.current.attempt_id;
    for (const listener of listeners.click) await listener({ target: { closest: (selector) =>
      selector === '[data-knowledge-action]' ? { dataset: { knowledgeAction: 'back' } } : null,
    } });
    assert.equal(store.screen, 'mathematics');
    assert.equal(store.mathematics.current.attempt_id, pending_id);
    resolve_fetch({ ok: true, json: async () => ({ success: true, data: result_data(store.mathematics) }) });
    await submit;
    assert.equal(store.screen, 'mathematics');
    for (const listener of listeners.click) await listener({ target: { closest: (selector) =>
      selector === '[data-math-action]' ? { dataset: { mathAction: 'open-algebra' } } : null,
    } });
    assert.equal(store.screen, 'algebra');
    assert.equal(store.mathematics.current.result, 'correct');
    assert.equal(store.mathematics.current.attempt_id, pending_id);
    assert.equal(calls, 1);
  } finally {
    globalThis.document = original_document;
    globalThis.window = original_window;
    globalThis.fetch = original_fetch;
  }
});

test('graph coordinates accept typed fractions and hide unfinished entries rather than drawing a false value', async () => {
  const { sync_mathematics_graph } = await import('../public/js/mathematics.js');
  const store = practice_store();
  store.current.problem.graph = {
    kind: 'point', points: [{ x_field: 'x', y_field: 'y', label: 'A' }], min: -10, max: 10, step: 1,
  };
  store.current.answers = { x: '\\frac{1}{2}', y: '-\\frac{3}{2}' };
  const attributes = new Map();
  const point = { setAttribute: (name, value) => attributes.set(name, value) };
  const curve = { setAttribute() {} };
  const coordinates = {};
  const svg = { querySelectorAll: () => [point], querySelector: () => curve };
  const root = { querySelector: (selector) => selector === '[data-math-graph]' ? svg : coordinates };
  sync_mathematics_graph(root, store.current);
  assert.equal(attributes.get('cx'), 209);
  assert.equal(attributes.get('cy'), 227);
  assert.equal(attributes.get('visibility'), 'visible');
  assert.equal(coordinates.textContent, 'A: (0.5, -1.5)');
  store.current.answers.x = '\\frac{1}{';
  sync_mathematics_graph(root, store.current);
  assert.equal(attributes.get('visibility'), 'hidden');
  assert.equal(coordinates.textContent, 'A: (…, -1.5)');
});

test('new graph problems start with synchronized neutral coordinates, not expected answers', () => {
  const store = create_mathematics_store();
  const graph_concept = algebra_concepts.find((concept) => concept.generate(() => 0.5).graph);
  assert.ok(graph_concept);
  store.unlocked_chapter = graph_concept.chapter;
  store.current_bag = [graph_concept.id];
  next_mathematics_problem(store);
  assert.equal(store.current.concept.id, graph_concept.id);
  for (const [index, point] of store.current.problem.graph.points.entries()) {
    assert.equal(store.current.answers[point.x_field], String(index * 2));
    assert.equal(store.current.answers[point.y_field], '0');
  }
});

test('MathLive Enter submits once while blur and LaTeX command completion do not grade', async () => {
  const { wire_mathematics_controls } = await import('../public/js/mathematics.js');
  const original_fetch = globalThis.fetch;
  const store = create_knowledge_store();
  store.screen = 'algebra';
  store.mathematics = practice_store();
  const listeners = {};
  const root = { addEventListener: (name, handler) => { listeners[name] = handler; }, querySelector: () => null };
  let calls = 0;
  let prevented = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: true, json: async () => ({ success: true, data: result_data(store.mathematics) }) };
  };
  try {
    wire_mathematics_controls(store, root, () => {});
    const target = { dataset: { mathAnswer: 'answer' }, mode: 'math', value: '2' };
    listeners.change({ target });
    assert.equal(calls, 0);
    await listeners.beforeinput({ target: { ...target, mode: 'latex' }, inputType: 'insertLineBreak', preventDefault() { prevented += 1; } });
    assert.equal(calls, 0);
    await listeners.beforeinput({ target, data: 'insertLineBreak', preventDefault() { prevented += 1; } });
    assert.equal(calls, 1);
    assert.equal(prevented, 1);
    assert.equal(store.mathematics.current.result, 'correct');
  } finally { globalThis.fetch = original_fetch; }
});
