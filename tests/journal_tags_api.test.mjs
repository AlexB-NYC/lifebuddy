import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { create_finance_account, create_simple_finance_entry } from '../functions/_lib/finance_repository.mjs';
import { save_user_settings } from '../functions/_lib/settings_repository.mjs';
import { onRequestGet as listJournalEntries, onRequestPost as createJournalEntry } from '../functions/api/journal/index.js';
import { onRequestGet as getJournalEntry, onRequestPatch as updateJournalEntry } from '../functions/api/journal/[id].js';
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

test('journal create/list/detail responses include tags', async () => {
  const db = new FakeD1();
  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'finish deck',
      tags: 'ACME, errands',
    }),
    env: env(db),
  });
  const created_body = await create_response.json();

  assert.equal(create_response.status, 201);
  assert.deepEqual(created_body.data.tags.map((tag) => tag.name), ['ACME', 'errands']);

  const list_response = await listJournalEntries({
    request: new Request('https://example.com/api/journal'),
    env: env(db),
  });
  const list_body = await list_response.json();
  assert.deepEqual(list_body.data[0].tags.map((tag) => tag.name), ['ACME', 'errands']);

  const detail_response = await getJournalEntry({
    request: new Request(`https://example.com/api/journal/${created_body.data.id}`),
    params: { id: created_body.data.id },
    env: env(db),
  });
  const detail_body = await detail_response.json();
  assert.deepEqual(detail_body.data.tags.map((tag) => tag.name), ['ACME', 'errands']);
});

test('journal API creates, lists, reads, updates, and clears a valid event end date', async () => {
  const db = new FakeD1();
  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'Packrafting trip',
      kind: 'entry',
      entry_type: 'event',
      entry_date: '2026-08-08',
      end_date: '2026-08-10',
    }),
    env: env(db),
  });
  const create_body = await create_response.json();

  assert.equal(create_response.status, 201);
  assert.equal(create_body.data.entry_date, '2026-08-08');
  assert.equal(create_body.data.end_date, '2026-08-10');
  assert.equal(create_body.data.start_time, null);

  const list_response = await listJournalEntries({
    request: new Request('https://example.com/api/journal'),
    env: env(db),
  });
  const list_body = await list_response.json();
  assert.equal(list_response.status, 200);
  assert.equal(list_body.data.length, 1);
  assert.equal(list_body.data[0].id, create_body.data.id);
  assert.equal(list_body.data[0].end_date, '2026-08-10');

  const detail_response = await getJournalEntry({
    request: new Request(`https://example.com/api/journal/${create_body.data.id}`),
    params: { id: create_body.data.id },
    env: env(db),
  });
  const detail_body = await detail_response.json();
  assert.equal(detail_response.status, 200);
  assert.equal(detail_body.data.end_date, '2026-08-10');

  const update_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${create_body.data.id}`, {
      end_date: '2026-08-12',
    }),
    params: { id: create_body.data.id },
    env: env(db),
  });
  const update_body = await update_response.json();
  assert.equal(update_response.status, 200);
  assert.equal(update_body.data.end_date, '2026-08-12');

  const clear_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${create_body.data.id}`, {
      end_date: null,
    }),
    params: { id: create_body.data.id },
    env: env(db),
  });
  const clear_body = await clear_response.json();
  assert.equal(clear_response.status, 200);
  assert.equal(clear_body.data.end_date, null);
});

test('journal API rejects invalid multi-day event shapes', async () => {
  const cases = [
    {
      name: 'reversed range',
      body: {
        name: 'Backwards trip',
        kind: 'entry',
        entry_type: 'event',
        entry_date: '2026-08-10',
        end_date: '2026-08-08',
      },
      error_pattern: /end date.*on or after.*start date/i,
    },
    {
      name: 'ranged To-Do',
      body: {
        name: 'Pack for trip',
        kind: 'entry',
        entry_type: 'todo',
        entry_date: '2026-08-08',
        end_date: '2026-08-10',
      },
      error_pattern: /only events.*end date/i,
    },
    {
      name: 'timed multi-day event',
      body: {
        name: 'Timed trip',
        kind: 'entry',
        entry_type: 'event',
        entry_date: '2026-08-08',
        end_date: '2026-08-10',
        start_time: '08:00',
      },
      error_pattern: /multi-day events.*time or duration/i,
    },
  ];

  for (const test_case of cases) {
    const db = new FakeD1();
    const response = await createJournalEntry({
      request: json_request('https://example.com/api/journal', test_case.body),
      env: env(db),
    });
    const body = await response.json();

    assert.equal(response.status, 400, test_case.name);
    assert.match(body.error, test_case.error_pattern, test_case.name);
    assert.equal(db.journal_entries.size, 0, test_case.name);
  }
});

test('journal update replaces tags only when tags are provided', async () => {
  const db = new FakeD1();
  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'finish deck',
      tags: ['ACME', 'errands'],
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const title_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { name: 'finish deck draft' }),
    params: { id: created.id },
    env: env(db),
  });
  const title_body = await title_response.json();
  assert.deepEqual(title_body.data.tags.map((tag) => tag.name), ['ACME', 'errands']);

  const tag_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { tags: 'home' }),
    params: { id: created.id },
    env: env(db),
  });
  const tag_body = await tag_response.json();
  assert.deepEqual(tag_body.data.tags.map((tag) => tag.name), ['home']);
});

