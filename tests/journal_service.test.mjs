import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { create_telegram_link_code, create_user_with_password } from '../functions/_lib/auth_repository.mjs';
import { handle_incoming_message, parse_telegram_date_range } from '../functions/_lib/journal_service.mjs';
import { create_simple_finance_entry, list_finance_entries } from '../functions/_lib/finance_repository.mjs';
import { create_fitness_exercise, create_fitness_workout, list_scheduled_workouts } from '../functions/_lib/fitness_repository.mjs';
import { create_journal_entry, list_journal_entries, update_journal_entry } from '../functions/_lib/journal_repository.mjs';

const env = {
  DEFAULT_USER_ID: 'test-user',
  APP_TIMEZONE: 'America/Los_Angeles',
};

const now = new Date('2026-06-07T12:00:00Z');
const am_pm_prompt = 'AM or PM?\n1 - AM\n2 - PM';
const timezone_prompt_pattern = /^Which time zone\?\n1 - Eastern \(America\/New_York\)/;

function api_message(text, external_message_id = undefined) {
  return {
    channel: 'api',
    external_user_id: 'api-user',
    text,
    received_at: now.toISOString(),
    external_message_id,
  };
}

function telegram_message(text, external_message_id = crypto.randomUUID(), external_user_id = 'telegram-user') {
  return {
    channel: 'telegram',
    external_user_id,
    display_name: 'Telegram User',
    text,
    received_at: now.toISOString(),
    external_message_id,
  };
}

async function create_auth_user(db, user_id = 'auth-user') {
  return create_user_with_password(db, {
    email: `${user_id}@example.com`,
    password: 'correct secure password',
    default_user_id: user_id,
  });
}

async function link_telegram_sender(db, user, external_user_id = 'telegram-linked') {
  const link = await create_telegram_link_code(db, user.id, now);
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message(`/link ${link.code}`, `link-${external_user_id}`, external_user_id),
    now,
  });
  assert.match(response.text, /Telegram linked/);
  return external_user_id;
}

async function seed_telegram_workouts(db, user_id = 'test-user') {
  const exercise = await create_fitness_exercise(db, user_id, {
    name: `Push-Up ${user_id}`,
    show_reps: true,
  }, new Date('2026-06-01T00:00:00.000Z'));
  const names = ['Full Body A', 'Lower Body', 'Push Day'];
  const workouts = [];
  for (const name of names) {
    workouts.push(await create_fitness_workout(db, user_id, {
      name,
      blocks: [{ block_type: 'single', items: [{ exercise_id: exercise.id, reps: 10 }] }],
    }, new Date(`2026-06-0${workouts.length + 1}T00:00:00.000Z`)));
  }
  return workouts;
}

async function scheduled_workouts_for_test(db, user_id = 'test-user') {
  return list_scheduled_workouts(db, {
    user_id,
    start_date: '2026-06-01',
    end_date: '2026-06-30',
  });
}

test('creates Journal entry from natural language', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({ db, env, message: api_message('remind me to pay rent Friday'), now });

  assert.equal(response.text, 'Added To-Do: pay rent (2026-06-12)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'pay rent');
  assert.equal(entries[0].entry_type, 'todo');
  assert.equal(entries[0].entry_date, '2026-06-12');
});

test('creates general To-Do from action-prefixed no-temporal input', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({ db, env, message: api_message('Need to call Mom'), now });

  assert.equal(response.text, 'Added To-Do: call Mom');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, 'entry');
  assert.equal(entries[0].entry_type, 'todo');
  assert.equal(entries[0].title, 'call Mom');
  assert.equal(entries[0].entry_date, null);
  assert.equal(entries[0].start_time, null);
  assert.equal(entries[0].end_time, null);
  assert.equal(entries[0].duration_minutes, null);
  assert.equal(entries[0].start_at, null);
  assert.equal(entries[0].end_at, null);
  assert.equal(entries[0].time_abstraction_id, null);
  assert.equal(entries[0].time_abstraction_name, null);
});

test('creates tags on dateless general To-Dos', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({ db, env, message: api_message('Need to call dentist for health'), now });

  assert.equal(response.text, 'Added To-Do: call dentist');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].entry_date, null);
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['health']);
});

test('preserves dated timed and time-abstraction To-Do creation behavior', async () => {
  const dated_db = new FakeD1();
  const dated = await handle_incoming_message({ db: dated_db, env, message: api_message('Need to call Mom tomorrow'), now });
  assert.equal(dated.text, 'Added To-Do: call Mom (2026-06-08)');

  const timed_db = new FakeD1();
  const timed = await handle_incoming_message({ db: timed_db, env, message: api_message('Need to call Mom at 11am'), now });
  assert.equal(timed.text, 'Added To-Do: call Mom (2026-06-07 11:00)');

  const abstraction_db = new FakeD1();
  const abstraction = await handle_incoming_message({ db: abstraction_db, env, message: api_message('Need to call Mom tomorrow morning'), now });
  assert.equal(abstraction.text, 'Added To-Do: call Mom (2026-06-08 morning)');
});


test('creates Telegram To-Dos from deterministic relative offsets', async () => {
  const relative_now = new Date('2026-07-14T06:30:00.000Z');

  const dated_db = new FakeD1();
  const dated = await handle_incoming_message({
    db: dated_db,
    env,
    message: telegram_message('Need to do something in 10 days', 'relative-date'),
    now: relative_now,
  });
  assert.equal(dated.text, 'Added To-Do: do something (2026-07-23)');
  const dated_entries = await list_journal_entries(dated_db, { user_id: 'test-user', status: 'open' });
  assert.equal(dated_entries.length, 1);
  assert.equal(dated_entries[0].title, 'do something');
  assert.equal(dated_entries[0].entry_date, '2026-07-23');
  assert.equal(dated_entries[0].start_time, null);

  const elapsed_db = new FakeD1();
  const elapsed = await handle_incoming_message({
    db: elapsed_db,
    env,
    message: telegram_message('Need to do something in 3 hours', 'relative-elapsed'),
    now: relative_now,
  });
  assert.equal(elapsed.text, 'Added To-Do: do something (2026-07-14 02:30)');
  const elapsed_entries = await list_journal_entries(elapsed_db, { user_id: 'test-user', status: 'open' });
  assert.equal(elapsed_entries.length, 1);
  assert.equal(elapsed_entries[0].title, 'do something');
  assert.equal(elapsed_entries[0].entry_date, '2026-07-14');
  assert.equal(elapsed_entries[0].start_time, '02:30');
  assert.equal(elapsed_entries[0].start_at, '2026-07-14T02:30');
  assert.equal(elapsed_entries[0].duration_minutes, null);
});

test('Telegram relative date with ambiguous clock asks AM or PM before creating entry', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Need to do something day after tomorrow at 9', 'relative-ambiguous'),
    now: new Date('2026-07-14T06:30:00.000Z'),
  });

  assert.equal(response.text, am_pm_prompt);
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries.length, 0);
});

