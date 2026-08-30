import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequestGet as list_cards } from '../functions/api/knowledge/flash-cards/index.js';
import { onRequestPost as snooze_card } from '../functions/api/knowledge/flash-cards/[id]/snooze.js';
import { FakeD1 } from './fake_d1.mjs';

function seed_card(db, {
  id,
  user_id = 'test-user',
  subject = 'spanish',
  snooze_stage = 0,
  snoozed_until = null,
  snoozed_forever = 0,
  last_snooze_option = null,
} = {}) {
  db.knowledge_flash_cards.set(id, {
    id,
    user_id,
    subject,
    front: `front-${id}`,
    back: `back-${id}`,
    snooze_stage,
    snoozed_until,
    snoozed_forever,
    last_snooze_option,
  });
}

function context(db, request, params = {}, user_id = null) {
  return {
    request,
    env: db ? { DB: db, DEFAULT_USER_ID: 'test-user' } : {},
    params,
    data: user_id ? { current_user: { id: user_id } } : {},
  };
}

test('knowledge flash-card API lists the authenticated user subject', async () => {
  const db = new FakeD1();
  seed_card(db, { id: 1, user_id: 'authenticated-user' });
  seed_card(db, { id: 2, user_id: 'test-user' });
  seed_card(db, { id: 3, user_id: 'authenticated-user', subject: 'japanese' });

  const response = await list_cards(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards?subject=Spanish'),
    {},
    'authenticated-user',
  ));
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.success, true);
  assert.equal(payload.data.subject, 'spanish');
  assert.equal(payload.data.category, null);
  assert.deepEqual(payload.data.cards.map((card) => card.id), [1]);
  assert.deepEqual(payload.data.category_counts, {
    learning: 1,
    familiar: 0,
    learned: 0,
    memorized: 0,
    review: 0,
    known: 0,
  });
});

test('knowledge flash-card API returns all cards in a requested category', async () => {
  const db = new FakeD1();
  seed_card(db, {
    id: 21,
    snoozed_until: '2099-08-20T00:00:00.000Z',
    last_snooze_option: '1_day',
  });
  seed_card(db, {
    id: 22,
    snoozed_until: '2020-08-20T00:00:00.000Z',
    last_snooze_option: '1_day',
  });
  seed_card(db, { id: 23, last_snooze_option: '1_week' });

  const response = await list_cards(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards?subject=spanish&category=familiar'),
  ));
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.data.category, 'familiar');
  assert.deepEqual(payload.data.cards.map((card) => card.id), [21, 22]);
  assert.deepEqual(payload.data.category_counts, {
    learning: 0,
    familiar: 2,
    learned: 1,
    memorized: 0,
    review: 0,
    known: 0,
  });
});

test('knowledge flash-card API validates subject and storage', async () => {
  const missing_subject = await list_cards(context(
    new FakeD1(),
    new Request('https://example.com/api/knowledge/flash-cards'),
  ));
  assert.equal(missing_subject.status, 400);

  const missing_storage = await list_cards(context(
    null,
    new Request('https://example.com/api/knowledge/flash-cards?subject=spanish'),
  ));
  assert.equal(missing_storage.status, 503);

  const invalid_category = await list_cards(context(
    new FakeD1(),
    new Request('https://example.com/api/knowledge/flash-cards?subject=spanish&category=sort-of-known'),
  ));
  assert.equal(invalid_category.status, 400);
});

test('snoozing a card removes it from the ready deck', async () => {
  const db = new FakeD1();
  seed_card(db, { id: 7 });

  const response = await snooze_card(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards/7/snooze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ option: 'next' }),
    }),
    { id: '7' },
  ));
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.data.applied_snooze.option, '1_day');
  assert.equal(payload.data.card.next_snooze_option, '1_week');

  const list_response = await list_cards(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards?subject=spanish'),
  ));
  const list_payload = await list_response.json();
  assert.deepEqual(list_payload.data.cards, []);
  assert.deepEqual(list_payload.data.category_counts, {
    learning: 0,
    familiar: 1,
    learned: 0,
    memorized: 0,
    review: 0,
    known: 0,
  });
});

test('explicit Forever, invalid payloads, and cross-user IDs return clear results', async () => {
  const db = new FakeD1();
  seed_card(db, { id: 9 });

  const forever_response = await snooze_card(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards/9/snooze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ option: 'forever' }),
    }),
    { id: '9' },
  ));
  const forever = await forever_response.json();
  assert.equal(forever.data.card.snoozed_forever, true);
  assert.equal(forever.data.applied_snooze.snoozed_until, null);

  const malformed_response = await snooze_card(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards/9/snooze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    }),
    { id: '9' },
  ));
  assert.equal(malformed_response.status, 400);

  const other_user_response = await snooze_card(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards/9/snooze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ option: '1_day' }),
    }),
    { id: '9' },
    'other-user',
  ));
  assert.equal(other_user_response.status, 404);
});

test('snooze API rejects invalid IDs and unknown options', async () => {
  const db = new FakeD1();
  seed_card(db, { id: 12 });

  const invalid_id_response = await snooze_card(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards/nope/snooze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ option: 'next' }),
    }),
    { id: 'nope' },
  ));
  assert.equal(invalid_id_response.status, 400);

  const invalid_option_response = await snooze_card(context(
    db,
    new Request('https://example.com/api/knowledge/flash-cards/12/snooze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ option: 'a_little_while' }),
    }),
    { id: '12' },
  ));
  assert.equal(invalid_option_response.status, 400);
});
