import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { generate_spanish_conjugations } from '../functions/_lib/spanish_conjugations.mjs';

import {
  apply_flash_card_flip_state,
  create_knowledge_store,
  KNOWLEDGE_LANGUAGES,
  KNOWLEDGE_TOPICS,
  render_knowledge_screen,
  wire_knowledge_controls,
} from '../public/js/knowledge.js';
import {
  advance_language_flash_card,
  FLASH_CARD_SNOOZE_CHOICES,
  load_language_flash_cards,
  randomize_language_flash_cards,
  render_language_flash_card_deck,
  set_language_flash_card_randomization,
  snooze_current_language_flash_card,
} from '../public/js/language_flash_cards.js';

function deck_store(overrides = {}) {
  return {
    ...create_knowledge_store(),
    initialized: true,
    screen: 'deck',
    language_id: 'spanish',
    category_counts: {
      learning: 1,
      familiar: 0,
      learned: 0,
      memorized: 0,
      review: 0,
      known: 0,
    },
    cards: [{
      id: 1,
      subject: 'spanish',
      front: '¿Dónde está <script>alert(1)</script>?',
      back: 'Where is it? <img src=x onerror=alert(1)>',
      next_snooze_label: '1 day',
    }],
    ...overrides,
  };
}

test('Knowledge navigation sits directly above Health with its own app view', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const knowledge_nav = html.indexOf('data-view-target="knowledge-view"');
  const health_nav = html.indexOf('data-view-target="health-view"');

  assert.ok(knowledge_nav > 0);
  assert.ok(health_nav > knowledge_nav);
  assert.match(html, /id="knowledge-view"[^>]*class="[^"]*app-view|class="[^"]*app-view[^"]*"[^>]*id="knowledge-view"/);
  assert.match(html, /id="knowledge-view"[^>]*[\s\S]*?id="knowledge-content"/);
});

test('topic and language button pages are configuration driven', () => {
  assert.deepEqual(KNOWLEDGE_TOPICS.map((topic) => topic.label), [
    'Languages',
    'Mathematics',
    'Physics',
    'Chemistry',
  ]);
  assert.deepEqual(KNOWLEDGE_LANGUAGES.map((language) => language.label), [
    'Spanish',
    'Japanese',
    'Thai',
  ]);

  const topics = render_knowledge_screen(create_knowledge_store());
  assert.equal((topics.match(/data-knowledge-action="select-topic"/g) || []).length, 4);
  for (const topic of KNOWLEDGE_TOPICS) {
    assert.match(topics, new RegExp(`data-topic-id="${topic.id}"`));
  }

  const store = create_knowledge_store();
  store.screen = 'languages';
  const languages = render_knowledge_screen(store);
  assert.equal((languages.match(/data-knowledge-action="select-language"/g) || []).length, 3);
});

test('placeholder topics are destinations rather than disabled controls', () => {
  const store = create_knowledge_store();
  store.screen = 'placeholder';
  store.topic_id = 'physics';
  const html = render_knowledge_screen(store);

  assert.match(html, /Physics is coming soon/);
  assert.match(html, /data-knowledge-action="back"/);
  assert.doesNotMatch(html, /disabled/);
});