test('creates note with no date time duration or action prefix', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({ db, env, message: api_message('buy duct tape'), now });

  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(response.text, 'Added note: buy duct tape');
  assert.equal(entries[0].title, 'buy duct tape');
  assert.equal(entries[0].kind, 'note');
  assert.equal(entries[0].entry_date, '2026-06-07');
});

test('creates Journal entry with converted explicit timezone time', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: api_message('I have a call with Ex Machina at 3pm NY time'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added event: call with Ex Machina (2026-06-08 11:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].title, 'call with Ex Machina');
  assert.equal(entries[0].entry_date, '2026-06-08');
  assert.equal(entries[0].start_time, '11:00');
  assert.equal(entries[0].source, 'api');
});

test('telegram preserves Midnight Sun event title and uses the explicit 9pm time', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Midnight Sun Tour at 9pm', 'midnight-sun-tour'),
    now: new Date('2026-07-30T19:14:00.000Z'),
  });

  assert.equal(response.text, 'Added event: Midnight Sun Tour (2026-07-30 21:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'Midnight Sun Tour');
  assert.equal(entries[0].entry_date, '2026-07-30');
  assert.equal(entries[0].start_time, '21:00');
});

test('telegram creates one untimed inclusive multi-day event and lists it on an interior day', async () => {
  const db = new FakeD1();
  const created_response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Packrafting trip from Aug 8 to Aug 10', 'packrafting-trip'),
    now: new Date('2026-07-30T19:14:00.000Z'),
  });

  assert.equal(created_response.text, 'Added event: Packrafting trip (2026-08-08 to 2026-08-10)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'Packrafting trip');
  assert.equal(entries[0].entry_date, '2026-08-08');
  assert.equal(entries[0].end_date, '2026-08-10');
  assert.equal(entries[0].start_time, null);
  assert.equal(entries[0].end_time, null);
  assert.equal(entries[0].duration_minutes, null);

  const irrelevant_template = db.journal_entries.get(entries[0].id);
  for (let index = 0; index < 101; index += 1) {
    const id = `irrelevant-before-trip-${index}`;
    db.journal_entries.set(id, {
      ...irrelevant_template,
      id,
      title: `Irrelevant entry ${index}`,
      entry_date: '2026-07-01',
      end_date: null,
      created_at: `2026-07-01T00:00:${String(index % 60).padStart(2, '0')}.000Z`,
    });
  }

  const list_response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('list today', 'packrafting-list'),
    now: new Date('2026-08-09T18:00:00.000Z'),
  });
  assert.match(list_response.text, /Packrafting trip \(2026-08-08 to 2026-08-10\)/);
});

test('telegram rejects an explicitly reversed multi-day event without writing an entry', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Trip from Aug 10, 2026 to Aug 8, 2026', 'reversed-trip'),
    now: new Date('2026-07-30T19:14:00.000Z'),
  });

  assert.match(response.text, /End date must be on or after start date/);
  assert.deepEqual(
    await list_journal_entries(db, { user_id: 'test-user', status: 'open' }),
    [],
  );
});

test('telegram rejects ranged To-Do intent without throwing or writing an entry', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Remind me to packraft from Aug 8 to Aug 10', 'ranged-todo'),
    now: new Date('2026-07-30T19:14:00.000Z'),
  });

  assert.match(response.text, /Only events can have an end date/);
  assert.deepEqual(
    await list_journal_entries(db, { user_id: 'test-user', status: 'open' }),
    [],
  );
});

test('creates Journal entry tags from project phrase', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: api_message('finish deck by 10 a.m. on Thursday for the ACME project'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added event: finish deck (2026-06-11 10:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].title, 'finish deck');
  assert.equal(entries[0].start_time, '10:00');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['ACME']);
});

test('creates Journal entry tags from final for phrase without project keyword', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: api_message('GOAT executive team call at 7am for GOAT'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added event: GOAT executive team call (2026-06-08 07:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].title, 'GOAT executive team call');
  assert.equal(entries[0].start_time, '07:00');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['GOAT']);
});

test('creates multiple entry tags from comma-separated final for phrase', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: api_message('Run at 9:30am for conditioning, running'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added event: Run (2026-06-08 09:30)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].title, 'Run');
  assert.equal(entries[0].start_time, '09:30');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['conditioning', 'running']);
  assert.equal([...db.tags.values()].some((tag) => tag.name === 'conditioning, running'), false);
});

test('telegram by time tonight creates a timed Journal entry today', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Need to Generate List of Existing S3 Buckets for GOAT by 9pm tonight', 'tonight-time'),
    now: new Date('2026-06-18T18:00:00.000Z'),
  });

  assert.equal(response.text, 'Added To-Do: Generate List of Existing S3 Buckets (2026-06-18 21:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'Generate List of Existing S3 Buckets');
  assert.equal(entries[0].entry_type, 'todo');
  assert.equal(entries[0].entry_date, '2026-06-18');
  assert.equal(entries[0].start_time, '21:00');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['GOAT']);
});

test('telegram ambiguous tomorrow time prompts and waits before creating Journal entry', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('call Bob tomorrow at 9', 'ambiguous-1'),
    now: new Date('2026-06-10T17:00:00.000Z'),
  });

  assert.equal(response.text, am_pm_prompt);
  assert.equal(db.journal_entries.size, 0);
  assert.equal(db.pending_messages.size, 1);
});

test('telegram compact AM marker does not trigger AM/PM prompt', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call with Adam and Jay at 9:30a Arizona time for GOAT', 'compact-am-start'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added event: Call with Adam and Jay (2026-06-08 08:30)');
  assert.equal(db.pending_messages.size, 0);
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].title, 'Call with Adam and Jay');
  assert.equal(entries[0].start_time, '08:30');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['GOAT']);
});

test('telegram tag before Arizona time creates event instead of note', async () => {
  const db = new FakeD1();
  const logs = [];
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call with Adam and Jay for GOAT at 7am AZ time', 'tag-before-az-time'),
    now: new Date('2026-06-08T08:15:00.000Z'),
    logger: async (event) => logs.push(event),
  });

  assert.equal(response.text, 'Added event: Call with Adam and Jay (2026-06-08 06:00)');
  assert.equal(db.pending_messages.size, 0);
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, 'entry');
  assert.equal(entries[0].entry_type, 'event');
  assert.equal(entries[0].title, 'Call with Adam and Jay');
  assert.equal(entries[0].start_time, '06:00');
  assert.equal(entries[0].source_timezone, 'America/Phoenix');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['GOAT']);

  const selected = logs.find((event) => event.operation === 'telegram.route.selected');
  assert.equal(selected?.details.route, 'journal');
  const parsed = logs.find((event) => event.operation === 'telegram.parser.result');
  assert.equal(parsed?.details.entry_type, 'event');
  assert.equal(parsed?.details.kind, 'entry');
});

