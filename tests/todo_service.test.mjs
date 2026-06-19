import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import { create_telegram_link_code, create_user_with_password } from '../functions/_lib/auth_repository.mjs';
import { handle_incoming_message, parse_telegram_date_range } from '../functions/_lib/todo_service.mjs';
import { create_simple_finance_entry, list_finance_entries } from '../functions/_lib/finance_repository.mjs';
import { create_todo, list_todos } from '../functions/_lib/todo_repository.mjs';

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

test('creates todo from natural language', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({ db, env, message: api_message('remind me to pay rent Friday'), now });

  assert.equal(response.text, 'Added: pay rent (2026-06-12)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos.length, 1);
  assert.equal(todos[0].title, 'pay rent');
  assert.equal(todos[0].due_date, '2026-06-12');
});

test('creates todo with no due date', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: api_message('buy duct tape'), now });

  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'buy duct tape');
  assert.equal(todos[0].due_date, '2026-06-07');
});

test('creates todo with converted explicit timezone time', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: api_message('I have a call with Ex Machina at 3pm NY time'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added: call with Ex Machina (2026-06-08 11:00)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'call with Ex Machina');
  assert.equal(todos[0].due_date, '2026-06-08');
  assert.equal(todos[0].due_time, '11:00');
  assert.equal(todos[0].source, 'api');
});

test('creates todo tags from project phrase', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: api_message('finish deck by 10 a.m. on Thursday for the ACME project'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added: finish deck (2026-06-11 10:00)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'finish deck');
  assert.equal(todos[0].due_time, '10:00');
  assert.deepEqual(todos[0].tags.map((tag) => tag.name), ['ACME']);
});

test('creates todo tags from final for phrase without project keyword', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: api_message('GOAT executive team call at 7am for GOAT'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added: GOAT executive team call (2026-06-08 07:00)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'GOAT executive team call');
  assert.equal(todos[0].due_time, '07:00');
  assert.deepEqual(todos[0].tags.map((tag) => tag.name), ['GOAT']);
});

test('creates multiple todo tags from comma-separated final for phrase', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: api_message('Run at 9:30am for conditioning, running'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added: Run (2026-06-08 09:30)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'Run');
  assert.equal(todos[0].due_time, '09:30');
  assert.deepEqual(todos[0].tags.map((tag) => tag.name), ['conditioning', 'running']);
  assert.equal([...db.tags.values()].some((tag) => tag.name === 'conditioning, running'), false);
});

test('telegram by time tonight creates a timed todo today', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Need to Generate List of Existing S3 Buckets for GOAT by 9pm tonight', 'tonight-time'),
    now: new Date('2026-06-18T18:00:00.000Z'),
  });

  assert.equal(response.text, 'Added: Generate List of Existing S3 Buckets (2026-06-18 21:00)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos.length, 1);
  assert.equal(todos[0].title, 'Generate List of Existing S3 Buckets');
  assert.equal(todos[0].due_date, '2026-06-18');
  assert.equal(todos[0].due_time, '21:00');
  assert.deepEqual(todos[0].tags.map((tag) => tag.name), ['GOAT']);
});

test('telegram ambiguous tomorrow time prompts and waits before creating todo', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env,
    message: telegram_message('call Bob tomorrow at 9', 'ambiguous-1'),
    now: new Date('2026-06-10T17:00:00.000Z'),
  });

  assert.equal(response.text, am_pm_prompt);
  assert.equal(db.todos.size, 0);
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

  assert.equal(response.text, 'Added: Call with Adam and Jay (2026-06-08 08:30)');
  assert.equal(db.pending_messages.size, 0);
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'Call with Adam and Jay');
  assert.equal(todos[0].due_time, '08:30');
  assert.deepEqual(todos[0].tags.map((tag) => tag.name), ['GOAT']);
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
  assert.equal(db.todos.size, 0);
});

test('linked telegram users can create, list, and complete todos under their account', async () => {
  const db = new FakeD1();
  const user = await create_auth_user(db);
  const external_user_id = await link_telegram_sender(db, user);

  const created = await handle_incoming_message({
    db,
    env,
    message: telegram_message('buy milk', 'linked-todo-create', external_user_id),
    now,
  });
  assert.equal(created.text, 'Added: buy milk (2026-06-07)');

  const todos = await list_todos(db, { user_id: user.id, status: 'open' });
  assert.equal(todos.length, 1);
  assert.equal(todos[0].title, 'buy milk');
  assert.equal((await list_todos(db, { user_id: 'test-user', status: 'open' })).length, 0);

  const list = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/list todos', 'linked-todo-list', external_user_id),
    now,
  });
  assert.match(list.text, /1\. buy milk/);

  const done = await handle_incoming_message({
    db,
    env,
    message: telegram_message('done 1', 'linked-todo-done', external_user_id),
    now,
  });
  assert.equal(done.text, 'Done: buy milk');
  assert.equal((await list_todos(db, { user_id: user.id, status: 'open' })).length, 0);
});

