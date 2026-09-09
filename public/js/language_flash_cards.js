import { knowledge_api } from './api.js';

export const FLASH_CARD_SNOOZE_CHOICES = Object.freeze([
  Object.freeze({ value: '1_day', label: '1 day' }),
  Object.freeze({ value: '1_week', label: '1 week' }),
  Object.freeze({ value: '1_month', label: '1 month' }),
  Object.freeze({ value: '90_days', label: '90 days' }),
  Object.freeze({ value: 'forever', label: 'Forever' }),
]);

export const FLASH_CARD_CATEGORIES = Object.freeze([
  Object.freeze({ key: 'learning', label: 'Learning', snooze_option: null }),
  Object.freeze({ key: 'familiar', label: 'Familiar', snooze_option: '1_day' }),
  Object.freeze({ key: 'learned', label: 'Learned', snooze_option: '1_week' }),
  Object.freeze({ key: 'memorized', label: 'Memorized', snooze_option: '1_month' }),
  Object.freeze({ key: 'review', label: 'Review', snooze_option: '90_days' }),
  Object.freeze({ key: 'known', label: 'Known', snooze_option: 'forever' }),
]);

export function empty_language_flash_card_category_counts() {
  return Object.fromEntries(FLASH_CARD_CATEGORIES.map((category) => [category.key, 0]));
}

export function language_flash_card_category(category_key) {
  return FLASH_CARD_CATEGORIES.find((category) => category.key === category_key) || null;
}

export function normalize_language_flash_card_category_counts(counts = {}) {
  return Object.fromEntries(FLASH_CARD_CATEGORIES.map((category) => {
    const value = Number(counts?.[category.key] || 0);
    return [category.key, Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0];
  }));
}

export function update_language_flash_card_category_counts_after_snooze(
  store,
  previous_snooze_option,
  snooze_option,
) {
  const previous_category = FLASH_CARD_CATEGORIES.find(
    (candidate) => candidate.snooze_option === (previous_snooze_option || null),
  );
  const next_category = FLASH_CARD_CATEGORIES.find(
    (candidate) => candidate.snooze_option === snooze_option,
  );
  const counts = normalize_language_flash_card_category_counts(store.category_counts);
  if (!next_category) return counts;
  if (previous_category && counts[previous_category.key] > 0) {
    counts[previous_category.key] -= 1;
  }
  counts[next_category.key] += 1;
  store.category_counts = counts;
  return counts;
}