test('telegram unknown slash commands do not fall through to entry parsing', async () => {
  const db = new FakeD1();
  for (const [index, text] of ['/testing', '/testing something else', '   /testing'].entries()) {
    const response = await handle_incoming_message({
      db,
      env,
      message: telegram_message(text, `unknown-command-${index}`),
      now,
    });
    assert.equal(response.text, 'Unknown command. Type /help for more info.');
  }
  assert.equal(db.journal_entries.size, 0);
  assert.equal(db.finance_journal_entries.size, 0);
});

test('telegram slash commands support bot mentions and keep known commands working', async () => {
  const db = new FakeD1();
  const help = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/help@LifeBuddyBot', 'help-mention'),
    now,
  });
  assert.match(help.text, /^Lifebuddy turns your messages into Journal entries and notes\./);

  const unknown = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/testing@LifeBuddyBot', 'unknown-mention'),
    now,
  });
  assert.equal(unknown.text, 'Unknown command. Type /help for more info.');
  assert.equal(db.journal_entries.size, 0);
});

test('telegram unknown slash commands do not answer pending flows', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);
  await handle_incoming_message({
    db,
    env,
    message: telegram_message('/workouts', 'pending-unknown-start'),
    now,
  });

  const unknown = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/testing', 'pending-unknown-command'),
    now,
  });
  assert.equal(unknown.text, 'Unknown command. Type /help for more info.');
  assert.equal([...db.pending_messages.values()].some((pending) => pending.kind === 'workout_schedule_list'), true);

  const cancel = await handle_incoming_message({
    db,
    env,
    message: telegram_message('cancel', 'pending-unknown-cancel'),
    now,
  });
  assert.equal(cancel.text, 'Workout scheduling cancelled.');
});

test('telegram slash routing preserves workouts finance Journal and literal slashes in normal text', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);

  const workouts = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/workouts@LifeBuddyBot', 'workouts-mention'),
    now,
  });
  assert.match(workouts.text, /^Saved workouts:/);
  assert.equal(db.journal_entries.size, 0);
  await handle_incoming_message({
    db,
    env,
    message: telegram_message('C', 'workouts-mention-cancel'),
    now,
  });

  const finance = await handle_incoming_message({
    db,
    env,
    message: telegram_message('spent $14 on 3 Bears (Groceries)', 'slash-routing-finance'),
    now,
  });
  assert.match(finance.text, /^Recorded expense:/);
  assert.equal(db.finance_journal_entries.size, 1);

  const entry = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Need to finish report by 9pm tonight', 'slash-routing-entry'),
    now: new Date('2026-06-20T18:00:00.000Z'),
  });
  assert.equal(entry.text, 'Added To-Do: finish report (2026-06-20 21:00)');

  const literal_slash = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Review https://example.com/test by 5pm', 'literal-slash-entry'),
    now,
  });
  assert.equal(literal_slash.text, 'Added event: Review https://example.com/test (2026-06-07 17:00)');

  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.deepEqual(entries.map((item) => item.title).sort(), [
    'finish report',
    'Review https://example.com/test',
  ].sort());
});

test('unlinked telegram users are prompted to link once auth users exist', async () => {
  const db = new FakeD1();
  await create_auth_user(db);
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('buy milk', 'unlinked-message', 'unlinked-user'),
    now,
  });

  assert.match(response.text, /Telegram is not linked yet/);
  assert.equal(db.journal_entries.size, 0);
});

test('linked telegram users can create, list, and complete Journal entries under their account', async () => {
  const db = new FakeD1();
  const user = await create_auth_user(db);
  const external_user_id = await link_telegram_sender(db, user);

  const created = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Need to buy milk', 'linked-entry-create', external_user_id),
    now,
  });
  assert.equal(created.text, 'Added To-Do: buy milk');

  const entries = await list_journal_entries(db, { user_id: user.id, status: 'open' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'buy milk');
  assert.equal((await list_journal_entries(db, { user_id: 'test-user', status: 'open' })).length, 0);

  const list = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/list journal', 'linked-entry-list', external_user_id),
    now,
  });
  assert.match(list.text, /1\. buy milk/);

  const done = await handle_incoming_message({
    db,
    env,
    message: telegram_message('done 1', 'linked-entry-done', external_user_id),
    now,
  });
  assert.equal(done.text, 'Done: buy milk');
  assert.equal((await list_journal_entries(db, { user_id: user.id, status: 'open' })).length, 0);
});

test('telegram spent message creates one-off expense without stealing entry parsing', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('spent $5 on pizza', 'finance-expense'),
    now,
  });

  assert.equal(response.text, [
    'Recorded expense:',
    '$5.00 - pizza',
    'Date: 6/7/2026',
    'Account: Default Checking',
    'Balance: -$5.00',
  ].join('\n'));
  assert.equal(db.journal_entries.size, 0);
  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-07',
    end_date: '2026-06-07',
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].entry_kind, 'expense');
  assert.equal(entries[0].amount_cents, 500);
  assert.equal(entries[0].source, 'telegram');
  assert.equal(entries[0].raw_input, 'spent $5 on pizza');
  assert.deepEqual(entries[0].tags, []);
});

test('telegram finance parser records trailing for phrase as finance tag', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Spent $9 on Bridgit Subscription for Finances', 'finance-expense-tagged'),
    now: new Date('2026-06-19T12:00:00.000Z'),
  });

  assert.equal(response.text, [
    'Recorded expense:',
    '$9.00 - Bridgit Subscription',
    'Date: 6/19/2026',
    'Account: Default Checking',
    'Tags: Finances',
    'Balance: -$9.00',
  ].join('\n'));
  assert.equal(db.journal_entries.size, 0);
  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-19',
    end_date: '2026-06-19',
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].description, 'Bridgit Subscription');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['Finances']);
});

test('telegram reconciliation message creates finance reconciliation instead of Journal note', async () => {
  const db = new FakeD1();
  const logs = [];
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Reconcile checking -8.76', 'finance-reconciliation'),
    now,
    logger: async (event) => logs.push(event),
  });

  assert.equal(response.text, [
    'Recorded reconciliation:',
    '-$8.76 - Reconciliation',
    'Date: 6/7/2026',
    'Account: Default Checking',
    'Balance: -$8.76',
  ].join('\n'));
  assert.equal(db.journal_entries.size, 0);
  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-07',
    end_date: '2026-06-07',
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].entry_kind, 'reconciliation');
  assert.equal(entries[0].amount_cents, -876);
  assert.equal(entries[0].description, 'Reconciliation');
  assert.equal(entries[0].source, 'telegram');
  assert.equal(entries[0].raw_input, 'Reconcile checking -8.76');

  const operations = logs.map((event) => event.operation);
  assert.ok(operations.includes('telegram.parser.start'));
  assert.ok(operations.includes('telegram.finance.matched'));
  assert.ok(operations.includes('telegram.finance.create.start'));
  assert.ok(operations.includes('telegram.finance.create.success'));
  assert.equal(operations.includes('telegram.parser.route'), false);
  assert.equal(operations.includes('telegram.parser.result'), false);
  assert.equal(logs.find((event) => event.operation === 'telegram.finance.matched')?.details.entry_kind, 'reconciliation');
});