test('telegram spent message creates one-off expense without stealing todo parsing', async () => {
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
  assert.equal(db.todos.size, 0);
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
  assert.equal(db.todos.size, 0);
  const entries = await list_finance_entries(db, {
    user_id: 'test-user',
    start_date: '2026-06-19',
    end_date: '2026-06-19',
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].description, 'Bridgit Subscription');
  assert.deepEqual(entries[0].tags.map((tag) => tag.name), ['Finances']);
});

test('linked telegram finance entries use the linked account and do not create todos', async () => {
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
  assert.equal(db.todos.size, 0);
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

test('bare telegram /list prompts for list type and accepts todo or expense replies', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: telegram_message('buy milk', 'list-choice-create'), now });
  await handle_incoming_message({ db, env, message: telegram_message('spent $5 on pizza', 'list-choice-expense'), now });

  const prompt = await handle_incoming_message({ db, env, message: telegram_message('/list', 'list-choice-prompt'), now });
  assert.equal(prompt.text, 'What would you like to list?\n1 - Todos\n2 - Expenses');

  const todos = await handle_incoming_message({ db, env, message: telegram_message('1', 'list-choice-todos'), now });
  assert.match(todos.text, /1\. buy milk/);

  const prompt_again = await handle_incoming_message({ db, env, message: telegram_message('/list', 'list-choice-prompt-2'), now });
  assert.equal(prompt_again.text, 'What would you like to list?\n1 - Todos\n2 - Expenses');

  const expenses = await handle_incoming_message({ db, env, message: telegram_message('expenses', 'list-choice-expenses'), now });
  assert.match(expenses.text, /Recent expenses/);
  assert.match(expenses.text, /1\. 6\/7 - \$5\.00 - pizza/);
  assert.match(expenses.text, /Total: \$5\.00/);
});

test('invalid bare telegram /list reply repeats the prompt', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: telegram_message('/list', 'list-invalid-start'), now });
  const response = await handle_incoming_message({ db, env, message: telegram_message('groceries', 'list-invalid-reply'), now });
  assert.equal(response.text, 'What would you like to list?\n1 - Todos\n2 - Expenses');
  assert.equal([...db.pending_messages.values()].some((pending) => pending.kind === 'list_choice'), true);
});

test('/list todos supports inclusive date ranges and keeps done numbering scoped to the last list', async () => {
  const db = new FakeD1();
  await create_todo(db, {
    id: 'in-range',
    user_id: 'test-user',
    title: 'in range task',
    notes: null,
    status: 'open',
    priority: 'normal',
    due_date: '2026-06-14',
    due_time: '09:00',
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    created_at: '2026-06-07T01:00:00.000Z',
    updated_at: '2026-06-07T01:00:00.000Z',
    completed_at: null,
  });
  await create_todo(db, {
    id: 'out-of-range',
    user_id: 'test-user',
    title: 'out of range task',
    notes: null,
    status: 'open',
    priority: 'normal',
    due_date: '2026-06-22',
    due_time: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    created_at: '2026-06-07T02:00:00.000Z',
    updated_at: '2026-06-07T02:00:00.000Z',
    completed_at: null,
  });

  const list = await handle_incoming_message({
    db,
    env,
    message: telegram_message('/list todos for 6/14 through 6/21', 'list-todos-range'),
    now: new Date('2026-06-14T12:00:00.000Z'),
  });

  assert.match(list.text, /Todos Jun 14-Jun 21/);
  assert.match(list.text, /1\. in range task \(2026-06-14 09:00\)/);
  assert.doesNotMatch(list.text, /out of range/);

  const done = await handle_incoming_message({
    db,
    env,
    message: telegram_message('done 1', 'list-todos-range-done'),
    now: new Date('2026-06-14T12:01:00.000Z'),
  });
  assert.equal(done.text, 'Done: in range task');
  assert.equal((await list_todos(db, { user_id: 'test-user', status: 'open' })).map((todo) => todo.title).join(','), 'out of range task');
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
  assert.match(response.text, /Accounts:\nDefault Checking: \$70\.00/);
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
  assert.equal(invalid_list.text, 'Supported list types: /list todos or /list expenses.');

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
  assert.equal(db.todos.size, 0);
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

  assert.equal(response.text, 'Added: Call with Adam and Jay (2026-06-13 08:30)');
  assert.equal(db.pending_messages.size, 0);
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'Call with Adam and Jay');
  assert.equal(todos[0].due_time, '08:30');
  assert.deepEqual(todos[0].tags.map((tag) => tag.name), ['GOAT']);
});

