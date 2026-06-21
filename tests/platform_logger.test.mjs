import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import {
  list_platform_logs,
  log_platform_event,
  sanitize_platform_log_details,
} from '../functions/_lib/platform_logger.mjs';

test('platform logger redacts sensitive detail fields recursively', () => {
  const sanitized = sanitize_platform_log_details({
    message_text: 'Need to test parser',
    token: 'abc123',
    nested: {
      authorization: 'Bearer secret',
      cookie: 'session=value',
      api_key: 'key',
      access_key: 'access',
      password: 'password',
      safe: 'visible',
    },
  });

  assert.equal(sanitized.message_text, 'Need to test parser');
  assert.equal(sanitized.token, '[REDACTED]');
  assert.equal(sanitized.nested.authorization, '[REDACTED]');
  assert.equal(sanitized.nested.cookie, '[REDACTED]');
  assert.equal(sanitized.nested.api_key, '[REDACTED]');
  assert.equal(sanitized.nested.access_key, '[REDACTED]');
  assert.equal(sanitized.nested.password, '[REDACTED]');
  assert.equal(sanitized.nested.safe, 'visible');
});

test('platform logger does not throw when D1 insert fails', async () => {
  const original_error = console.error;
  const original_log = console.log;
  console.error = () => {};
  console.log = () => {};
  try {
    const env = {
      DB: {
        prepare() {
          throw new Error('database unavailable');
        },
      },
    };
    await assert.doesNotReject(() => log_platform_event(env, {
      request_id: 'req_test',
      source: 'telegram',
      operation: 'telegram.webhook.received',
      message: 'Received webhook',
      details: { secret: 'hidden' },
    }));
  } finally {
    console.error = original_error;
    console.log = original_log;
  }
});

test('platform logger writes structured logs and parses details', async () => {
  const db = new FakeD1();
  await log_platform_event({ DB: db }, {
    request_id: 'req_1',
    level: 'info',
    source: 'telegram',
    operation: 'telegram.parser.result',
    message: 'Parsed Telegram message',
    user_id: 'default',
    details: { message_text: 'Need to test', token: 'hidden' },
  });

  const logs = await list_platform_logs(db, { limit: 10 });
  assert.equal(logs.length, 1);
  assert.equal(logs[0].request_id, 'req_1');
  assert.equal(logs[0].source, 'telegram');
  assert.equal(logs[0].details.message_text, 'Need to test');
  assert.equal(logs[0].details.token, '[REDACTED]');
});
