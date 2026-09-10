import { knowledge_api } from './api.js';
import { algebra_chapters, algebra_concepts, generate_problem, mathematics_subjects } from './mathematics/catalog.js';
import { evaluate_numeric_answer } from './mathematics/core.js';

export const MATHEMATICS_SUBJECTS = mathematics_subjects;
export const MATH_CATEGORIES = Object.freeze(['Learning', 'Familiar', 'Learned', 'Memorized', 'Review', 'Known']);
const mathlive_base = 'https://cdn.jsdelivr.net/npm/mathlive@0.110.0';
let mathlive_request = null;

function escape_html(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
}

export function create_mathematics_store() {
  return {
    loaded: false, loading: false, load_error: '', renderer_ready: false,
    progress: [], unlocked_chapter: 1, current: null,
    current_bag: [], review_bag: [], served_count: 0, last_concept_id: null,
  };
}

// Failed script elements are removed so Retry performs a fresh request.
export function load_mathlive() {
  if (globalThis.customElements?.get('math-field') && globalThis.customElements?.get('math-div')) return Promise.resolve();
  if (mathlive_request) return mathlive_request;
  mathlive_request = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = mathlive_base + '/mathlive.min.js';
    script.async = true;
    const finish = (error) => {
      clearTimeout(timeout);
      script.onload = null;
      script.onerror = null;
      if (error) {
        script.remove();
        mathlive_request = null;
        reject(error);
      } else resolve();
    };
    const timeout = setTimeout(() => finish(new Error('The math editor took too long to load. Please try again.')), 15000);
    script.onerror = () => finish(new Error('Unable to load the math editor. Check your connection and try again.'));
    script.onload = () => {
      if (!customElements.get('math-field') || !customElements.get('math-div')) {
        finish(new Error('The math editor did not initialize. Please try again.'));
        return;
      }
      globalThis.MathfieldElement.fontsDirectory = mathlive_base + '/fonts';
      globalThis.MathfieldElement.soundsDirectory = null;
      globalThis.MathfieldElement.computeEngine = null;
      finish();
    };
    document.head.appendChild(script);
  });
  return mathlive_request;
}

export function concept_progress(store, concept_id) {
  return store.progress.find((entry) => entry.concept_id === concept_id)
    || { concept_id, category: 0, correct_streak: 0, incorrect_streak: 0 };
}

