import {
  calculate_flash_card_snoozed_until,
  map_knowledge_flash_card,
  next_snooze_stage,
  normalize_flash_card_snooze_option,
  normalize_knowledge_flash_card_category,
  normalize_knowledge_flash_card_direction,
  normalize_knowledge_subject,
} from './knowledge_repository.mjs';
import { generate_spanish_conjugations, get_spanish_verb } from './spanish_conjugations.mjs';

const CONJUGATION_ID = /^conjugation:([1-9]\d*):(present|preterite|imperfect|future|imperative_affirmative|imperative_negative):(yo|tu|usted|nosotros|ustedes)$/;
const SNOOZE_CATEGORIES = Object.freeze({
  '1_day': 'familiar',
  '1_week': 'learned',
  '1_month': 'memorized',
  '90_days': 'review',
});

function empty_category_counts() {
  return { learning: 0, familiar: 0, learned: 0, memorized: 0, review: 0, known: 0 };
}

function unlock_column(direction) {
  return direction === 'inverse' ? 'inverse_conjugations_unlocked' : 'conjugations_unlocked';
}

function conjugation_id(parent_card_id, tense, person) {
  return `conjugation:${parent_card_id}:${tense}:${person}`;
}

function parse_conjugation_id(value) {
  const match = typeof value === 'string' && CONJUGATION_ID.exec(value);
  if (!match || !Number.isSafeInteger(Number(match[1]))) {
    throw new Error('Conjugation card ID is invalid.');
  }
  return { parent_card_id: Number(match[1]), tense: match[2], person: match[3] };
}

function map_conjugation_card(parent_card_id, form, progress = {}) {
  return {
    ...map_knowledge_flash_card({
      ...progress,
      id: parent_card_id,
      subject: 'spanish',
      front: form.front,
      back: form.back,
    }),
    id: conjugation_id(parent_card_id, form.tense, form.person),
    kind: 'conjugation',
    parent_card_id,
    tense: form.tense,
    person: form.person,
  };
}

function conjugation_category(card) {
  if (card.snoozed_forever) return 'known';
  if (!card.last_snooze_option) return 'learning';
  return SNOOZE_CATEGORIES[card.last_snooze_option] || null;
}

export async function load_conjugation_overrides(db, infinitives) {
  const overrides = new Map();
  const unique_infinitives = [...new Set(infinitives)];
  // Keep every query below D1's bound-variable limit without querying per verb.
  for (let offset = 0; offset < unique_infinitives.length; offset += 90) {
    const batch = unique_infinitives.slice(offset, offset + 90);
    const placeholders = batch.map((_, index) => `?${index + 1}`).join(', ');
    const result = await db.prepare(`
      SELECT infinitive, tense, person, form
      FROM knowledge_spanish_conjugation_overrides
      WHERE infinitive IN (${placeholders})
    `).bind(...batch).all();
    for (const row of result.results || []) {
      if (!overrides.has(row.infinitive)) overrides.set(row.infinitive, {});
      const verb_overrides = overrides.get(row.infinitive);
      verb_overrides[row.tense] ||= {};
      verb_overrides[row.tense][row.person] = row.form;
    }
  }
  return overrides;
}

