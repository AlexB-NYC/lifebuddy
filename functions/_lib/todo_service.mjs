import { add_days_to_date_string, get_app_timezone, to_local_date_string } from './date_utils.mjs';
import {
  count_auth_users,
  get_user_id_for_identity,
  use_telegram_link_code,
} from './auth_repository.mjs';
import { looks_like_finance_message, parse_finance_message } from './finance_parser.mjs';
import { create_simple_finance_entry, projected_balances } from './finance_repository.mjs';
import { apply_meridiem_to_parsed_todo, parse_todo_input } from './todo_parser.mjs';
import {
  create_todo,
  delete_pending_message,
  get_pending_message,
  has_processed_message,
  list_todos,
  mark_processed_message,
  upsert_pending_message,
  update_todo,
  upsert_user_identity,
} from './todo_repository.mjs';
import {
  format_time_zone_clarification,
  select_time_zone_option_reply,
} from './timezone_lookup.mjs';

const MAX_MESSAGE_LENGTH = 2000;
const AM_PM_PROMPT = 'AM or PM?\n1 - AM\n2 - PM';
const PENDING_AMBIGUOUS_MERIDIEM_KIND = 'ambiguous_meridiem';
const PENDING_AMBIGUOUS_TIMEZONE_KIND = 'ambiguous_timezone';

function default_user_id(env = {}) {
  return env.DEFAULT_USER_ID || 'default';
}

