import test from 'node:test';
import assert from 'node:assert/strict';
import { classify_entry_type, parse_journal_input } from '../functions/_lib/journal_parser.mjs';

const now = new Date('2026-06-07T12:00:00Z');
const options = { timezone: 'America/Los_Angeles', now };
const alaska_now = new Date('2026-06-08T08:15:00.000Z');
const alaska_options = { timezone: 'America/Anchorage', now: alaska_now };

test('strips common Journal entry prefixes', () => {
  assert.equal(parse_journal_input('remind me to pay rent Friday', options).title, 'pay rent');
  assert.equal(parse_journal_input('I need to call the dentist', options).title, 'call the dentist');
  assert.equal(parse_journal_input('add entry clean the truck', options).title, 'clean the truck');
});

test('locks To-Do intent after the first indicator', () => {
  const parsed = parse_journal_input('Need to schedule Fozzie for Rabies tincture in one month', {
    timezone: 'America/Anchorage',
    now: new Date('2026-08-01T20:00:00.000Z'),
  });

  assert.equal(parsed.kind, 'entry');
  assert.equal(parsed.entry_type, 'todo');
  assert.equal(parsed.title, 'schedule Fozzie for Rabies tincture');
  assert.equal(parsed.due_date, '2026-09-01');
  assert.deepEqual(parsed.tags, []);
});

test('classifies To-Do intent phrases separately from regular events', () => {
  const todo_inputs = [
    'Need to submit taxes by Friday at 5pm',
    'I need to call mom tomorrow',
    'Remind me to take out trash tonight',
    'Reminder to check the oven in 20 minutes',
    "Don't forget to send the invoice by 9am tomorrow",
  ];
  for (const input of todo_inputs) {
    const parsed = parse_journal_input(input, options);
    assert.equal(classify_entry_type(input), 'todo', input);
    assert.equal(parsed.kind, 'entry', input);
    assert.equal(parsed.entry_type, 'todo', input);
  }

  const event_inputs = [
    'Dentist Tuesday at 2pm',
    'Dinner with Sam Friday at 7pm',
    'Flight to Denver Saturday 9am',
  ];
  for (const input of event_inputs) {
    const parsed = parse_journal_input(input, options);
    assert.equal(classify_entry_type(input), 'event', input);
    assert.equal(parsed.kind, 'entry', input);
    assert.equal(parsed.entry_type, 'event', input);
  }
});

test('parses general To-Dos without default date or morning abstraction', () => {
  const parsed = parse_journal_input('Need to call Mom', options);
  assert.equal(parsed.kind, 'entry');
  assert.equal(parsed.entry_type, 'todo');
  assert.equal(parsed.title, 'call Mom');
  assert.equal(parsed.entry_date, null);
  assert.equal(parsed.due_date, null);
  assert.equal(parsed.start_time, null);
  assert.equal(parsed.due_time, null);
  assert.equal(parsed.duration_minutes, null);
  assert.equal(parsed.due_start_time, null);
  assert.equal(parsed.due_duration_minutes, null);
  assert.equal(parsed.start_at, null);
  assert.equal(parsed.end_at, null);
  assert.equal(parsed.time_abstraction_id, null);
  assert.equal(parsed.time_abstraction_name, null);

  const cases = [
    ['I need to call the dentist', 'call the dentist'],
    ['Remind me to renew passport', 'renew passport'],
    ['Remember to pack lunch', 'pack lunch'],
    ["Don't forget to text Sam", 'text Sam'],
    ['todo clean garage', 'clean garage'],
  ];
  for (const [input, title] of cases) {
    const todo = parse_journal_input(input, options);
    assert.equal(todo.kind, 'entry', input);
    assert.equal(todo.entry_type, 'todo', input);
    assert.equal(todo.title, title, input);
    assert.equal(todo.entry_date, null, input);
    assert.equal(todo.time_abstraction_name, null, input);
  }
});

test('preserves temporal To-Do parsing for dates times durations ranges and abstractions', () => {
  const dated = parse_journal_input('Need to call Mom tomorrow', options);
  assert.equal(dated.kind, 'entry');
  assert.equal(dated.entry_type, 'todo');
  assert.equal(dated.title, 'call Mom');
  assert.equal(dated.due_date, '2026-06-08');
  assert.equal(dated.due_time, null);
  assert.equal(dated.time_abstraction_name, null);

  const timed = parse_journal_input('Need to call Mom at 11am', options);
  assert.equal(timed.due_date, '2026-06-07');
  assert.equal(timed.due_time, '11:00');

  const abstracted = parse_journal_input('Need to call Mom tomorrow morning', options);
  assert.equal(abstracted.due_date, '2026-06-08');
  assert.equal(abstracted.due_time, 'morning');
  assert.equal(abstracted.time_abstraction_name, 'morning');
  assert.equal(abstracted.due_start_time, '09:00');

  const duration = parse_journal_input('Need to call Mom for 20 minutes', options);
  assert.equal(duration.due_date, '2026-06-07');
  assert.equal(duration.duration_minutes, 20);

  const range = parse_journal_input('Need to call Mom from 2pm to 3pm', options);
  assert.equal(range.due_date, '2026-06-07');
  assert.equal(range.start_time, '14:00');
  assert.equal(range.end_time, '15:00');
  assert.equal(range.duration_minutes, 60);
});


