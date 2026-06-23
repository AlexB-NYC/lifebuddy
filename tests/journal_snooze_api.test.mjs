import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { save_user_settings } from '../functions/_lib/settings_repository.mjs';
import { onRequestGet as listJournalEntries, onRequestPost as createJournalEntry } from '../functions/api/journal/index.js';
import {
  onRequestDelete as clearJournalSnooze,
  onRequestPost as snoozeJournalEntry,
} from '../functions/api/journal/[id]/snooze.js';

function json_request(url, body, method = 'POST') {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function env(db) {
  return {
    DB: db,
    DEFAULT_USER_ID: 'test-user',
    APP_TIMEZONE: 'UTC',
  };
}

test('journal snooze API applies defaults, filters active snoozes, and clears idempotently', async () => {
  const db = new FakeD1();
  await save_user_settings(db, 'test-user', {
    journal: {
      default_snooze: {
        mode: 'for',
        unit: 'days',
        amount: 2,
      },
    },
  }, new Date('2026-06-23T10:00:00.000Z'));

  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'Call Mom',
      entry_type: 'todo',
      entry_date: '2026-07-23',
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const snooze_response = await snoozeJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}/snooze`, { use_default: true }),
    params: { id: created.id },
    env: env(db),
  });
  const snooze_body = await snooze_response.json();
  assert.equal(snooze_response.status, 200);
  assert.equal(snooze_body.data.entry.id, created.id);
  assert.equal(snooze_body.data.settings.amount, 2);
  assert.ok(snooze_body.data.snooze.snoozed_until);

  const visible_response = await listJournalEntries({
    request: new Request('https://example.com/api/journal'),
    env: env(db),
  });
  assert.deepEqual((await visible_response.json()).data.map((entry) => entry.id), []);

  const active_response = await listJournalEntries({
    request: new Request('https://example.com/api/journal?snoozed=active'),
    env: env(db),
  });
  assert.deepEqual((await active_response.json()).data.map((entry) => entry.id), [created.id]);

  const clear_response = await clearJournalSnooze({
    request: json_request(`https://example.com/api/journal/${created.id}/snooze`, undefined, 'DELETE'),
    params: { id: created.id },
    env: env(db),
  });
  assert.equal(clear_response.status, 200);

  const clear_again_response = await clearJournalSnooze({
    request: json_request(`https://example.com/api/journal/${created.id}/snooze`, undefined, 'DELETE'),
    params: { id: created.id },
    env: env(db),
  });
  assert.equal(clear_again_response.status, 200);

  const visible_after_clear = await listJournalEntries({
    request: new Request('https://example.com/api/journal'),
    env: env(db),
  });
  assert.deepEqual((await visible_after_clear.json()).data.map((entry) => entry.id), [created.id]);
});
