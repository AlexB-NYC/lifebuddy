import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { onRequestPost } from '../functions/api/telegram/webhook.js';

function request(payload, secret = undefined) {
  const headers = { 'content-type': 'application/json' };
  if (secret) headers['X-Telegram-Bot-Api-Secret-Token'] = secret;
  return new Request('https://example.com/api/telegram/webhook', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}

function context(payload, overrides = {}) {
  return {
    request: request(payload, overrides.header_secret),
    env: {
      DB: overrides.db || new FakeD1(),
      TELEGRAM_WEBHOOK_SECRET: 'secret',
      TELEGRAM_ALLOWED_USER_IDS: '123',
      DEFAULT_USER_ID: 'default',
      APP_TIMEZONE: 'America/Los_Angeles',
      ...overrides.env,
    },
  };
}

function message_update(text = 'remind me to pay rent Friday') {
  return {
    update_id: 1000,
    message: {
      message_id: 2000,
      date: 1780833600,
      chat: { id: 3000, type: 'private' },
      from: { id: 123, first_name: 'Alex', username: 'alex' },
      text,
    },
  };
}

test('rejects missing or bad webhook secret', async () => {
  const missing = await onRequestPost(context(message_update()));
  assert.equal(missing.status, 401);

  const bad = await onRequestPost(context(message_update(), { header_secret: 'wrong' }));
  assert.equal(bad.status, 401);
});

test('ignores unsupported update types', async () => {
  const db = new FakeD1();
  const response = await onRequestPost(context({ update_id: 1, edited_message: {} }, { db, header_secret: 'secret' }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.ignored, true);
  assert.equal(db.journal_entries.size, 0);
});

test('rejects unauthorized telegram user', async () => {
  const db = new FakeD1();
  const update = message_update('buy duct tape');
  update.message.from.id = 999;

  const response = await onRequestPost(context(update, { db, header_secret: 'secret' }));

  assert.equal(response.status, 200);
  assert.equal(db.journal_entries.size, 0);
});

test('creates Journal entry for authorized telegram message without bot token', async () => {
  const db = new FakeD1();
  const response = await onRequestPost(context(message_update(), { db, header_secret: 'secret' }));

  assert.equal(response.status, 200);
  assert.equal(db.journal_entries.size, 1);
  assert.equal([...db.journal_entries.values()][0].source, 'telegram');
});

test('telegram webhook writes platform operation logs for message handling', async () => {
  const db = new FakeD1();
  const response = await onRequestPost(context(message_update('Need to test telegram bot at 6pm'), { db, header_secret: 'secret' }));

  assert.equal(response.status, 200);
  const operations = [...db.platform_operation_logs.values()].map((log) => log.operation);
  assert.ok(operations.includes('telegram.webhook.received'));
  assert.ok(operations.includes('telegram.parser.result'));
  assert.ok(operations.includes('telegram.journal.create.success'));
  assert.ok(operations.includes('telegram.send_message.success'));

  const request_ids = new Set([...db.platform_operation_logs.values()].map((log) => log.request_id).filter(Boolean));
  assert.equal(request_ids.size, 1);
});

test('prevents duplicate Journal entry creation for duplicate telegram update', async () => {
  const db = new FakeD1();
  const update = message_update('buy duct tape');

  await onRequestPost(context(update, { db, header_secret: 'secret' }));
  await onRequestPost(context(update, { db, header_secret: 'secret' }));

  assert.equal(db.journal_entries.size, 1);
});
