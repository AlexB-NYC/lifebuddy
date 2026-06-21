import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { log_platform_event } from '../functions/_lib/platform_logger.mjs';
import { onRequestGet } from '../functions/api/platform-logs/index.js';

function context(db, query = '') {
  return {
    request: new Request(`https://example.com/api/platform-logs${query}`),
    env: { DB: db },
  };
}

async function seed_logs(db, count = 3) {
  for (let index = 1; index <= count; index += 1) {
    await log_platform_event({ DB: db }, {
      request_id: index <= 2 ? 'req_a' : 'req_b',
      level: index === 2 ? 'warn' : 'info',
      source: index === 3 ? 'finance' : 'telegram',
      operation: index === 3 ? 'telegram.finance.matched' : `telegram.step.${index}`,
      message: `Log message ${index}`,
      details: { index },
    });
  }
}

test('GET /api/platform-logs returns logs in expected shape', async () => {
  const db = new FakeD1();
  await seed_logs(db);

  const response = await onRequestGet(context(db));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.success, true);
  assert.equal(body.logs.length, 3);
  assert.equal(body.latest_id, 3);
  assert.deepEqual(body.logs.map((log) => log.id), [1, 2, 3]);
  assert.equal(body.logs[0].details.index, 1);
});

test('GET /api/platform-logs caps limit and filters after_id', async () => {
  const db = new FakeD1();
  await seed_logs(db, 550);

  const capped = await onRequestGet(context(db, '?limit=999'));
  const capped_body = await capped.json();
  assert.equal(capped_body.logs.length, 500);

  const newer = await onRequestGet(context(db, '?after_id=548&limit=10'));
  const newer_body = await newer.json();
  assert.deepEqual(newer_body.logs.map((log) => log.id), [549, 550]);
});

test('GET /api/platform-logs filters by source level request and search', async () => {
  const db = new FakeD1();
  await seed_logs(db);

  const source = await (await onRequestGet(context(db, '?source=finance'))).json();
  assert.deepEqual(source.logs.map((log) => log.source), ['finance']);

  const level = await (await onRequestGet(context(db, '?level=warn'))).json();
  assert.deepEqual(level.logs.map((log) => log.level), ['warn']);

  const request = await (await onRequestGet(context(db, '?request_id=req_b'))).json();
  assert.deepEqual(request.logs.map((log) => log.request_id), ['req_b']);

  const searched = await (await onRequestGet(context(db, '?q=finance.matched'))).json();
  assert.deepEqual(searched.logs.map((log) => log.operation), ['telegram.finance.matched']);
});
