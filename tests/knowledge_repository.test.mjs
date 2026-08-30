import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculate_flash_card_snoozed_until,
  FLASH_CARD_SNOOZE_OPTIONS,
  get_knowledge_flash_card_category_counts,
  list_available_knowledge_flash_cards,
  list_knowledge_flash_cards_by_category,
  next_flash_card_snooze,
  next_snooze_stage,
  normalize_knowledge_flash_card_category,
  normalize_flash_card_snooze_option,
  normalize_knowledge_subject,
  snooze_knowledge_flash_card,
} from '../functions/_lib/knowledge_repository.mjs';
import { FakeD1 } from './fake_d1.mjs';

function seed_card(db, {
  id,
  user_id = 'alex',
  subject = 'spanish',
  front = 'hola',
  back = 'hello',
  snooze_stage = 0,
  snoozed_until = null,
  snoozed_forever = 0,
  last_snooze_option = null,
} = {}) {
  db.knowledge_flash_cards.set(id, {
    id,
    user_id,
    subject,
    front,
    back,
    snooze_stage,
    snoozed_until,
    snoozed_forever,
    last_snooze_option,
  });
}

test('knowledge subjects and snooze choices normalize deterministically', () => {
  assert.equal(normalize_knowledge_subject('  Japanese  '), 'japanese');
  assert.throws(() => normalize_knowledge_subject(''));
  assert.equal(next_flash_card_snooze(0).value, '1_day');
  assert.equal(next_flash_card_snooze(1).value, '1_week');
  assert.equal(next_flash_card_snooze(2).value, '1_month');
  assert.equal(next_flash_card_snooze(3).value, '90_days');
  assert.equal(next_flash_card_snooze(99).value, '90_days');
  assert.equal(normalize_flash_card_snooze_option('next', 2).value, '1_month');
  assert.equal(normalize_flash_card_snooze_option('FOREVER', 0).value, 'forever');
  assert.throws(() => normalize_flash_card_snooze_option('tomorrow-ish'));
});

test('flash-card snooze dates use fixed durations and a clamped calendar month', () => {
  const now = new Date('2028-01-31T18:45:00.000Z');
  assert.equal(
    calculate_flash_card_snoozed_until(FLASH_CARD_SNOOZE_OPTIONS.one_day, now),
    '2028-02-01T18:45:00.000Z',
  );
  assert.equal(
    calculate_flash_card_snoozed_until(FLASH_CARD_SNOOZE_OPTIONS.one_week, now),
    '2028-02-07T18:45:00.000Z',
  );
  assert.equal(
    calculate_flash_card_snoozed_until(FLASH_CARD_SNOOZE_OPTIONS.one_month, now),
    '2028-02-29T18:45:00.000Z',
  );
  assert.equal(
    calculate_flash_card_snoozed_until(FLASH_CARD_SNOOZE_OPTIONS.ninety_days, now),
    '2028-04-30T18:45:00.000Z',
  );
  assert.equal(calculate_flash_card_snoozed_until(FLASH_CARD_SNOOZE_OPTIONS.forever, now), null);
});

test('available flash cards are scoped by user and subject and exclude active snoozes', async () => {
  const db = new FakeD1();
  seed_card(db, { id: 1 });
  seed_card(db, { id: 2, subject: 'Spanish', front: 'adiós' });
  seed_card(db, { id: 3, subject: 'japanese' });
  seed_card(db, { id: 4, user_id: 'someone-else' });
  seed_card(db, { id: 5, snoozed_until: '2026-08-20T00:00:00.000Z' });
  seed_card(db, { id: 6, snoozed_until: '2026-08-01T00:00:00.000Z' });
  seed_card(db, { id: 7, snoozed_forever: 1 });

  const cards = await list_available_knowledge_flash_cards(
    db,
    'alex',
    'SPANISH',
    new Date('2026-08-12T12:00:00.000Z'),
  );

  assert.deepEqual(cards.map((card) => card.id), [1, 2, 6]);
  assert.equal(cards[0].next_snooze_option, '1_day');
  assert.equal(cards[0].user_id, undefined);
});

test('category review lists every card in the selected category without changing snooze availability', async () => {
  const db = new FakeD1();
  seed_card(db, { id: 41 });
  seed_card(db, {
    id: 42,
    snoozed_until: '2099-08-20T00:00:00.000Z',
    last_snooze_option: '1_day',
  });
  seed_card(db, {
    id: 43,
    snoozed_until: '2020-08-20T00:00:00.000Z',
    last_snooze_option: '1_day',
  });
  seed_card(db, { id: 44, last_snooze_option: '1_week' });
  seed_card(db, { id: 45, snoozed_forever: 1, last_snooze_option: 'forever' });
  seed_card(db, { id: 46, user_id: 'someone-else', last_snooze_option: '1_day' });

  const familiar = await list_knowledge_flash_cards_by_category(db, 'alex', 'SPANISH', 'Familiar');
  const known = await list_knowledge_flash_cards_by_category(db, 'alex', 'spanish', 'known');

  assert.deepEqual(familiar.map((card) => card.id), [42, 43]);
  assert.deepEqual(known.map((card) => card.id), [45]);
  assert.equal(normalize_knowledge_flash_card_category('  REVIEW  '), 'review');
  assert.equal(normalize_knowledge_flash_card_category(''), null);
  assert.throws(() => normalize_knowledge_flash_card_category('almost-learned'));
});

