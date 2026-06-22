import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/journal/parse.js';

function parse_request(body) {
  return new Request('https://example.com/api/journal/parse', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('parse endpoint returns cleaned title and explicit due time', async () => {
  const response = await onRequestPost({
    request: parse_request({
      text: 'Call GOAT at 7am tomorrow morning',
      now: '2026-06-08T08:15:00.000Z',
    }),
    env: { APP_TIMEZONE: 'America/Anchorage' },
  });

  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.title, 'Call GOAT');
  assert.equal(body.data.due_date, '2026-06-09');
  assert.equal(body.data.due_time, '07:00');
});