export async function list_spanish_conjugation_cards(db, user_id, subject, direction = 'normal', category = null, now = new Date()) {
  const normalized_subject = normalize_knowledge_subject(subject);
  const normalized_direction = normalize_knowledge_flash_card_direction(direction);
  const normalized_category = normalize_knowledge_flash_card_category(category);
  const current = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(current.getTime())) throw new Error('Current time is invalid.');
  const category_counts = empty_category_counts();
  if (normalized_subject !== 'spanish') return { cards: [], category_counts };

  // Parent availability does not hide its unlocked children.
  const parent_result = await db.prepare(`
    SELECT id, front
    FROM knowledge_flash_cards
    WHERE user_id = ?1
      AND subject = 'spanish' COLLATE NOCASE
      AND ${unlock_column(normalized_direction)} = 1
    ORDER BY id ASC
  `).bind(user_id).all();
  const parents = (parent_result.results || [])
    .map((parent) => ({ id: Number(parent.id), verb: get_spanish_verb(parent.front) }))
    .filter((parent) => parent.verb);
  if (!parents.length) return { cards: [], category_counts };

  const overrides = await load_conjugation_overrides(db, parents.map((parent) => parent.verb.infinitive));
  const progress_result = await db.prepare(`
    SELECT progress.*
    FROM knowledge_flash_card_conjugation_progress AS progress
    JOIN knowledge_flash_cards AS parent ON parent.id = progress.flash_card_id
    WHERE parent.user_id = ?1
      AND parent.subject = 'spanish' COLLATE NOCASE
      AND parent.${unlock_column(normalized_direction)} = 1
      AND progress.direction = ?2
  `).bind(user_id, normalized_direction).all();
  const progress_by_id = new Map((progress_result.results || []).map((progress) => [
    conjugation_id(progress.flash_card_id, progress.tense, progress.person), progress,
  ]));

  const current_iso = current.toISOString();
  const cards = [];
  for (const parent of parents) {
    const forms = generate_spanish_conjugations(parent.verb.infinitive, overrides.get(parent.verb.infinitive) || {});
    for (const form of forms) {
      const id = conjugation_id(parent.id, form.tense, form.person);
      const card = map_conjugation_card(parent.id, form, progress_by_id.get(id));
      const card_category = conjugation_category(card);
      if (card_category) category_counts[card_category] += 1;
      const is_available = !card.snoozed_forever && (!card.snoozed_until || card.snoozed_until <= current_iso);
      if (normalized_category ? card_category === normalized_category : is_available) cards.push(card);
    }
  }
  return { cards, category_counts };
}

export async function snooze_spanish_conjugation_card(db, user_id, compound_id, requested_option = 'next', now = new Date(), direction = 'normal') {
  const normalized_direction = normalize_knowledge_flash_card_direction(direction);
  const { parent_card_id, tense, person } = parse_conjugation_id(compound_id);
  const parent = await db.prepare(`
    SELECT id, front
    FROM knowledge_flash_cards
    WHERE user_id = ?1 AND id = ?2
      AND subject = 'spanish' COLLATE NOCASE
      AND ${unlock_column(normalized_direction)} = 1
  `).bind(user_id, parent_card_id).first();
  const verb = parent && get_spanish_verb(parent.front);
  if (!verb) throw new Error('Conjugation card not found.');
  const overrides = await load_conjugation_overrides(db, [verb.infinitive]);
  const form = generate_spanish_conjugations(verb.infinitive, overrides.get(verb.infinitive) || {})
    .find((candidate) => candidate.tense === tense && candidate.person === person);
  if (!form) throw new Error('Conjugation card not found.');

  const progress = await db.prepare(`
    SELECT snooze_stage, snoozed_until, snoozed_forever, last_snooze_option
    FROM knowledge_flash_card_conjugation_progress
    WHERE flash_card_id = ?1 AND tense = ?2 AND person = ?3 AND direction = ?4
  `).bind(parent_card_id, tense, person, normalized_direction).first();
  const card = map_conjugation_card(parent_card_id, form, progress || {});
  const option = normalize_flash_card_snooze_option(requested_option, card.snooze_stage);
  const snoozed_until = calculate_flash_card_snoozed_until(option, now);
  const updated_progress = {
    snooze_stage: next_snooze_stage(card.snooze_stage, option),
    snoozed_until,
    snoozed_forever: option.value === 'forever' ? 1 : 0,
    last_snooze_option: option.value,
  };
  // Store only study progress; the conjugation's text remains generated on demand.
  await db.prepare(`
    INSERT INTO knowledge_flash_card_conjugation_progress (
      flash_card_id, tense, person, direction,
      snooze_stage, snoozed_until, snoozed_forever, last_snooze_option
    )
    SELECT id, ?3, ?4, ?5, ?6, ?7, ?8, ?9
    FROM knowledge_flash_cards
    WHERE id = ?1 AND user_id = ?2
      AND subject = 'spanish' COLLATE NOCASE
      AND ${unlock_column(normalized_direction)} = 1
    ON CONFLICT (flash_card_id, tense, person, direction) DO UPDATE SET
      snooze_stage = excluded.snooze_stage,
      snoozed_until = excluded.snoozed_until,
      snoozed_forever = excluded.snoozed_forever,
      last_snooze_option = excluded.last_snooze_option
  `).bind(
    parent_card_id, user_id, tense, person, normalized_direction,
    updated_progress.snooze_stage, snoozed_until,
    updated_progress.snoozed_forever, option.value,
  ).run();
  return {
    card: map_conjugation_card(parent_card_id, form, updated_progress),
    applied_snooze: { option: option.value, label: option.label, snoozed_until },
  };
}