test('parses deterministic relative calendar and elapsed To-Do offsets', () => {
  const relative_options = { timezone: 'America/Los_Angeles', now: new Date('2026-07-14T06:30:00.000Z') };
  const cases = [
    ['Need to do something in 10 days', 'do something', '2026-07-23', null, []],
    ['Need to do something 10 days from now.', 'do something', '2026-07-23', null, []],
    ['Need to do something in one day', 'do something', '2026-07-14', null, []],
    ['Need to do something in 2 weeks', 'do something', '2026-07-27', null, []],
    ['Need to do something in one month', 'do something', '2026-08-13', null, []],
    ['Need to do something a month from now', 'do something', '2026-08-13', null, []],
    ['Need to do something day after tomorrow', 'do something', '2026-07-15', null, []],
    ['Need to do something the day after tomorrow for errands', 'do something', '2026-07-15', null, ['errands']],
    ['Need to do something in 10 days at 3pm', 'do something', '2026-07-23', '15:00', []],
    ['Need to do something for GOAT in 10 days', 'do something for GOAT', '2026-07-23', null, []],
    ['Need to do something in 10 days for GOAT', 'do something', '2026-07-23', null, ['GOAT']],
  ];

  for (const [input, title, date, time, tags] of cases) {
    const parsed = parse_journal_input(input, relative_options);
    assert.equal(parsed.kind, 'entry', input);
    assert.equal(parsed.entry_type, 'todo', input);
    assert.equal(parsed.title, title, input);
    assert.equal(parsed.entry_date, date, input);
    assert.equal(parsed.start_time, time, input);
    assert.equal(parsed.duration_minutes, null, input);
    assert.deepEqual(parsed.tags, tags, input);
  }

  const elapsed_cases = [
    ['Need to do something in 3 hours', '2026-07-14', '02:30', '2026-07-14T09:30:00.000Z', []],
    ['Need to do something in 45 minutes', '2026-07-14', '00:15', '2026-07-14T07:15:00.000Z', []],
    ['Need to do something in 1 hour 30 minutes', '2026-07-14', '01:00', '2026-07-14T08:00:00.000Z', []],
    ['Need to do something in 3 hours for GOAT', '2026-07-14', '02:30', '2026-07-14T09:30:00.000Z', ['GOAT']],
  ];

  for (const [input, date, time, utc, tags] of elapsed_cases) {
    const parsed = parse_journal_input(input, relative_options);
    assert.equal(parsed.title, 'do something', input);
    assert.equal(parsed.entry_date, date, input);
    assert.equal(parsed.start_time, time, input);
    assert.equal(parsed.due_at_utc, utc, input);
    assert.equal(parsed.duration_minutes, null, input);
    assert.equal(parsed.needs_meridiem, false, input);
    assert.match(parsed.source_time_text, /in \d|in one|in 1/, input);
    assert.deepEqual(parsed.tags, tags, input);
    assert.doesNotMatch(parsed.parser_warnings.join(' '), /No date supplied/i, input);
  }
});

test('clamps relative calendar months at the end of shorter months', () => {
  const parsed = parse_journal_input('Need to renew registration one month from now', {
    timezone: 'America/Anchorage',
    now: new Date('2026-01-31T20:00:00.000Z'),
  });

  assert.equal(parsed.title, 'renew registration');
  assert.equal(parsed.due_date, '2026-02-28');
});

test('handles relative offset DST and meridiem boundaries', () => {
  const elapsed = parse_journal_input('Need to do something in 2 hours', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-03-08T09:30:00.000Z'),
  });
  assert.equal(elapsed.entry_date, '2026-03-08');
  assert.equal(elapsed.start_time, '04:30');
  assert.equal(elapsed.due_at_utc, '2026-03-08T11:30:00.000Z');

  const calendar = parse_journal_input('Need to do something in 1 day', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-03-08T07:30:00.000Z'),
  });
  assert.equal(calendar.entry_date, '2026-03-08');
  assert.equal(calendar.start_time, null);

  const ambiguous = parse_journal_input('Need to do something day after tomorrow at 9', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-07-14T06:30:00.000Z'),
  });
  assert.equal(ambiguous.title, 'do something');
  assert.equal(ambiguous.entry_date, '2026-07-15');
  assert.equal(ambiguous.start_time, null);
  assert.equal(ambiguous.needs_meridiem, true);
});

test('extracts tomorrow and time labels', () => {
  const parsed = parse_journal_input('I need to call the dentist tomorrow morning', options);
  assert.equal(parsed.title, 'call the dentist');
  assert.equal(parsed.due_date, '2026-06-08');
  assert.equal(parsed.due_time, 'morning');
  assert.equal(parsed.due_time_label, 'morning');
  assert.equal(parsed.time_abstraction_name, 'morning');
  assert.equal(parsed.due_start_time, '09:00');
  assert.equal(parsed.due_duration_minutes, 180);
  assert.equal(parsed.needs_meridiem, false);
});

test('parses configured time abstractions without AM/PM clarification', () => {
  const parsed = parse_journal_input('Need to respond to Datamoon email tomorrow morning for GOAT', alaska_options);
  assert.equal(parsed.title, 'respond to Datamoon email');
  assert.equal(parsed.due_date, '2026-06-09');
  assert.equal(parsed.due_time, 'morning');
  assert.equal(parsed.time_abstraction_name, 'morning');
  assert.equal(parsed.due_start_time, '09:00');
  assert.equal(parsed.due_duration_minutes, 180);
  assert.equal(parsed.needs_meridiem, false);
  assert.deepEqual(parsed.tags, ['GOAT']);

  const lunch = parse_journal_input('Need to pack lunch tomorrow lunchtime', alaska_options);
  assert.equal(lunch.title, 'pack lunch');
  assert.equal(lunch.due_date, '2026-06-09');
  assert.equal(lunch.due_time, 'lunch');
  assert.equal(lunch.time_abstraction_name, 'lunch');
  assert.equal(lunch.due_start_time, '12:00');
  assert.equal(lunch.due_duration_minutes, 60);
});

