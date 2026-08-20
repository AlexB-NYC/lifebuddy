import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { journal_api } from '../public/js/api.js';

test('client API failures expose request context without logging request bodies', async () => {
  const original_fetch = globalThis.fetch;
  const original_console_error = console.error;
  const logs = [];
  globalThis.fetch = async () => ({
    ok: false,
    status: 503,
    json: async () => ({ success: false, error: 'Database unavailable' }),
  });
  console.error = (...args) => logs.push(args);

  try {
    await assert.rejects(
      () => journal_api.create({ title: 'private request content' }),
      (error) => {
        assert.equal(error.status, 503);
        assert.equal(error.request_method, 'POST');
        assert.equal(error.request_path, '/api/journal');
        return true;
      },
    );
  } finally {
    globalThis.fetch = original_fetch;
    console.error = original_console_error;
  }

  assert.equal(logs.length, 1);
  assert.equal(logs[0][0], '[lifebuddy:api]');
  assert.equal(logs[0][1], 'Request failed');
  assert.deepEqual(logs[0][2], {
    method: 'POST',
    path: '/api/journal',
    status: 503,
    message: 'Database unavailable',
  });
  assert.doesNotMatch(JSON.stringify(logs), /private request content/);
});

test('successful sync recovery clears only the stale sync error and failures log their phase', async () => {
  const source = await readFile(new URL('../public/js/app.js', import.meta.url), 'utf8');

  assert.match(source, /startsWith\('Unable to sync local cache:'\)/);
  assert.match(source, /status\.textContent = ''/);
  assert.match(source, /clear_sync_error\(\)/);
  assert.match(source, /\[lifebuddy:sync\]/);
  assert.match(source, /phase: sync_phase/);
  assert.match(source, /request_path: error\.request_path \|\| null/);
});
