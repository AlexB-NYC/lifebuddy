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

test('parse endpoint returns an inclusive multi-day event range', async () => {
  const response = await onRequestPost({
    request: parse_request({
      text: 'Packrafting trip from Aug 8 to Aug 10',
      now: '2026-07-30T18:00:00.000Z',
    }),
    env: { APP_TIMEZONE: 'America/Anchorage' },
  });

  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.title, 'Packrafting trip');
  assert.equal(body.data.entry_date, '2026-08-08');
  assert.equal(body.data.end_date, '2026-08-10');
  assert.equal(body.data.start_time, null);
});

test('parse endpoint rejects an explicitly reversed date range', async () => {
  const response = await onRequestPost({
    request: parse_request({
      text: 'Trip from Aug 10, 2026 to Aug 8, 2026',
      now: '2026-07-30T18:00:00.000Z',
    }),
    env: { APP_TIMEZONE: 'America/Anchorage' },
  });

  const body = await response.json();
  assert.equal(response.status, 400);
  assert.match(body.error, /end date.*before|on or after/i);
});