test('malformed telegram checking reconciliation does not create Journal note', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('reconcile checking', 'finance-reconciliation-invalid'),
    now,
  });

  assert.equal(response.text, 'I could not parse that finance entry. Try: spent $5 on pizza');
  assert.equal(db.journal_entries.size, 0);
  assert.equal(db.finance_journal_entries.size, 0);
});

test('/workouts lists saved workouts and cancel clears pending scheduling', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);

  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/workouts', 'workouts-list'),
    now,
  });

  assert.equal(response.text, [
    'Saved workouts:',
    '1 - Full Body A',
    '2 - Lower Body',
    '3 - Push Day',
    '',
    'Reply with a workout number and time, or C to cancel.',
  ].join('\n'));
  assert.equal([...db.pending_messages.values()].some((pending) => pending.kind === 'workout_schedule_list'), true);

  const cancel = await handle_incoming_message({
    db,
    env,
    message: telegram_message('C', 'workouts-cancel'),
    now,
  });
  assert.equal(cancel.text, 'Workout scheduling cancelled.');
  assert.equal(db.pending_messages.size, 0);
});

test('/workouts empty state does not enter pending scheduling', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/workouts', 'workouts-empty'),
    now,
  });

  assert.equal(response.text, 'No saved workouts yet.');
  assert.equal(db.pending_messages.size, 0);
});

test('/workouts number-only reply asks when and schedules selected workout on next reply', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);
  await handle_incoming_message({ db, env, message: telegram_message('/workouts', 'workouts-select-start'), now });

  const selected = await handle_incoming_message({
    db,
    env,
    message: telegram_message('3', 'workouts-select-number'),
    now,
  });
  assert.equal(selected.text, 'When should I schedule Push Day?');
  assert.equal([...db.pending_messages.values()][0].kind, 'workout_schedule_time');

  const scheduled = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Saturday at 3pm', 'workouts-select-time'),
    now,
  });
  assert.equal(scheduled.text, [
    'Scheduled workout: Push Day',
    'Date: Saturday, June 13, 2026, 3:00 PM',
  ].join('\n'));
  assert.equal(db.journal_entries.size, 0);
  const rows = await scheduled_workouts_for_test(db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].workout_name, 'Push Day');
  assert.equal(rows[0].scheduled_date, '2026-06-13');
  assert.equal(rows[0].start_time, '15:00');
});

test('/workouts accepts number plus date time and blocks unrelated pending finance parsing', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);
  await handle_incoming_message({ db, env, message: telegram_message('/workouts', 'workouts-inline-start'), now });

  const unrelated = await handle_incoming_message({
    db,
    env,
    message: telegram_message('spent $14 on 3 Bears (Groceries)', 'workouts-unrelated'),
    now,
  });
  assert.match(unrelated.text, /^Saved workouts:/);
  assert.equal(db.finance_journal_entries.size, 0);

  const scheduled = await handle_incoming_message({
    db,
    env,
    message: telegram_message('3 on Saturday at 3pm', 'workouts-inline-schedule'),
    now,
  });
  assert.match(scheduled.text, /^Scheduled workout: Push Day/);
  assert.equal((await scheduled_workouts_for_test(db)).length, 1);
});

test('direct Telegram workout messages schedule saved workouts before entry parsing', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);

  const scheduled = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Workout 3 Saturday at 3pm', 'direct-workout'),
    now,
  });
  assert.equal(scheduled.text, [
    'Scheduled workout: Push Day',
    'Date: Saturday, June 13, 2026, 3:00 PM',
  ].join('\n'));

  const scheduled_do = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Do workout #3 on Saturday at 3pm', 'direct-do-workout'),
    now,
  });
  assert.match(scheduled_do.text, /^Scheduled workout: Push Day/);
  assert.equal(db.journal_entries.size, 0);
  assert.equal((await scheduled_workouts_for_test(db)).length, 2);
});

test('direct Telegram workout messages schedule M-D dates instead of today', async () => {
  const cases = [
    ['Workout 3 on 8-12 at 2pm', '2026-08-12', '14:00'],
    ['Workout 3 at 8am on 8-15', '2026-08-15', '08:00'],
  ];

  for (const [input, expected_date, expected_time] of cases) {
    const db = new FakeD1();
    await seed_telegram_workouts(db);

    const response = await handle_incoming_message({
      db,
      env,
      message: telegram_message(input, `direct-workout-${expected_date}`),
      now,
    });

    assert.match(response.text, /^Scheduled workout: Push Day/, input);
    const rows = await list_scheduled_workouts(db, {
      user_id: 'test-user',
      start_date: '2026-08-01',
      end_date: '2026-08-31',
    });
    assert.equal(rows.length, 1, input);
    assert.equal(rows[0].scheduled_date, expected_date, input);
    assert.equal(rows[0].start_time, expected_time, input);
  }
});

test('direct workout number without time asks when and out-of-range errors clearly', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);

  const ask = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Workout 3', 'direct-workout-number'),
    now,
  });
  assert.equal(ask.text, 'When should I schedule Push Day?');
  assert.equal([...db.pending_messages.values()][0].kind, 'workout_schedule_time');

  const cancel = await handle_incoming_message({
    db,
    env,
    message: telegram_message('cancel', 'direct-workout-cancel'),
    now,
  });
  assert.equal(cancel.text, 'Workout scheduling cancelled.');

  const missing = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Workout 7 Saturday at 3pm', 'direct-workout-missing'),
    now,
  });
  assert.equal(missing.text, "I couldn't find workout #7. Send /workouts to see saved workouts.");
  assert.equal((await scheduled_workouts_for_test(db)).length, 0);
});

test('workout scheduling supports AM PM clarification without creating Journal entrys', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);

  const prompt = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Workout 3 Saturday at 3', 'workout-ambiguous-start'),
    now,
  });
  assert.equal(prompt.text, am_pm_prompt);
  assert.equal([...db.pending_messages.values()][0].kind, 'workout_schedule_ambiguous_meridiem');

  const scheduled = await handle_incoming_message({
    db,
    env,
    message: telegram_message('2', 'workout-ambiguous-pm'),
    now,
  });
  assert.equal(scheduled.text, [
    'Scheduled workout: Push Day',
    'Date: Saturday, June 13, 2026, 3:00 PM',
  ].join('\n'));
  assert.equal(db.journal_entries.size, 0);
  const rows = await scheduled_workouts_for_test(db);
  assert.equal(rows[0].start_time, '15:00');
});

