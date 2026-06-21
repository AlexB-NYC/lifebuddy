import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { create_finance_account, create_simple_finance_entry } from '../functions/_lib/finance_repository.mjs';
import { onRequestGet as listTodos, onRequestPost as createTodo } from '../functions/api/todos/index.js';
import { onRequestGet as getTodo, onRequestPatch as updateTodo } from '../functions/api/todos/[id].js';
import { onRequestGet as listTags } from '../functions/api/tags/index.js';

function json_request(url, body) {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function env(db) {
  return {
    DB: db,
    DEFAULT_USER_ID: 'test-user',
    APP_TIMEZONE: 'America/Anchorage',
  };
}

test('todo create/list/detail responses include tags', async () => {
  const db = new FakeD1();
  const create_response = await createTodo({
    request: json_request('https://example.com/api/todos', {
      name: 'finish deck',
      tags: 'ACME, errands',
    }),
    env: env(db),
  });
  const created_body = await create_response.json();

  assert.equal(create_response.status, 201);
  assert.deepEqual(created_body.data.tags.map((tag) => tag.name), ['ACME', 'errands']);

  const list_response = await listTodos({
    request: new Request('https://example.com/api/todos'),
    env: env(db),
  });
  const list_body = await list_response.json();
  assert.deepEqual(list_body.data[0].tags.map((tag) => tag.name), ['ACME', 'errands']);

  const detail_response = await getTodo({
    request: new Request(`https://example.com/api/todos/${created_body.data.id}`),
    params: { id: created_body.data.id },
    env: env(db),
  });
  const detail_body = await detail_response.json();
  assert.deepEqual(detail_body.data.tags.map((tag) => tag.name), ['ACME', 'errands']);
});

test('todo update replaces tags only when tags are provided', async () => {
  const db = new FakeD1();
  const create_response = await createTodo({
    request: json_request('https://example.com/api/todos', {
      name: 'finish deck',
      tags: ['ACME', 'errands'],
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const title_response = await updateTodo({
    request: json_request(`https://example.com/api/todos/${created.id}`, { name: 'finish deck draft' }),
    params: { id: created.id },
    env: env(db),
  });
  const title_body = await title_response.json();
  assert.deepEqual(title_body.data.tags.map((tag) => tag.name), ['ACME', 'errands']);

  const tag_response = await updateTodo({
    request: json_request(`https://example.com/api/todos/${created.id}`, { tags: 'home' }),
    params: { id: created.id },
    env: env(db),
  });
  const tag_body = await tag_response.json();
  assert.deepEqual(tag_body.data.tags.map((tag) => tag.name), ['home']);
});

test('todo update deduplicates added tags and can remove one association', async () => {
  const db = new FakeD1();
  const create_response = await createTodo({
    request: json_request('https://example.com/api/todos', {
      name: 'finish deck',
      tags: ['ACME'],
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const duplicate_response = await updateTodo({
    request: json_request(`https://example.com/api/todos/${created.id}`, { tags: ['ACME', 'acme', 'errands'] }),
    params: { id: created.id },
    env: env(db),
  });
  const duplicate_body = await duplicate_response.json();
  assert.deepEqual(duplicate_body.data.tags.map((tag) => tag.name), ['ACME', 'errands']);

  const remove_response = await updateTodo({
    request: json_request(`https://example.com/api/todos/${created.id}`, { tags: ['errands'] }),
    params: { id: created.id },
    env: env(db),
  });
  const remove_body = await remove_response.json();
  assert.deepEqual(remove_body.data.tags.map((tag) => tag.name), ['errands']);

  const tags_response = await listTags({
    request: new Request('https://example.com/api/tags'),
    env: env(db),
  });
  const tags_body = await tags_response.json();
  assert.deepEqual(tags_body.data.map((tag) => tag.slug), ['acme', 'errands']);
});

test('todo update splits comma-separated tag names inside arrays', async () => {
  const db = new FakeD1();
  const create_response = await createTodo({
    request: json_request('https://example.com/api/todos', {
      name: 'run',
      tags: ['conditioning'],
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const update_response = await updateTodo({
    request: json_request(`https://example.com/api/todos/${created.id}`, { tags: ['conditioning', 'running, mobility'] }),
    params: { id: created.id },
    env: env(db),
  });
  const update_body = await update_response.json();
  assert.deepEqual(update_body.data.tags.map((tag) => tag.name), ['conditioning', 'mobility', 'running']);
});

test('todo API persists entry type and rejects invalid category values', async () => {
  const db = new FakeD1();
  const create_response = await createTodo({
    request: json_request('https://example.com/api/todos', {
      name: 'Dinner with Sam',
      entry_type: 'event',
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;
  assert.equal(created.entry_type, 'event');

  const update_response = await updateTodo({
    request: json_request(`https://example.com/api/todos/${created.id}`, { entry_type: 'todo' }),
    params: { id: created.id },
    env: env(db),
  });
  const updated = (await update_response.json()).data;
  assert.equal(updated.entry_type, 'todo');

  const invalid_response = await updateTodo({
    request: json_request(`https://example.com/api/todos/${created.id}`, { entry_type: 'appointment' }),
    params: { id: created.id },
    env: env(db),
  });
  assert.equal(invalid_response.status, 400);
});

test('regular events cannot be completed through the todo API', async () => {
  const db = new FakeD1();
  const create_response = await createTodo({
    request: json_request('https://example.com/api/todos', {
      name: 'Dinner with Sam',
      entry_type: 'event',
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const complete_response = await updateTodo({
    request: json_request(`https://example.com/api/todos/${created.id}`, { completed: 1 }),
    params: { id: created.id },
    env: env(db),
  });
  assert.equal(complete_response.status, 400);
});

test('tags endpoint lists auto-created tags', async () => {
  const db = new FakeD1();
  await createTodo({
    request: json_request('https://example.com/api/todos', {
      name: 'finish deck',
      tags: 'ACME, errands',
    }),
    env: env(db),
  });

  const response = await listTags({
    request: new Request('https://example.com/api/tags'),
    env: env(db),
  });
  const body = await response.json();

  assert.deepEqual(body.data.map((tag) => tag.slug), ['acme', 'errands']);
});

test('/api/todos returns only todo rows, not finance accounts or entries', async () => {
  const db = new FakeD1();
  await create_finance_account(db, 'test-user', {
    id: 'checking',
    name: 'Checking',
    initial_balance: '500.00',
  });
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'expense',
    amount: '5.00',
    entry_date: '2026-06-11',
    description: 'pizza',
    bank_account_id: 'checking',
  });

  const empty_response = await listTodos({
    request: new Request('https://example.com/api/todos'),
    env: env(db),
  });
  const empty_body = await empty_response.json();
  assert.deepEqual(empty_body.data, []);

  await createTodo({
    request: json_request('https://example.com/api/todos', { name: 'real todo' }),
    env: env(db),
  });
  const response = await listTodos({
    request: new Request('https://example.com/api/todos'),
    env: env(db),
  });
  const body = await response.json();

  assert.deepEqual(body.data.map((todo) => todo.title), ['real todo']);
});
