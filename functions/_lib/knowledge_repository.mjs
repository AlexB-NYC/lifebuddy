import { get_spanish_verb } from './spanish_conjugations.mjs';

function flash_card_columns(prefix) {
  return `
  id,
  user_id,
  subject,
  front,
  back,
  ${prefix}snooze_stage AS snooze_stage,
  ${prefix}snoozed_until AS snoozed_until,
  ${prefix}snoozed_forever AS snoozed_forever,
  ${prefix}last_snooze_option AS last_snooze_option,
  ${prefix}conjugations_unlocked AS conjugations_unlocked
  `;
}

export const FLASH_CARD_SNOOZE_OPTIONS = Object.freeze({
  one_day: Object.freeze({ value: '1_day', label: '1 day', stage: 0 }),
  one_week: Object.freeze({ value: '1_week', label: '1 week', stage: 1 }),
  one_month: Object.freeze({ value: '1_month', label: '1 month', stage: 2 }),
  ninety_days: Object.freeze({ value: '90_days', label: '90 days', stage: 3 }),
  forever: Object.freeze({ value: 'forever', label: 'Forever', stage: null }),
});

export const FLASH_CARD_SNOOZE_SEQUENCE = Object.freeze([
  FLASH_CARD_SNOOZE_OPTIONS.one_day,
  FLASH_CARD_SNOOZE_OPTIONS.one_week,
  FLASH_CARD_SNOOZE_OPTIONS.one_month,
  FLASH_CARD_SNOOZE_OPTIONS.ninety_days,
]);

const EXPLICIT_SNOOZE_OPTIONS = new Map(
  Object.values(FLASH_CARD_SNOOZE_OPTIONS).map((option) => [option.value, option]),
);

const FLASH_CARD_CATEGORY_KEYS = new Set([
  'learning',
  'familiar',
  'learned',
  'memorized',
  'review',
  'known',
]);

export function normalize_knowledge_subject(value) {
  const subject = String(value || '').trim().toLowerCase();
  if (!subject) throw new Error('Subject is required.');
  if (subject.length > 80) throw new Error('Subject must be 80 characters or fewer.');
  return subject;
}

export function normalize_knowledge_flash_card_direction(value) {
  const direction = String(value ?? '').trim().toLowerCase() || 'normal';
  if (direction !== 'normal' && direction !== 'inverse') {
    throw new Error('Direction must be normal or inverse.');
  }
  return direction;
}

function flash_card_progress_prefix(direction) {
  return normalize_knowledge_flash_card_direction(direction) === 'inverse' ? 'inverse_' : '';
}

export function normalize_knowledge_flash_card_category(value) {
  const category = String(value || '').trim().toLowerCase();
  if (!category) return null;
  if (!FLASH_CARD_CATEGORY_KEYS.has(category)) {
    throw new Error('Category must be learning, familiar, learned, memorized, review, or known.');
  }
  return category;
}

export function normalize_flash_card_id(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new Error('Flash card ID must be a positive integer.');
  return id;
}

export function normalize_snooze_stage(value) {
  const stage = Number(value || 0);
  if (!Number.isInteger(stage)) return 0;
  return Math.max(0, Math.min(FLASH_CARD_SNOOZE_SEQUENCE.length - 1, stage));
}

export function next_flash_card_snooze(stage = 0) {
  return FLASH_CARD_SNOOZE_SEQUENCE[normalize_snooze_stage(stage)];
}

export function normalize_flash_card_snooze_option(value = 'next', stage = 0) {
  const normalized = String(value || 'next').trim().toLowerCase();
  if (normalized === 'next') return next_flash_card_snooze(stage);
  const option = EXPLICIT_SNOOZE_OPTIONS.get(normalized);
  if (!option) throw new Error('Snooze option must be next, 1_day, 1_week, 1_month, 90_days, or forever.');
  return option;
}

