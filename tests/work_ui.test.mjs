import assert from 'node:assert/strict';
import test from 'node:test';

import {
  effective_shift_job_title,
  has_shift_job_title_override,
  work_shift_label,
} from '../public/js/work.js';

test('Work shift job title helpers tolerate null add-mode templates', () => {
  assert.equal(has_shift_job_title_override(null), false);
  assert.equal(effective_shift_job_title(null), '');
  assert.doesNotThrow(() => work_shift_label(null));
});

test('Work shift labels use effective job title and omit missing title cleanly', () => {
  assert.equal(work_shift_label({
    start_time: '08:00',
    end_time: '16:00',
    employer_name: 'ACME',
    effective_job_title: 'Server',
  }), '8:00 AM-4:00 PM ACME - Server');

  assert.equal(work_shift_label({
    start_time: '08:00',
    end_time: '16:00',
    employer_name: 'ACME',
  }), '8:00 AM-4:00 PM ACME');
});
