import {
  advance_language_flash_card,
  empty_language_flash_card_category_counts,
  load_language_flash_cards,
  render_language_flash_card_deck,
  render_language_selector,
  set_language_flash_card_randomization,
  snooze_current_language_flash_card,
} from './language_flash_cards.js';
import {
  create_mathematics_store,
  mount_mathematics,
  render_mathematics_practice,
  render_mathematics_subjects,
  wire_mathematics_controls,
} from './mathematics.js';

export const KNOWLEDGE_TOPICS = Object.freeze([
  Object.freeze({
    id: 'languages',
    label: 'Languages',
    marker: '文',
    description: 'Build vocabulary one card at a time.',
    available: true,
  }),
  Object.freeze({
    id: 'mathematics',
    label: 'Mathematics',
    marker: '∑',
    description: 'Numbers, patterns, and problem solving.',
    available: true,
  }),
  Object.freeze({
    id: 'physics',
    label: 'Physics',
    marker: 'Φ',
    description: 'Motion, matter, energy, and the universe.',
    available: false,
  }),
  Object.freeze({
    id: 'chemistry',
    label: 'Chemistry',
    marker: '⚗',
    description: 'Elements, reactions, and molecular structure.',
    available: false,
  }),
]);

export const KNOWLEDGE_LANGUAGES = Object.freeze([
  Object.freeze({ id: 'spanish', label: 'Spanish', marker: 'ES', description: 'Spanish flash cards' }),
  Object.freeze({ id: 'japanese', label: 'Japanese', marker: '日', description: 'Japanese flash cards' }),
  Object.freeze({ id: 'thai', label: 'Thai', marker: 'ไทย', description: 'Thai flash cards' }),
]);