test('custom time abstraction aliases are recognized for future parsing', () => {
  const parsed = parse_journal_input('Review notes tomorrow travel time', {
    ...alaska_options,
    time_abstractions: [
      {
        id: 'commute-id',
        name: 'commute',
        aliases: ['commute', 'travel time'],
        start_time: '08:00',
        duration_minutes: 45,
        is_enabled: true,
      },
    ],
  });

  assert.equal(parsed.title, 'Review notes');
  assert.equal(parsed.due_date, '2026-06-09');
  assert.equal(parsed.due_time, 'commute');
  assert.equal(parsed.time_abstraction_id, 'commute-id');
  assert.equal(parsed.time_abstraction_name, 'commute');
  assert.equal(parsed.due_start_time, '08:00');
  assert.equal(parsed.due_duration_minutes, 45);
});

test('extracts upcoming weekday without awkward connector leftovers', () => {
  const parsed = parse_journal_input('finish Iron Rooster changes by Monday', options);
  assert.equal(parsed.title, 'finish Iron Rooster changes');
  assert.equal(parsed.due_date, '2026-06-08');
});

test('extracts next weekday and afternoon label', () => {
  const parsed = parse_journal_input("don't forget to text Sam next Tuesday afternoon", options);
  assert.equal(parsed.title, 'text Sam');
  assert.equal(parsed.due_date, '2026-06-09');
  assert.equal(parsed.due_time_label, 'afternoon');
});

test('handles no-date notes', () => {
  const parsed = parse_journal_input('buy duct tape', options);
  assert.equal(parsed.title, 'buy duct tape');
  assert.equal(parsed.due_date, '2026-06-07');
  assert.equal(parsed.due_time_label, null);
});

test('parses tomorrow abbreviations and removes consumed tokens from titles', () => {
  const cases = [
    ['buy groceries tomorrow', 'buy groceries'],
    ['buy groceries tmrw', 'buy groceries'],
    ['buy groceries tmr', 'buy groceries'],
    ['buy groceries tmw', 'buy groceries'],
  ];

  for (const [input, expected_title] of cases) {
    const parsed = parse_journal_input(input, options);
    assert.equal(parsed.title, expected_title, input);
    assert.equal(parsed.due_date, '2026-06-08', input);
    assert.equal(parsed.due_time, null, input);
  }
});

test('parses explicit dates without requiring explicit times', () => {
  const month = parse_journal_input('buy trail snacks July 15', options);
  assert.equal(month.title, 'buy trail snacks');
  assert.equal(month.due_date, '2026-07-15');
  assert.equal(month.due_time, null);

  const numeric = parse_journal_input('renew tabs 7/15', options);
  assert.equal(numeric.title, 'renew tabs');
  assert.equal(numeric.due_date, '2026-07-15');
  assert.equal(numeric.due_time, null);
});

test('parses strict inclusive explicit date ranges as one untimed event', () => {
  const range_options = {
    timezone: 'America/Anchorage',
    now: new Date('2026-07-30T19:14:00.000Z'),
  };
  const parsed = parse_journal_input('Packrafting trip from Aug 8 to Aug 10', range_options);

  assert.equal(parsed.kind, 'entry');
  assert.equal(parsed.entry_type, 'event');
  assert.equal(parsed.title, 'Packrafting trip');
  assert.equal(parsed.entry_date, '2026-08-08');
  assert.equal(parsed.due_date, '2026-08-08');
  assert.equal(parsed.end_date, '2026-08-10');
  assert.equal(parsed.start_time, null);
  assert.equal(parsed.end_time, null);
  assert.equal(parsed.duration_minutes, null);
  assert.equal(parsed.due_time, null);
  assert.equal(parsed.start_at, null);
  assert.equal(parsed.end_at, null);
  assert.equal(parsed.needs_meridiem, false);
  assert.equal(parsed.needs_timezone, false);
});

test('parses named numeric and ISO explicit date range forms', () => {
  const range_options = {
    timezone: 'America/Anchorage',
    now: new Date('2026-07-30T19:14:00.000Z'),
  };
  const cases = [
    ['Trip from August 8th, 2026 to August 10th, 2026', '2026-08-08', '2026-08-10'],
    ['Trip from 8/8/26 to 8/10/26', '2026-08-08', '2026-08-10'],
    ['Trip from 8-8 to 8-10', '2026-08-08', '2026-08-10'],
    ['Trip from 2026-08-08 to 2026-08-10', '2026-08-08', '2026-08-10'],
  ];

  for (const [input, entry_date, end_date] of cases) {
    const parsed = parse_journal_input(input, range_options);
    assert.equal(parsed.title, 'Trip', input);
    assert.equal(parsed.entry_date, entry_date, input);
    assert.equal(parsed.end_date, end_date, input);
  }
});

test('resolves omitted date-range years in the configured timezone and relative to the start', () => {
  const alaska_late_evening = {
    timezone: 'America/Anchorage',
    now: new Date('2026-07-31T07:30:00.000Z'),
  };
  const local_today = parse_journal_input('Trip from Jul 30 to Aug 1', alaska_late_evening);
  assert.equal(local_today.entry_date, '2026-07-30');
  assert.equal(local_today.end_date, '2026-08-01');

  const year_rollover = parse_journal_input('Trip from Dec 30 to Jan 2', alaska_late_evening);
  assert.equal(year_rollover.entry_date, '2026-12-30');
  assert.equal(year_rollover.end_date, '2027-01-02');

  const passed_range = parse_journal_input('Trip from Jul 1 to Jul 3', alaska_late_evening);
  assert.equal(passed_range.entry_date, '2027-07-01');
  assert.equal(passed_range.end_date, '2027-07-03');

  const explicit_end_year = parse_journal_input('Trip from Aug 8 to Aug 10 2027', alaska_late_evening);
  assert.equal(explicit_end_year.entry_date, '2027-08-08');
  assert.equal(explicit_end_year.end_date, '2027-08-10');

  const explicit_end_year_rollover = parse_journal_input('Trip from Dec 30 to Jan 2 2027', alaska_late_evening);
  assert.equal(explicit_end_year_rollover.entry_date, '2026-12-30');
  assert.equal(explicit_end_year_rollover.end_date, '2027-01-02');
});