test('flash-card rendering escapes database content and synchronizes flipped accessibility', () => {
  const front_html = render_language_flash_card_deck(deck_store(), KNOWLEDGE_LANGUAGES[0]);
  assert.match(front_html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(front_html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(front_html, /<script>|<img src=x/);
  assert.match(front_html, /aria-hidden="false"/);
  assert.match(front_html, /aria-hidden="true"\s+inert/);

  const back_html = render_language_flash_card_deck(
    deck_store({ is_flipped: true }),
    KNOWLEDGE_LANGUAGES[0],
  );
  assert.match(back_html, /knowledge-flash-card is-flipped/);
  assert.match(back_html, /aria-hidden="true"\s+inert/);
  assert.match(back_html, /aria-hidden="false"/);
});

test('flipping updates the mounted card instead of replacing it', () => {
  function element() {
    const attributes = new Map();
    const classes = new Set();
    return {
      attributes,
      classes,
      classList: {
        toggle(name, enabled) {
          if (enabled) classes.add(name);
          else classes.delete(name);
        },
      },
      setAttribute(name, value) { attributes.set(name, value); },
      removeAttribute(name) { attributes.delete(name); },
    };
  }

  const front = element();
  const back = element();
  const card = {
    ...element(),
    querySelector(selector) {
      if (selector === '.knowledge-flash-card__front') return front;
      if (selector === '.knowledge-flash-card__back') return back;
      return null;
    },
  };
  const root = { querySelector: (selector) => selector === '.knowledge-flash-card' ? card : null };
  const store = deck_store();

  store.is_flipped = true;
  assert.equal(apply_flash_card_flip_state(store, root), true);
  assert.equal(card.classes.has('is-flipped'), true);
  assert.equal(front.attributes.get('aria-hidden'), 'true');
  assert.equal(front.attributes.has('inert'), true);
  assert.equal(back.attributes.get('aria-hidden'), 'false');
  assert.equal(back.attributes.has('inert'), false);

  store.is_flipped = false;
  apply_flash_card_flip_state(store, root);
  assert.equal(card.classes.has('is-flipped'), false);
  assert.equal(front.attributes.has('inert'), false);
  assert.equal(back.attributes.has('inert'), true);
});

test('flash cards default to randomized order and render the checked deck control', () => {
  const store = deck_store();
  const html = render_language_flash_card_deck(store, KNOWLEDGE_LANGUAGES[0]);

  assert.equal(store.randomize_cards, true);
  assert.match(html, /data-knowledge-action="toggle-randomize-cards"/);
  assert.match(html, /data-knowledge-action="toggle-randomize-cards"[\s\S]*?checked/);
  assert.match(html, /Randomize cards/);
});

test('randomizing returns a shuffled copy and disabling it restores canonical order', () => {
  const cards = [
    { id: 1, front: 'one', back: 'uno' },
    { id: 2, front: 'two', back: 'dos' },
    { id: 3, front: 'three', back: 'tres' },
    { id: 4, front: 'four', back: 'cuatro' },
  ];
  const randomized_cards = randomize_language_flash_cards(cards, () => 0);

  assert.deepEqual(randomized_cards.map((card) => card.id), [2, 3, 4, 1]);
  assert.deepEqual(cards.map((card) => card.id), [1, 2, 3, 4]);

  const store = deck_store({
    cards: randomized_cards,
    card_index: 1,
    is_flipped: true,
    snooze_menu_open: true,
  });
  const visible_card_id = store.cards[store.card_index].id;
  set_language_flash_card_randomization(store, false);

  assert.deepEqual(store.cards.map((card) => card.id), [1, 2, 3, 4]);
  assert.equal(store.cards[store.card_index].id, visible_card_id);
  assert.equal(store.is_flipped, true);
  assert.equal(store.snooze_menu_open, false);
});

test('the flash-card progress bar renders each renamed category and its count', () => {
  const html = render_language_flash_card_deck(deck_store({
    category_counts: {
      learning: 6,
      familiar: 5,
      learned: 4,
      memorized: 3,
      review: 2,
      known: 1,
    },
  }), KNOWLEDGE_LANGUAGES[0]);

  assert.ok(html.indexOf('knowledge-card-progress') < html.indexOf('knowledge-deck__controls'));
  assert.equal((html.match(/data-knowledge-action="filter-cards-by-category"/g) || []).length, 6);
  for (const [label, count] of [
    ['Learning', 6],
    ['Familiar', 5],
    ['Learned', 4],
    ['Memorized', 3],
    ['Review', 2],
    ['Known', 1],
  ]) {
    assert.match(html, new RegExp(`<span>${label}</span>\\s*<strong>${count}</strong>`));
  }
  assert.doesNotMatch(html, /To Learn|To Review|unsnoozed|snoozed for/);
});

test('category review marks the selected category and removes snooze controls', () => {
  const html = render_language_flash_card_deck(deck_store({
    category_filter: 'familiar',
    category_counts: {
      learning: 6,
      familiar: 5,
      learned: 4,
      memorized: 3,
      review: 2,
      known: 1,
    },
  }), KNOWLEDGE_LANGUAGES[0]);

  assert.match(html, /knowledge-card-category--familiar is-active/);
  assert.match(html, /data-category-key="familiar"[\s\S]*?aria-pressed="true"/);
  assert.match(html, /Reviewing Familiar/);
  assert.match(html, /Show ready cards/);
  assert.match(html, /data-knowledge-action="next-card"/);
  assert.doesNotMatch(html, /data-knowledge-action="snooze-card"/);
  assert.doesNotMatch(html, /data-knowledge-action="toggle-snooze-menu"/);
});

test('loading a category requests the category view and keeps all returned cards in it', async () => {
  const original_fetch = globalThis.fetch;
  let requested_path = '';
  globalThis.fetch = async (path) => {
    requested_path = path;
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: {
          subject: 'spanish',
          category: 'familiar',
          cards: [{ id: 31, front: 'hola', back: 'hello', last_snooze_option: '1_day' }],
          category_counts: { familiar: 1 },
        },
      }),
    };
  };

  try {
    const store = create_knowledge_store();
    await load_language_flash_cards(store, 'spanish', 'familiar');

    assert.equal(requested_path, '/api/knowledge/flash-cards?subject=spanish&category=familiar');
    assert.equal(store.category_filter, 'familiar');
    assert.deepEqual(store.cards.map((card) => card.id), [31]);
  } finally {
    globalThis.fetch = original_fetch;
  }
});