test('journal update deduplicates added tags and can remove one association', async () => {
  const db = new FakeD1();
  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'finish deck',
      tags: ['ACME'],
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const duplicate_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { tags: ['ACME', 'acme', 'errands'] }),
    params: { id: created.id },
    env: env(db),
  });
  const duplicate_body = await duplicate_response.json();
  assert.deepEqual(duplicate_body.data.tags.map((tag) => tag.name), ['ACME', 'errands']);

  const remove_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { tags: ['errands'] }),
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

test('journal update splits comma-separated tag names inside arrays', async () => {
  const db = new FakeD1();
  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'run',
      tags: ['conditioning'],
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const update_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { tags: ['conditioning', 'running, mobility'] }),
    params: { id: created.id },
    env: env(db),
  });
  const update_body = await update_response.json();
  assert.deepEqual(update_body.data.tags.map((tag) => tag.name), ['conditioning', 'mobility', 'running']);
});

test('note edits are allowed by default and rejected when immutable setting is enabled', async () => {
  const db = new FakeD1();
  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'Saw an eagle near the trailhead',
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;
  assert.equal(created.kind, 'note');

  const update_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { name: 'Saw two eagles near the trailhead' }),
    params: { id: created.id },
    env: env(db),
  });
  const update_body = await update_response.json();
  assert.equal(update_response.status, 200);
  assert.equal(update_body.data.title, 'Saw two eagles near the trailhead');

  await save_user_settings(db, 'test-user', {
    journal: { notes_immutable: true },
  }, new Date('2026-06-20T12:00:00.000Z'));

  const rejected_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { name: 'Locked note edit' }),
    params: { id: created.id },
    env: env(db),
  });
  const rejected_body = await rejected_response.json();
  assert.equal(rejected_response.status, 403);
  assert.equal(rejected_body.error, 'Notes are immutable in settings.');
});

test('journal entry type can be created and toggled between event and To-Do', async () => {
  const db = new FakeD1();
  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'Need to call mom',
      entry_type: 'todo',
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;
  assert.equal(create_response.status, 201);
  assert.equal(created.kind, 'entry');
  assert.equal(created.entry_type, 'todo');

  const event_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { entry_type: 'event' }),
    params: { id: created.id },
    env: env(db),
  });
  const event_body = await event_response.json();
  assert.equal(event_response.status, 200);
  assert.equal(event_body.data.entry_type, 'event');

  const todo_response = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { entry_type: 'todo' }),
    params: { id: created.id },
    env: env(db),
  });
  const todo_body = await todo_response.json();
  assert.equal(todo_response.status, 200);
  assert.equal(todo_body.data.entry_type, 'todo');
});

test('journal API rejects invalid entry types and completing regular events', async () => {
  const db = new FakeD1();
  const invalid_create = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'Dinner with Sam',
      entry_type: 'task',
    }),
    env: env(db),
  });
  const invalid_create_body = await invalid_create.json();
  assert.equal(invalid_create.status, 400);
  assert.equal(invalid_create_body.error, 'Journal entry type must be event or todo.');

  const create_response = await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
      name: 'Dinner with Sam',
      kind: 'entry',
      entry_type: 'event',
      entry_date: '2026-06-20',
    }),
    env: env(db),
  });
  const created = (await create_response.json()).data;

  const complete_event = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { completed: true }),
    params: { id: created.id },
    env: env(db),
  });
  const complete_event_body = await complete_event.json();
  assert.equal(complete_event.status, 400);
  assert.equal(complete_event_body.error, 'Only To-Dos can be completed.');

  const invalid_update = await updateJournalEntry({
    request: json_request(`https://example.com/api/journal/${created.id}`, { entry_type: 'task' }),
    params: { id: created.id },
    env: env(db),
  });
  const invalid_update_body = await invalid_update.json();
  assert.equal(invalid_update.status, 400);
  assert.equal(invalid_update_body.error, 'Journal entry type must be event or todo.');
});

test('tags endpoint lists auto-created tags', async () => {
  const db = new FakeD1();
  await createJournalEntry({
    request: json_request('https://example.com/api/journal', {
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

test('/api/journal returns only journal rows, not finance accounts or entries', async () => {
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

  const empty_response = await listJournalEntries({
    request: new Request('https://example.com/api/journal'),
    env: env(db),
  });
  const empty_body = await empty_response.json();
  assert.deepEqual(empty_body.data, []);

  await createJournalEntry({
    request: json_request('https://example.com/api/journal', { name: 'real journal entry' }),
    env: env(db),
  });
  const response = await listJournalEntries({
    request: new Request('https://example.com/api/journal'),
    env: env(db),
  });
  const body = await response.json();

  assert.deepEqual(body.data.map((entry) => entry.title), ['real journal entry']);
});