test('flash-card category counts preserve the last learning bucket after snoozes expire', async () => {
  const db = new FakeD1();
  const now = new Date('2026-08-12T12:00:00.000Z');
  seed_card(db, { id: 31 });
  seed_card(db, {
    id: 32,
    snoozed_until: '2026-08-12T11:00:00.000Z',
    last_snooze_option: '1_day',
  });
  seed_card(db, {
    id: 33,
    snoozed_until: '2026-08-13T12:00:00.000Z',
    last_snooze_option: '1_day',
  });
  seed_card(db, {
    id: 34,
    snoozed_until: '2026-08-19T12:00:00.000Z',
    last_snooze_option: '1_week',
  });
  seed_card(db, {
    id: 35,
    snoozed_until: '2026-09-12T12:00:00.000Z',
    last_snooze_option: '1_month',
  });
  seed_card(db, {
    id: 36,
    snoozed_until: '2026-11-10T12:00:00.000Z',
    last_snooze_option: '90_days',
  });
  seed_card(db, { id: 37, snoozed_forever: 1, last_snooze_option: 'forever' });
  seed_card(db, { id: 38, user_id: 'someone-else' });
  seed_card(db, { id: 39, subject: 'japanese' });

  const counts = await get_knowledge_flash_card_category_counts(db, 'alex', 'SPANISH', now);

  assert.deepEqual(counts, {
    learning: 1,
    familiar: 2,
    learned: 1,
    memorized: 1,
    review: 1,
    known: 1,
  });
});

test('default snooze progression advances and caps at 90 days', async () => {
  const db = new FakeD1();
  seed_card(db, { id: 11 });

  const first = await snooze_knowledge_flash_card(
    db,
    'alex',
    11,
    'next',
    new Date('2026-01-01T00:00:00.000Z'),
  );
  assert.equal(first.applied_snooze.option, '1_day');
  assert.equal(first.card.snooze_stage, 1);
  assert.equal(first.card.last_snooze_option, '1_day');
  assert.equal(first.card.next_snooze_option, '1_week');

  const second = await snooze_knowledge_flash_card(
    db,
    'alex',
    11,
    'next',
    new Date('2026-01-02T00:00:00.000Z'),
  );
  assert.equal(second.applied_snooze.option, '1_week');
  assert.equal(second.card.next_snooze_option, '1_month');

  const third = await snooze_knowledge_flash_card(
    db,
    'alex',
    11,
    'next',
    new Date('2026-01-09T00:00:00.000Z'),
  );
  assert.equal(third.applied_snooze.option, '1_month');
  assert.equal(third.card.next_snooze_option, '90_days');

  const fourth = await snooze_knowledge_flash_card(
    db,
    'alex',
    11,
    'next',
    new Date('2026-02-09T00:00:00.000Z'),
  );
  const fifth = await snooze_knowledge_flash_card(
    db,
    'alex',
    11,
    'next',
    new Date('2026-05-10T00:00:00.000Z'),
  );
  assert.equal(fourth.applied_snooze.option, '90_days');
  assert.equal(fifth.applied_snooze.option, '90_days');
  assert.equal(fifth.card.snooze_stage, 3);
  assert.equal(fifth.card.last_snooze_option, '90_days');
});

test('direct snoozes never move progression backward and Forever is explicit', async () => {
  const db = new FakeD1();
  seed_card(db, { id: 21, snooze_stage: 1 });

  const month = await snooze_knowledge_flash_card(
    db,
    'alex',
    21,
    '1_month',
    new Date('2026-03-15T00:00:00.000Z'),
  );
  assert.equal(month.card.snooze_stage, 3);
  assert.equal(month.card.next_snooze_option, '90_days');
  assert.equal(next_snooze_stage(3, FLASH_CARD_SNOOZE_OPTIONS.one_day), 3);

  const forever = await snooze_knowledge_flash_card(db, 'alex', 21, 'forever');
  assert.equal(forever.card.snoozed_forever, true);
  assert.equal(forever.card.snoozed_until, null);
  assert.equal(forever.card.last_snooze_option, 'forever');
  await assert.rejects(() => snooze_knowledge_flash_card(db, 'someone-else', 21), /not found/i);
});