test('inverse controls remain available in empty, loading, and failed decks', () => {
  for (const state of [
    { cards: [] },
    { cards: [], category_filter: 'memorized' },
    { cards: [], is_loading: true },
    { cards: [], load_error: 'Temporary failure' },
  ]) {
    const html = render_language_flash_card_deck(deck_store({ ...state, inverse_mode: true }), KNOWLEDGE_LANGUAGES[0]);
    assert.match(html, /data-knowledge-action="toggle-inverse-mode"\s+checked/);
    assert.equal((html.match(/data-knowledge-action="toggle-inverse-mode"/g) || []).length, 1);
  }
});

test('toggling inverse reloads separate category counts while preserving the selected category and order preference', async () => {
  const original_fetch = globalThis.fetch;
  const original_document = globalThis.document;
  const requests = [];
  const listeners = {};
  const content = {
    innerHTML: '',
    addEventListener: (name, listener) => { listeners[name] = listener; },
  };
  const status = { textContent: '', classList: { toggle() {} } };
  globalThis.document = {
    getElementById: (id) => id === 'knowledge-content' ? content : status,
    querySelector: () => null,
    addEventListener() {},
  };
  globalThis.fetch = async (path) => {
    requests.push(path);
    const inverse_mode = new URL(path, 'https://example.test').searchParams.get('direction') === 'inverse';
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: {
          subject: 'spanish',
          cards: inverse_mode ? [] : [{ id: 1, front: 'uno', back: 'one', last_snooze_option: '1_month' }],
          category_counts: inverse_mode ? { learning: 1 } : { memorized: 1 },
        },
      }),
    };
  };

  try {
    const store = deck_store({
      subject: 'spanish',
      category_filter: 'memorized',
      category_counts: { memorized: 1 },
      randomize_cards: false,
      is_flipped: true,
      snooze_menu_open: true,
    });
    wire_knowledge_controls(store);
    const toggle = (checked) => listeners.click({
      target: { closest: () => ({ dataset: { knowledgeAction: 'toggle-inverse-mode' }, checked }) },
    });

    await toggle(true);
    assert.equal(requests[0], '/api/knowledge/flash-cards?subject=spanish&category=memorized&direction=inverse');
    assert.equal(store.inverse_mode, true);
    assert.equal(store.category_filter, 'memorized');
    assert.equal(store.randomize_cards, false);
    assert.equal(store.is_flipped, false);
    assert.equal(store.snooze_menu_open, false);
    assert.deepEqual(store.cards, []);
    assert.equal(store.category_counts.learning, 1);
    assert.equal(store.category_counts.memorized, 0);
    assert.match(content.innerHTML, /No Spanish cards are in the Memorized category/);
    assert.match(content.innerHTML, /data-knowledge-action="toggle-inverse-mode"\s+checked/);

    await toggle(false);
    assert.equal(requests[1], '/api/knowledge/flash-cards?subject=spanish&category=memorized');
    assert.equal(store.inverse_mode, false);
    assert.equal(store.category_filter, 'memorized');
    assert.equal(store.randomize_cards, false);
    assert.equal(store.category_counts.learning, 0);
    assert.equal(store.category_counts.memorized, 1);
    assert.equal(store.cards[0].last_snooze_option, '1_month');
  } finally {
    globalThis.fetch = original_fetch;
    globalThis.document = original_document;
  }
});

