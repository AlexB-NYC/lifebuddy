import test from 'node:test';
import assert from 'node:assert/strict';
import { parse_todo_input } from '../functions/_lib/todo_parser.mjs';

const now = new Date('2026-06-07T12:00:00Z');
const options = { timezone: 'America/Los_Angeles', now };

test('strips common todo prefixes', () => {
  assert.equal(parse_todo_input('remind me to pay rent Friday', options).title, 'pay rent');
  assert.equal(parse_todo_input('I need to call the dentist', options).title, 'call the dentist');
  assert.equal(parse_todo_input('add todo clean the truck', options).title, 'clean the truck');
});

test('extracts tomorrow and time labels', () => {
  const parsed = parse_todo_input('I need to call the dentist tomorrow morning', options);
  assert.equal(parsed.title, 'call the dentist');
  assert.equal(parsed.due_date, '2026-06-08');
  assert.equal(parsed.due_time_label, 'morning');
});

test('extracts upcoming weekday without awkward connector leftovers', () => {
  const parsed = parse_todo_input('finish Iron Rooster changes by Monday', options);
  assert.equal(parsed.title, 'finish Iron Rooster changes');
  assert.equal(parsed.due_date, '2026-06-08');
});

test('extracts next weekday and afternoon label', () => {
  const parsed = parse_todo_input("don't forget to text Sam next Tuesday afternoon", options);
  assert.equal(parsed.title, 'text Sam');
  assert.equal(parsed.due_date, '2026-06-16');
  assert.equal(parsed.due_time_label, 'afternoon');
});

test('handles no-date todos', () => {
  const parsed = parse_todo_input('buy duct tape', options);
  assert.equal(parsed.title, 'buy duct tape');
  assert.equal(parsed.due_date, null);
  assert.equal(parsed.due_time_label, null);
});