function allowed_telegram_ids(env = {}) {
  return String(env.TELEGRAM_ALLOWED_USER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

export function is_authorized_message(message, env = {}) {
  if (message.channel !== 'telegram') return true;
  const allowed = allowed_telegram_ids(env);
  return allowed.length === 0 || allowed.includes(String(message.external_user_id));
}

function help_text() {
  return [
    'Lifebuddy turns your messages into todos.',
    '',
    'Examples:',
    '- remind me to pay rent Friday',
    '- call the dentist tomorrow morning',
    '- list',
    '- list today',
    '- done 1',
    '- delete 1',
  ].join('\n');
}

function format_due(todo) {
  if (!todo.due_date && !todo.due_time) return '';
  return ` (${[todo.due_date, todo.due_time].filter(Boolean).join(' ')})`;
}

function parse_meridiem_reply(text) {
  const first = String(text || '').trimStart().charAt(0).toLowerCase();
  if (first === '1' || first === 'a') return 'am';
  if (first === '2' || first === 'p') return 'pm';
  return null;
}

function format_todo_list(todos, empty_text = 'No open todos.') {
  if (!todos.length) return empty_text;
  return todos.map((todo, index) => `${index + 1}. ${todo.title}${format_due(todo)}`).join('\n');
}

function parse_number_arg(text) {
  const match = text.match(/^(?:\/?done|\/?delete)\s+(\d+)\s*$/i);
  return match ? Number(match[1]) : null;
}

function command_kind(text) {
  const normalized = text.trim().toLowerCase();
  if (normalized === '/start') return 'start';
  if (normalized === '/help' || normalized === 'help') return 'help';
  if (normalized === 'list' || normalized === '/list') return 'list';
  if (normalized === 'list today' || normalized === '/today') return 'today';
  if (normalized === 'list tomorrow' || normalized === '/tomorrow') return 'tomorrow';
  if (/^\/?done(?:\s+\d+)?$/i.test(normalized)) return 'done';
  if (/^\/?delete(?:\s+\d+)?$/i.test(normalized)) return 'delete';
  return null;
}

function telegram_link_code(text) {
  const match = String(text || '').trim().match(/^\/(?:link|start)\s+([A-Za-z0-9_-]{6,})$/i);
  return match ? match[1] : null;
}

async function resolve_message_user_id(db, env, message) {
  if (message.channel !== 'telegram') return default_user_id(env);
  const linked_user_id = await get_user_id_for_identity(db, 'telegram', String(message.external_user_id));
  if (linked_user_id) return linked_user_id;
  if (await count_auth_users(db) === 0) return default_user_id(env);
  return null;
}

async function run_list_command(db, user_id, filter, timezone, now) {
  const filters = { user_id, status: 'open' };
  const today = to_local_date_string(now, timezone);
  if (filter === 'today') filters.due_date = today;
  if (filter === 'tomorrow') filters.due_date = add_days_to_date_string(today, 1);
  const todos = await list_todos(db, filters);
  if (filter === 'today') return { text: format_todo_list(todos, 'No open todos due today.') };
  if (filter === 'tomorrow') return { text: format_todo_list(todos, 'No open todos due tomorrow.') };
  return { text: format_todo_list(todos) };
}

async function run_numbered_update(db, user_id, text, status) {
  const index = parse_number_arg(text);
  if (!index) return { text: status === 'done' ? 'Use done 1 to complete a todo.' : 'Use delete 1 to cancel a todo.' };
  const todos = await list_todos(db, { user_id, status: 'open' });
  const todo = todos[index - 1];
  if (!todo) return { text: `Todo ${index} was not found in the open list.` };

  const updated = await update_todo(db, todo.id, {
    status,
    updated_at: new Date().toISOString(),
    completed_at: status === 'done' ? new Date().toISOString() : todo.completed_at,
  }, user_id);

  if (status === 'done') return { text: `Done: ${updated.title}` };
  return { text: `Cancelled: ${updated.title}` };
}

async function create_todo_from_parsed(db, user_id, parsed, { timezone, source, raw_input, now }) {
  const created_at = now.toISOString();
  return create_todo(db, {
    id: crypto.randomUUID(),
    user_id,
    title: parsed.title,
    notes: parsed.notes,
    status: 'open',
    priority: parsed.priority,
    due_date: parsed.due_date,
    due_time: parsed.due_time || parsed.due_time_label,
    timezone,
    source,
    raw_input,
    created_at,
    updated_at: created_at,
    completed_at: null,
    due_at: parsed.due_at,
    tags: parsed.tags,
  });
}

async function create_finance_from_parsed(db, user_id, parsed, { timezone, source, raw_input, now }) {
  const entry_date = to_local_date_string(now, timezone);
  const entry = await create_simple_finance_entry(db, {
    user_id,
    entry_kind: parsed.entry_kind,
    amount_cents: parsed.amount_cents,
    entry_date,
    description: parsed.description,
    source,
    raw_input,
  }, now);
  const balances = await projected_balances(db, {
    user_id,
    start_date: entry_date,
    end_date: entry_date,
  });
  const balance = balances.balances[0]?.balance;
  const amount = entry.amount;
  return {
    entry,
    text: `Added ${entry.entry_kind}: ${amount} ${entry.description} (${entry.entry_date})${balance ? ` Balance: ${balance}` : ''}`,
  };
}

function pending_lookup_for_message(message, kind = PENDING_AMBIGUOUS_MERIDIEM_KIND) {
  return {
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind,
  };
}

async function handle_pending_meridiem_reply(db, user_id, pending, message, text, timezone, now) {
  const meridiem = parse_meridiem_reply(text);
  if (!meridiem) return { text: AM_PM_PROMPT };

  const payload = JSON.parse(pending.payload);
  const parsed = apply_meridiem_to_parsed_todo(payload.parsed, meridiem, { timezone: payload.timezone || timezone });
  const todo = await create_todo_from_parsed(db, user_id, parsed, {
    timezone: payload.timezone || timezone,
    source: payload.source || message.channel,
    raw_input: payload.raw_input,
    now,
  });

  await delete_pending_message(db, pending_lookup_for_message(message));
  return { text: `Added: ${todo.title}${format_due(todo)}` };
}

async function handle_pending_timezone_reply(db, user_id, pending, message, text, timezone, now) {
  const payload = JSON.parse(pending.payload);
  const selected = select_time_zone_option_reply(text, payload.options || []);
  const prompt = format_time_zone_clarification(payload.options || []);
  if (!selected) return { text: prompt };

  await delete_pending_message(db, pending_lookup_for_message(message, PENDING_AMBIGUOUS_TIMEZONE_KIND));

  const parsed = parse_todo_input(payload.raw_input, {
    timezone: payload.timezone || timezone,
    now: payload.now ? new Date(payload.now) : now,
    resolved_time_zone: selected.timezone,
  });

  if (!parsed.title) return { text: 'I could not find a todo title. Try: remind me to pay rent Friday' };

  if (parsed.needs_timezone) {
    return prompt_for_timezone(db, user_id, message, parsed, {
      timezone: payload.timezone || timezone,
      raw_input: payload.raw_input,
      now,
    });
  }

  if (parsed.needs_meridiem && message.channel === 'telegram') {
    return prompt_for_meridiem(db, user_id, message, parsed, {
      timezone: payload.timezone || timezone,
      raw_input: payload.raw_input,
      now,
    });
  }

  const todo = await create_todo_from_parsed(db, user_id, parsed, {
    timezone: payload.timezone || timezone,
    source: payload.source || message.channel,
    raw_input: payload.raw_input,
    now,
  });

  return { text: `Added: ${todo.title}${format_due(todo)}` };
}

async function prompt_for_timezone(db, user_id, message, parsed, { timezone, raw_input, now }) {
  await upsert_pending_message(db, {
    id: crypto.randomUUID(),
    user_id,
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind: PENDING_AMBIGUOUS_TIMEZONE_KIND,
    payload: JSON.stringify({
      raw_input,
      source: message.channel,
      timezone,
      now: now.toISOString(),
      options: parsed.ambiguous_timezone?.options || [],
      ambiguous_timezone: parsed.ambiguous_timezone,
    }),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  });
  return { text: format_time_zone_clarification(parsed.ambiguous_timezone?.options || []) };
}

async function prompt_for_meridiem(db, user_id, message, parsed, { timezone, raw_input, now }) {
  await upsert_pending_message(db, {
    id: crypto.randomUUID(),
    user_id,
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind: PENDING_AMBIGUOUS_MERIDIEM_KIND,
    payload: JSON.stringify({
      raw_input,
      source: message.channel,
      timezone,
      now: now.toISOString(),
      parsed,
    }),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  });
  return { text: AM_PM_PROMPT };
}

export async function handle_incoming_message({ db, env = {}, message, now = new Date() }) {
  if (!db) return { text: 'Todo storage is not configured.' };

  const text = String(message?.text || '').trim();
  if (!text) return { text: 'Send a todo or /help for examples.' };
  if (text.length > MAX_MESSAGE_LENGTH) return { text: 'Message is too long. Please keep todos under 2000 characters.' };
  if (!is_authorized_message(message, env)) return { text: 'Not authorized.' };

  if (message.external_message_id && await has_processed_message(db, message.channel, message.external_message_id)) {
    return { text: 'OK.' };
  }

  const link_code = message.channel === 'telegram' ? telegram_link_code(text) : null;
  if (link_code) {
    const linked = await use_telegram_link_code(db, link_code, {
      external_user_id: message.external_user_id,
      display_name: message.display_name || null,
    }, now);
    await mark_processed_message(db, message);
    return linked
      ? { text: 'Telegram linked. You can now send todos, finance entries, list, done 1, or delete 1.' }
      : { text: 'That link code is invalid or expired. Sign in to LifeBuddy and generate a fresh Telegram link code.' };
  }

  const user_id = await resolve_message_user_id(db, env, message);
  if (!user_id) {
    await mark_processed_message(db, message);
    return { text: 'Telegram is not linked yet. Sign in to LifeBuddy, open Settings, generate a Telegram link code, then send /link CODE here.' };
  }
  const timezone = get_app_timezone(env);
  const received_at = message.received_at || now.toISOString();

  if (message.channel === 'telegram' && await count_auth_users(db) === 0) {
    await upsert_user_identity(db, {
      id: crypto.randomUUID(),
      user_id,
      provider: 'telegram',
      external_user_id: String(message.external_user_id),
      display_name: message.display_name || null,
      created_at: received_at,
      updated_at: now.toISOString(),
    });
  }

  if (message.channel === 'telegram') {
    const pending_timezone = await get_pending_message(db, pending_lookup_for_message(message, PENDING_AMBIGUOUS_TIMEZONE_KIND));
    if (pending_timezone) {
      const pending_outgoing = await handle_pending_timezone_reply(db, user_id, pending_timezone, message, text, timezone, now);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }

    const pending_meridiem = await get_pending_message(db, pending_lookup_for_message(message));
    if (pending_meridiem) {
      const pending_outgoing = await handle_pending_meridiem_reply(db, user_id, pending_meridiem, message, text, timezone, now);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }
  }

  const command = command_kind(text);
  let outgoing;

  if (command === 'start' || command === 'help') {
    outgoing = { text: help_text() };
  } else if (command === 'list') {
    outgoing = await run_list_command(db, user_id, 'all', timezone, now);
  } else if (command === 'today') {
    outgoing = await run_list_command(db, user_id, 'today', timezone, now);
  } else if (command === 'tomorrow') {
    outgoing = await run_list_command(db, user_id, 'tomorrow', timezone, now);
  } else if (command === 'done') {
    outgoing = await run_numbered_update(db, user_id, text, 'done');
  } else if (command === 'delete') {
    outgoing = await run_numbered_update(db, user_id, text, 'cancelled');
  } else {
    const finance = looks_like_finance_message(text) ? parse_finance_message(text) : null;
    if (finance) {
      const created = await create_finance_from_parsed(db, user_id, finance, {
        timezone,
        source: message.channel,
        raw_input: text,
        now,
      });
      outgoing = { text: created.text };
    } else if (looks_like_finance_message(text)) {
      outgoing = { text: 'I could not parse that finance entry. Try: spent $5 on pizza' };
    } else {
      const parsed = parse_todo_input(text, { timezone, now });
      if (!parsed.title) return { text: 'I could not find a todo title. Try: remind me to pay rent Friday' };

      if (parsed.needs_timezone && message.channel === 'telegram') {
        outgoing = await prompt_for_timezone(db, user_id, message, parsed, { timezone, raw_input: text, now });
      } else if (parsed.needs_timezone) {
        outgoing = { text: format_time_zone_clarification(parsed.ambiguous_timezone?.options || []) };
      } else if (parsed.needs_meridiem && message.channel === 'telegram') {
        outgoing = await prompt_for_meridiem(db, user_id, message, parsed, { timezone, raw_input: text, now });
      } else if (parsed.needs_meridiem) {
        outgoing = { text: AM_PM_PROMPT };
      } else {
        const todo = await create_todo_from_parsed(db, user_id, parsed, {
          timezone,
          source: message.channel,
          raw_input: text,
          now,
        });

        outgoing = { text: `Added: ${todo.title}${format_due(todo)}` };
      }
    }
  }

  await mark_processed_message(db, message);
  return outgoing;
}