test('category review cannot snooze a card even if the action is called directly', async () => {
  const original_fetch = globalThis.fetch;
  let fetch_called = false;
  globalThis.fetch = async () => {
    fetch_called = true;
    throw new Error('Unexpected request');
  };

  try {
    const result = await snooze_current_language_flash_card(deck_store({
      category_filter: 'familiar',
    }), '1_week');
    assert.equal(result, null);
    assert.equal(fetch_called, false);
  } finally {
    globalThis.fetch = original_fetch;
  }
});

test('the split snooze control exposes every direct duration and the progressive default', () => {
  const html = render_language_flash_card_deck(deck_store(), KNOWLEDGE_LANGUAGES[0]);
  assert.match(html, /Snooze 1 day/);
  assert.match(html, /aria-haspopup="menu"/);
  assert.match(html, /aria-expanded="false"/);
  assert.deepEqual(FLASH_CARD_SNOOZE_CHOICES.map((option) => option.label), [
    '1 day',
    '1 week',
    '1 month',
    '90 days',
    'Forever',
  ]);
  for (const option of FLASH_CARD_SNOOZE_CHOICES) {
    assert.match(html, new RegExp(`data-snooze-option="${option.value}"`));
  }
});

test('advancing cycles deterministically and resets card interaction state', () => {
  const store = deck_store({
    cards: [
      { id: 1, front: 'one', back: 'uno' },
      { id: 2, front: 'two', back: 'dos' },
    ],
    is_flipped: true,
    snooze_menu_open: true,
  });

  assert.equal(advance_language_flash_card(store).id, 2);
  assert.equal(store.is_flipped, false);
  assert.equal(store.snooze_menu_open, false);
  assert.equal(advance_language_flash_card(store).id, 1);
});

test('a stale language response cannot replace the newest deck', async () => {
  const original_fetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = (path) => new Promise((resolve) => requests.push({ path, resolve }));

  try {
    const store = create_knowledge_store();
    const spanish_request = load_language_flash_cards(store, 'spanish');
    const japanese_request = load_language_flash_cards(store, 'japanese');
    assert.equal(requests.length, 2);

    requests[1].resolve({
      ok: true,
      json: async () => ({
        success: true,
        data: { subject: 'japanese', cards: [{ id: 2, front: '二', back: 'two' }] },
      }),
    });
    await japanese_request;

    requests[0].resolve({
      ok: true,
      json: async () => ({
        success: true,
        data: { subject: 'spanish', cards: [{ id: 1, front: 'dos', back: 'two' }] },
      }),
    });
    await spanish_request;

    assert.equal(store.subject, 'japanese');
    assert.deepEqual(store.cards.map((card) => card.id), [2]);
    assert.equal(store.is_loading, false);
  } finally {
    globalThis.fetch = original_fetch;
  }
});

test('a stale normal response cannot replace the inverse ready deck or its counts', async () => {
  const original_fetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = (path) => new Promise((resolve) => requests.push({ path, resolve }));

  try {
    const store = create_knowledge_store();
    const normal_request = load_language_flash_cards(store, 'spanish');
    store.inverse_mode = true;
    const inverse_request = load_language_flash_cards(store, 'spanish');
    assert.equal(requests[0].path, '/api/knowledge/flash-cards?subject=spanish');
    assert.equal(requests[1].path, '/api/knowledge/flash-cards?subject=spanish&direction=inverse');
    requests[1].resolve({
      ok: true,
      json: async () => ({ success: true, data: {
        cards: [{ id: 1, front: 'uno', back: 'one', next_snooze_label: '1 day' }],
        category_counts: { learning: 1 },
      } }),
    });
    await inverse_request;
    requests[0].resolve({
      ok: true,
      json: async () => ({ success: true, data: { cards: [], category_counts: { memorized: 1 } } }),
    });
    await normal_request;

    assert.equal(store.inverse_mode, true);
    assert.deepEqual(store.cards.map((card) => card.id), [1]);
    assert.equal(store.cards[0].next_snooze_label, '1 day');
    assert.equal(store.category_counts.learning, 1);
    assert.equal(store.category_counts.memorized, 0);
    assert.equal(store.is_loading, false);
  } finally {
    globalThis.fetch = original_fetch;
  }
});