function add_utc_month(date) {
  const result = new Date(date.getTime());
  const original_day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + 1);
  const last_day = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(original_day, last_day));
  return result;
}

export function calculate_flash_card_snoozed_until(option, now = new Date()) {
  const current = now instanceof Date ? new Date(now.getTime()) : new Date(now);
  if (!Number.isFinite(current.getTime())) throw new Error('Current time is invalid.');
  if (option.value === 'forever') return null;
  if (option.value === '1_month') return add_utc_month(current).toISOString();
  const days = option.value === '1_day' ? 1 : option.value === '1_week' ? 7 : 90;
  return new Date(current.getTime() + (days * 24 * 60 * 60 * 1000)).toISOString();
}

export function next_snooze_stage(current_stage, option) {
  const stage = normalize_snooze_stage(current_stage);
  if (option.value === 'forever') return stage;
  return Math.max(stage, Math.min(FLASH_CARD_SNOOZE_SEQUENCE.length - 1, option.stage + 1));
}

export function map_knowledge_flash_card(row = null) {
  if (!row) return null;
  const snooze_stage = normalize_snooze_stage(row.snooze_stage);
  const next_snooze = next_flash_card_snooze(snooze_stage);
  return {
    id: Number(row.id),
    subject: row.subject,
    front: row.front,
    back: row.back,
    snooze_stage,
    snoozed_until: row.snoozed_until || null,
    snoozed_forever: Number(row.snoozed_forever || 0) === 1,
    last_snooze_option: row.last_snooze_option || null,
    conjugations_unlocked: Number(row.conjugations_unlocked || 0) === 1,
    next_snooze_option: next_snooze.value,
    next_snooze_label: next_snooze.label,
  };
}