test('chooses the rollover year before validating an omitted-year leap day', () => {
  const parsed = parse_journal_input('Trip from Dec 30 to Feb 29', {
    timezone: 'America/Anchorage',
    now: new Date('2027-07-30T19:14:00.000Z'),
  });

  assert.equal(parsed.entry_date, '2027-12-30');
  assert.equal(parsed.end_date, '2028-02-29');
});

test('rejects an explicitly reversed date range', () => {
  assert.throws(
    () => parse_journal_input('Trip from Aug 10, 2026 to Aug 8, 2026', options),
    /End date must be on or after start date/,
  );
  assert.throws(
    () => parse_journal_input('Trip from Feb 30, 2027 to Mar 2, 2027', options),
    /valid dates for the event range/,
  );
});

test('rejects To-Do intent for explicit date ranges', () => {
  assert.throws(
    () => parse_journal_input('Remind me to packraft from Aug 8 to Aug 10', {
      timezone: 'America/Anchorage',
      now: new Date('2026-07-30T19:14:00.000Z'),
    }),
    /Only events can have an end date/,
  );
});

test('rejects true multi-day ranges with trailing temporal clauses', () => {
  const range_options = {
    timezone: 'America/Anchorage',
    now: new Date('2026-07-30T19:14:00.000Z'),
  };
  const cases = [
    'Trip from Aug 8 to Aug 10 at 9am',
    'Trip from Aug 8 to Aug 10 from 9am to 10am',
    'Trip from Aug 8 to Aug 10 for 2 hours',
    'Trip from Aug 8 to Aug 10 morning',
  ];

  for (const input of cases) {
    assert.throws(
      () => parse_journal_input(input, range_options),
      /Multi-day events cannot have a time or duration/,
      input,
    );
  }
});

test('keeps trailing tags after an explicit date range', () => {
  const parsed = parse_journal_input('Packrafting trip from Aug 8 to Aug 10 for outdoors, personal', {
    timezone: 'America/Anchorage',
    now: new Date('2026-07-30T19:14:00.000Z'),
  });

  assert.equal(parsed.title, 'Packrafting trip');
  assert.equal(parsed.entry_date, '2026-08-08');
  assert.equal(parsed.end_date, '2026-08-10');
  assert.deepEqual(parsed.tags, ['outdoors', 'personal']);
});

test('explicit date ranges do not change existing clock-range parsing', () => {
  const parsed = parse_journal_input('Meeting Friday from 2pm to 3pm for work', options);

  assert.equal(parsed.title, 'Meeting');
  assert.equal(parsed.entry_date, '2026-06-12');
  assert.equal(parsed.end_date, null);
  assert.equal(parsed.start_time, '14:00');
  assert.equal(parsed.end_time, '15:00');
  assert.equal(parsed.duration_minutes, 60);
  assert.deepEqual(parsed.tags, ['work']);
});

test('parses weekday abbreviations and keeps bare today weekday on today', () => {
  const today = parse_journal_input('call Adam Sunday', options);
  assert.equal(today.title, 'call Adam');
  assert.equal(today.due_date, '2026-06-07');

  const abbreviation = parse_journal_input('buy groceries Tues', options);
  assert.equal(abbreviation.title, 'buy groceries');
  assert.equal(abbreviation.due_date, '2026-06-09');

  const alternate = parse_journal_input('wash truck Thurs', options);
  assert.equal(alternate.title, 'wash truck');
  assert.equal(alternate.due_date, '2026-06-11');

  const abbreviated_with_time = parse_journal_input('Flight Sat 9am', options);
  assert.equal(abbreviated_with_time.title, 'Flight');
  assert.equal(abbreviated_with_time.due_date, '2026-06-13');
  assert.equal(abbreviated_with_time.due_time, '09:00');
});

test('parses next weekday strictly after today', () => {
  const sunday_now = parse_journal_input('call Adam next Monday', options);
  assert.equal(sunday_now.title, 'call Adam');
  assert.equal(sunday_now.due_date, '2026-06-08');

  const monday_now = parse_journal_input('call Adam next Monday', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-06-08T12:00:00Z'),
  });
  assert.equal(monday_now.title, 'call Adam');
  assert.equal(monday_now.due_date, '2026-06-15');
});

test('extracts explicit local time and assumes today when still future', () => {
  const parsed = parse_journal_input('Call ex machina at 11am', alaska_options);
  assert.equal(parsed.title, 'Call ex machina');
  assert.equal(parsed.due_date, '2026-06-08');
  assert.equal(parsed.due_time, '11:00');
  assert.match(parsed.parser_warnings.join(' '), /assumed today/i);
});

test('extracts explicit tomorrow local time and cleans broad time label', () => {
  const parsed = parse_journal_input('Call GOAT at 7am tomorrow morning', alaska_options);
  assert.equal(parsed.title, 'Call GOAT');
  assert.equal(parsed.due_date, '2026-06-09');
  assert.equal(parsed.due_time, '07:00');
  assert.equal(parsed.due_time_label, 'morning');
});

test('cleans scheduling sentence and Alaska timezone phrase', () => {
  const parsed = parse_journal_input('I have a call tomorrow with GOAT at 7am, Alaska time', alaska_options);
  assert.equal(parsed.title, 'call with GOAT');
  assert.equal(parsed.due_date, '2026-06-09');
  assert.equal(parsed.due_time, '07:00');
  assert.equal(parsed.source_timezone, 'America/Anchorage');
});