test('bare workout number outside workout pending flow does not schedule a workout', async () => {
  const db = new FakeD1();
  await seed_telegram_workouts(db);

  await handle_incoming_message({
    db,
    env,
    message: telegram_message('3', 'bare-number-no-workout'),
    now,
  });
  assert.equal((await scheduled_workouts_for_test(db)).length, 0);
});

test('linked telegram finance entries use the linked account and do not create Journal entries', async () => {
  const db = new FakeD1();
  const user = await create_auth_user(db);
  const external_user_id = await link_telegram_sender(db, user, 'telegram-finance-linked');

  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('spent $5 on pizza', 'linked-finance-expense', external_user_id),
    now,
  });

  assert.match(response.text, /^Recorded expense:\n\$5\.00 - pizza/);
  assert.equal(db.journal_entries.size, 0);
  const entries = await list_finance_entries(db, {
    user_id: user.id,
    start_date: '2026-06-07',
    end_date: '2026-06-07',
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].entry_kind, 'expense');
  assert.equal(entries[0].source, 'telegram');
  assert.equal((await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-07',
    end_date: '2026-06-07',
  })).length, 0);
});

test('telegram received message creates one-off income', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('received $500 from paycheck', 'finance-income'),
    now,
  });

  assert.equal(response.text, [
    'Recorded income:',
    '$500.00 - paycheck',
    'Date: 6/7/2026',
    'Account: Default Checking',
    'Balance: $500.00',
  ].join('\n'));
  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-07',
    end_date: '2026-06-07',
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].entry_kind, 'income');
  assert.equal(entries[0].amount_cents, 50000);
});

test('telegram borrowed message without until creates income with tags', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('I borrowed $5 from Mom for School', 'finance-borrowed-income'),
    now,
  });

  assert.equal(response.text, [
    'Recorded income:',
    '$5.00 - Mom',
    'Date: 6/7/2026',
    'Account: Default Checking',
    'Tags: School',
    'Balance: $5.00',
  ].join('\n'));
  assert.equal(db.journal_entries.size, 0);
  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-07',
    end_date: '2026-06-07',
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].entry_kind, 'income');
  assert.equal(entries[0].description, 'Mom');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['School']);
});

test('telegram borrowed message with until creates loan finance entries', async () => {
  const db = new FakeD1();
  const logs = [];
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('Borrowed $100 from Mom at $25 until Friday for School', 'finance-loan'),
    now: new Date('2026-05-20T12:00:00.000Z'),
    logger: async (event) => logs.push(event),
  });

  assert.equal(response.text, [
    'Recorded loan:',
    'Principal: $100.00',
    'Lender: Mom',
    'Borrowed: 5/20/2026',
    'Due: 5/22/2026',
    'Fee/interest: $25.00',
    'Total due: $125.00',
    'Account: Default Checking',
    'Tags: School',
    'Balance: $100.00',
  ].join('\n'));
  assert.equal(db.journal_entries.size, 0);
  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-05-20',
    end_date: '2026-05-22',
  });
  assert.deepEqual(entries.map((entry) => [entry.entry_date, entry.description, entry.entry_kind, entry.amount_cents]), [
    ['2026-05-20', 'Loan from Mom', 'income', 10000],
    ['2026-05-22', 'Loan repayment to Mom', 'expense', 12500],
  ]);
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['School']);
  assert.deepEqual(entries[1].tags.map((tag) => tag.name), ['School']);
  const matched = logs.find((event) => event.operation === 'telegram.finance.matched');
  assert.equal(matched?.details.entry_kind, 'loan');
  assert.equal(matched?.details.due_date, '2026-05-22');
});

test('bare telegram /list prompts for list type and accepts journal or expense replies', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: telegram_message('Need to buy milk', 'list-choice-create'), now });
  await handle_incoming_message({ db, env, message: telegram_message('spent $5 on pizza', 'list-choice-expense'), now });

  const prompt = await handle_incoming_message({ db, env, message: telegram_message('/list', 'list-choice-prompt'), now });
  assert.equal(prompt.text, 'What would you like to list?\n1 - Journal\n2 - Expenses');

  const entries = await handle_incoming_message({ db, env, message: telegram_message('1', 'list-choice-journal'), now });
  assert.match(entries.text, /1\. buy milk/);

  const prompt_again = await handle_incoming_message({ db, env, message: telegram_message('/list', 'list-choice-prompt-2'), now });
  assert.equal(prompt_again.text, 'What would you like to list?\n1 - Journal\n2 - Expenses');

  const expenses = await handle_incoming_message({ db, env, message: telegram_message('expenses', 'list-choice-expenses'), now });
  assert.match(expenses.text, /Recent expenses/);
  assert.match(expenses.text, /1\. 6\/7 - \$5\.00 - pizza/);
  assert.match(expenses.text, /Total: \$5\.00/);
});

test('invalid bare telegram /list reply repeats the prompt', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: telegram_message('/list', 'list-invalid-start'), now });
  const response = await handle_incoming_message({ db, env, message: telegram_message('groceries', 'list-invalid-reply'), now });
  assert.equal(response.text, 'What would you like to list?\n1 - Journal\n2 - Expenses');
  assert.equal([...db.pending_messages.values()].some((pending) => pending.kind === 'list_choice'), true);
});

test('/list journal supports inclusive date ranges and keeps done numbering scoped to the last list', async () => {
  const db = new FakeD1();
  await create_journal_entry(db, {
    id: 'in-range',
    user_id: 'test-user',
    kind: 'entry',
    entry_type: 'todo',
    title: 'in range task',
    body: null,
    status: 'open',
    priority: 'normal',
    entry_date: '2026-06-14',
    start_time: '09:00',
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    created_at: '2026-06-07T01:00:00.000Z',
    updated_at: '2026-06-07T01:00:00.000Z',
    completed_at: null,
  });
  await create_journal_entry(db, {
    id: 'out-of-range',
    user_id: 'test-user',
    kind: 'entry',
    title: 'out of range task',
    body: null,
    status: 'open',
    priority: 'normal',
    entry_date: '2026-06-22',
    start_time: null,
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    created_at: '2026-06-07T02:00:00.000Z',
    updated_at: '2026-06-07T02:00:00.000Z',
    completed_at: null,
  });
  const irrelevant_template = db.journal_entries.get('out-of-range');
  for (let index = 0; index < 101; index += 1) {
    const id = `range-limit-irrelevant-${index}`;
    db.journal_entries.set(id, {
      ...irrelevant_template,
      id,
      title: `Range limit irrelevant ${index}`,
      entry_date: '2026-06-01',
      created_at: `2026-06-01T00:00:${String(index % 60).padStart(2, '0')}.000Z`,
    });
  }

  const list = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/list journal for 6/14 through 6/21', 'list-entries-range'),
    now: new Date('2026-06-14T12:00:00.000Z'),
  });

  assert.match(list.text, /Journal Jun 14-Jun 21/);
  assert.match(list.text, /1\. in range task \(2026-06-14 09:00\)/);
  assert.doesNotMatch(list.text, /out of range/);

  const done = await handle_incoming_message({
    db,
    env,
    message: telegram_message('done 1', 'list-entries-range-done'),
    now: new Date('2026-06-14T12:01:00.000Z'),
  });
  assert.equal(done.text, 'Done: in range task');
  assert.equal(db.journal_entries.get('in-range').status, 'done');
  assert.deepEqual((await list_journal_entries(db, {
    user_id: 'test-user',
    status: 'open',
    entry_date: '2026-06-22',
  })).map((entry) => entry.title), ['out of range task']);
});