export async function get_knowledge_flash_card(db, user_id, card_id, direction = 'normal') {
  const prefix = flash_card_progress_prefix(direction);
  const id = normalize_flash_card_id(card_id);
  const row = await db.prepare(`
    SELECT ${flash_card_columns(prefix)}
    FROM knowledge_flash_cards
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, id).first();
  if (!row) throw new Error('Flash card not found.');
  return map_knowledge_flash_card(row);
}

export async function list_available_knowledge_flash_cards(db, user_id, subject, now = new Date(), direction = 'normal') {
  const prefix = flash_card_progress_prefix(direction);
  const normalized_subject = normalize_knowledge_subject(subject);
  const current = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(current.getTime())) throw new Error('Current time is invalid.');
  const result = await db.prepare(`
    SELECT ${flash_card_columns(prefix)}
    FROM knowledge_flash_cards
    WHERE user_id = ?1
      AND subject = ?2 COLLATE NOCASE
      AND ${prefix}snoozed_forever = 0
      AND (${prefix}snoozed_until IS NULL OR ${prefix}snoozed_until <= ?3)
    ORDER BY id ASC
  `).bind(user_id, normalized_subject, current.toISOString()).all();
  return (result.results || []).map(map_knowledge_flash_card);
}

export async function list_knowledge_flash_cards_by_category(db, user_id, subject, category, direction = 'normal') {
  const prefix = flash_card_progress_prefix(direction);
  const normalized_subject = normalize_knowledge_subject(subject);
  const normalized_category = normalize_knowledge_flash_card_category(category);
  const result = await db.prepare(`
    SELECT ${flash_card_columns(prefix)}
    FROM knowledge_flash_cards
    WHERE user_id = ?1
      AND subject = ?2 COLLATE NOCASE
      AND (
        (?3 = 'learning' AND ${prefix}snoozed_forever = 0 AND ${prefix}last_snooze_option IS NULL)
        OR (?3 = 'familiar' AND ${prefix}snoozed_forever = 0 AND ${prefix}last_snooze_option = '1_day')
        OR (?3 = 'learned' AND ${prefix}snoozed_forever = 0 AND ${prefix}last_snooze_option = '1_week')
        OR (?3 = 'memorized' AND ${prefix}snoozed_forever = 0 AND ${prefix}last_snooze_option = '1_month')
        OR (?3 = 'review' AND ${prefix}snoozed_forever = 0 AND ${prefix}last_snooze_option = '90_days')
        OR (?3 = 'known' AND ${prefix}snoozed_forever = 1)
      )
    ORDER BY id ASC
  `).bind(user_id, normalized_subject, normalized_category).all();
  return (result.results || []).map(map_knowledge_flash_card);
}

export async function get_knowledge_flash_card_category_counts(db, user_id, subject, direction = 'normal') {
  const prefix = flash_card_progress_prefix(direction);
  const normalized_subject = normalize_knowledge_subject(subject);
  const result = await db.prepare(`
    SELECT
      COALESCE(SUM(CASE
        WHEN ${prefix}snoozed_forever = 0
          AND ${prefix}last_snooze_option IS NULL
        THEN 1 ELSE 0 END), 0) AS learning,
      COALESCE(SUM(CASE
        WHEN ${prefix}snoozed_forever = 0
          AND ${prefix}last_snooze_option = '1_day'
        THEN 1 ELSE 0 END), 0) AS familiar,
      COALESCE(SUM(CASE
        WHEN ${prefix}snoozed_forever = 0
          AND ${prefix}last_snooze_option = '1_week'
        THEN 1 ELSE 0 END), 0) AS learned,
      COALESCE(SUM(CASE
        WHEN ${prefix}snoozed_forever = 0
          AND ${prefix}last_snooze_option = '1_month'
        THEN 1 ELSE 0 END), 0) AS memorized,
      COALESCE(SUM(CASE
        WHEN ${prefix}snoozed_forever = 0
          AND ${prefix}last_snooze_option = '90_days'
        THEN 1 ELSE 0 END), 0) AS review,
      COALESCE(SUM(CASE WHEN ${prefix}snoozed_forever = 1 THEN 1 ELSE 0 END), 0) AS known
    FROM knowledge_flash_cards
    WHERE user_id = ?1
      AND subject = ?2 COLLATE NOCASE
  `).bind(user_id, normalized_subject).first();
  return {
    learning: Number(result?.learning || 0),
    familiar: Number(result?.familiar || 0),
    learned: Number(result?.learned || 0),
    memorized: Number(result?.memorized || 0),
    review: Number(result?.review || 0),
    known: Number(result?.known || 0),
  };
}

export async function snooze_knowledge_flash_card(db, user_id, card_id, requested_option = 'next', now = new Date(), direction = 'normal') {
  const prefix = flash_card_progress_prefix(direction);
  const card = await get_knowledge_flash_card(db, user_id, card_id, direction);
  const option = normalize_flash_card_snooze_option(requested_option, card.snooze_stage);
  const snoozed_until = calculate_flash_card_snoozed_until(option, now);
  const snooze_stage = next_snooze_stage(card.snooze_stage, option);
  const unlock_conjugations = card.subject.toLowerCase() === 'spanish'
    && Boolean(get_spanish_verb(card.front))
    && ['1_month', '90_days', 'forever'].includes(option.value);
  await db.prepare(`
    UPDATE knowledge_flash_cards
    SET ${prefix}snooze_stage = ?3,
        ${prefix}snoozed_until = ?4,
        ${prefix}snoozed_forever = ?5,
        ${prefix}last_snooze_option = ?6,
        ${prefix}conjugations_unlocked = CASE WHEN ?7 = 1 THEN 1 ELSE ${prefix}conjugations_unlocked END
    WHERE user_id = ?1 AND id = ?2
  `).bind(
    user_id,
    card.id,
    snooze_stage,
    snoozed_until,
    option.value === 'forever' ? 1 : 0,
    option.value,
    unlock_conjugations ? 1 : 0,
  ).run();
  return {
    card: await get_knowledge_flash_card(db, user_id, card.id, direction),
    applied_snooze: { option: option.value, label: option.label, snoozed_until },
  };
}
