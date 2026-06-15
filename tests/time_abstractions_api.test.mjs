import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { onRequestGet, onRequestPost } from '../functions/api/time-abstractions/index.js';
import { onRequestPatch } from '../functions/api/time-abstractions/[id].js';

function json_request(body, url = 'https://example.com/api/time-abstractions') {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('time abstraction API lists built-ins and creates custom aliases', async () => {
  const db = new FakeD1();
  const context = { env: { DB: db, DEFAULT_USER_ID: 'api-user' } };

  const list_response = await onRequestGet(context);
  const list_body = await list_response.json();
  assert.equal(list_response.status, 200);
  assert.deepEqual(list_body.data.map((item) => item.name), ['morning', 'afternoon', 'evening', 'lunch']);

  const create_response = await onRequestPost({
    ...context,
    request: json_request({
      name: 'Commute',
      aliases: ['travel time'],
      start_time: '08:00',
      duration_minutes: 45,
    }),
  });
  const create_body = await create_response.json();

  assert.equal(create_response.status, 201);
  assert.equal(create_body.success, true);
  assert.equal(create_body.data.name, 'commute');
  assert.deepEqual(create_body.data.aliases, ['commute', 'travel time']);
});

test('time abstraction API rejects invalid settings with JSON errors', async () => {
  const db = new FakeD1();
  const response = await onRequestPost({
    env: { DB: db, DEFAULT_USER_ID: 'api-user' },
    request: json_request({ name: 'Bad', start_time: '8am', duration_minutes: 60 }),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.success, false);
  assert.match(body.error, /Start time must be HH:MM/);
});

test('time abstraction API can update built-in timing without renaming it', async () => {
  const db = new FakeD1();
  const context = { env: { DB: db, DEFAULT_USER_ID: 'api-user' } };
  const list_response = await onRequestGet(context);
  const morning = (await list_response.json()).data.find((item) => item.name === 'morning');

  const update_response = await onRequestPatch({
    ...context,
    params: { id: morning.id },
    request: json_request({
      name: 'daybreak',
      aliases: ['daybreak'],
      start_time: '08:30',
      duration_minutes: 120,
    }),
  });
  const body = await update_response.json();

  assert.equal(update_response.status, 200);
  assert.equal(body.data.name, 'morning');
  assert.equal(body.data.start_time, '08:30');
  assert.equal(body.data.duration_minutes, 120);
});
