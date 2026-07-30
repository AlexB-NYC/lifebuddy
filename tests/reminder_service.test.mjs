import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate_scheduled_at, format_reminder_message, lead_from_custom, REMINDABLE_ENTITY_ADAPTERS } from '../functions/_lib/reminder_service.mjs';

test('default reminder registry defines required leads', () => {
  assert.deepEqual(REMINDABLE_ENTITY_ADAPTERS.journal_entry.default_leads({ kind: 'entry', entry_type: 'todo' }), [0]);
  assert.deepEqual(REMINDABLE_ENTITY_ADAPTERS.journal_entry.default_leads({ kind: 'entry', entry_type: 'event' }), [0]);
  assert.deepEqual(REMINDABLE_ENTITY_ADAPTERS.fitness_scheduled_workout.default_leads({}), [30]);
  assert.deepEqual(REMINDABLE_ENTITY_ADAPTERS.work_shift_template.default_leads({}), [60]);
  assert.deepEqual(REMINDABLE_ENTITY_ADAPTERS.journal_entry.default_leads({ kind: 'note', entry_type: 'event' }), []);
});

test('lead helpers support minutes, hours, and days', () => {
  assert.equal(lead_from_custom(15, 'minutes'), 15);
  assert.equal(lead_from_custom(2, 'hours'), 120);
  assert.equal(lead_from_custom(1, 'days'), 1440);
  assert.throws(() => lead_from_custom(-1, 'minutes'), /non-negative/);
});

test('scheduled_at subtracts lead minutes from UTC anchor', () => {
  assert.equal(calculate_scheduled_at('2026-07-10T15:00:00.000Z', 0), '2026-07-10T15:00:00.000Z');
  assert.equal(calculate_scheduled_at('2026-07-10T15:00:00.000Z', 30), '2026-07-10T14:30:00.000Z');
  assert.equal(calculate_scheduled_at('2026-07-10T15:00:00.000Z', 1440), '2026-07-09T15:00:00.000Z');
});

test('adapters require exact semantic times and handle DST conversion', () => {
  const env = { APP_TIMEZONE: 'America/New_York' };
  assert.equal(REMINDABLE_ENTITY_ADAPTERS.calendar_entry.anchor({ date: '2026-03-08', start_time: null }, env), null);
  assert.equal(REMINDABLE_ENTITY_ADAPTERS.calendar_entry.anchor({ date: '2026-03-08', start_time: '03:30' }, env), '2026-03-08T07:30:00.000Z');
});

test('multi-day event display ranges do not synthesize reminder times', () => {
  const adapter = REMINDABLE_ENTITY_ADAPTERS.journal_entry;
  const env = { APP_TIMEZONE: 'America/Anchorage' };
  assert.equal(adapter.anchor({
    entry_date: '2026-08-08',
    end_date: '2026-08-10',
    start_time: null,
  }, env), null);
});

test('message renderer uses configured timezone labels', () => {
  const adapter = REMINDABLE_ENTITY_ADAPTERS.journal_entry;
  const message = format_reminder_message({
    adapter,
    entity: { title: 'Submit report', entry_type: 'todo' },
    anchor_at: '2026-07-10T19:00:00.000Z',
    timezone: 'America/New_York',
  });
  assert.match(message, /Reminder — Todo: Submit report\./);
  assert.match(message, /Due (today|2026-07-10) at 3:00 PM\./);
});