test('a pending normal snooze cannot change inverse progress or finish a newer inverse snooze', async () => {
  const original_fetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = (path, options) => new Promise((resolve) => requests.push({ path, options, resolve }));

  try {
    const store = deck_store({ subject: 'spanish', category_counts: { memorized: 1 } });
    const normal_snooze = snooze_current_language_flash_card(store, '90_days');
    store.inverse_mode = true;
    const inverse_load = load_language_flash_cards(store, 'spanish');
    requests[1].resolve({
      ok: true,
      json: async () => ({ success: true, data: {
        cards: [{ id: 1, front: 'uno', back: 'one', last_snooze_option: null }],
        category_counts: { learning: 1 },
      } }),
    });
    await inverse_load;
    assert.equal(store.is_snoozing, false);

    const inverse_snooze = snooze_current_language_flash_card(store);
    assert.deepEqual(JSON.parse(requests[0].options.body), { option: '90_days' });
    assert.deepEqual(JSON.parse(requests[2].options.body), { option: 'next', direction: 'inverse' });
    assert.equal(store.is_snoozing, true);

    requests[0].resolve({
      ok: true,
      json: async () => ({ success: true, data: { applied_snooze: { option: '90_days', label: '90 days' } } }),
    });
    await normal_snooze;
    assert.equal(store.is_snoozing, true);
    assert.deepEqual(store.cards.map((card) => card.id), [1]);
    assert.equal(store.category_counts.learning, 1);
    assert.equal(store.category_counts.review, 0);
    assert.equal(store.notice, '');

    requests[2].resolve({
      ok: true,
      json: async () => ({ success: true, data: { applied_snooze: { option: '1_day', label: '1 day' } } }),
    });
    await inverse_snooze;
    assert.equal(store.is_snoozing, false);
    assert.deepEqual(store.cards, []);
    assert.equal(store.category_counts.learning, 0);
    assert.equal(store.category_counts.familiar, 1);
    assert.equal(store.category_counts.review, 0);
    assert.equal(store.notice, 'Card snoozed for 1 day.');
  } finally {
    globalThis.fetch = original_fetch;
  }
});

test('snoozing removes the current card and uses the selected API option', async () => {
  const original_fetch = globalThis.fetch;
  let request = null;
  globalThis.fetch = async (path, options) => {
    request = { path, options };
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: {
          card: { id: 1 },
          applied_snooze: { option: '1_week', label: '1 week' },
        },
      }),
    };
  };

  try {
    const store = deck_store({
      subject: 'spanish',
      cards: [
        { id: 1, front: 'uno', back: 'one', last_snooze_option: '1_day' },
        { id: 2, front: 'dos', back: 'two' },
      ],
      category_counts: {
        learning: 1,
        familiar: 1,
        learned: 0,
        memorized: 0,
        review: 0,
        known: 0,
      },
      is_flipped: true,
    });
    await snooze_current_language_flash_card(store, '1_week');

    assert.equal(request.path, '/api/knowledge/flash-cards/1/snooze');
    assert.deepEqual(JSON.parse(request.options.body), { option: '1_week' });
    assert.deepEqual(store.cards.map((card) => card.id), [2]);
    assert.equal(store.notice, 'Card snoozed for 1 week.');
    assert.deepEqual(store.category_counts, {
      learning: 1,
      familiar: 0,
      learned: 1,
      memorized: 0,
      review: 0,
      known: 0,
    });
    assert.equal(store.is_flipped, false);
  } finally {
    globalThis.fetch = original_fetch;
  }
});