test('telegram semantic morning creates abstraction todo with matching local date', async () => {
  const db = new FakeD1();
  const response = await handle_incoming_message({
    db,
    env: { ...env, APP_TIMEZONE: 'America/Anchorage' },
    message: telegram_message('Need to respond to Datamoon email tomorrow morning for GOAT', 'semantic-morning'),
    now: new Date('2026-06-08T08:15:00.000Z'),
  });

  assert.equal(response.text, 'Added: respond to Datamoon email (2026-06-09 morning)');
  assert.equal(db.pending_messages.size, 0);
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'respond to Datamoon email');
  assert.equal(todos[0].due_date, '2026-06-09');
  assert.equal(todos[0].due_time, 'morning');
  assert.equal(todos[0].due_at, null);
  assert.equal(todos[0].time_abstraction_name, 'morning');
  assert.equal(todos[0].due_start_time, '09:00');
  assert.equal(todos[0].due_duration_minutes, 180);
  assert.deepEqual(todos[0].tags.map((tag) => tag.name), ['GOAT']);
});

async function create_pending_ambiguous_todo(db, reply_text) {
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

test('telegram reply 1 creates AM todo and clears pending state', async () => {
  const db = new FakeD1();
  const response = await create_pending_ambiguous_todo(db, '1');

  assert.equal(response.text, 'Added: call Bob (2026-06-11 09:00)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].due_time, '09:00');
  assert.equal(db.pending_messages.size, 0);
});

test('telegram reply 2 creates PM todo and clears pending state', async () => {
  const db = new FakeD1();
  const response = await create_pending_ambiguous_todo(db, '2');

  assert.equal(response.text, 'Added: call Bob (2026-06-11 21:00)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].due_time, '21:00');
  assert.equal(db.pending_messages.size, 0);
});

test('telegram reply am creates AM by first character', async () => {
  const db = new FakeD1();
  const response = await create_pending_ambiguous_todo(db, 'am');

  assert.equal(response.text, 'Added: call Bob (2026-06-11 09:00)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].due_time, '09:00');
});

test('telegram reply pm creates PM by first character', async () => {
  const db = new FakeD1();
  const response = await create_pending_ambiguous_todo(db, 'pm');

  assert.equal(response.text, 'Added: call Bob (2026-06-11 21:00)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].due_time, '21:00');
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
  assert.equal(db.todos.size, 0);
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
  assert.equal(db.todos.size, 0);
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
  assert.equal(db.todos.size, 0);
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
  assert.equal(db.todos.size, 0);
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

test('timezone then AM reply creates converted todo with clean title', async () => {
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

  assert.equal(response.text, 'Added: Call Adam (2026-06-13 05:30)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos.length, 1);
  assert.equal(todos[0].title, 'Call Adam');
  assert.equal(todos[0].due_time, '05:30');
  assert.equal(db.pending_messages.size, 0);
});

test('AZ timezone prompts only for AM/PM and creates clean tagged todo after reply', async () => {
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

  assert.equal(response.text, 'Added: Call with Adam and Jay (2026-06-13 08:30)');
  const todos = await list_todos(db, { user_id: 'test-user', status: 'open' });
  assert.equal(todos[0].title, 'Call with Adam and Jay');
  assert.equal(todos[0].due_time, '08:30');
  assert.deepEqual(todos[0].tags.map((tag) => tag.name), ['ex machina']);
});

test('lists open todos and today todos', async () => {
  const db = new FakeD1();
  await create_todo(db, {
    id: 'today',
    user_id: 'test-user',
    title: 'today task',
    notes: null,
    status: 'open',
    priority: 'normal',
    due_date: '2026-06-07',
    due_time: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
    created_at: '2026-06-07T01:00:00.000Z',
    updated_at: '2026-06-07T01:00:00.000Z',
    completed_at: null,
  });
  await create_todo(db, {
    id: 'later',
    user_id: 'test-user',
    title: 'later task',
    notes: null,
    status: 'open',
    priority: 'normal',
    due_date: '2026-06-08',
    due_time: null,
    timezone: 'America/Los_Angeles',
    source: 'api',
    raw_input: null,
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

test('marks todo done and cancels todo by deterministic open list order', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: api_message('first task'), now });
  await handle_incoming_message({ db, env, message: api_message('second task'), now });

  const done = await handle_incoming_message({ db, env, message: api_message('done 1'), now });
  assert.match(done.text, /Done: first task/);

  const cancel = await handle_incoming_message({ db, env, message: api_message('delete 1'), now });
  assert.match(cancel.text, /Cancelled: second task/);

  const open = await list_todos(db, { user_id: 'test-user', status: 'open' });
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
  assert.equal(db.todos.size, 0);
});

test('prevents duplicate todos for duplicate messages', async () => {
  const db = new FakeD1();
  const message = api_message('buy duct tape', 'msg-1');

  await handle_incoming_message({ db, env, message, now });
  const duplicate = await handle_incoming_message({ db, env, message, now });

  assert.equal(duplicate.text, 'OK.');
  assert.equal(db.todos.size, 1);
});

test('repository uses prepared statements', async () => {
  const db = new FakeD1();
  await handle_incoming_message({ db, env, message: api_message('buy duct tape'), now });

  assert.ok(db.prepared_sql.length > 0);
  assert.ok(db.prepared_sql.every((sql) => /\?1|\?/.test(sql) || /select/.test(sql.toLowerCase())));
});
