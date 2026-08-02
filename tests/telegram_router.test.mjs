import test from 'node:test';
import assert from 'node:assert/strict';

import { parse_journal_input } from '../functions/_lib/journal_parser.mjs';
import { classify_telegram_route } from '../functions/_lib/telegram_router.mjs';

const now = new Date('2026-06-08T08:15:00.000Z');
const journal_options = { timezone: 'America/Anchorage', now };

test('classifies Telegram command workout finance and journal routes before writes', () => {
  const cases = [
    ['/help', 'command', 'help'],
    ['/testing', 'unknown_command', null],
    ['list today', 'command', 'today'],
    ['/list journal', 'command', 'list'],
    ['/list expenses', 'command', 'list'],
    ['done 1', 'command', 'done'],
    ['delete 1', 'command', 'delete'],
    ['Spent $5 on BS', 'finance', null],
    ['received $100 from Joe', 'finance', null],
    ['Reconcile checking -8.76', 'finance', null],
    ['Borrowed $5 from Mom until Friday', 'finance', null],
    ['I borrowed $5 from Mom for School', 'finance', null],
    ['Workout 3 Saturday at 3pm', 'workout', null],
    ['Do workout #3 Saturday at 3pm', 'workout', null],
    ['Need to test telegram bot at 6pm', 'journal', null],
    ['Chaitone fight at 8pm Bangkok time on Saturday', 'journal', null],
    ['Call with Adam and Jay for GOAT at 7am AZ time', 'journal', null],
    ['Call with Adam and Jay at 7am AZ time for GOAT', 'journal', null],
    ['Run for 90 minutes for fitness', 'journal', null],
    ['Need to respond to Datamoon email tomorrow morning for GOAT', 'journal', null],
  ];

  for (const [input, route, command_kind] of cases) {
    const classified = classify_telegram_route(input);
    assert.equal(classified.route, route, input);
    if (command_kind) assert.equal(classified.command?.kind, command_kind, input);
  }
});

test('route classifier exposes parsed finance and workout summaries', () => {
  const reconciliation = classify_telegram_route('Reconcile checking -8.76');
  assert.equal(reconciliation.route, 'finance');
  assert.equal(reconciliation.parsed.entry_kind, 'reconciliation');
  assert.equal(reconciliation.parsed.amount_cents, -876);

  const expense = classify_telegram_route('Spent $5 on BS');
  assert.equal(expense.route, 'finance');
  assert.equal(expense.parsed.entry_kind, 'expense');
  assert.equal(expense.parsed.amount_cents, 500);
  assert.equal(expense.parsed.description, 'BS');

  const loan = classify_telegram_route('Borrowed $5 from Mom until Friday', journal_options);
  assert.equal(loan.route, 'finance');
  assert.equal(loan.parsed.entry_kind, 'loan');
  assert.equal(loan.parsed.principal_cents, 500);
  assert.equal(loan.parsed.lender, 'Mom');

  const borrowed_income = classify_telegram_route('I borrowed $5 from Mom for School', journal_options);
  assert.equal(borrowed_income.route, 'finance');
  assert.equal(borrowed_income.parsed.entry_kind, 'income');
  assert.equal(borrowed_income.parsed.description, 'Mom');
  assert.deepEqual(borrowed_income.parsed.tags, ['School']);

  const workout = classify_telegram_route('Do workout #3 Saturday at 3pm');
  assert.equal(workout.route, 'workout');
  assert.equal(workout.parsed.workout_number, 3);
  assert.equal(workout.parsed.date_time_text, 'Saturday at 3pm');
});

test('journal route matrix keeps expected event todo and tag parsing', () => {
  const todo = parse_journal_input('Need to test telegram bot at 6pm', journal_options);
  assert.equal(todo.kind, 'entry');
  assert.equal(todo.entry_type, 'todo');
  assert.equal(todo.title, 'test telegram bot');
  assert.equal(todo.due_time, '18:00');

  const bangkok = parse_journal_input('Chaitone fight at 8pm Bangkok time on Saturday', journal_options);
  assert.equal(bangkok.kind, 'entry');
  assert.equal(bangkok.entry_type, 'event');
  assert.equal(bangkok.title, 'Chaitone fight');
  assert.equal(bangkok.source_timezone, 'Asia/Bangkok');
  assert.equal(bangkok.needs_timezone, false);

  const tag_before_time = parse_journal_input('Call with Adam and Jay for GOAT at 7am AZ time', journal_options);
  assert.equal(tag_before_time.entry_type, 'event');
  assert.equal(tag_before_time.title, 'Call with Adam and Jay for GOAT');
  assert.equal(tag_before_time.due_time, '06:00');
  assert.deepEqual(tag_before_time.tags, []);

  const tag_after_time = parse_journal_input('Call with Adam and Jay at 7am AZ time for GOAT', journal_options);
  assert.equal(tag_after_time.entry_type, 'event');
  assert.equal(tag_after_time.title, 'Call with Adam and Jay');
  assert.equal(tag_after_time.due_time, '06:00');
  assert.deepEqual(tag_after_time.tags, ['GOAT']);

  const duration = parse_journal_input('Run for 90 minutes for fitness', journal_options);
  assert.equal(duration.kind, 'entry');
  assert.equal(duration.entry_type, 'event');
  assert.equal(duration.title, 'Run');
  assert.equal(duration.duration_minutes, 90);
  assert.deepEqual(duration.tags, ['fitness']);

  const semantic_time = parse_journal_input('Need to respond to Datamoon email tomorrow morning for GOAT', journal_options);
  assert.equal(semantic_time.entry_type, 'todo');
  assert.equal(semantic_time.title, 'respond to Datamoon email');
  assert.equal(semantic_time.time_abstraction_name, 'morning');
  assert.deepEqual(semantic_time.tags, ['GOAT']);
});

test('Telegram journal parsing preserves post-intent indicators and pre-date for phrases', () => {
  const input = 'Need to schedule Fozzie for Rabies tincture in one month';
  const telegram_options = {
    timezone: 'America/Anchorage',
    now: new Date('2026-08-01T20:00:00.000Z'),
  };

  const route = classify_telegram_route(input, telegram_options);
  assert.equal(route.route, 'journal');

  const parsed = parse_journal_input(input, telegram_options);
  assert.equal(parsed.entry_type, 'todo');
  assert.equal(parsed.title, 'schedule Fozzie for Rabies tincture');
  assert.equal(parsed.due_date, '2026-09-01');
  assert.deepEqual(parsed.tags, []);
});