test('Knowledge CSS provides responsive grids, a physical flip, polish, and reduced motion', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');

  assert.match(css, /\.knowledge-choice-grid\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(/s);
  assert.match(css, /\.knowledge-flash-card\s*\{[^}]*perspective:/s);
  assert.match(css, /transform-style:\s*preserve-3d/);
  assert.match(css, /\.knowledge-flash-card\.is-flipped \.knowledge-flash-card__inner\s*\{\s*transform:\s*rotateY\(180deg\)/);
  assert.match(css, /backface-visibility:\s*hidden/);
  assert.match(css, /\.knowledge-choice:active\s*\{[^}]*scale\(/s);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.knowledge-flash-card__inner/);
});

test('canonical ordering groups generated cards with their infinitive and preserves the selected generated card', () => {
  const cards = [
    { id: 'conjugation:10:present:yo', kind: 'conjugation', parent_card_id: 10 },
    { id: 10 },
    { id: 'conjugation:2:present:yo', kind: 'conjugation', parent_card_id: 2 },
    { id: 2 },
    { id: 'conjugation:2:future:yo', kind: 'conjugation', parent_card_id: 2 },
    { id: 1 },
  ];
  const expected_ids = [
    1, 2, 'conjugation:2:future:yo', 'conjugation:2:present:yo',
    10, 'conjugation:10:present:yo',
  ];
  const store = deck_store({ cards: [...cards], card_index: 2 });
  set_language_flash_card_randomization(store, false);
  assert.deepEqual(store.cards.map((card) => card.id), expected_ids);
  assert.equal(store.cards[store.card_index].id, 'conjugation:2:present:yo');

  store.cards = [...cards].reverse();
  set_language_flash_card_randomization(store, false);
  assert.deepEqual(store.cards.map((card) => card.id), expected_ids);
});

test('generated cards swap question and answer in inverse mode and snooze their unchanged compound ID', async () => {
  const original_fetch = globalThis.fetch;
  const requests = [];
  const card = {
    ...generate_spanish_conjugations('tener', { present: { yo: 'tengo' } })
      .find(({ tense, person }) => tense === 'present' && person === 'yo'),
    id: 'conjugation:12:present:yo', kind: 'conjugation', parent_card_id: 12,
    last_snooze_option: null,
  };
  globalThis.fetch = async (path, options) => {
    requests.push({ path, options });
    return {
      ok: true,
      json: async () => ({ success: true, data: {
        card: { ...card, conjugations_unlocked: true },
        applied_snooze: { option: '1_day', label: '1 day' },
      } }),
    };
  };

  try {
    for (const inverse_mode of [false, true]) {
      const store = deck_store({ subject: 'spanish', cards: [card], inverse_mode });
      const html = render_language_flash_card_deck(store, KNOWLEDGE_LANGUAGES[0]);
      const question_html = html.split('aria-label="Flash card answer"')[0];
      const answer_html = html.split('aria-label="Flash card answer"')[1];
      const spanish_html = inverse_mode ? answer_html : question_html;
      const english_html = inverse_mode ? question_html : answer_html;
      assert.match(spanish_html, />tengo</);
      assert.doesNotMatch(spanish_html, /yo tengo|Present|Infinitiv[eo]|tener/);
      assert.match(english_html, /I have<br>Present/);
      assert.doesNotMatch(english_html, /Infinitiv[eo]|tener/);
      assert.equal(store.cards[0].id, card.id);

      await snooze_current_language_flash_card(store);
      const request = requests.at(-1);
      assert.equal(request.path, '/api/knowledge/flash-cards/conjugation%3A12%3Apresent%3Ayo/snooze');
      assert.deepEqual(JSON.parse(request.options.body), inverse_mode
        ? { option: 'next', direction: 'inverse' }
        : { option: 'next' });
      assert.equal(store.cards.length, 0);
      assert.equal(store.category_counts.learning, 0);
      assert.equal(store.category_counts.familiar, 1);
    }
    assert.equal(requests.length, 2);
  } finally {
    globalThis.fetch = original_fetch;
  }
});

test('memorizing an infinitive refreshes and renders newly unlocked cards and counts in the selected direction', async () => {
  const original_fetch = globalThis.fetch;
  const original_document = globalThis.document;
  const requests = [];
  const listeners = {};
  const content = {
    innerHTML: '',
    addEventListener: (name, listener) => { listeners[name] = listener; },
  };
  const status = { textContent: '', classList: { toggle() {} } };
  const children = [
    { id: 'conjugation:12:present:yo', kind: 'conjugation', parent_card_id: 12, front: 'yo tengo', back: 'I have (present)' },
    { id: 'conjugation:12:future:yo', kind: 'conjugation', parent_card_id: 12, front: 'yo tendré', back: 'I will have (future)' },
  ];
  globalThis.document = {
    getElementById: (id) => id === 'knowledge-content' ? content : status,
    querySelector: () => null,
    addEventListener() {},
  };
  globalThis.fetch = async (path, options) => {
    requests.push({ path, options });
    const data = options?.method === 'POST' ? {
      card: { id: 12, conjugations_unlocked: true },
      applied_snooze: { option: '1_month', label: '1 month' },
    } : {
      subject: 'spanish', cards: children, category_counts: { learning: 2, memorized: 1 },
    };
    return { ok: true, json: async () => ({ success: true, data }) };
  };

  try {
    for (const inverse_mode of [false, true]) {
      const store = deck_store({
        subject: 'spanish', inverse_mode, randomize_cards: false,
        category_counts: { learned: 1 },
        cards: [{ id: 12, front: 'tener', back: 'to have', last_snooze_option: '1_week', conjugations_unlocked: false }],
      });
      wire_knowledge_controls(store);
      await listeners.click({ target: { closest: () => ({
        dataset: { knowledgeAction: 'snooze-card', snoozeOption: 'next' },
      }) } });

      assert.equal(requests.at(-2).path, '/api/knowledge/flash-cards/12/snooze');
      assert.equal(requests.at(-1).path, '/api/knowledge/flash-cards?subject=spanish' + (inverse_mode ? '&direction=inverse' : ''));
      assert.deepEqual(store.cards.map((card) => card.id), [children[1].id, children[0].id]);
      assert.equal(store.category_counts.learning, 2);
      assert.equal(store.category_counts.memorized, 1);
      assert.equal(store.category_counts.learned, 0);
      assert.equal(store.is_loading, false);
      assert.equal(store.is_snoozing, false);
      assert.match(content.innerHTML, /yo tendré/);
      assert.match(content.innerHTML, /I will have \(future\)/);
      assert.match(content.innerHTML, /<span>Learning<\/span>\s*<strong>2<\/strong>/);
      assert.equal(status.textContent, 'Card snoozed for 1 month.');
    }
    assert.equal(requests.length, 4);
  } finally {
    globalThis.fetch = original_fetch;
    globalThis.document = original_document;
  }
});

test('switching direction during an unlock refresh prevents it from changing the new deck or finishing a new snooze', async () => {
  const original_fetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = (path, options) => new Promise((resolve) => requests.push({ path, options, resolve }));
  let notify_reload;
  const reload_started = new Promise((resolve) => { notify_reload = resolve; });

  try {
    const store = deck_store({
      subject: 'spanish', category_counts: { learned: 1 },
      cards: [{ id: 12, front: 'tener', back: 'to have', last_snooze_option: '1_week', conjugations_unlocked: false }],
    });
    const normal_snooze = snooze_current_language_flash_card(store, 'next', notify_reload);
    requests[0].resolve({ ok: true, json: async () => ({ success: true, data: {
      card: { id: 12, conjugations_unlocked: true },
      applied_snooze: { option: '1_month', label: '1 month' },
    } }) });
    await reload_started;
    assert.equal(requests.length, 2);

    store.inverse_mode = true;
    const inverse_load = load_language_flash_cards(store, 'spanish');
    requests[2].resolve({ ok: true, json: async () => ({ success: true, data: {
      cards: [{ id: 12, front: 'tener', back: 'to have', conjugations_unlocked: false }],
      category_counts: { learning: 1 },
    } }) });
    await inverse_load;
    const inverse_snooze = snooze_current_language_flash_card(store);
    assert.equal(store.is_snoozing, true);

    requests[1].resolve({ ok: true, json: async () => ({ success: true, data: {
      cards: [{ id: 'conjugation:12:present:yo', kind: 'conjugation', parent_card_id: 12, front: 'yo tengo', back: 'I have' }],
      category_counts: { learning: 1, memorized: 1 },
    } }) });
    await normal_snooze;
    assert.equal(store.inverse_mode, true);
    assert.equal(store.is_snoozing, true);
    assert.deepEqual(store.cards.map((card) => card.id), [12]);
    assert.equal(store.category_counts.learning, 1);
    assert.equal(store.category_counts.memorized, 0);
    assert.equal(store.notice, '');

    requests[3].resolve({ ok: true, json: async () => ({ success: true, data: {
      card: { id: 12, conjugations_unlocked: false },
      applied_snooze: { option: '1_day', label: '1 day' },
    } }) });
    await inverse_snooze;
    assert.equal(store.is_snoozing, false);
    assert.equal(store.category_counts.familiar, 1);
    assert.equal(store.notice, 'Card snoozed for 1 day.');
  } finally {
    globalThis.fetch = original_fetch;
  }
});