test('/list expenses supports date ranges and totals', async () => {
  const db = new FakeD1();
  await handle_incoming_message({
    db,
    env,
    message: telegram_message('spent $30 on 5k registration', 'expense-range-create'),
    now: new Date('2026-06-14T12:00:00.000Z'),
  });
  await handle_incoming_message({
    db,
    env,
    message: telegram_message('spent $10 on snacks', 'expense-range-create-2'),
    now: new Date('2026-06-22T12:00:00.000Z'),
  });

  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/list expenses for 6/14 through 6/21', 'expense-range-list'),
    now: new Date('2026-06-14T12:05:00.000Z'),
  });

  assert.match(response.text, /Expenses Jun 14-Jun 21/);
  assert.match(response.text, /1\. 6\/14 - \$30\.00 - 5k registration/);
  assert.match(response.text, /Total: \$30\.00/);
  assert.doesNotMatch(response.text, /snacks/);
});

test('/finances summarizes income expenses net and account balance', async () => {
  const db = new FakeD1();
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'expense',
    amount: '30.00',
    entry_date: '2026-06-14',
    description: '5k registration',
    source: 'telegram',
  });
  await create_simple_finance_entry(db, {
    user_id: 'test-user',
    entry_kind: 'income',
    amount: '100.00',
    entry_date: '2026-06-15',
    description: 'refund',
    source: 'telegram',
  });

  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/finances from 6/14 to 6/21', 'finances-range'),
    now: new Date('2026-06-14T12:05:00.000Z'),
  });

  assert.match(response.text, /Finances Jun 14-Jun 21/);
  assert.match(response.text, /Income: \$100\.00/);
  assert.match(response.text, /Expenses: \$30\.00/);
  assert.match(response.text, /Net: \$70\.00/);
  assert.match(response.text, /Accounts:\nAll bank accounts: \$70\.00/);
});

test('date parser resolves omitted years in the configured timezone', () => {
  assert.deepEqual(parse_telegram_date_range('for 6/14 through 6/21', {
    timezone: 'America/Los_Angeles',
    now: new Date('2026-01-01T08:00:00.000Z'),
  }), {
    start_date: '2026-06-14',
    end_date: '2026-06-21',
  });
});

test('invalid list and finance date input produces helpful responses', async () => {
  const db = new FakeD1();
  const invalid_list = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/list groceries', 'invalid-list-type'),
    now,
  });
  assert.equal(invalid_list.text, 'Supported list types: /list journal, /list notes, or /list expenses.');

  const invalid_date = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/finances for banana', 'invalid-finance-date'),
    now,
  });
  assert.equal(invalid_date.text, 'Use dates like 6/14 or from 6/14 to 6/21.');
});

test('duplicate Telegram finance update does not duplicate finance entries', async () => {
  const db = new FakeD1();
  const message = telegram_message('spent $30 on 5k registration', 'duplicate-finance');
  const first = await handle_incoming_message({ db, env, message, now: new Date('2026-06-14T12:00:00.000Z') });
  const duplicate = await handle_incoming_message({ db, env, message, now: new Date('2026-06-14T12:01:00.000Z') });

  assert.match(first.text, /^Recorded expense:/);
  assert.equal(duplicate.text, 'OK.');
  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-14',
    end_date: '2026-06-14',
  });
  assert.equal(entries.length, 1);
});

test('malformed finance-looking Telegram message falls through safely', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('spent $0 on pizza', 'finance-invalid'),
    now,
  });

  assert.equal(response.text, 'I could not parse that finance entry. Try: spent $5 on pizza');
  assert.equal(db.journal_entries.size, 0);
  assert.equal(db.finance_journal_entries.size, 0);
});

test('telegram natural morning phrase does not trigger AM/PM prompt', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call with Adam and Jay on Saturday at 9:30 in the morning AZ time for GOAT', 'natural-am-start'),
    now: new Date('2026-06-11T17:54:00.000Z'),
  });

  assert.equal(response.text, 'Added event: Call with Adam and Jay (2026-06-13 08:30)');
  assert.equal(db.pending_messages.size, 0);
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].title, 'Call with Adam and Jay');
  assert.equal(entries[0].start_time, '08:30');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['GOAT']);
});

test('telegram semantic morning creates abstraction entry with matching local date', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Need to respond to Datamoon email tomorrow morning for GOAT', 'semantic-morning'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added To-Do: respond to Datamoon email (2026-06-09 morning)');
  assert.equal(db.pending_messages.size, 0);
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].title, 'respond to Datamoon email');
  assert.equal(entries[0].entry_date, '2026-06-09');
  assert.equal(entries[0].start_at, null);
  assert.equal(entries[0].time_abstraction_name, 'morning');
  assert.equal(entries[0].start_time, '09:00');
  assert.equal(entries[0].duration_minutes, 180);
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['GOAT']);
});

async function create_pending_ambiguous_journal_entry(db, reply_text) {
  await handle_incoming_message({
    db,
    env,
    message: telegram_message('call Bob tomorrow at 9', 'ambiguous-start'),
    now: new Date('2026-06-10T17:00:00.000Z'),
  });

  return handle_incoming_message({
    db,
    env,
    message: telegram_message(reply_text, `reply-${reply_text}`),
    now: new Date('2026-06-10T17:01:00.000Z'),
  });
}