function escape_html(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function create_knowledge_store() {
  return {
    initialized: false,
    screen: 'topics',
    topic_id: null,
    language_id: null,
    subject: null,
    cards: [],
    category_counts: empty_language_flash_card_category_counts(),
    category_filter: null,
    card_index: 0,
    randomize_cards: true,
    inverse_mode: false,
    is_flipped: false,
    snooze_menu_open: false,
    load_request_id: 0,
    is_loading: false,
    is_snoozing: false,
    load_error: '',
    notice: '',
    mathematics: create_mathematics_store(),
  };
}

export function knowledge_topic(topic_id) {
  return KNOWLEDGE_TOPICS.find((topic) => topic.id === topic_id) || null;
}

export function knowledge_language(language_id) {
  return KNOWLEDGE_LANGUAGES.find((language) => language.id === language_id) || null;
}

function topic_grid_html() {
  return `
    <div class="knowledge-choice-grid" aria-label="Knowledge topics">
      ${KNOWLEDGE_TOPICS.map((topic) => `
        <button
          class="knowledge-choice"
          type="button"
          data-knowledge-action="select-topic"
          data-topic-id="${topic.id}"
        >
          <span class="knowledge-choice__accent" aria-hidden="true">${escape_html(topic.marker)}</span>
          <span class="knowledge-choice__body">
            <strong>${escape_html(topic.label)}</strong>
            <span>${escape_html(topic.description)}</span>
          </span>
          <span class="knowledge-choice__arrow" aria-hidden="true">→</span>
        </button>
      `).join('')}
    </div>
  `;
}

function screen_heading_html(store, title, subtitle) {
  const show_back = store.screen !== 'topics';
  return `
    <div class="knowledge-screen__head">
      ${show_back ? `
        <button class="knowledge-back-button" type="button" data-knowledge-action="back">
          <span aria-hidden="true">←</span>
          Back
        </button>
      ` : ''}
      <div>
        <h4 data-knowledge-heading tabindex="-1">${escape_html(title)}</h4>
        <p>${escape_html(subtitle)}</p>
      </div>
    </div>
  `;
}

export function render_knowledge_screen(store) {
  if (store.screen === 'mathematics') {
    return screen_heading_html(store, 'Mathematics', 'Choose a subject to practice one problem at a time.')
      + render_mathematics_subjects();
  }

  if (store.screen === 'algebra') {
    return screen_heading_html(store, 'Algebra', 'Mixed concepts, fresh problems, and progress at your pace.')
      + render_mathematics_practice(store.mathematics);
  }

  if (store.screen === 'languages') {
    return `
      ${screen_heading_html(store, 'Languages', 'Choose a language to open its flash-card deck.')}
      ${render_language_selector(KNOWLEDGE_LANGUAGES)}
    `;
  }

  if (store.screen === 'deck') {
    const language = knowledge_language(store.language_id) || KNOWLEDGE_LANGUAGES[0];
    return `
      ${screen_heading_html(store, `${language.label} flash cards`, 'Reveal the answer, move on, or snooze the card for later.')}
      ${render_language_flash_card_deck(store, language)}
    `;
  }

  if (store.screen === 'placeholder') {
    const topic = knowledge_topic(store.topic_id);
    return `
      ${screen_heading_html(store, topic?.label || 'Knowledge', 'This topic will have its own purpose-built learning tools.')}
      <div class="knowledge-placeholder">
        <span class="knowledge-placeholder__mark" aria-hidden="true">${escape_html(topic?.marker || '•')}</span>
        <strong>${escape_html(topic?.label || 'This topic')} is coming soon.</strong>
        <p>The section is in place and ready for its own functionality when we build it.</p>
      </div>
    `;
  }

  return `
    ${screen_heading_html(store, 'Choose a topic', 'Each topic can grow into the learning experience that fits it best.')}
    ${topic_grid_html()}
  `;
}

export function render_knowledge(store) {
  const content = document.getElementById('knowledge-content');
  const status = document.getElementById('knowledge-status');
  if (!content || !status) return;

  content.innerHTML = `<div class="knowledge-screen" data-knowledge-screen="${store.screen}">${render_knowledge_screen(store)}</div>`;
  status.textContent = store.load_error || store.notice || '';
  status.classList.toggle('is-error', Boolean(store.load_error));
  status.classList.toggle('is-success', Boolean(store.notice && !store.load_error));
  if (store.screen === 'algebra') mount_mathematics(store.mathematics, content);
}

function focus_knowledge_heading() {
  window.requestAnimationFrame(() => {
    document.querySelector('#knowledge-content [data-knowledge-heading]')?.focus();
  });
}

function focus_loaded_knowledge_deck() {
  document.querySelector(
    '#knowledge-content .knowledge-flash-card__front, #knowledge-content .knowledge-deck-state',
  )?.focus();
}

function set_element_inert(element, is_inert) {
  if (!element) return;
  if (is_inert) element.setAttribute('inert', '');
  else element.removeAttribute('inert');
}

export function apply_flash_card_flip_state(store, root = document) {
  const card = root.querySelector('.knowledge-flash-card');
  const front = card?.querySelector('.knowledge-flash-card__front');
  const back = card?.querySelector('.knowledge-flash-card__back');
  if (!card || !front || !back) return false;

  const flipped = store.is_flipped === true;
  card.classList.toggle('is-flipped', flipped);
  front.setAttribute('aria-hidden', flipped ? 'true' : 'false');
  back.setAttribute('aria-hidden', flipped ? 'false' : 'true');
  set_element_inert(front, flipped);
  set_element_inert(back, !flipped);
  return true;
}

function apply_snooze_menu_state(store, root = document) {
  const menu = root.querySelector('.knowledge-snooze-menu');
  const trigger = root.querySelector('.knowledge-snooze__more');
  if (!menu || !trigger) return false;
  menu.hidden = !store.snooze_menu_open;
  trigger.setAttribute('aria-expanded', store.snooze_menu_open ? 'true' : 'false');
  return true;
}

export function initialize_knowledge(store) {
  if (!store.initialized) {
    store.initialized = true;
    store.screen = 'topics';
  }
  render_knowledge(store);
}

export function wire_knowledge_controls(store) {
  const content = document.getElementById('knowledge-content');
  if (!content) return;
  wire_mathematics_controls(store, content, () => render_knowledge(store));

  content.addEventListener('click', async (event) => {
    const action_button = event.target.closest('[data-knowledge-action]');
    if (!action_button) {
      if (store.snooze_menu_open) {
        store.snooze_menu_open = false;
        apply_snooze_menu_state(store, content);
      }
      return;
    }

    const action = action_button.dataset.knowledgeAction;
    if (action === 'select-topic') {
      const topic = knowledge_topic(action_button.dataset.topicId);
      if (!topic) return;
      store.topic_id = topic.id;
      store.notice = '';
      store.load_error = '';
      store.screen = topic.id === 'languages' ? 'languages' : topic.id === 'mathematics' ? 'mathematics' : 'placeholder';
      render_knowledge(store);
      focus_knowledge_heading();
      return;
    }

    if (action === 'select-language') {
      const language = knowledge_language(action_button.dataset.languageId);
      if (!language) return;
      store.language_id = language.id;
      store.topic_id = 'languages';
      store.screen = 'deck';
      store.category_filter = null;
      const load_request = load_language_flash_cards(store, language.id);
      render_knowledge(store);
      focus_knowledge_heading();
      await load_request;
      render_knowledge(store);
      focus_loaded_knowledge_deck();
      return;
    }

    if (action === 'back') {
      store.notice = '';
      store.load_error = '';
      store.is_flipped = false;
      store.snooze_menu_open = false;
      store.category_filter = null;
      store.load_request_id += 1;
      store.is_loading = false;
      if (store.screen === 'deck') store.screen = 'languages';
      else if (store.screen === 'algebra') store.screen = 'mathematics';
      else store.screen = 'topics';
      render_knowledge(store);
      focus_knowledge_heading();
      return;
    }

    if (action === 'retry-cards') {
      const language = knowledge_language(store.language_id);
      if (!language) return;
      const load_request = load_language_flash_cards(store, language.id);
      render_knowledge(store);
      await load_request;
      render_knowledge(store);
      focus_loaded_knowledge_deck();
      return;
    }

    if (action === 'toggle-randomize-cards') {
      set_language_flash_card_randomization(store, action_button.checked);
      render_knowledge(store);
      document.querySelector('[data-knowledge-action="toggle-randomize-cards"]')?.focus();
      return;
    }

    if (action === 'toggle-inverse-mode') {
      const language = knowledge_language(store.language_id);
      if (!language) return;
      store.inverse_mode = action_button.checked;
      const load_request = load_language_flash_cards(store, language.id);
      const request_id = store.load_request_id;
      render_knowledge(store);
      document.querySelector('[data-knowledge-action="toggle-inverse-mode"]')?.focus();
      await load_request;
      if (store.load_request_id !== request_id) return;
      render_knowledge(store);
      document.querySelector('[data-knowledge-action="toggle-inverse-mode"]')?.focus();
      return;
    }

    if (action === 'filter-cards-by-category') {
      const language = knowledge_language(store.language_id);
      if (!language) return;
      const selected_category = action_button.dataset.categoryKey || null;
      const category_filter = selected_category === store.category_filter ? null : selected_category;
      const load_request = load_language_flash_cards(store, language.id, category_filter);
      render_knowledge(store);
      await load_request;
      render_knowledge(store);
      focus_loaded_knowledge_deck();
      return;
    }

    if (action === 'flip-card') {
      store.is_flipped = !store.is_flipped;
      store.snooze_menu_open = false;
      apply_snooze_menu_state(store, content);
      apply_flash_card_flip_state(store, content);
      const focus_selector = store.is_flipped
        ? '.knowledge-flash-card__back .knowledge-flash-card__text'
        : '.knowledge-flash-card__front';
      content.querySelector(focus_selector)?.focus();
      return;
    }

    if (action === 'next-card') {
      advance_language_flash_card(store);
      render_knowledge(store);
      document.querySelector('.knowledge-flash-card__front')?.focus();
      return;
    }

    if (action === 'toggle-snooze-menu') {
      store.snooze_menu_open = !store.snooze_menu_open;
      apply_snooze_menu_state(store, content);
      const focus_selector = store.snooze_menu_open
        ? '.knowledge-snooze-menu [role="menuitem"]'
        : '.knowledge-snooze__more';
      content.querySelector(focus_selector)?.focus();
      return;
    }

    if (action === 'snooze-card') {
      if (store.is_snoozing) return;
      const option = action_button.dataset.snoozeOption || 'next';
      store.snooze_menu_open = false;
      let request_id = store.load_request_id;
      const snooze_request = snooze_current_language_flash_card(store, option, () => {
        request_id = store.load_request_id;
        render_knowledge(store);
      });
      render_knowledge(store);
      await snooze_request;
      if (store.load_request_id !== request_id) return;
      render_knowledge(store);
      document.querySelector('.knowledge-flash-card__front, [data-knowledge-action="back"]')?.focus();
    }
  });

  content.addEventListener('keydown', (event) => {
    if (!store.snooze_menu_open) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      store.snooze_menu_open = false;
      apply_snooze_menu_state(store, content);
      content.querySelector('.knowledge-snooze__more')?.focus();
      return;
    }

    const menu_items = [...content.querySelectorAll('.knowledge-snooze-menu [role="menuitem"]')];
    if (!menu_items.length) return;
    const current_index = Math.max(0, menu_items.indexOf(document.activeElement));
    let next_index = null;
    if (event.key === 'ArrowDown') next_index = (current_index + 1) % menu_items.length;
    if (event.key === 'ArrowUp') next_index = (current_index - 1 + menu_items.length) % menu_items.length;
    if (event.key === 'Home') next_index = 0;
    if (event.key === 'End') next_index = menu_items.length - 1;
    if (next_index === null) return;
    event.preventDefault();
    menu_items.forEach((item, index) => item.setAttribute('tabindex', index === next_index ? '0' : '-1'));
    menu_items[next_index].focus();
  });

  document.addEventListener('click', (event) => {
    if (!store.snooze_menu_open || event.target.closest?.('.knowledge-snooze')) return;
    store.snooze_menu_open = false;
    apply_snooze_menu_state(store, content);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !store.snooze_menu_open) return;
    store.snooze_menu_open = false;
    apply_snooze_menu_state(store, content);
    content.querySelector('.knowledge-snooze__more')?.focus();
  });
}