test('converts NY time to app timezone', () => {
  const parsed = parse_journal_input('I have a call with Ex Machina at 3pm NY time', alaska_options);
  assert.equal(parsed.title, 'call with Ex Machina');
  assert.equal(parsed.due_date, '2026-06-08');
  assert.equal(parsed.due_time, '11:00');
  assert.equal(parsed.source_timezone, 'America/New_York');
  assert.equal(parsed.time_was_converted, true);
});

test('deduplicates equivalent multiple time mentions without conflict warning', () => {
  const parsed = parse_journal_input('I have a call with Ex Machina at 3pm NY time, 11am Alaska time', alaska_options);
  assert.equal(parsed.title, 'call with Ex Machina');
  assert.equal(parsed.due_date, '2026-06-08');
  assert.equal(parsed.due_time, '11:00');
  assert.equal(parsed.source_timezone, 'America/Anchorage');
  assert.equal(parsed.parser_warnings.some((warning) => /conflict/i.test(warning)), false);
});

test('interprets voice typo do at as due at', () => {
  const parsed = parse_journal_input('Call ex machina do at 11am', alaska_options);
  assert.equal(parsed.title, 'Call ex machina');
  assert.equal(parsed.due_date, '2026-06-08');
  assert.equal(parsed.due_time, '11:00');
  assert.match(parsed.parser_warnings.join(' '), /do at/i);
});

test('preserves weekday Journal entry behavior with explicit time', () => {
  const parsed = parse_journal_input('remind me to pay rent Friday at 5pm', alaska_options);
  assert.equal(parsed.title, 'pay rent');
  assert.equal(parsed.due_date, '2026-06-12');
  assert.equal(parsed.due_time, '17:00');
});

test('assumes tomorrow when no-date time has passed today', () => {
  const parsed = parse_journal_input('call Bob at 11am', {
    timezone: 'America/Anchorage',
    now: new Date('2026-06-08T22:00:00.000Z'),
  });
  assert.equal(parsed.due_date, '2026-06-09');
  assert.equal(parsed.due_time, '11:00');
  assert.match(parsed.parser_warnings.join(' '), /assumed tomorrow/i);
});

test('extracts 24-hour time', () => {
  const parsed = parse_journal_input('submit report tomorrow at 15:30', alaska_options);
  assert.equal(parsed.title, 'submit report');
  assert.equal(parsed.due_date, '2026-06-09');
  assert.equal(parsed.due_time, '15:30');
});

test('ambiguous time with implied today resolves to next occurrence in source timezone', () => {
  const parsed = parse_journal_input('Call with Will at 4:30 New York time for ex machina', {
    timezone: 'America/Anchorage',
    now: new Date('2026-06-10T17:54:00.000Z'),
  });

  assert.equal(parsed.title, 'Call with Will');
  assert.equal(parsed.due_date, '2026-06-10');
  assert.equal(parsed.due_time, '12:30');
  assert.equal(parsed.source_timezone, 'America/New_York');
  assert.deepEqual(parsed.tags, ['ex machina']);
  assert.equal(parsed.needs_meridiem, false);
});

test('ambiguous time with explicit today resolves to next occurrence', () => {
  const parsed = parse_journal_input('call Bob today at 9', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-06-10T17:00:00.000Z'),
  });

  assert.equal(parsed.title, 'call Bob');
  assert.equal(parsed.due_date, '2026-06-10');
  assert.equal(parsed.due_time, '21:00');
  assert.equal(parsed.needs_meridiem, false);
});

test('ambiguous time for a non-today date requests meridiem clarification', () => {
  const parsed = parse_journal_input('call Bob tomorrow at 9', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-06-10T17:00:00.000Z'),
  });

  assert.equal(parsed.title, 'call Bob');
  assert.equal(parsed.due_date, '2026-06-11');
  assert.equal(parsed.due_time, null);
  assert.equal(parsed.needs_meridiem, true);
  assert.equal(parsed.ambiguous_time.hour12, 9);
  assert.equal(parsed.ambiguous_time.source_date, '2026-06-11');
});

test('explicit meridiem and 24-hour times do not request clarification', () => {
  const explicit = parse_journal_input('call Bob tomorrow at 4:30pm', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-06-10T17:00:00.000Z'),
  });
  assert.equal(explicit.due_time, '16:30');
  assert.equal(explicit.needs_meridiem, false);

  const military = parse_journal_input('call Bob tomorrow at 16:30', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-06-10T17:00:00.000Z'),
  });
  assert.equal(military.due_time, '16:30');
  assert.equal(military.needs_meridiem, false);
});

test('parses compact and spaced AM/PM marker variants', () => {
  const cases = [
    ['9:30a', '09:30'],
    ['9:30p', '21:30'],
    ['9:30A', '09:30'],
    ['9:30P', '21:30'],
    ['9:30am', '09:30'],
    ['9:30pm', '21:30'],
    ['9:30 AM', '09:30'],
    ['9:30 PM', '21:30'],
    ['9:30 a.m.', '09:30'],
    ['9:30 p.m.', '21:30'],
    ['9:30 a.m', '09:30'],
    ['9:30 p.m', '21:30'],
    ['9:30 a. m.', '09:30'],
    ['9:30 p. m.', '21:30'],
    ['9a', '09:00'],
    ['9p', '21:00'],
    ['9 A', '09:00'],
    ['9 P', '21:00'],
    ['9 am', '09:00'],
    ['9 pm', '21:00'],
  ];

  for (const [input_time, expected_time] of cases) {
    const parsed = parse_journal_input(`call Bob tomorrow at ${input_time}`, alaska_options);
    assert.equal(parsed.title, 'call Bob', input_time);
    assert.equal(parsed.due_date, '2026-06-09', input_time);
    assert.equal(parsed.due_time, expected_time, input_time);
    assert.equal(parsed.needs_meridiem, false, input_time);
  }
});

