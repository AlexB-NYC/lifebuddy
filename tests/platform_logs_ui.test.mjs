import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clear_log_detail_state,
  is_log_detail_open,
  log_detail_id,
  toggle_log_detail,
} from '../public/js/platform_logs.js';

test('platform log detail state toggles only the selected log', () => {
  clear_log_detail_state();

  assert.equal(toggle_log_detail(101), true);
  assert.equal(is_log_detail_open(101), true);
  assert.equal(is_log_detail_open(102), false);

  assert.equal(toggle_log_detail(102), true);
  assert.equal(is_log_detail_open(101), true);
  assert.equal(is_log_detail_open(102), true);

  assert.equal(toggle_log_detail(101), false);
  assert.equal(is_log_detail_open(101), false);
  assert.equal(is_log_detail_open(102), true);
});

test('platform log detail state persists until explicitly cleared', () => {
  clear_log_detail_state();

  toggle_log_detail('log-a');
  toggle_log_detail('log-b');

  assert.equal(is_log_detail_open('log-a'), true);
  assert.equal(is_log_detail_open('log-b'), true);
  assert.equal(is_log_detail_open('log-c'), false);

  clear_log_detail_state();
  assert.equal(is_log_detail_open('log-a'), false);
  assert.equal(is_log_detail_open('log-b'), false);
});

test('platform log detail ids are stable and DOM-safe', () => {
  assert.equal(log_detail_id(123), 'platform-log-details-123');
  assert.equal(log_detail_id('req:with spaces'), 'platform-log-details-req-with-spaces');
});