test('telegram reply 1 creates AM entry and clears pending state', async () => {
  const db = new FakeD1();
  const response = await create_pending_ambiguous_journal_entry(db, '1');

  assert.equal(response.text, 'Added event: call Bob (2026-06-11 09:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].start_time, '09:00');
  assert.equal(db.pending_messages.size, 0);
});

test('telegram reply 2 creates PM entry and clears pending state', async () => {
  const db = new FakeD1();
  const response = await create_pending_ambiguous_journal_entry(db, '2');

  assert.equal(response.text, 'Added event: call Bob (2026-06-11 21:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].start_time, '21:00');
  assert.equal(db.pending_messages.size, 0);
});

test('telegram reply am creates AM by first character', async () => {
  const db = new FakeD1();
  const response = await create_pending_ambiguous_journal_entry(db, 'am');

  assert.equal(response.text, 'Added event: call Bob (2026-06-11 09:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].start_time, '09:00');
});

test('telegram reply pm creates PM by first character', async () => {
  const db = new FakeD1();
  const response = await create_pending_ambiguous_journal_entry(db, 'pm');

  assert.equal(response.text, 'Added event: call Bob (2026-06-11 21:00)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].start_time, '21:00');
});

test('invalid telegram meridiem reply repeats prompt and keeps pending state', async () => {
  const db = new FakeD1();
  await handle_incoming_message({
    db,
    env,
    message: telegram_message('call Bob tomorrow at 9', 'ambiguous-start'),
    now: new Date('2026-06-10T17:00:00.000Z'),
  });
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('maybe', 'invalid-reply'),
    now: new Date('2026-06-10T17:01:00.000Z'),
  });

  assert.equal(response.text, am_pm_prompt);
  assert.equal(db.journal_entries.size, 0);
  assert.equal(db.pending_messages.size, 1);
});

test('telegram ambiguous timezone prompts before meridiem', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call Adam at 9:30 US time on Saturday', 'timezone-start'),
    now: new Date('2026-06-11T17:54:00.000Z'),
  });

  assert.match(response.text, timezone_prompt_pattern);
  assert.match(response.text, /5 - Pacific \(America\/Los_Angeles\)/);
  assert.equal(db.journal_entries.size, 0);
  const pending = [...db.pending_messages.values()][0];
  assert.equal(pending.kind, 'ambiguous_timezone');
});

test('invalid telegram timezone reply repeats prompt and keeps pending state', async () => {
  const db = new FakeD1();
  await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call Adam at 9:30 US time on Saturday', 'timezone-invalid-start'),
    now: new Date('2026-06-11T17:54:00.000Z'),
  });

  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('xylophone', 'timezone-invalid-reply'),
    now: new Date('2026-06-11T17:55:00.000Z'),
  });

  assert.match(response.text, timezone_prompt_pattern);
  assert.equal(db.journal_entries.size, 0);
  assert.equal(db.pending_messages.size, 1);
  assert.equal([...db.pending_messages.values()][0].kind, 'ambiguous_timezone');
});

test('timezone reply by number continues to AM/PM clarification when needed', async () => {
  const db = new FakeD1();
  await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call Adam at 9:30 US time on Saturday', 'timezone-number-start'),
    now: new Date('2026-06-11T17:54:00.000Z'),
  });

  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('1', 'timezone-number-reply'),
    now: new Date('2026-06-11T17:55:00.000Z'),
  });

  assert.equal(response.text, am_pm_prompt);
  assert.equal(db.journal_entries.size, 0);
  assert.equal(db.pending_messages.size, 1);
  assert.equal([...db.pending_messages.values()][0].kind, 'ambiguous_meridiem');
});

test('timezone reply by label continues to AM/PM clarification when needed', async () => {
  const db = new FakeD1();
  await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call Adam at 9:30 US time on Saturday', 'timezone-label-start'),
    now: new Date('2026-06-11T17:54:00.000Z'),
  });

  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Eastern', 'timezone-label-reply'),
    now: new Date('2026-06-11T17:55:00.000Z'),
  });

  assert.equal(response.text, am_pm_prompt);
  assert.equal(db.pending_messages.size, 1);
  assert.equal([...db.pending_messages.values()][0].kind, 'ambiguous_meridiem');
});

test('timezone then AM reply creates converted entry with clean title', async () => {
  const db = new FakeD1();
  await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call Adam at 9:30 US time on Saturday', 'timezone-chain-start'),
    now: new Date('2026-06-11T17:54:00.000Z'),
  });
  await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('ET', 'timezone-chain-zone'),
    now: new Date('2026-06-11T17:55:00.000Z'),
  });

  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('1', 'timezone-chain-meridiem'),
    now: new Date('2026-06-11T17:56:00.000Z'),
  });

  assert.equal(response.text, 'Added event: Call Adam (2026-06-13 05:30)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'Call Adam');
  assert.equal(entries[0].start_time, '05:30');
  assert.equal(db.pending_messages.size, 0);
});

test('AZ timezone prompts only for AM/PM and creates clean tagged entry after reply', async () => {
  const db = new FakeD1();
  const start = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Call with Adam and Jay at 9:30 AZ time ON Saturday for ex machina', 'az-start'),
    now: new Date('2026-06-11T17:54:00.000Z'),
  });

  assert.equal(start.text, am_pm_prompt);
  assert.equal([...db.pending_messages.values()][0].kind, 'ambiguous_meridiem');

  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('1', 'az-am'),
    now: new Date('2026-06-11T17:55:00.000Z'),
  });

  assert.equal(response.text, 'Added event: Call with Adam and Jay (2026-06-13 08:30)');
  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(entries[0].title, 'Call with Adam and Jay');
  assert.equal(entries[0].start_time, '08:30');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['ex machina']);
});

test('lists open Journal entries and today entries', async () => {
  const db = new FakeD1();
  await create_journal_entry(db, {
    id: 'today',
    user_id: 'test-user',
    kind: 'entry',
    title: 'today task',
    body: null,
    status: 'open',
    priority: 'normal',
    entry_date: '2026-06-07',
    start_time: null,
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    created_at: '2026-06-07T01:00:00.000Z',
    updated_at: '2026-06-07T01:00:00.000Z',
    completed_at: null,
  });
  await create_journal_entry(db, {
    id: 'later',
    user_id: 'test-user',
    kind: 'entry',
    title: 'later task',
    body: null,
    status: 'open',
    priority: 'normal',
    entry_date: '2026-06-08',
    start_time: null,
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    created_at: '2026-06-07T02:00:00.000Z',
    updated_at: '2026-06-07T02:00:00.000Z',
    completed_at: null,
  });

  const list = await handle_incoming_message({ db, env, message: api_message('list'), now });
  assert.match(list.text, /1\. today task/);
  assert.match(list.text, /2\. later task/);

  const today = await handle_incoming_message({ db, env, message: api_message('list today'), now });
  assert.match(today.text, /today task/);
  assert.doesNotMatch(today.text, /later task/);
});

test('marks entry done and cancels entry by deterministic open list order', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: api_message('Need to first task'), now });
  await handle_incoming_message({ db, env, message: api_message('Need to second task'), now });

  const done = await handle_incoming_message({ db, env, message: api_message('done 1'), now });
  assert.match(done.text, /Done: first task/);

  const cancel = await handle_incoming_message({ db, env, message: api_message('delete 1'), now });
  assert.match(cancel.text, /Cancelled: second task/);

  const open = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.equal(open.length, 0);
});

test('rejects unauthorized telegram users', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, TELEGRAM_ALLOWED_USER_IDS: '123' },
    message: {
      channel: 'telegram',
      external_user_id: '456',
      text: 'buy tape',
      received_at: now.toISOString(),
    },
    now,
  });

  assert.equal(response.text, 'Not authorized.');
  assert.equal(db.journal_entries.size, 0);
});