test('natural meridiem phrases resolve ambiguous 12-hour times', () => {
  const cases = [
    ['9:30 in the morning', '09:30'],
    ['9:30 morning', '09:30'],
    ['9:30 tomorrow morning', '09:30'],
    ['9:30 in the afternoon', '21:30'],
    ['9:30 afternoon', '21:30'],
    ['9:30 in the evening', '21:30'],
    ['9:30 evening', '21:30'],
    ['9:30 at night', '21:30'],
    ['12:15 at night', '00:15'],
    ['12:15 in the afternoon', '12:15'],
  ];

  for (const [input_time, expected_time] of cases) {
    const parsed = parse_journal_input(`call Bob tomorrow at ${input_time}`, alaska_options);
    assert.equal(parsed.title, 'call Bob', input_time);
    assert.equal(parsed.due_date, '2026-06-09', input_time);
    assert.equal(parsed.due_time, expected_time, input_time);
    assert.equal(parsed.needs_meridiem, false, input_time);
  }
});

test('natural meridiem phrases are removed from titles', () => {
  const morning = parse_journal_input('Call Adam at 9:30 in the morning on Saturday', alaska_options);
  assert.equal(morning.title, 'Call Adam');
  assert.equal(morning.due_date, '2026-06-13');
  assert.equal(morning.due_time, '09:30');
  assert.equal(morning.needs_meridiem, false);

  const night = parse_journal_input('Call Adam at 9:30 at night for GOAT', alaska_options);
  assert.equal(night.title, 'Call Adam');
  assert.equal(night.due_time, '21:30');
  assert.deepEqual(night.tags, ['GOAT']);
});

test('extracts noon and midnight', () => {
  const lunch = parse_journal_input('lunch with Sam tomorrow at noon', alaska_options);
  assert.equal(lunch.title, 'lunch with Sam');
  assert.equal(lunch.due_date, '2026-06-09');
  assert.equal(lunch.due_time, '12:00');

  const maintenance = parse_journal_input('server maintenance Friday at midnight', alaska_options);
  assert.equal(maintenance.title, 'server maintenance');
  assert.equal(maintenance.due_date, '2026-06-12');
  assert.equal(maintenance.due_time, '00:00');
});

test('does not parse Midnight Sun in an event title as a time and weekday', () => {
  const parsed = parse_journal_input('Midnight Sun Tour at 9pm', {
    timezone: 'America/Anchorage',
    now: new Date('2026-07-30T19:14:00.000Z'),
  });

  assert.equal(parsed.title, 'Midnight Sun Tour');
  assert.equal(parsed.due_date, '2026-07-30');
  assert.equal(parsed.due_time, '21:00');
  assert.equal(parsed.parser_warnings.some((warning) => /conflict/i.test(warning)), false);
});

test('extracts explicit month date', () => {
  const parsed = parse_journal_input('file taxes June 12 at 5pm', alaska_options);
  assert.equal(parsed.title, 'file taxes');
  assert.equal(parsed.due_date, '2026-06-12');
  assert.equal(parsed.due_time, '17:00');
});

test('extracts numeric and ISO dates', () => {
  const numeric = parse_journal_input('renew tabs 6/12 at 9am', alaska_options);
  assert.equal(numeric.title, 'renew tabs');
  assert.equal(numeric.due_date, '2026-06-12');
  assert.equal(numeric.due_time, '09:00');

  const iso = parse_journal_input('renew insurance 2026-06-12 at 15:00', alaska_options);
  assert.equal(iso.title, 'renew insurance');
  assert.equal(iso.due_date, '2026-06-12');
  assert.equal(iso.due_time, '15:00');
});

test('extracts M-D dates used by Telegram workout scheduling', () => {
  const parser_options = {
    timezone: 'America/Anchorage',
    now: new Date('2026-07-30T14:53:00.000Z'),
  };
  const cases = [
    ['on 8-12 at 2pm', '2026-08-12', '14:00'],
    ['at 8am on 8-15', '2026-08-15', '08:00'],
    ['on 1-15 at 8am', '2027-01-15', '08:00'],
    ['on 8-12-27 at 2pm', '2027-08-12', '14:00'],
  ];

  for (const [input, expected_date, expected_time] of cases) {
    const parsed = parse_journal_input(input, parser_options);
    assert.equal(parsed.due_date, expected_date, input);
    assert.equal(parsed.due_time, expected_time, input);
    assert.doesNotMatch(parsed.parser_warnings.join(' '), /No date supplied/i, input);
  }
});

test('handles UTC conversion date rollover into app timezone', () => {
  const parsed = parse_journal_input('standup Friday at 1am UTC', alaska_options);
  assert.equal(parsed.title, 'standup');
  assert.equal(parsed.due_date, '2026-06-11');
  assert.equal(parsed.due_time, '17:00');
  assert.equal(parsed.source_timezone, 'UTC');
});

test('recognizes Arizona timezone phrases and cleans titles', () => {
  const parsed = parse_journal_input('Call with Adam and Jay at 9:30 AZ time ON Saturday', {
    timezone: 'America/Anchorage',
    now: new Date('2026-06-11T17:54:00.000Z'),
  });

  assert.equal(parsed.title, 'Call with Adam and Jay');
  assert.equal(parsed.source_timezone, 'America/Phoenix');
  assert.equal(parsed.due_date, '2026-06-13');
  assert.equal(parsed.needs_meridiem, true);
  assert.equal(parsed.needs_timezone, false);

  const arizona = parse_journal_input('call Adam Saturday at 9:30am Arizona time', alaska_options);
  assert.equal(arizona.source_timezone, 'America/Phoenix');
  assert.equal(arizona.title, 'call Adam');

  const phoenix = parse_journal_input('call Adam Saturday at 9:30am Phoenix time', alaska_options);
  assert.equal(phoenix.source_timezone, 'America/Phoenix');
  assert.equal(phoenix.title, 'call Adam');
});