export function escape_knowledge_text(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function flash_card_text(value) {
  return escape_knowledge_text(value).replaceAll('\n', '<br>');
}

function canonical_language_flash_card_order(cards = []) {
  return [...cards].sort((left, right) => {
    const parent_order = Number(left.parent_card_id ?? left.id) - Number(right.parent_card_id ?? right.id);
    if (parent_order) return parent_order;
    const left_is_conjugation = left.kind === 'conjugation';
    const right_is_conjugation = right.kind === 'conjugation';
    if (left_is_conjugation !== right_is_conjugation) return left_is_conjugation ? 1 : -1;
    return String(left.id).localeCompare(String(right.id));
  });
}

export function randomize_language_flash_cards(cards = [], random_value = Math.random) {
  const randomized_cards = [...cards];
  for (let current_index = randomized_cards.length - 1; current_index > 0; current_index -= 1) {
    const random_index = Math.floor(random_value() * (current_index + 1));
    [randomized_cards[current_index], randomized_cards[random_index]] = [
      randomized_cards[random_index],
      randomized_cards[current_index],
    ];
  }
  return randomized_cards;
}

export function current_language_flash_card(store) {
  if (!store.cards?.length) return null;
  const index = Math.max(0, Math.min(store.card_index || 0, store.cards.length - 1));
  return store.cards[index] || null;
}

export function advance_language_flash_card(store) {
  if (!store.cards?.length) return null;
  store.card_index = ((store.card_index || 0) + 1) % store.cards.length;
  store.is_flipped = false;
  store.snooze_menu_open = false;
  store.notice = '';
  return current_language_flash_card(store);
}

export function set_language_flash_card_randomization(store, randomize_cards) {
  const current_card_id = current_language_flash_card(store)?.id ?? null;
  store.randomize_cards = Boolean(randomize_cards);
  store.cards = store.randomize_cards
    ? randomize_language_flash_cards(store.cards)
    : canonical_language_flash_card_order(store.cards);
  const current_index = store.cards.findIndex((card) => card.id === current_card_id);
  store.card_index = current_index === -1 ? 0 : current_index;
  store.snooze_menu_open = false;
  return current_language_flash_card(store);
}

export async function load_language_flash_cards(
  store,
  subject,
  category_filter = store.category_filter || null,
) {
  const normalized_category_filter = language_flash_card_category(category_filter)?.key || null;
  const inverse_mode = store.inverse_mode === true;
  const request_id = (store.load_request_id || 0) + 1;
  store.load_request_id = request_id;
  store.subject = subject;
  store.category_filter = normalized_category_filter;
  store.is_loading = true;
  store.is_snoozing = false;
  store.load_error = '';
  store.notice = '';
  store.cards = [];
  store.category_counts = empty_language_flash_card_category_counts();
  store.card_index = 0;
  store.is_flipped = false;
  store.snooze_menu_open = false;
  try {
    const result = await knowledge_api.flash_cards.list(
      subject, normalized_category_filter, inverse_mode ? 'inverse' : 'normal',
    );
    if (request_id !== store.load_request_id || inverse_mode !== (store.inverse_mode === true)) return store.cards;
    const cards = result.cards || [];
    store.cards = store.randomize_cards === false
      ? canonical_language_flash_card_order(cards)
      : randomize_language_flash_cards(cards);
    store.category_counts = normalize_language_flash_card_category_counts(result.category_counts);
    store.subject = result.subject || subject;
  } catch (error) {
    if (request_id !== store.load_request_id || inverse_mode !== (store.inverse_mode === true)) return store.cards;
    store.load_error = error.message || 'Unable to load flash cards.';
  } finally {
    if (request_id === store.load_request_id && inverse_mode === (store.inverse_mode === true)) store.is_loading = false;
  }
  return store.cards;
}

export async function snooze_current_language_flash_card(store, option = 'next', on_deck_reload = () => {}) {
  const card = current_language_flash_card(store);
  if (!card || store.is_snoozing || store.category_filter) return null;
  const subject = store.subject;
  const inverse_mode = store.inverse_mode === true;
  let request_id = store.load_request_id || 0;
  const is_current_deck = () => store.subject === subject
    && (store.load_request_id || 0) === request_id
    && inverse_mode === (store.inverse_mode === true);
  store.is_snoozing = true;
  store.load_error = '';
  store.snooze_menu_open = false;
  try {
    const result = await knowledge_api.flash_cards.snooze(card.id, option, inverse_mode ? 'inverse' : 'normal');
    const label = result.applied_snooze?.label || 'later';
    if (is_current_deck()) {
      if (card.kind !== 'conjugation' && !card.conjugations_unlocked && result.card?.conjugations_unlocked) {
        const load_request = load_language_flash_cards(store, subject, null);
        request_id = store.load_request_id;
        on_deck_reload();
        await load_request;
        if (!is_current_deck()) return result;
      } else {
        const card_index = store.cards.findIndex((candidate) => candidate.id === card.id);
        if (card_index !== -1) {
          store.cards.splice(card_index, 1);
          update_language_flash_card_category_counts_after_snooze(
            store,
            card.last_snooze_option,
            result.applied_snooze?.option,
          );
        }
        if (store.card_index >= store.cards.length) store.card_index = 0;
        store.is_flipped = false;
      }
      store.notice = label === 'Forever' ? 'Card snoozed forever.' : `Card snoozed for ${label}.`;
    }
    return result;
  } catch (error) {
    if (is_current_deck()) {
      store.load_error = error.message || 'Unable to snooze this card.';
    }
    return null;
  } finally {
    if (is_current_deck()) store.is_snoozing = false;
  }
}

export function render_language_selector(languages = []) {
  return `
    <div class="knowledge-choice-grid knowledge-choice-grid--languages" aria-label="Languages">
      ${languages.map((language) => `
        <button
          class="knowledge-choice"
          type="button"
          data-knowledge-action="select-language"
          data-language-id="${escape_knowledge_text(language.id)}"
        >
          <span class="knowledge-choice__accent" aria-hidden="true">${escape_knowledge_text(language.marker)}</span>
          <span class="knowledge-choice__body">
            <strong>${escape_knowledge_text(language.label)}</strong>
            <span>${escape_knowledge_text(language.description)}</span>
          </span>
          <span class="knowledge-choice__arrow" aria-hidden="true">→</span>
        </button>
      `).join('')}
    </div>
  `;
}


function flash_card_category_progress_html(store) {
  const counts = normalize_language_flash_card_category_counts(store.category_counts);
  return `
    <section class="knowledge-card-progress" aria-label="Flash card learning progress">
      <div class="knowledge-card-progress__bar" aria-hidden="true">
        ${FLASH_CARD_CATEGORIES.map((category) => `
          <span
            class="knowledge-card-progress__segment knowledge-card-category--${category.key}"
            style="--knowledge-category-count: ${counts[category.key]}"
          ></span>
        `).join('')}
      </div>
      <div class="knowledge-card-progress__legend">
        ${FLASH_CARD_CATEGORIES.map((category) => `
          <button
            class="knowledge-card-progress__item knowledge-card-category--${category.key}${store.category_filter === category.key ? ' is-active' : ''}"
            type="button"
            data-knowledge-action="filter-cards-by-category"
            data-category-key="${category.key}"
            aria-pressed="${store.category_filter === category.key ? 'true' : 'false'}"
            aria-label="Review ${category.label} cards, ${counts[category.key]} cards"
          >
            <span class="knowledge-card-progress__swatch" aria-hidden="true"></span>
            <span>${category.label}</span>
            <strong>${counts[category.key]}</strong>
          </button>
        `).join('')}
      </div>
    </section>
  `;
}

function snooze_menu_html(store) {
  return `
    <div
      class="knowledge-snooze-menu"
      id="knowledge-snooze-menu"
      role="menu"
      aria-label="Choose snooze length"
      ${store.snooze_menu_open ? '' : 'hidden'}
    >
      ${FLASH_CARD_SNOOZE_CHOICES.map((option, index) => `
        <button
          type="button"
          role="menuitem"
          tabindex="${index === 0 ? '0' : '-1'}"
          data-knowledge-action="snooze-card"
          data-snooze-option="${option.value}"
          ${store.is_snoozing ? 'disabled' : ''}
        >${escape_knowledge_text(option.label)}</button>
      `).join('')}
    </div>
  `;
}

function flash_card_controls_html(store) {
  return `
    <div class="knowledge-deck__controls">
      ${store.category_filter ? `
        <button
          class="knowledge-deck__clear-filter"
          type="button"
          data-knowledge-action="filter-cards-by-category"
        >Show ready cards</button>
      ` : ''}
      <label class="app-toggle knowledge-deck__randomize">
        <input
          type="checkbox"
          data-knowledge-action="toggle-randomize-cards"
          ${store.randomize_cards === false ? '' : 'checked'}
        >
        <span>Randomize cards</span>
      </label>
      <label class="app-toggle knowledge-deck__inverse">
        <input
          type="checkbox"
          data-knowledge-action="toggle-inverse-mode"
          ${store.inverse_mode === true ? 'checked' : ''}
        >
        <span>Inverse mode</span>
      </label>
    </div>
  `;
}

export function render_language_flash_card_deck(store, language) {
  if (store.is_loading) {
    return `
      ${flash_card_controls_html(store)}
      <div class="knowledge-deck-state" role="status">
        <span class="knowledge-deck-state__pulse" aria-hidden="true"></span>
        <strong>Loading ${escape_knowledge_text(language.label)} cards…</strong>
      </div>
    `;
  }

  if (store.load_error && !store.cards.length) {
    return `
      ${flash_card_controls_html(store)}
      <div class="knowledge-deck-state knowledge-deck-state--error" tabindex="-1">
        <strong>Flash cards could not be loaded.</strong>
        <span>${escape_knowledge_text(store.load_error)}</span>
        <button class="button button-ghost" type="button" data-knowledge-action="retry-cards">Try again</button>
      </div>
    `;
  }

  const active_category = language_flash_card_category(store.category_filter);
  const card = current_language_flash_card(store);
  if (!card) {
    return `
      ${flash_card_category_progress_html(store)}
      ${flash_card_controls_html(store)}
      <div class="knowledge-deck-state knowledge-deck-state--empty" tabindex="-1">
        <span class="knowledge-deck-state__symbol" aria-hidden="true">✓</span>
        <strong>${active_category
          ? `No ${escape_knowledge_text(language.label)} cards are in the ${active_category.label} category.`
          : `No ${escape_knowledge_text(language.label)} cards are ready.`}</strong>
        <span>${active_category
          ? 'Choose another category or return to the ready deck.'
          : 'New cards and snoozed cards will appear here when they are available.'}</span>
      </div>
    `;
  }

  const flipped = store.is_flipped === true;
  const inverse_mode = store.inverse_mode === true;
  const next_label = card.next_snooze_label || '1 day';
  return `
    <div class="knowledge-deck">
      ${flash_card_category_progress_html(store)}
      ${flash_card_controls_html(store)}
      <div class="knowledge-deck__meta">
        <span>Card ${store.card_index + 1} of ${store.cards.length}</span>
        <span>${active_category
          ? `Reviewing ${active_category.label}`
          : escape_knowledge_text(language.label)}</span>
      </div>

      <div class="knowledge-flash-card${flipped ? ' is-flipped' : ''}">
        <div class="knowledge-flash-card__inner">
          <button
            class="knowledge-flash-card__face knowledge-flash-card__front"
            type="button"
            data-knowledge-action="flip-card"
            aria-hidden="${flipped ? 'true' : 'false'}"
            ${flipped ? 'inert' : ''}
          >
            <span class="knowledge-flash-card__side-label">${inverse_mode ? 'Back' : 'Front'}</span>
            <span class="knowledge-flash-card__text">${flash_card_text(inverse_mode ? card.back : card.front)}</span>
            <span class="knowledge-flash-card__hint">Tap to reveal answer</span>
          </button>

          <section
            class="knowledge-flash-card__face knowledge-flash-card__back"
            aria-label="Flash card answer"
            aria-hidden="${flipped ? 'false' : 'true'}"
            ${flipped ? '' : 'inert'}
          >
            <button
              class="knowledge-flash-card__flip-back"
              type="button"
              data-knowledge-action="flip-card"
              aria-label="Show ${inverse_mode ? 'back' : 'front'} of card"
            >↶</button>
            <span class="knowledge-flash-card__side-label">${inverse_mode ? 'Front' : 'Back'}</span>
            <div class="knowledge-flash-card__text" tabindex="-1">${flash_card_text(inverse_mode ? card.front : card.back)}</div>

            <div class="knowledge-flash-card__actions">
              <button
                class="knowledge-next-button"
                type="button"
                data-knowledge-action="next-card"
                ${store.is_snoozing ? 'disabled' : ''}
              >Next card</button>

              ${active_category ? '' : `<div class="knowledge-snooze">
                <div class="knowledge-snooze__split">
                  <button
                    class="knowledge-snooze__primary"
                    type="button"
                    data-knowledge-action="snooze-card"
                    data-snooze-option="next"
                    ${store.is_snoozing ? 'disabled' : ''}
                  >${store.is_snoozing ? 'Snoozing…' : `Snooze ${escape_knowledge_text(next_label)}`}</button>
                  <button
                    class="knowledge-snooze__more"
                    type="button"
                    data-knowledge-action="toggle-snooze-menu"
                    aria-label="More snooze options"
                    aria-haspopup="menu"
                    aria-controls="knowledge-snooze-menu"
                    aria-expanded="${store.snooze_menu_open ? 'true' : 'false'}"
                    ${store.is_snoozing ? 'disabled' : ''}
                  ><span aria-hidden="true">⌄</span></button>
                </div>
                ${snooze_menu_html(store)}
              </div>`}
            </div>
          </section>
        </div>
      </div>
    </div>
  `;
}