test('prevents duplicate Journal entries for duplicate messages', async () => {
  const db = new FakeD1();
  const message = api_message('buy duct tape', 'msg-1');

  await handle_incoming_message({ db, env, message, now });
  const duplicate = await handle_incoming_message({ db, env, message, now });

  assert.equal(duplicate.text, 'OK.');
  assert.equal(db.journal_entries.size, 1);
});

test('repository lists general To-Dos before dated Journal entries oldest first', async () => {
  const db = new FakeD1();
  const base = {
    user_id: 'test-user',
    kind: 'entry',
    body: null,
    status: 'open',
    priority: 'normal',
    start_time: null,
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    completed_at: null,
    migrated_from_todo_id: null,
  };

  await create_journal_entry(db, {
    ...base,
    id: 'dated',
    entry_type: 'event',
    title: 'dated entry',
    entry_date: '2026-06-07',
    created_at: '2026-06-07T00:00:00.000Z',
    updated_at: '2026-06-07T00:00:00.000Z',
  });
  await create_journal_entry(db, {
    ...base,
    id: 'general-new',
    entry_type: 'todo',
    title: 'new general',
    entry_date: null,
    created_at: '2026-06-07T02:00:00.000Z',
    updated_at: '2026-06-07T02:00:00.000Z',
  });
  await create_journal_entry(db, {
    ...base,
    id: 'general-old',
    entry_type: 'todo',
    title: 'old general',
    entry_date: null,
    created_at: '2026-06-07T01:00:00.000Z',
    updated_at: '2026-06-07T01:00:00.000Z',
  });

  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open' });
  assert.deepEqual(entries.map((entry) => entry.id), ['general-old', 'general-new', 'dated']);

  const feed = await list_journal_entries(db, { user_id: 'test-user', status: 'open', order: 'feed' });
  assert.deepEqual(feed.map((entry) => entry.id), ['general-old', 'general-new', 'dated']);
});

test('repository lists Journal feed entries newest-first with date-only 06:00 anchor', async () => {
  const db = new FakeD1();
  const base = {
    user_id: 'test-user',
    kind: 'entry',
    entry_type: 'event',
    body: null,
    status: 'open',
    priority: 'normal',
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    completed_at: null,
    migrated_from_todo_id: null,
  };

  await create_journal_entry(db, {
    ...base,
    id: 'morning',
    title: 'Morning',
    entry_date: '2026-06-22',
    start_time: '05:00',
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  await create_journal_entry(db, {
    ...base,
    id: 'date-only',
    title: 'Date only',
    entry_date: '2026-06-22',
    start_time: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  await create_journal_entry(db, {
    ...base,
    id: 'evening',
    title: 'Evening',
    entry_date: '2026-06-22',
    start_time: '19:00',
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });
  await create_journal_entry(db, {
    ...base,
    id: 'tomorrow',
    title: 'Tomorrow',
    entry_date: '2026-06-23',
    start_time: null,
    created_at: '2026-06-01T00:00:00.000Z',
    updated_at: '2026-06-01T00:00:00.000Z',
  });

  const entries = await list_journal_entries(db, { user_id: 'test-user', status: 'open', order: 'feed' });
  assert.deepEqual(entries.map((entry) => entry.id), ['tomorrow', 'evening', 'date-only', 'morning']);
});

test('repository enforces multi-day event date and untimed range invariants', async () => {
  const db = new FakeD1();
  const base = {
    user_id: 'test-user',
    kind: 'entry',
    entry_type: 'event',
    title: 'Trip',
    body: null,
    status: 'open',
    priority: 'normal',
    entry_date: '2026-08-08',
    end_date: '2026-08-10',
    start_time: null,
    end_time: null,
    duration_minutes: null,
    timezone: 'America/Anchorage',
    source: 'api',
    raw_input: null,
    source_timezone: null,
    start_at: null,
    end_at: null,
    time_abstraction_id: null,
    time_abstraction_name: null,
    created_at: '2026-08-01T00:00:00.000Z',
    updated_at: '2026-08-01T00:00:00.000Z',
    completed_at: null,
    migrated_from_todo_id: null,
  };
  const candidate = (id, overrides = {}) => ({ ...base, id, ...overrides });

  await assert.rejects(
    create_journal_entry(db, candidate('invalid-start', { entry_date: '2026-02-30', end_date: null })),
    /entry_date must be a valid YYYY-MM-DD date/,
  );
  await assert.rejects(
    create_journal_entry(db, candidate('invalid-end', { end_date: '2026-02-30' })),
    /end_date must be a valid YYYY-MM-DD date/,
  );
  await assert.rejects(
    create_journal_entry(db, candidate('reversed', { end_date: '2026-08-07' })),
    /End date must be on or after start date/,
  );
  await assert.rejects(
    create_journal_entry(db, candidate('todo-range', { entry_type: 'todo' })),
    /Only events can have an end date/,
  );
  await assert.rejects(
    create_journal_entry(db, candidate('timed-range', { start_time: '08:00' })),
    /Multi-day events cannot have a time or duration/,
  );
  await assert.rejects(
    create_journal_entry(db, candidate('duration-range', { duration_minutes: 60 })),
    /Multi-day events cannot have a time or duration/,
  );
  await assert.rejects(
    create_journal_entry(db, candidate('derived-start', {
      entry_date: null,
      start_at: '2026-08-08T08:00',
    })),
    /A multi-day event requires a start date/,
  );
  assert.equal(db.journal_entries.has('derived-start'), false);

  const empty_end = await create_journal_entry(db, candidate('empty-end', {
    end_date: '',
  }));
  assert.equal(empty_end.end_date, null);
  assert.equal(db.journal_entries.get('empty-end').end_date, null);

  const same_day = await create_journal_entry(db, candidate('same-day', {
    end_date: '2026-08-08',
    start_time: '08:00',
  }));
  assert.equal(same_day.start_time, '08:00');

  const range = await create_journal_entry(db, candidate('valid-range'));
  assert.equal(range.end_date, '2026-08-10');
  assert.deepEqual(
    (await list_journal_entries(db, {
      user_id: 'test-user',
      status: 'open',
      entry_date: '2026-08-09',
    })).map((entry) => entry.id),
    ['valid-range'],
  );
  await assert.rejects(
    update_journal_entry(db, range.id, { entry_date: '2026-08-11' }, 'test-user'),
    /End date must be on or after start date/,
  );
  await assert.rejects(
    update_journal_entry(db, range.id, { entry_type: 'todo' }, 'test-user'),
    /Only events can have an end date/,
  );
  const converted = await update_journal_entry(db, range.id, {
    entry_type: 'todo',
    end_date: null,
  }, 'test-user');
  assert.equal(converted.entry_type, 'todo');
  assert.equal(converted.end_date, null);
});

test('repository uses prepared statements', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: api_message('buy duct tape'), now });

  assert.ok(db.prepared_sql.length > 0);
  assert.ok(db.prepared_sql.every((sql) => /\?1|\?/.test(sql) || /select/.test(sql.toLowerCase())));
});