test('compact AM/PM markers work with timezone suffixes and tags', () => {
  const compact = parse_journal_input('Call with Adam and Jay at 9:30a Arizona time for GOAT', alaska_options);
  assert.equal(compact.title, 'Call with Adam and Jay');
  assert.equal(compact.due_time, '08:30');
  assert.equal(compact.source_timezone, 'America/Phoenix');
  assert.equal(compact.needs_meridiem, false);
  assert.deepEqual(compact.tags, ['GOAT']);

  const spaced = parse_journal_input('Call with Adam and Jay at 9:30 a Arizona time for GOAT', alaska_options);
  assert.equal(spaced.title, 'Call with Adam and Jay');
  assert.equal(spaced.due_time, '08:30');
  assert.equal(spaced.source_timezone, 'America/Phoenix');
  assert.deepEqual(spaced.tags, ['GOAT']);

  const standard = parse_journal_input('Call with Adam and Jay at 9:30 AM Arizona time for GOAT', alaska_options);
  assert.equal(standard.title, 'Call with Adam and Jay');
  assert.equal(standard.due_time, '08:30');
  assert.equal(standard.source_timezone, 'America/Phoenix');
  assert.deepEqual(standard.tags, ['GOAT']);

  const natural = parse_journal_input('Call with Adam and Jay at 9:30 in the morning Arizona time for GOAT', alaska_options);
  assert.equal(natural.title, 'Call with Adam and Jay');
  assert.equal(natural.due_time, '08:30');
  assert.equal(natural.source_timezone, 'America/Phoenix');
  assert.deepEqual(natural.tags, ['GOAT']);

  const pm = parse_journal_input('Call with Adam and Jay on Saturday at 9:30p AZ time for GOAT', alaska_options);
  assert.equal(pm.title, 'Call with Adam and Jay');
  assert.equal(pm.due_date, '2026-06-13');
  assert.equal(pm.due_time, '20:30');
  assert.equal(pm.source_timezone, 'America/Phoenix');
  assert.deepEqual(pm.tags, ['GOAT']);
});

test('keeps pre-time for phrases in the entry title', () => {
  const cases = [
    'Call with Adam and Jay for GOAT at 7am AZ time',
    'Call with Adam and Jay\u200B for GOAT at 7am AZ time',
    'Call with Adam and Jay for GOAT at 7am Arizona time',
  ];

  for (const input of cases) {
    const parsed = parse_journal_input(input, alaska_options);
    assert.equal(parsed.kind, 'entry', input);
    assert.equal(parsed.entry_type, 'event', input);
    assert.equal(parsed.title, 'Call with Adam and Jay for GOAT', input);
    assert.equal(parsed.due_time, '06:00', input);
    assert.equal(parsed.source_timezone, 'America/Phoenix', input);
    assert.equal(parsed.needs_meridiem, false, input);
    assert.equal(parsed.needs_timezone, false, input);
    assert.deepEqual(parsed.tags, [], input);
  }

  const tag_after_time = parse_journal_input('Call with Adam and Jay at 7am AZ time for GOAT', alaska_options);
  assert.equal(tag_after_time.title, 'Call with Adam and Jay');
  assert.equal(tag_after_time.due_time, '06:00');
  assert.equal(tag_after_time.source_timezone, 'America/Phoenix');
  assert.deepEqual(tag_after_time.tags, ['GOAT']);
});

test('preserves explicit time when tonight follows AM/PM due phrases', () => {
  const tonight_options = {
    timezone: 'America/Anchorage',
    now: new Date('2026-06-18T18:00:00.000Z'),
  };
  const tagged = parse_journal_input('Need to Generate List of Existing S3 Buckets for GOAT by 9pm tonight', tonight_options);
  assert.equal(tagged.title, 'Generate List of Existing S3 Buckets for GOAT');
  assert.equal(tagged.due_date, '2026-06-18');
  assert.equal(tagged.due_time, '21:00');
  assert.equal(tagged.needs_meridiem, false);
  assert.deepEqual(tagged.tags, []);

  const cases = [
    ['Finish report by 9 pm tonight', '21:00', '2026-06-18'],
    ['Finish report by 9:30pm tonight', '21:30', '2026-06-18'],
    ['Finish report by 9:00pm tonight', '21:00', '2026-06-18'],
    ['Finish report by 9:00 PM tonight', '21:00', '2026-06-18'],
    ['Finish report by 9pm today', '21:00', '2026-06-18'],
    ['Finish report by 9pm tomorrow', '21:00', '2026-06-19'],
  ];
  for (const [input, due_time, due_date] of cases) {
    const parsed = parse_journal_input(input, tonight_options);
    assert.equal(parsed.title, 'Finish report', input);
    assert.equal(parsed.due_date, due_date, input);
    assert.equal(parsed.due_time, due_time, input);
    assert.equal(parsed.needs_meridiem, false, input);
  }
});

test('recognizes expanded city and country timezone phrases', () => {
  const london = parse_journal_input('Meeting with client at 3pm London time tomorrow', alaska_options);
  assert.equal(london.title, 'Meeting with client');
  assert.equal(london.source_timezone, 'Europe/London');
  assert.equal(london.due_time, '06:00');

  const dubai = parse_journal_input('Call team tomorrow at 10am Dubai time', alaska_options);
  assert.equal(dubai.title, 'Call team');
  assert.equal(dubai.source_timezone, 'Asia/Dubai');

  const tokyo = parse_journal_input('call Tokyo office tomorrow at 9am Tokyo time', alaska_options);
  assert.equal(tokyo.title, 'call Tokyo office');
  assert.equal(tokyo.source_timezone, 'Asia/Tokyo');

  const uk = parse_journal_input('review launch at 2pm UK time tomorrow', alaska_options);
  assert.equal(uk.source_timezone, 'Europe/London');
  assert.equal(uk.title, 'review launch');
});