function shuffled(items, random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function pick_next_concept(store, random = Math.random, concepts = algebra_concepts) {
  const eligible = concepts.filter((concept) => concept.chapter <= store.unlocked_chapter
    && concept_progress(store, concept.id).category < 5);
  const current = eligible.filter((concept) => concept.chapter === store.unlocked_chapter);
  const review = eligible.filter((concept) => concept.chapter < store.unlocked_chapter);
  if (!eligible.length) return null;
  let pool_name = store.served_count % 4 === 3 && review.length ? 'review' : 'current';
  if (!current.length) pool_name = 'review';
  if (!review.length) pool_name = 'current';
  let pool = pool_name === 'current' ? current : review;
  if (pool.length === 1 && pool[0].id === store.last_concept_id && eligible.length > 1) {
    pool_name = pool_name === 'current' ? 'review' : 'current';
    pool = pool_name === 'current' ? current : review;
  }
  const bag_key = pool_name + '_bag';
  const allowed = new Set(pool.map((concept) => concept.id));
  store[bag_key] = store[bag_key].filter((id) => allowed.has(id));
  if (!store[bag_key].length) store[bag_key] = shuffled([...allowed], random);
  if (store[bag_key][0] === store.last_concept_id && pool.length > 1) {
    if (store[bag_key].length === 1) {
      store[bag_key] = shuffled([...allowed].filter((id) => id !== store.last_concept_id), random).concat(store.last_concept_id);
    } else {
      [store[bag_key][0], store[bag_key][1]] = [store[bag_key][1], store[bag_key][0]];
    }
  }
  const id = store[bag_key].shift();
  store.last_concept_id = id;
  store.served_count += 1;
  return concepts.find((concept) => concept.id === id);
}

export function next_mathematics_problem(store) {
  if (store.current && !store.current.result) return false;
  const concept = pick_next_concept(store);
  if (!concept) { store.current = null; return true; }
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const problem = generate_problem(concept.id, seed);
  const answers = {};
  if (problem.graph) {
    const clamp = (value) => Math.max(problem.graph.min ?? -10, Math.min(problem.graph.max ?? 10, value));
    // Neutral starting positions are shared by the plot and answer fields.
    problem.graph.points.forEach((point, index) => {
      answers[point.x_field] = String(clamp(index * 2));
      answers[point.y_field] = String(clamp(0));
    });
  }
  store.current = {
    concept, seed, attempt_id: crypto.randomUUID(), problem,
    answers, scratch: '', scratch_open: false, result: null, show_solution: false,
    submitting: false, pending_payload: null, error: '', notice: '', used_solution: false,
  };
  return true;
}

export async function load_mathematics(store, api = knowledge_api.mathematics, load_renderer = load_mathlive) {
  if (store.loading) return;
  store.loading = true;
  store.load_error = '';
  try {
    const [data] = await Promise.all([api.progress('algebra'), load_renderer()]);
    store.progress = data.progress;
    store.unlocked_chapter = data.unlocked_chapter;
    store.renderer_ready = true;
    store.loaded = true;
    if (!store.current) next_mathematics_problem(store);
  } catch (error) {
    store.load_error = error.message || 'Unable to open Algebra. Please try again.';
  } finally { store.loading = false; }
}

export async function submit_mathematics_attempt(store, action, api = knowledge_api.mathematics) {
  const current = store.current;
  if (!current || current.submitting || !store.renderer_ready) return;
  if (current.result) {
    if (action === 'solution') current.show_solution = true;
    return;
  }
  if (!current.pending_payload) {
    if (action === 'answer' && current.problem.fields.some((field) => !String(current.answers[field.id] ?? '').trim())) {
      current.error = 'Complete each answer field before checking. Your progress has not changed.';
      return;
    }
    current.pending_payload = {
      subject: 'algebra', attempt_id: current.attempt_id, concept_id: current.concept.id,
      seed: current.seed, action, answers: { ...current.answers },
    };
  }
  current.submitting = true;
  current.error = '';
  try {
    const data = await api.result(current.pending_payload);
    if (!['correct', 'incorrect', 'invalid'].includes(data.status)) throw new Error('The result could not be confirmed.');
    if (data.status === 'invalid') {
      current.error = data.message || 'Check your answer notation and try again. Your progress has not changed.';
      current.pending_payload = null;
      return;
    }
    const previous = concept_progress(store, current.concept.id).category;
    const previous_chapter = store.unlocked_chapter;
    store.progress = data.progress;
    store.unlocked_chapter = data.unlocked_chapter;
    current.result = data.status;
    current.used_solution = current.pending_payload.action === 'solution';
    current.show_solution = current.used_solution;
    current.pending_payload = null;
    const category = concept_progress(store, current.concept.id).category;
    const notices = [];
    if (category !== previous) notices.push(current.concept.title + ' moved to ' + MATH_CATEGORIES[category] + '.');
    if (store.unlocked_chapter > previous_chapter) notices.push('Chapter ' + store.unlocked_chapter + ' unlocked!');
    current.notice = notices.join(' ');
  } catch (error) {
    current.error = (error.message || 'The result could not be saved.') + ' Retry to confirm this same attempt.';
  } finally { current.submitting = false; }
}

export function render_mathematics_subjects() {
  return '<div class="knowledge-choice-grid" aria-label="Mathematics subjects">' + MATHEMATICS_SUBJECTS.map((subject) =>
    '<button class="knowledge-choice" type="button" data-math-action="open-algebra"><span class="knowledge-choice__accent" aria-hidden="true">𝑥</span>'
    + '<span class="knowledge-choice__body"><strong>' + escape_html(subject.title) + '</strong><span>' + escape_html(subject.description)
    + '</span></span><span class="knowledge-choice__arrow" aria-hidden="true">→</span></button>').join('') + '</div>';
}

function book_link(chapter, compact = false) {
  return '<a class="math-book-link" href="' + escape_html(chapter.pdf_url) + '" target="_blank" rel="noopener noreferrer" aria-label="Open chapter '
    + chapter.id + ': ' + escape_html(chapter.title) + ' textbook PDF in a new tab" title="Open chapter PDF — progress unchanged">'
    + '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 5c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Z"/><path d="M12 5v15"/></svg>'
    + (compact ? '' : '<span>Chapter book ↗</span>') + '</a>';
}

function chapter_overview(store) {
  return '<details class="math-chapters"><summary>Chapters &amp; progress <span>' + store.unlocked_chapter + ' of ' + algebra_chapters.length + ' unlocked</span></summary>'
    + '<p>Three correct answers in a row for a concept move it up one category; three incorrect move it down. Concepts are mixed between problems. Each chapter unlocks when every concept in the previous chapter reaches Memorized.</p>'
    + '<div class="math-category-key">' + MATH_CATEGORIES.map((label) => '<span class="math-category knowledge-card-category--' + label.toLowerCase() + '">' + label + '</span>').join('') + '</div><ol>'
    + algebra_chapters.map((chapter) => {
      const concepts = algebra_concepts.filter((concept) => concept.chapter === chapter.id);
      const memorized = concepts.filter((concept) => concept_progress(store, concept.id).category >= 3).length;
      const known = concepts.filter((concept) => concept_progress(store, concept.id).category === 5).length;
      const locked = chapter.id > store.unlocked_chapter;
      return '<li class="' + (locked ? 'is-locked' : '') + '"><div><strong>' + chapter.id + '. ' + escape_html(chapter.title) + '</strong><span>'
        + (locked ? 'Locked · complete chapter ' + (chapter.id - 1) + ' to Memorized' : memorized + '/' + concepts.length + ' Memorized or higher · ' + known + ' Known')
        + '</span><progress max="' + concepts.length + '" value="' + memorized + '" aria-label="Chapter ' + chapter.id + ' concepts Memorized or higher"></progress></div>' + book_link(chapter, true) + '</li>';
    }).join('') + '</ol></details>';
}

function latex_html(latex) {
  return latex ? '<math-div class="math-formula">' + escape_html(latex) + '</math-div>' : '';
}

function answer_field_html(field, current) {
  const id = 'math-answer-' + field.id;
  const value = current.answers[field.id] ?? '';
  const disabled = current.result || current.pending_payload || current.submitting;
  const helper = field.kind === 'set' ? 'Separate values with commas; order does not matter.'
    : field.kind === 'interval' ? 'Use ( ) for excluded endpoints and [ ] for included endpoints. Use ∪ between intervals.' : field.hint || '';
  let control;
  if (field.kind === 'choice') {
    control = '<select id="' + escape_html(id) + '" data-math-answer="' + escape_html(field.id) + '" ' + (disabled ? 'disabled' : '') + '><option value="">Choose an answer</option>'
      + field.choices.map((choice) => '<option value="' + escape_html(choice.value) + '" ' + (String(value) === String(choice.value) ? 'selected' : '') + '>' + escape_html(choice.label) + '</option>').join('') + '</select>';
  } else {
    control = '<math-field id="' + escape_html(id) + '" data-math-answer="' + escape_html(field.id) + '" aria-label="' + escape_html(field.label || 'Answer')
      + '" math-virtual-keyboard-policy="auto" ' + (disabled ? 'read-only' : '') + '>' + escape_html(value) + '</math-field>';
    if ((field.kind === 'interval' || field.kind === 'set') && !disabled) {
      const symbols = field.kind === 'interval'
        ? [['(', 'Open endpoint'], ['[', 'Closed endpoint'], [')', 'Close open endpoint'], [']', 'Close included endpoint'], ['\\cup', 'Union'], ['\\infty', 'Infinity'], ['\\emptyset', 'Empty set']]
        : [['\\emptyset', 'Empty set']];
      control += '<div class="math-interval-tools" aria-label="Answer symbols">' + symbols.map(([symbol, label]) =>
        '<button type="button" data-math-action="insert-symbol" data-field-id="' + escape_html(field.id) + '" data-symbol="' + escape_html(symbol) + '" aria-label="' + label + '">'
        + ({ '\\cup': '∪', '\\infty': '∞', '\\emptyset': '∅' }[symbol] || symbol) + '</button>').join('') + '</div>';
    }
  }
  return '<div class="math-answer-field"><label for="' + escape_html(id) + '">' + escape_html(field.label || 'Your answer') + '</label>' + control
    + (helper ? '<small>' + escape_html(helper) + '</small>' : '') + '</div>';
}

function graph_html(graph, current) {
  if (!graph?.points?.length) return '';
  const min = graph.min ?? -10;
  const max = graph.max ?? 10;
  const coordinate = (value) => 20 + ((value - min) / (max - min)) * 360;
  const axis = coordinate(0);
  const ticks = Array.from({ length: 11 }, (_, index) => min + (max - min) * index / 10);
  return '<div class="math-graph-workspace"><p id="math-graph-help">Drag the points, or focus a point and use arrow keys. You can also enter coordinates below.</p>'
    + '<svg class="math-graph" data-math-graph viewBox="0 0 400 400" role="group" aria-label="Interactive ' + escape_html(graph.kind) + ' graph" aria-describedby="math-graph-help">'
    + ticks.map((tick) => '<path class="math-graph__grid" d="M' + coordinate(tick) + ' 20V380 M20 ' + (400 - coordinate(tick)) + 'H380"/>').join('')
    + '<path class="math-graph__axis" d="M20 ' + (400 - axis) + 'H380 M' + axis + ' 20V380"/>'
    + ticks.filter((_, index) => index % 2 === 0).map((tick) => '<text x="' + coordinate(tick) + '" y="397" text-anchor="middle">' + Number(tick.toFixed(2)) + '</text><text x="3" y="' + (400 - coordinate(tick)) + '">' + Number(tick.toFixed(2)) + '</text>').join('')
    + '<text x="383" y="' + Math.max(15, Math.min(390, 395 - axis)) + '">x</text><text x="' + Math.max(8, Math.min(380, axis + 8)) + '" y="15">y</text><path data-math-curve class="math-graph__curve"/>'
    + graph.points.map((point, index) => '<circle class="math-graph__point" data-math-point="' + index + '" r="9" cx="' + coordinate(index * 2) + '" cy="' + (400 - coordinate(0))
      + '" tabindex="' + (current.result || current.pending_payload ? -1 : 0) + '" role="button" aria-label="' + escape_html(point.label || 'Point ' + (index + 1)) + '"/>').join('')
    + '</svg><div class="math-graph-coordinates" data-math-coordinates aria-live="polite"></div></div>';
}

export function render_mathematics_practice(store) {
  if (store.loading) return '<div class="knowledge-deck-state" role="status">Loading Algebra and math editor…</div>';
  if (store.load_error || !store.loaded || !store.renderer_ready) return '<div class="knowledge-deck-state knowledge-deck-state--error" role="alert"><strong>Algebra could not open</strong><p>'
    + escape_html(store.load_error || 'The math editor is not ready.') + '</p><button class="button button-ghost" type="button" data-math-action="retry-load">Try again</button></div>';
  const current = store.current;
  if (!current) return '<div class="math-practice">' + chapter_overview(store) + '<div class="knowledge-deck-state"><strong>All Algebra concepts are Known.</strong><p>You have completed the practice sequence. Your chapter books are available above.</p></div></div>';
  const { concept, problem } = current;
  const chapter = algebra_chapters.find((item) => item.id === concept.chapter);
  const progress = concept_progress(store, concept.id);
  const category = MATH_CATEGORIES[progress.category];
  const streak = progress.incorrect_streak ? progress.incorrect_streak + '/3 incorrect' : progress.correct_streak + '/3 correct';
  const locked = Boolean(current.result || current.pending_payload || current.submitting);
  const matrix = problem.layout === 'matrix';
  let actions = current.pending_payload && !current.submitting
    ? '<button class="button button-primary" type="button" data-math-action="retry-result">Retry saving result</button>'
    : !current.result ? '<button class="button button-primary" type="submit" ' + (locked ? 'disabled' : '') + '>' + (current.submitting ? 'Saving…' : 'Check answer') + '</button>'
      : '<button class="button button-primary" type="button" data-math-action="next">Next problem →</button>';
  if (!current.show_solution) actions += '<button class="button button-ghost" type="button" data-math-action="solution" ' + (current.pending_payload || current.submitting ? 'disabled' : '')
    + '>How to solve' + (current.result ? '' : ' · counts as incorrect') + '</button>';
  return '<div class="math-practice">' + chapter_overview(store)
    + '<article class="math-problem-card" aria-labelledby="math-problem-title"><header class="math-problem-card__head"><div><p>Chapter ' + concept.chapter + ' · ' + escape_html(chapter.title)
    + ' · ' + escape_html(concept.section) + '</p><h5 id="math-problem-title" tabindex="-1">' + escape_html(concept.title) + '</h5></div>' + book_link(chapter) + '</header>'
    + '<div class="math-progress-line"><span class="math-category knowledge-card-category--' + category.toLowerCase() + '">' + category + '</span><span>' + streak + ' <span class="math-muted">for this concept</span></span></div>'
    + '<p class="math-prompt">' + escape_html(problem.prompt) + '</p>' + latex_html(problem.latex) + graph_html(problem.graph, current)
    + '<form data-math-answer-form novalidate><div class="math-answer-fields' + (matrix ? ' math-answer-fields--matrix' : '') + '" '
    + (matrix ? 'style="--math-matrix-columns:' + Math.max(1, Math.min(6, Number(problem.matrix_columns) || 2)) + '" role="group" aria-label="Answer matrix"' : '') + '>'
    + problem.fields.map((field) => answer_field_html(field, current)).join('') + '</div>'
    + '<p class="math-input-help">Type normally: / makes a fraction, ^ adds a power, and sqrt makes a root. Use the keyboard icon for more symbols. Enter checks your answer.</p>'
    + '<details class="math-scratch" data-math-scratch-details ' + (current.scratch_open ? 'open' : '') + '><summary>Scratch work <span>optional · not graded</span></summary>'
    + '<label for="math-scratch-work" class="sr-only">Your scratch work</label><textarea id="math-scratch-work" data-math-scratch rows="4" placeholder="Work through the problem here…">' + escape_html(current.scratch) + '</textarea></details>'
    + (current.error ? '<div class="math-feedback math-feedback--error" role="alert">' + escape_html(current.error) + '</div>' : '')
    + (current.result ? '<div class="math-feedback math-feedback--' + current.result + '" role="status" tabindex="-1" data-math-feedback><strong>'
      + (current.result === 'correct' ? 'Correct!' : current.used_solution ? 'Solution shown · counted as incorrect' : 'Not quite.') + '</strong><p>'
      + escape_html(current.notice || (current.result === 'correct' ? 'Your concept streak has been updated.' : 'Your correct streak has reset. Review the solution when you’re ready.')) + '</p></div>' : '')
    + '<div class="math-problem-actions">' + actions + '</div></form>'
    + (current.show_solution ? '<section class="math-solution" aria-label="Step-by-step solution"><h6>How to solve</h6><ol>' + problem.steps.map((step) => '<li>' + escape_html(step.text) + latex_html(step.latex) + '</li>').join('') + '</ol></section>' : '')
    + '</article></div>';
}

function graph_point_values(graph, current) {
  const numeric_value = (field_id) => {
    try { return evaluate_numeric_answer(current.answers[field_id]); }
    catch { return null; }
  };
  return graph.points.map((point) => ({ x: numeric_value(point.x_field), y: numeric_value(point.y_field) }));
}

export function sync_mathematics_graph(root, current) {
  const graph = current?.problem.graph;
  const svg = root.querySelector('[data-math-graph]');
  if (!graph || !svg) return;
  const min = graph.min ?? -10;
  const max = graph.max ?? 10;
  const coordinate = (value) => 20 + ((value - min) / (max - min)) * 360;
  const points = graph_point_values(graph, current);
  svg.querySelectorAll('[data-math-point]').forEach((element, index) => {
    const point = points[index];
    const complete = point.x !== null && point.y !== null;
    element.setAttribute('visibility', complete ? 'visible' : 'hidden');
    element.setAttribute('cx', coordinate(point.x ?? 0));
    element.setAttribute('cy', 400 - coordinate(point.y ?? 0));
    element.setAttribute('aria-label', (graph.points[index].label || 'Point ' + (index + 1)) + ': (' + point.x + ', ' + point.y + '). Arrow keys move this point.');
  });
  let path = '';
  const complete = points.every((point) => point.x !== null && point.y !== null);
  if (complete && points.length > 1 && graph.kind === 'line') {
    const [first, second] = points;
    if (first.x === second.x) path = 'M' + coordinate(first.x) + ' 20V380';
    else {
      const slope = (second.y - first.y) / (second.x - first.x);
      path = 'M20 ' + (400 - coordinate(first.y + slope * (min - first.x))) + 'L380 ' + (400 - coordinate(first.y + slope * (max - first.x)));
    }
  }
  if (complete && points.length > 1 && graph.kind === 'parabola') {
    const [vertex, other] = points;
    if (vertex.x !== other.x) {
      const factor = (other.y - vertex.y) / ((other.x - vertex.x) ** 2);
      path = Array.from({ length: 101 }, (_, index) => {
        const x = min + (max - min) * index / 100;
        return (index ? 'L' : 'M') + coordinate(x) + ' ' + (400 - coordinate(factor * (x - vertex.x) ** 2 + vertex.y));
      }).join('');
    }
  }
  svg.querySelector('[data-math-curve]').setAttribute('d', path);
  root.querySelector('[data-math-coordinates]').textContent = points.map((point, index) =>
    (graph.points[index].label || 'Point ' + (index + 1)) + ': (' + (point.x ?? '…') + ', ' + (point.y ?? '…') + ')').join(' · ');
}

export function mount_mathematics(store, root) {
  if (!store.renderer_ready || !store.current) return;
  const current = store.current;
  sync_mathematics_graph(root, current);
  root.querySelector('[data-math-scratch-details]')?.addEventListener('toggle', (event) => {
    if (store.current === current) current.scratch_open = event.target.open;
  });
}

export function wire_mathematics_controls(knowledge_store, root, render) {
  const current_store = () => knowledge_store.mathematics;
  const render_if_active = () => { if (knowledge_store.screen === 'algebra') render(); };
  const send_result = async (action) => {
    const request = submit_mathematics_attempt(current_store(), action);
    render_if_active();
    await request;
    render_if_active();
    if (knowledge_store.screen === 'algebra') root.querySelector('[data-math-feedback]')?.focus();
  };
  root.addEventListener('click', async (event) => {
    const button = event.target.closest?.('[data-math-action]');
    if (!button) return;
    const action = button.dataset.mathAction;
    const store = current_store();
    if (action === 'open-algebra' || action === 'retry-load') {
      knowledge_store.screen = 'algebra';
      knowledge_store.topic_id = 'mathematics';
      const request = store.loaded && store.renderer_ready && action !== 'retry-load' ? Promise.resolve() : load_mathematics(store);
      render_if_active();
      await request;
      render_if_active();
      if (knowledge_store.screen === 'algebra') root.querySelector('#math-problem-title')?.focus();
    } else if (action === 'solution' || action === 'retry-result') {
      await send_result(action === 'solution' ? 'solution' : store.current?.pending_payload?.action || 'answer');
    } else if (action === 'next') {
      next_mathematics_problem(store);
      render_if_active();
      root.querySelector('#math-problem-title')?.focus();
    } else if (action === 'insert-symbol') {
      const field = document.getElementById('math-answer-' + button.dataset.fieldId);
      field?.insert(button.dataset.symbol);
      field?.focus();
      if (field && store.current && !store.current.result && !store.current.pending_payload) store.current.answers[button.dataset.fieldId] = field.value;
    }
  });
  root.addEventListener('submit', async (event) => {
    if (!event.target.matches?.('[data-math-answer-form]')) return;
    event.preventDefault();
    await send_result('answer');
  });
  const save_input = (event) => {
    const current = current_store().current;
    if (!current) return;
    if (event.target.matches?.('[data-math-scratch]')) { current.scratch = event.target.value; return; }
    const field_id = event.target.dataset?.mathAnswer;
    if (!field_id || current.result || current.pending_payload) return;
    current.answers[field_id] = event.target.value;
    sync_mathematics_graph(root, current);
  };
  root.addEventListener('input', save_input);
  root.addEventListener('change', save_input);
  root.addEventListener('beforeinput', async (event) => {
    if ((event.inputType || event.data) !== 'insertLineBreak' || !event.target.dataset?.mathAnswer || event.target.mode === 'latex') return;
    event.preventDefault();
    save_input(event);
    await send_result('answer');
  });

  let dragging = null;
  const move_point = (index, x, y) => {
    const current = current_store().current;
    const graph = current?.problem.graph;
    if (!graph || current.result || current.pending_payload) return;
    const min = graph.min ?? -10;
    const max = graph.max ?? 10;
    const step = graph.step ?? 1;
    const snap = (value) => Number(Math.max(min, Math.min(max, Math.round(value / step) * step)).toFixed(6));
    const point = graph.points[index];
    current.answers[point.x_field] = String(snap(x));
    current.answers[point.y_field] = String(snap(y));
    for (const field_id of [point.x_field, point.y_field]) {
      const element = document.getElementById('math-answer-' + field_id);
      if (element) element.value = current.answers[field_id];
    }
    sync_mathematics_graph(root, current);
  };
  const move_pointer = (event) => {
    if (!dragging) return;
    const current = current_store().current;
    if (current?.attempt_id !== dragging.attempt_id) { dragging = null; return; }
    const transform = dragging.svg.getScreenCTM();
    if (!transform) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    const graph = current.problem.graph;
    const min = graph.min ?? -10;
    const range = (graph.max ?? 10) - min;
    move_point(dragging.index, min + (point.x - 20) / 360 * range, min + (380 - point.y) / 360 * range);
  };
  root.addEventListener('pointerdown', (event) => {
    const target = event.target.closest?.('[data-math-point]');
    const current = current_store().current;
    if (!target || !current || current.result || current.pending_payload) return;
    event.preventDefault();
    target.focus();
    target.setPointerCapture(event.pointerId);
    dragging = { index: Number(target.dataset.mathPoint), svg: target.ownerSVGElement, attempt_id: current.attempt_id };
    move_pointer(event);
  });
  root.addEventListener('pointermove', move_pointer);
  root.addEventListener('pointerup', () => { dragging = null; });
  root.addEventListener('pointercancel', () => { dragging = null; });
  root.addEventListener('keydown', (event) => {
    const target = event.target.closest?.('[data-math-point]');
    if (!target || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const current = current_store().current;
    const graph = current?.problem.graph;
    if (!graph || current.result || current.pending_payload) return;
    event.preventDefault();
    const index = Number(target.dataset.mathPoint);
    const point = graph_point_values(graph, current)[index];
    const step = graph.step ?? 1;
    move_point(index, (point.x ?? 0) + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
      (point.y ?? 0) + (event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0));
  });
}