test('ambiguous region timezone phrases request timezone clarification', () => {
  const us = parse_journal_input('Call Adam at 9:30 US time on Saturday', alaska_options);
  assert.equal(us.title, 'Call Adam');
  assert.equal(us.needs_timezone, true);
  assert.equal(us.needs_meridiem, false);
  assert.equal(us.ambiguous_timezone.label, 'United States');
  assert.ok(us.ambiguous_timezone.options.some((option) => option.label === 'Eastern'));

  const canada = parse_journal_input('call Adam at 9:30 Canada time', alaska_options);
  assert.equal(canada.needs_timezone, true);
  assert.equal(canada.ambiguous_timezone.label, 'Canada');

  const australia = parse_journal_input('call Adam at 9:30 Australia time', alaska_options);
  assert.equal(australia.needs_timezone, true);
  assert.equal(australia.ambiguous_timezone.label, 'Australia');
});

test('timezone lookup supports date before comma-separated timezone suffix', () => {
  const parsed = parse_journal_input('Call Adam 9:30 Saturday, AZ time', {
    timezone: 'America/Anchorage',
    now: new Date('2026-06-11T17:54:00.000Z'),
  });

  assert.equal(parsed.title, 'Call Adam');
  assert.equal(parsed.source_timezone, 'America/Phoenix');
  assert.equal(parsed.needs_meridiem, true);
});

test('relative date is interpreted in explicit source timezone', () => {
  const parsed = parse_journal_input('call Tokyo office today at 9am Tokyo time', {
    timezone: 'America/Anchorage',
    now: new Date('2026-06-12T16:00:00.000Z'),
  });

  assert.equal(parsed.title, 'call Tokyo office');
  assert.equal(parsed.source_timezone, 'Asia/Tokyo');
  assert.equal(parsed.due_at_utc, '2026-06-13T00:00:00.000Z');
  assert.equal(parsed.due_time, '16:00');
});

test('extracts final for phrase as tag and preserves exact time parsing', () => {
  const parsed = parse_journal_input('finish deck by 10 a.m. on Thursday for the ACME project', alaska_options);
  assert.equal(parsed.title, 'finish deck');
  assert.equal(parsed.due_date, '2026-06-11');
  assert.equal(parsed.due_time, '10:00');
  assert.deepEqual(parsed.tags, ['ACME']);
});

test('extracts simple final for tag phrases', () => {
  const workout = parse_journal_input('finish workout plan for personal fitness', alaska_options);
  assert.equal(workout.title, 'finish workout plan');
  assert.deepEqual(workout.tags, ['personal fitness']);

  const mountaineering = parse_journal_input('prep gear list for mountaineering project', alaska_options);
  assert.equal(mountaineering.title, 'prep gear list');
  assert.deepEqual(mountaineering.tags, ['mountaineering']);

  const planning = parse_journal_input('draft notes for project planning', alaska_options);
  assert.equal(planning.title, 'draft notes');
  assert.deepEqual(planning.tags, ['project planning']);
});

test('extracts non-project final for phrases as tags', () => {
  const parsed = parse_journal_input('call Bob for advice', alaska_options);
  assert.equal(parsed.title, 'call Bob');
  assert.deepEqual(parsed.tags, ['advice']);
});

test('uses final standalone for as tag delimiter', () => {
  const parsed = parse_journal_input('GOAT executive team call at 7am for GOAT', alaska_options);
  assert.equal(parsed.title, 'GOAT executive team call');
  assert.equal(parsed.due_time, '07:00');
  assert.deepEqual(parsed.tags, ['GOAT']);
});

test('splits comma-separated final for tags', () => {
  const spaced = parse_journal_input('Run at 9:30am for conditioning, running', alaska_options);
  assert.equal(spaced.title, 'Run');
  assert.equal(spaced.due_time, '09:30');
  assert.deepEqual(spaced.tags, ['conditioning', 'running']);

  const compact = parse_journal_input('Run at 9:30am for conditioning,running', alaska_options);
  assert.deepEqual(compact.tags, ['conditioning', 'running']);

  const extra_spaces = parse_journal_input('Run at 9:30am for conditioning,   running', alaska_options);
  assert.deepEqual(extra_spaces.tags, ['conditioning', 'running']);

  const trailing = parse_journal_input('Run at 9:30am for conditioning, running,', alaska_options);
  assert.deepEqual(trailing.tags, ['conditioning', 'running']);
});

test('keeps single final for tag behavior', () => {
  const parsed = parse_journal_input('Calisthenics at 10:30am for conditioning', alaska_options);
  assert.equal(parsed.title, 'Calisthenics');
  assert.equal(parsed.due_time, '10:30');
  assert.deepEqual(parsed.tags, ['conditioning']);
});

test('strips trailing project from each parsed tag', () => {
  const parsed = parse_journal_input('prep gear for mountaineering project, conditioning', alaska_options);
  assert.equal(parsed.title, 'prep gear');
  assert.deepEqual(parsed.tags, ['mountaineering', 'conditioning']);
});

test('does not match for inside other words', () => {
  const forecast = parse_journal_input('forecast review tomorrow', alaska_options);
  assert.equal(forecast.title, 'forecast review');
  assert.deepEqual(forecast.tags, []);

  const before = parse_journal_input('check notes before lunch', alaska_options);
  assert.equal(before.title, 'check notes before lunch');
  assert.deepEqual(before.tags, []);
});
