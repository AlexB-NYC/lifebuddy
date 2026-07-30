import { add_days_to_date_string, get_app_timezone, to_local_date_string } from './date_utils.mjs';
import {
  count_auth_users,
  get_user_id_for_identity,
  use_telegram_link_code,
} from './auth_repository.mjs';
import {
  create_loan_finance_entry,
  create_reconciliation_entry,
  create_simple_finance_entry,
  format_cents_usd,
  list_finance_entries,
  list_journal_entries as list_finance_journal_entries,
  projected_balances,
} from './finance_repository.mjs';
import { schedule_fitness_workout } from './fitness_repository.mjs';
import { apply_meridiem_to_parsed_journal, parse_journal_input } from './journal_parser.mjs';
import {
  create_journal_entry,
  delete_pending_message,
  get_journal_entry,
  get_pending_message,
  has_processed_message,
  list_journal_entries,
  mark_processed_message,
  upsert_pending_message,
  update_journal_entry,
  upsert_user_identity,
} from './journal_repository.mjs';
import {
  format_time_zone_clarification,
  select_time_zone_option_reply,
} from './timezone_lookup.mjs';
import { list_time_abstractions } from './time_abstractions_repository.mjs';
import {
  format_numbered_saved_workouts_prompt,
  get_numbered_saved_workouts,
  is_workout_schedule_cancel,
  is_workouts_command,
  parse_workout_schedule_message,
  scheduled_workout_confirmation,
  workout_by_number,
} from './telegram_workout_scheduler.mjs';
import {
  classify_telegram_route,
  telegram_slash_command,
  UNKNOWN_COMMAND_TEXT,
} from './telegram_router.mjs';

const MAX_MESSAGE_LENGTH = 2000;
const AM_PM_PROMPT = 'AM or PM?\n1 - AM\n2 - PM';
const LIST_CHOICE_PROMPT = 'What would you like to list?\n1 - Journal\n2 - Expenses';
const PENDING_AMBIGUOUS_MERIDIEM_KIND = 'ambiguous_meridiem';
const PENDING_AMBIGUOUS_TIMEZONE_KIND = 'ambiguous_timezone';
const PENDING_LIST_CHOICE_KIND = 'list_choice';
const PENDING_LAST_JOURNAL_LIST_KIND = 'last_journal_list';
const PENDING_WORKOUT_LIST_KIND = 'workout_schedule_list';
const PENDING_WORKOUT_TIME_KIND = 'workout_schedule_time';
const PENDING_WORKOUT_AMBIGUOUS_MERIDIEM_KIND = 'workout_schedule_ambiguous_meridiem';
const PENDING_WORKOUT_AMBIGUOUS_TIMEZONE_KIND = 'workout_schedule_ambiguous_timezone';
const MAX_TELEGRAM_LIST_ITEMS = 25;

async function log_service_event(logger, event = {}) {
  if (typeof logger !== 'function') return;
  try {
    await logger(event);
  } catch {
    // Platform logging must never affect the user-facing operation.
  }
}

function parsed_journal_log_details(parsed = {}) {
  if (!parsed) return {};
  return {
    kind: parsed.kind,
    entry_type: parsed.entry_type,
    title: parsed.title,
    entry_date: parsed.entry_date || parsed.due_date || null,
    end_date: parsed.end_date || null,
    start_time: parsed.start_time || parsed.due_time || parsed.due_start_time || null,
    end_time: parsed.end_time || null,
    duration_minutes: parsed.duration_minutes || parsed.due_duration_minutes || null,
    time_abstraction_name: parsed.time_abstraction_name || null,
    needs_meridiem: Boolean(parsed.needs_meridiem),
    needs_timezone: Boolean(parsed.needs_timezone),
    tags: parsed.tags || [],
  };
}

function route_log_details(route = {}) {
  const parsed = route.parsed || {};
  return {
    route: route.route,
    reason: route.reason || null,
    command_kind: route.command?.kind || null,
    normalized_text: route.normalized_text || null,
    entry_kind: parsed.entry_kind || null,
    amount_cents: parsed.amount_cents ?? null,
    principal_cents: parsed.principal_cents ?? null,
    due_date: parsed.due_date || null,
    description: parsed.description || null,
    lender: parsed.lender || null,
    workout_number: parsed.workout_number || null,
    date_time_text: parsed.date_time_text || null,
  };
}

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
    'Lifebuddy turns your messages into Journal entries and notes.',
    '',
    'Examples:',
    '- Need to call Mom',
    '- Saw an eagle near the trailhead',
    '- Meeting Friday from 2pm to 3pm for work',
    '- Run for 90 minutes for fitness',
    '- /list journal',
    '- /list notes',
    '- /list expenses for 6/14 through 6/21',
    '- /finances',
    '- /workouts',
    '- Workout 3 Saturday at 3pm',
    '- spent $5 on pizza',
    '- Borrowed $5 from Mom until Friday',
    '- list today',
    '- done 1',
    '- delete 1',
  ].join('\n');
}

function format_entry_when(entry) {
  const time = entry.time_abstraction_name || entry.start_time;
  const date = entry.end_date && entry.end_date !== entry.entry_date
    ? `${entry.entry_date} to ${entry.end_date}`
    : entry.entry_date;
  if (!date && !time) return '';
  return ` (${[date, time].filter(Boolean).join(' ')})`;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function parse_date_token(value, { timezone, now }) {
  const match = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (!match) return null;
  const current_year = Number(to_local_date_string(now, timezone).slice(0, 4));
  let year = match[3] ? Number(match[3]) : current_year;
  if (year < 100) year += 2000;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function date_pattern() {
  return '(\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2}|\\/\\d{4})?)';
}

export function parse_telegram_date_range(text, { timezone = 'America/Los_Angeles', now = new Date() } = {}) {
  const phrase = String(text || '').trim();
  if (!phrase) return null;
  const date = date_pattern();
  const patterns = [
    new RegExp(`^(?:for|on)\\s+${date}\\s+(?:through|to)\\s+${date}$`, 'i'),
    new RegExp(`^from\\s+${date}\\s+to\\s+${date}$`, 'i'),
    new RegExp(`^${date}\\s*-\\s*${date}$`, 'i'),
    new RegExp(`^(?:for|on)\\s+${date}$`, 'i'),
    new RegExp(`^${date}$`, 'i'),
  ];

  for (const pattern of patterns) {
    const match = phrase.match(pattern);
    if (!match) continue;
    const start_date = parse_date_token(match[1], { timezone, now });
    const end_date = parse_date_token(match[2] || match[1], { timezone, now });
    if (!start_date || !end_date) throw new Error('Use dates like 6/14 or from 6/14 to 6/21.');
    if (end_date < start_date) throw new Error('End date must be on or after start date.');
    return { start_date, end_date };
  }

  throw new Error('Use dates like 6/14 or from 6/14 to 6/21.');
}

function format_short_date(date_string, { include_year = false } = {}) {
  const [year, month, day] = String(date_string || '').split('-').map(Number);
  if (!year || !month || !day) return String(date_string || '');
  return include_year ? `${month}/${day}/${year}` : `${month}/${day}`;
}

function format_title_date(date_string) {
  const [year, month, day] = String(date_string || '').split('-').map(Number);
  if (!year || !month || !day) return String(date_string || '');
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function format_range_label(range, fallback = 'Recent') {
  if (!range) return fallback;
  if (range.start_date === range.end_date) return format_title_date(range.start_date);
  return `${format_title_date(range.start_date)}-${format_title_date(range.end_date)}`;
}

function parse_meridiem_reply(text) {
  const first = String(text || '').trimStart().charAt(0).toLowerCase();
  if (first === '1' || first === 'a') return 'am';
  if (first === '2' || first === 'p') return 'pm';
  return null;
}

function format_journal_list(entries, empty_text = 'No open Journal entries.') {
  if (!entries.length) return empty_text;
  return entries.map((entry, index) => `${index + 1}. ${entry.title}${format_entry_when(entry)}`).join('\n');
}

function parse_number_arg(text) {
  const match = text.match(/^(?:\/?done|\/?delete)\s+(\d+)\s*$/i);
  return match ? Number(match[1]) : null;
}

function command_kind(text) {
  const normalized = text.trim().toLowerCase();
  if (normalized === '/start') return 'start';
  if (normalized === '/help' || normalized === 'help') return 'help';
  if (normalized === 'list today' || normalized === '/today') return 'today';
  if (normalized === 'list tomorrow' || normalized === '/tomorrow') return 'tomorrow';
  if (/^\/?done(?:\s+\d+)?$/i.test(normalized)) return 'done';
  if (/^\/?delete(?:\s+\d+)?$/i.test(normalized)) return 'delete';
  return null;
}

function is_bare_list_command(text) {
  return /^\/?list\s*$/i.test(String(text || '').trim());
}

function parse_list_choice_reply(text) {
  const normalized = String(text || '').trim().toLowerCase().replace(/^\//, '');
  if (['1', 'j', 'journal', 'entry', 'entries'].includes(normalized)) return 'journal';
  if (['2', 'e', 'expense', 'expenses', 'finance', 'finances'].includes(normalized)) return 'expenses';
  return null;
}

function parse_list_command(text, { timezone, now }) {
  const match = String(text || '').trim().match(/^\/?list\s+(\S+)(.*)$/i);
  if (!match) return null;
  const type = match[1].toLowerCase();
  const suffix = String(match[2] || '').trim();
  if (type === 'today' || type === 'tomorrow') return null;
  if (['journal', 'entry', 'entries'].includes(type)) {
    return { kind: 'list_journal_entries', range: parse_telegram_date_range(suffix, { timezone, now }) };
  }
  if (type === 'notes') {
    return { kind: 'list_journal_notes', range: parse_telegram_date_range(suffix, { timezone, now }) };
  }
  if (['expense', 'expenses', 'finance', 'finances'].includes(type)) {
    return { kind: 'list_expenses', range: parse_telegram_date_range(suffix, { timezone, now }) };
  }
  return { kind: 'invalid_list_type' };
}

function parse_finances_command(text, { timezone, now }) {
  const match = String(text || '').trim().match(/^\/?finances(?:\s+(.*))?$/i);
  if (!match) return null;
  return { kind: 'finances', range: parse_telegram_date_range(match[1] || '', { timezone, now }) };
}

function telegram_link_code(text) {
  const match = String(text || '').trim().match(/^\/(?:link|start)(?:@[A-Za-z0-9_]+)?\s+([A-Za-z0-9_-]{6,})$/i);
  return match ? match[1] : null;
}

async function resolve_message_user_id(db, env, message) {
  if (message.channel !== 'telegram') return default_user_id(env);
  const linked_user_id = await get_user_id_for_identity(db, 'telegram', String(message.external_user_id));
  if (linked_user_id) return linked_user_id;
  if (await count_auth_users(db) === 0) return default_user_id(env);
  return null;
}

async function remember_last_journal_list(db, user_id, message, entries, now) {
  if (message.channel !== 'telegram') return;
  await upsert_pending_message(db, {
    id: crypto.randomUUID(),
    user_id,
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind: PENDING_LAST_JOURNAL_LIST_KIND,
    payload: JSON.stringify({ entry_ids: entries.map((entry) => entry.id) }),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  });
}

async function run_list_command(db, user_id, filter, timezone, now, message = null) {
  const filters = { user_id, status: 'open', kind: 'entry' };
  const today = to_local_date_string(now, timezone);
  const target_date = filter === 'today'
    ? today
    : filter === 'tomorrow'
      ? add_days_to_date_string(today, 1)
      : null;
  if (target_date) filters.entry_date = target_date;
  const entries = await list_journal_entries(db, filters);
  if (message) await remember_last_journal_list(db, user_id, message, entries, now);
  if (filter === 'today') return { text: format_journal_list(entries, 'No open Journal entries today.') };
  if (filter === 'tomorrow') return { text: format_journal_list(entries, 'No open Journal entries tomorrow.') };
  return { text: format_journal_list(entries) };
}

async function run_journal_list_command(db, user_id, range, timezone, now, message = null, { kind = 'entry' } = {}) {
  const filters = { user_id, status: 'open', kind };
  if (range) {
    filters.start_date = range.start_date;
    filters.end_date = range.end_date;
  }
  const entries = await list_journal_entries(db, filters);
  if (message && kind === 'entry') await remember_last_journal_list(db, user_id, message, entries, now);
  const noun = kind === 'note' ? 'Notes' : 'Journal';
  const title = range ? `${noun} ${format_range_label(range)}` : null;
  const empty = kind === 'note'
    ? (range ? 'No notes in that range.' : 'No notes.')
    : (range ? 'No open Journal entries in that range.' : 'No open Journal entries.');
  const body = format_journal_list(entries, empty);
  return { text: title ? `${title}\n${body}` : body };
}

async function journal_entries_from_last_list(db, user_id, message) {
  if (message?.channel !== 'telegram') return [];
  const pending = await get_pending_message(db, pending_lookup_for_message(message, PENDING_LAST_JOURNAL_LIST_KIND));
  if (!pending) return [];
  const payload = JSON.parse(pending.payload || '{}');
  const entry_ids = Array.isArray(payload.entry_ids) ? payload.entry_ids : [];
  const entries = [];
  for (const entry_id of entry_ids) {
    const entry = await get_journal_entry(db, entry_id, user_id);
    if (entry?.status === 'open' && entry.kind !== 'note') entries.push(entry);
  }
  return entries;
}

async function run_numbered_update(db, user_id, text, status, message = null) {
  const index = parse_number_arg(text);
  if (!index) return { text: status === 'done' ? 'Use done 1 to complete a Journal entry.' : 'Use delete 1 to cancel a Journal entry.' };
  const last_list = await journal_entries_from_last_list(db, user_id, message);
  const entries = last_list.length
    ? last_list
    : await list_journal_entries(db, {
      user_id,
      status: 'open',
      kind: 'entry',
      ...(status === 'done' ? { entry_type: 'todo' } : {}),
    });
  const entry = entries[index - 1];
  if (!entry) return { text: `Journal entry ${index} was not found in the open list.` };
  if (status === 'done' && entry.entry_type !== 'todo') return { text: 'Only To-Dos can be completed.' };

  const updated = await update_journal_entry(db, entry.id, {
    status,
    updated_at: new Date().toISOString(),
    completed_at: status === 'done' ? new Date().toISOString() : entry.completed_at,
  }, user_id);

  if (status === 'done') return { text: `Done: ${updated.title}` };
  return { text: `Cancelled: ${updated.title}` };
}

async function create_journal_entry_from_parsed(db, user_id, parsed, { timezone, source, raw_input, now, logger = null }) {
  const created_at = now.toISOString();
  const entry_input = {
    id: crypto.randomUUID(),
    user_id,
    kind: parsed.kind || 'entry',
    entry_type: parsed.entry_type || 'event',
    title: parsed.title,
    body: parsed.body ?? parsed.notes ?? null,
    status: 'open',
    priority: parsed.priority || 'normal',
    entry_date: parsed.entry_date || parsed.due_date || (parsed.kind === 'note' ? to_local_date_string(now, timezone) : null),
    end_date: parsed.end_date || null,
    start_time: parsed.start_time || parsed.due_start_time || parsed.due_time || parsed.due_time_label || null,
    end_time: parsed.end_time || null,
    duration_minutes: parsed.duration_minutes ?? parsed.due_duration_minutes ?? null,
    timezone,
    source,
    raw_input,
    source_timezone: parsed.source_timezone || null,
    source_time_text: parsed.source_time_text || parsed.source_due_time || null,
    start_at: parsed.start_at || parsed.due_at || null,
    end_at: parsed.end_at || null,
    created_at,
    updated_at: created_at,
    completed_at: null,
    time_abstraction_id: parsed.time_abstraction_id || null,
    time_abstraction_name: parsed.time_abstraction_name || null,
    tags: parsed.tags,
  };

  await log_service_event(logger, {
    source: 'journal',
    operation: 'telegram.journal.create.start',
    message: 'Creating Journal entry from Telegram parse result.',
    user_id,
    details: {
      id: entry_input.id,
      title: entry_input.title,
      kind: entry_input.kind,
      entry_type: entry_input.entry_type,
      entry_date: entry_input.entry_date,
      end_date: entry_input.end_date,
      start_time: entry_input.start_time,
      end_time: entry_input.end_time,
      duration_minutes: entry_input.duration_minutes,
      tags: entry_input.tags || [],
    },
  });

  try {
    const entry = await create_journal_entry(db, entry_input);
    await log_service_event(logger, {
      source: 'journal',
      operation: 'telegram.journal.create.success',
      message: 'Created Journal entry.',
      user_id,
      details: {
        id: entry.id,
        title: entry.title,
        kind: entry.kind,
        entry_type: entry.entry_type,
        entry_date: entry.entry_date,
        end_date: entry.end_date,
        start_time: entry.start_time,
      },
    });
    return entry;
  } catch (error) {
    await log_service_event(logger, {
      level: 'error',
      source: 'journal',
      operation: 'telegram.journal.create.error',
      message: 'Journal entry creation failed.',
      user_id,
      details: { error: error?.message || String(error), title: entry_input.title },
    });
    throw error;
  }
}

function format_journal_created(entry) {
  if (entry.kind === 'note') return `Added note: ${entry.title}`;
  const label = entry.entry_type === 'todo' ? 'To-Do' : 'event';
  return `Added ${label}: ${entry.title}${format_entry_when(entry)}`;
}

async function create_finance_from_parsed(db, user_id, parsed, { timezone, source, raw_input, now, logger = null }) {
  const entry_date = parsed.entry_date || to_local_date_string(now, timezone);
  await log_service_event(logger, {
    source: 'finance',
    operation: 'telegram.finance.create.start',
    message: 'Creating finance entry from Telegram parse result.',
    user_id,
    details: {
      entry_kind: parsed.entry_kind,
      amount_cents: parsed.amount_cents,
      entry_date,
      due_date: parsed.due_date || null,
      description: parsed.description,
      account_hint: parsed.account_hint || null,
      lender: parsed.lender || null,
      tags: parsed.tags || [],
    },
  });

  let entry;
  let loan = null;
  try {
    if (parsed.entry_kind === 'loan') {
      loan = await create_loan_finance_entry(db, {
        user_id,
        principal_cents: parsed.principal_cents ?? parsed.amount_cents,
        entry_date,
        due_date: parsed.due_date,
        lender: parsed.lender,
        description: parsed.description || 'Loan',
        charge: parsed.charge,
        source,
        raw_input,
        tags: parsed.tags,
      }, now);
      entry = loan.borrowed_entry;
    } else if (parsed.entry_kind === 'reconciliation') {
      entry = await create_reconciliation_entry(db, {
        user_id,
        amount_cents: parsed.amount_cents,
        entry_date,
        description: parsed.description || 'Reconciliation',
        source,
        raw_input,
        tags: parsed.tags,
      }, now);
    } else {
      entry = await create_simple_finance_entry(db, {
        user_id,
        entry_kind: parsed.entry_kind,
        amount_cents: parsed.amount_cents,
        entry_date,
        description: parsed.description,
        source,
        raw_input,
        tags: parsed.tags,
      }, now);
    }
  } catch (error) {
    await log_service_event(logger, {
      level: 'error',
      source: 'finance',
      operation: 'telegram.finance.create.error',
      message: 'Finance entry creation failed.',
      user_id,
      details: { error: error?.message || String(error), description: parsed.description },
    });
    throw error;
  }
  let balances = null;
  try {
    balances = await projected_balances(db, {
      user_id,
      start_date: entry_date,
      end_date: entry_date,
    });
  } catch {
    balances = null;
  }
  const balance = balances?.balances?.[0]?.balance || null;
  const bank_line = (entry.lines || []).find((line) => line.account?.is_bank_account);
  const account_name = loan?.bank_account?.name || bank_line?.account?.name || balances?.account?.name || 'Account';
  const kind_label = entry.entry_kind === 'income'
    ? 'income'
    : entry.entry_kind === 'reconciliation'
      ? 'reconciliation'
      : 'expense';
  await log_service_event(logger, {
    source: 'finance',
    operation: 'telegram.finance.create.success',
    message: 'Created finance entry.',
    user_id,
    details: {
      id: entry.id,
      entry_kind: parsed.entry_kind === 'loan' ? 'loan' : entry.entry_kind,
      amount_cents: entry.amount_cents,
      entry_date: entry.entry_date,
      due_date: loan?.due_date || null,
      description: entry.description,
      account_name,
      account_hint: parsed.account_hint || null,
      repayment_entry_id: loan?.repayment_entry?.id || null,
    },
  });
  if (loan) {
    const charge_line = loan.total_due_cents > loan.principal_cents
      ? `Fee/interest: ${format_cents_usd(loan.total_due_cents - loan.principal_cents)}`
      : null;
    return {
      entry: loan,
      text: [
        'Recorded loan:',
        `Principal: ${format_cents_usd(loan.principal_cents)}`,
        `Lender: ${loan.lender || 'Loan'}`,
        `Borrowed: ${format_short_date(loan.entry_date, { include_year: true })}`,
        `Due: ${format_short_date(loan.due_date, { include_year: true })}`,
        charge_line,
        `Total due: ${format_cents_usd(loan.total_due_cents)}`,
        `Account: ${account_name}`,
        entry.tags?.length ? `Tags: ${entry.tags.map((tag) => tag.name).join(', ')}` : null,
        balance ? `Balance: ${balance}` : null,
      ].filter(Boolean).join('\n'),
    };
  }
  return {
    entry,
    text: [
      `Recorded ${kind_label}:`,
      `${entry.amount} - ${entry.description}`,
      `Date: ${format_short_date(entry.entry_date, { include_year: true })}`,
      `Account: ${account_name}`,
      entry.tags?.length ? `Tags: ${entry.tags.map((tag) => tag.name).join(', ')}` : null,
      balance ? `Balance: ${balance}` : null,
    ].filter(Boolean).join('\n'),
  };
}

function pending_lookup_for_message(message, kind = PENDING_AMBIGUOUS_MERIDIEM_KIND) {
  return {
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind,
  };
}

async function handle_pending_meridiem_reply(db, user_id, pending, message, text, timezone, now, logger = null) {
  const meridiem = parse_meridiem_reply(text);
  if (!meridiem) return { text: AM_PM_PROMPT };

  const payload = JSON.parse(pending.payload);
  const parsed = apply_meridiem_to_parsed_journal(payload.parsed, meridiem, { timezone: payload.timezone || timezone });
  const entry = await create_journal_entry_from_parsed(db, user_id, parsed, {
    timezone: payload.timezone || timezone,
    source: payload.source || message.channel,
    raw_input: payload.raw_input,
    now,
    logger,
  });

  await delete_pending_message(db, pending_lookup_for_message(message));
  return { text: format_journal_created(entry) };
}

async function handle_pending_timezone_reply(db, user_id, pending, message, text, timezone, now, logger = null) {
  const payload = JSON.parse(pending.payload);
  const selected = select_time_zone_option_reply(text, payload.options || []);
  const prompt = format_time_zone_clarification(payload.options || []);
  if (!selected) return { text: prompt };

  await delete_pending_message(db, pending_lookup_for_message(message, PENDING_AMBIGUOUS_TIMEZONE_KIND));

  const time_abstractions = await list_time_abstractions(db, user_id, { include_disabled: false });
  const parsed = parse_journal_input(payload.raw_input, {
    timezone: payload.timezone || timezone,
    now: payload.now ? new Date(payload.now) : now,
    resolved_time_zone: selected.timezone,
    time_abstractions,
  });

  if (!parsed.title) return { text: 'I could not find a Journal title. Try: remind me to pay rent Friday' };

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

  const entry = await create_journal_entry_from_parsed(db, user_id, parsed, {
    timezone: payload.timezone || timezone,
    source: payload.source || message.channel,
    raw_input: payload.raw_input,
    now,
    logger,
  });

  return { text: format_journal_created(entry) };
}

async function prompt_for_list_choice(db, user_id, message, now) {
  await upsert_pending_message(db, {
    id: crypto.randomUUID(),
    user_id,
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind: PENDING_LIST_CHOICE_KIND,
    payload: JSON.stringify({}),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  });
  return { text: LIST_CHOICE_PROMPT };
}

async function handle_pending_list_choice_reply(db, user_id, pending, message, text, timezone, now) {
  const choice = parse_list_choice_reply(text);
  if (!choice) return { text: LIST_CHOICE_PROMPT };
  await delete_pending_message(db, pending_lookup_for_message(message, PENDING_LIST_CHOICE_KIND));
  if (choice === 'journal') return run_journal_list_command(db, user_id, null, timezone, now, message);
  return run_expense_list_command(db, user_id, null, timezone, now);
}

function format_expense_list(entries, { range = null, total_available = null } = {}) {
  const shown = entries.slice(0, MAX_TELEGRAM_LIST_ITEMS);
  const label = range ? `Expenses ${format_range_label(range)}` : 'Recent expenses';
  if (!shown.length) return `${label}\nNo expenses found.`;
  const lines = shown.map((entry, index) => `${index + 1}. ${format_short_date(entry.entry_date)} - ${entry.amount} - ${entry.description}`);
  const total = entries.reduce((sum, entry) => sum + Number(entry.amount_cents || 0), 0);
  const overflow = total_available && total_available > shown.length
    ? `\n\nShowing ${shown.length} of ${total_available} expenses. Use a date range to narrow this list.`
    : '';
  return `${label}\n${lines.join('\n')}\n\nTotal: ${format_cents_usd(total)}${overflow}`;
}

async function run_expense_list_command(db, user_id, range, timezone, now) {
  let expenses;
  let total_available;
  if (range) {
    expenses = (await list_finance_entries(db, {
      user_id,
      start_date: range.start_date,
      end_date: range.end_date,
    })).filter((entry) => entry.entry_kind === 'expense');
    total_available = expenses.length;
  } else {
    const today = to_local_date_string(now, timezone);
    expenses = (await list_finance_journal_entries(db, {
      user_id,
      start_date: '0000-01-01',
      end_date: today,
    }))
      .filter((entry) => entry.entry_kind === 'expense')
      .sort((left, right) => (
        right.entry_date.localeCompare(left.entry_date)
        || String(right.created_at || '').localeCompare(String(left.created_at || ''))
      ));
    total_available = expenses.length;
  }
  return { text: format_expense_list(expenses, { range, total_available }) };
}

function default_finance_range(timezone, now) {
  const today = to_local_date_string(now, timezone);
  return { start_date: `${today.slice(0, 8)}01`, end_date: today };
}

async function run_finances_command(db, user_id, range, timezone, now) {
  const effective_range = range || default_finance_range(timezone, now);
  const entries = await list_finance_entries(db, {
    user_id,
    start_date: effective_range.start_date,
    end_date: effective_range.end_date,
  });
  const income = entries
    .filter((entry) => entry.entry_kind === 'income')
    .reduce((sum, entry) => sum + Number(entry.amount_cents || 0), 0);
  const expenses = entries
    .filter((entry) => entry.entry_kind === 'expense')
    .reduce((sum, entry) => sum + Number(entry.amount_cents || 0), 0);
  const net = income - expenses;
  let account_line = null;
  try {
    const balances = await projected_balances(db, {
      user_id,
      start_date: effective_range.end_date,
      end_date: effective_range.end_date,
    });
    if (balances.balances[0]) {
      account_line = `${balances.label || balances.account?.name || 'All bank accounts'}: ${balances.balances[0].balance}`;
    }
  } catch {
    account_line = null;
  }

  return {
    text: [
      `Finances ${format_range_label(effective_range)}`,
      `Income: ${format_cents_usd(income)}`,
      `Expenses: ${format_cents_usd(expenses)}`,
      `Net: ${format_cents_usd(net)}`,
      account_line ? `\nAccounts:\n${account_line}` : null,
    ].filter(Boolean).join('\n'),
  };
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

async function workout_schedule_parse(db, user_id, date_time_text, { timezone, now, resolved_time_zone = null }) {
  const time_abstractions = await list_time_abstractions(db, user_id, { include_disabled: false });
  return parse_journal_input(date_time_text, {
    timezone,
    now,
    time_abstractions,
    resolved_time_zone,
  });
}

function workout_start_time_from_parsed(parsed = {}) {
  return parsed.start_time || parsed.due_time || parsed.due_start_time || null;
}

async function schedule_workout_from_parsed(db, user_id, workout, parsed, now, logger = null) {
  const start_time = workout_start_time_from_parsed(parsed);
  if (!start_time) return null;
  const input = {
    workout_id: workout.id,
    scheduled_date: parsed.entry_date || parsed.due_date,
    start_time,
    duration_minutes: 60,
  };
  await log_service_event(logger, {
    source: 'workout',
    operation: 'telegram.workout.schedule.start',
    message: 'Scheduling workout from Telegram parse result.',
    user_id,
    details: {
      workout_id: workout.id,
      workout_name: workout.name,
      scheduled_date: input.scheduled_date,
      start_time,
    },
  });
  try {
    const scheduled = await schedule_fitness_workout(db, user_id, input, now);
    await log_service_event(logger, {
      source: 'workout',
      operation: 'telegram.workout.schedule.success',
      message: 'Scheduled workout.',
      user_id,
      details: {
        id: scheduled.id,
        workout_id: scheduled.workout_id,
        workout_name: scheduled.workout_name || workout.name,
        scheduled_date: scheduled.scheduled_date,
        start_time: scheduled.start_time,
      },
    });
    return scheduled;
  } catch (error) {
    await log_service_event(logger, {
      level: 'error',
      source: 'workout',
      operation: 'telegram.workout.schedule.error',
      message: 'Workout scheduling failed.',
      user_id,
      details: { error: error?.message || String(error), workout_id: workout.id, workout_name: workout.name },
    });
    throw error;
  }
}

async function prompt_for_workout_list(db, user_id, message, now) {
  const workouts = await get_numbered_saved_workouts(db, user_id);
  if (!workouts.length) return { text: 'No saved workouts yet.' };
  await upsert_pending_message(db, {
    id: crypto.randomUUID(),
    user_id,
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind: PENDING_WORKOUT_LIST_KIND,
    payload: JSON.stringify({}),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  });
  return { text: format_numbered_saved_workouts_prompt(workouts) };
}

async function prompt_for_workout_time(db, user_id, message, workout, { timezone, raw_input, now }) {
  await upsert_pending_message(db, {
    id: crypto.randomUUID(),
    user_id,
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind: PENDING_WORKOUT_TIME_KIND,
    payload: JSON.stringify({
      workout_id: workout.id,
      workout_name: workout.name,
      raw_input,
      timezone,
      now: now.toISOString(),
    }),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  });
  return { text: `When should I schedule ${workout.name}?` };
}

async function prompt_for_workout_meridiem(db, user_id, message, workout, parsed, { timezone, raw_input, now }) {
  await upsert_pending_message(db, {
    id: crypto.randomUUID(),
    user_id,
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind: PENDING_WORKOUT_AMBIGUOUS_MERIDIEM_KIND,
    payload: JSON.stringify({
      workout_id: workout.id,
      workout_name: workout.name,
      raw_input,
      timezone,
      now: now.toISOString(),
      parsed,
    }),
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  });
  return { text: AM_PM_PROMPT };
}

async function prompt_for_workout_timezone(db, user_id, message, workout, parsed, { timezone, raw_input, now }) {
  await upsert_pending_message(db, {
    id: crypto.randomUUID(),
    user_id,
    provider: message.channel,
    external_user_id: String(message.external_user_id),
    kind: PENDING_WORKOUT_AMBIGUOUS_TIMEZONE_KIND,
    payload: JSON.stringify({
      workout_id: workout.id,
      workout_name: workout.name,
      raw_input,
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

async function schedule_workout_from_text(db, user_id, message, workout, date_time_text, { timezone, now, raw_input, logger = null }) {
  const text = String(date_time_text || '').trim();
  if (!text) return prompt_for_workout_time(db, user_id, message, workout, { timezone, raw_input, now });

  await log_service_event(logger, {
    source: 'workout',
    operation: 'telegram.workout.parse.start',
    message: 'Parsing workout schedule date and time.',
    user_id,
    details: { workout_id: workout.id, workout_name: workout.name, date_time_text: text },
  });
  const parsed = await workout_schedule_parse(db, user_id, text, { timezone, now });
  await log_service_event(logger, {
    source: 'workout',
    operation: 'telegram.workout.parse.result',
    message: 'Parsed workout schedule date and time.',
    user_id,
    details: {
      workout_id: workout.id,
      workout_name: workout.name,
      ...parsed_journal_log_details(parsed),
    },
  });
  if (parsed.needs_timezone && message.channel === 'telegram') {
    return prompt_for_workout_timezone(db, user_id, message, workout, parsed, { timezone, raw_input: text, now });
  }
  if (parsed.needs_meridiem && message.channel === 'telegram') {
    return prompt_for_workout_meridiem(db, user_id, message, workout, parsed, { timezone, raw_input: text, now });
  }

  let scheduled;
  try {
    scheduled = await schedule_workout_from_parsed(db, user_id, workout, parsed, now, logger);
  } catch {
    return { text: 'I could not understand when to schedule that. Try something like: Workout 3 Saturday at 3pm' };
  }
  if (!scheduled) {
    return prompt_for_workout_time(db, user_id, message, workout, { timezone, raw_input: text, now });
  }
  return { text: scheduled_workout_confirmation(scheduled) };
}

async function handle_workout_schedule_match(db, user_id, message, match, { timezone, now, direct = false, logger = null }) {
  const workouts = await get_numbered_saved_workouts(db, user_id);
  const workout = workout_by_number(workouts, match.workout_number);
  await log_service_event(logger, {
    source: 'workout',
    operation: 'telegram.workout.lookup',
    message: workout ? 'Matched Telegram workout number.' : 'Telegram workout number was not found.',
    user_id,
    level: workout ? 'info' : 'warn',
    details: {
      workout_number: match.workout_number,
      workout_id: workout?.id || null,
      workout_name: workout?.name || null,
      available_count: workouts.length,
      direct,
    },
  });
  if (!workout) {
    if (direct) return { text: `I couldn't find workout #${match.workout_number}. Send /workouts to see saved workouts.` };
    return {
      text: [
        `I couldn't find workout #${match.workout_number}.`,
        '',
        format_numbered_saved_workouts_prompt(workouts),
      ].join('\n'),
    };
  }
  return schedule_workout_from_text(db, user_id, message, workout, match.date_time_text, {
    timezone,
    now,
    raw_input: message.text,
    logger,
  });
}

async function handle_pending_workout_list_reply(db, user_id, pending, message, text, timezone, now, logger = null) {
  if (is_workout_schedule_cancel(text)) {
    await delete_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_LIST_KIND));
    return { text: 'Workout scheduling cancelled.' };
  }

  const match = parse_workout_schedule_message(text, { allow_bare_number: true });
  const workouts = await get_numbered_saved_workouts(db, user_id);
  if (!workouts.length) {
    await delete_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_LIST_KIND));
    return { text: 'No saved workouts yet.' };
  }
  if (!match.matched) {
    return { text: format_numbered_saved_workouts_prompt(workouts) };
  }

  const workout = workout_by_number(workouts, match.workout_number);
  if (!workout) {
    return {
      text: [
        `I couldn't find workout #${match.workout_number}.`,
        '',
        format_numbered_saved_workouts_prompt(workouts),
      ].join('\n'),
    };
  }

  await delete_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_LIST_KIND));
  return schedule_workout_from_text(db, user_id, message, workout, match.date_time_text, {
    timezone,
    now,
    raw_input: text,
    logger,
  });
}

async function handle_pending_workout_time_reply(db, user_id, pending, message, text, timezone, now, logger = null) {
  if (is_workout_schedule_cancel(text)) {
    await delete_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_TIME_KIND));
    return { text: 'Workout scheduling cancelled.' };
  }

  const payload = JSON.parse(pending.payload || '{}');
  const workout = { id: payload.workout_id, name: payload.workout_name || 'Workout' };
  const response = await schedule_workout_from_text(db, user_id, message, workout, text, {
    timezone: payload.timezone || timezone,
    now,
    raw_input: text,
    logger,
  });
  if (
    !response.text.startsWith('When should I schedule ')
    && !response.text.startsWith('I could not understand when to schedule that.')
  ) {
    await delete_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_TIME_KIND));
  }
  return response;
}

async function handle_pending_workout_meridiem_reply(db, user_id, pending, message, text, timezone, now, logger = null) {
  const meridiem = parse_meridiem_reply(text);
  if (!meridiem) return { text: AM_PM_PROMPT };

  const payload = JSON.parse(pending.payload || '{}');
  const parsed = apply_meridiem_to_parsed_journal(payload.parsed, meridiem, { timezone: payload.timezone || timezone });
  const workout = { id: payload.workout_id, name: payload.workout_name || 'Workout' };
  let scheduled;
  try {
    scheduled = await schedule_workout_from_parsed(db, user_id, workout, parsed, now, logger);
  } catch {
    scheduled = null;
  }
  if (!scheduled) return { text: `When should I schedule ${workout.name}?` };

  await delete_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_AMBIGUOUS_MERIDIEM_KIND));
  return { text: scheduled_workout_confirmation(scheduled) };
}

async function handle_pending_workout_timezone_reply(db, user_id, pending, message, text, timezone, now, logger = null) {
  const payload = JSON.parse(pending.payload || '{}');
  const selected = select_time_zone_option_reply(text, payload.options || []);
  const prompt = format_time_zone_clarification(payload.options || []);
  if (!selected) return { text: prompt };

  await delete_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_AMBIGUOUS_TIMEZONE_KIND));

  const workout = { id: payload.workout_id, name: payload.workout_name || 'Workout' };
  const parsed = await workout_schedule_parse(db, user_id, payload.raw_input, {
    timezone: payload.timezone || timezone,
    now: payload.now ? new Date(payload.now) : now,
    resolved_time_zone: selected.timezone,
  });

  if (parsed.needs_timezone) {
    return prompt_for_workout_timezone(db, user_id, message, workout, parsed, {
      timezone: payload.timezone || timezone,
      raw_input: payload.raw_input,
      now,
    });
  }
  if (parsed.needs_meridiem) {
    return prompt_for_workout_meridiem(db, user_id, message, workout, parsed, {
      timezone: payload.timezone || timezone,
      raw_input: payload.raw_input,
      now,
    });
  }

  let scheduled;
  try {
    scheduled = await schedule_workout_from_parsed(db, user_id, workout, parsed, now, logger);
  } catch {
    scheduled = null;
  }
  if (!scheduled) return { text: `When should I schedule ${workout.name}?` };
  return { text: scheduled_workout_confirmation(scheduled) };
}

async function handle_known_command(db, user_id, message, text, timezone, now) {
  const command = command_kind(text);

  if (command === 'start' || command === 'help') {
    return { text: help_text() };
  }
  if (message.channel === 'telegram' && is_workouts_command(text)) {
    return prompt_for_workout_list(db, user_id, message, now);
  }
  if (is_bare_list_command(text)) {
    return message.channel === 'telegram'
      ? prompt_for_list_choice(db, user_id, message, now)
      : run_list_command(db, user_id, 'all', timezone, now, message);
  }
  if (command === 'today') {
    return run_list_command(db, user_id, 'today', timezone, now, message);
  }
  if (command === 'tomorrow') {
    return run_list_command(db, user_id, 'tomorrow', timezone, now, message);
  }
  if (command === 'done') {
    return run_numbered_update(db, user_id, text, 'done', message);
  }
  if (command === 'delete') {
    return run_numbered_update(db, user_id, text, 'cancelled', message);
  }

  const list_command = parse_list_command(text, { timezone, now });
  const finance_command = parse_finances_command(text, { timezone, now });
  if (list_command?.kind === 'list_journal_entries') {
    return run_journal_list_command(db, user_id, list_command.range, timezone, now, message);
  }
  if (list_command?.kind === 'list_journal_notes') {
    return run_journal_list_command(db, user_id, list_command.range, timezone, now, message, { kind: 'note' });
  }
  if (list_command?.kind === 'list_expenses') {
    return run_expense_list_command(db, user_id, list_command.range, timezone, now);
  }
  if (list_command?.kind === 'invalid_list_type') {
    return { text: 'Supported list types: /list journal, /list notes, or /list expenses.' };
  }
  if (finance_command?.kind === 'finances') {
    return run_finances_command(db, user_id, finance_command.range, timezone, now);
  }
  return null;
}

export async function handle_incoming_message({ db, env = {}, message, now = new Date(), request_id = null, logger = null }) {
  if (!db) return { text: 'Journal storage is not configured.' };

  const text = String(message?.text || '').trim();
  await log_service_event(logger, {
    source: message?.channel === 'telegram' ? 'telegram' : 'journal',
    operation: 'telegram.parser.start',
    message: 'Started incoming message routing.',
    details: {
      request_id,
      channel: message?.channel,
      external_user_id: message?.external_user_id,
      external_message_id: message?.external_message_id,
      message_text: text,
    },
  });
  if (!text) return { text: 'Send a Journal entry, note, or /help for examples.' };
  if (text.length > MAX_MESSAGE_LENGTH) return { text: 'Message is too long. Please keep Journal messages under 2000 characters.' };
  if (!is_authorized_message(message, env)) {
    await log_service_event(logger, {
      level: 'warn',
      source: 'telegram',
      operation: 'telegram.auth.rejected',
      message: 'Rejected unauthorized Telegram message.',
      details: { external_user_id: message.external_user_id },
    });
    return { text: 'Not authorized.' };
  }

  if (message.external_message_id && await has_processed_message(db, message.channel, message.external_message_id)) {
    await log_service_event(logger, {
      source: 'telegram',
      operation: 'telegram.message.duplicate',
      message: 'Ignored duplicate Telegram message.',
      details: { external_message_id: message.external_message_id },
    });
    return { text: 'OK.' };
  }

  const link_code = message.channel === 'telegram' ? telegram_link_code(text) : null;
  if (link_code) {
    await log_service_event(logger, {
      source: 'telegram',
      operation: 'telegram.command.detected',
      message: 'Detected Telegram link command.',
      details: { command: '/link' },
    });
    const linked = await use_telegram_link_code(db, link_code, {
      external_user_id: message.external_user_id,
      display_name: message.display_name || null,
    }, now);
    await mark_processed_message(db, message);
    return linked
      ? { text: 'Telegram linked. You can now send Journal entries, notes, finance entries, list, done 1, or delete 1.' }
      : { text: 'That link code is invalid or expired. Sign in to LifeBuddy and generate a fresh Telegram link code.' };
  }

  const user_id = await resolve_message_user_id(db, env, message);
  if (!user_id) {
    await log_service_event(logger, {
      level: 'warn',
      source: 'telegram',
      operation: 'telegram.auth.unlinked',
      message: 'Telegram user is not linked.',
      details: { external_user_id: message.external_user_id },
    });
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

  const slash_command = message.channel === 'telegram' ? telegram_slash_command(text) : null;
  const slash_route = slash_command ? classify_telegram_route(text, { channel: message.channel, timezone, now }) : null;
  if (slash_route?.route === 'command' || slash_route?.route === 'unknown_command') {
    await log_service_event(logger, {
      source: 'telegram',
      operation: 'telegram.command.detected',
      message: 'Detected Telegram slash command.',
      user_id,
      details: { normalized_text: slash_route.normalized_text },
    });
    await log_service_event(logger, {
      source: 'telegram',
      operation: 'telegram.route.selected',
      message: 'Selected Telegram route.',
      level: slash_route.route === 'unknown_command' ? 'warn' : 'info',
      user_id,
      details: route_log_details(slash_route),
    });
    if (slash_route.route === 'unknown_command') {
      await mark_processed_message(db, message);
      await log_service_event(logger, {
        source: 'telegram',
        operation: 'telegram.command.unknown',
        message: 'Unknown Telegram slash command.',
        level: 'warn',
        user_id,
        details: {
          normalized_text: slash_route.normalized_text,
          response_text: slash_route.response_text || UNKNOWN_COMMAND_TEXT,
        },
      });
      return { text: slash_route.response_text || UNKNOWN_COMMAND_TEXT };
    }

    let command_outgoing;
    try {
      command_outgoing = await handle_known_command(db, user_id, message, slash_route.normalized_text, timezone, now);
    } catch (error) {
      command_outgoing = { text: error.message };
    }
    await mark_processed_message(db, message);
    await log_service_event(logger, {
      source: 'telegram',
      operation: command_outgoing ? 'telegram.command.handled' : 'telegram.command.unknown',
      message: command_outgoing ? 'Handled Telegram slash command.' : 'Unknown Telegram slash command.',
      level: command_outgoing ? 'info' : 'warn',
      user_id,
      details: {
        normalized_text: slash_route.normalized_text,
        response_text: command_outgoing?.text || UNKNOWN_COMMAND_TEXT,
      },
    });
    return command_outgoing || { text: UNKNOWN_COMMAND_TEXT };
  }

  if (message.channel === 'telegram') {
    const pending_timezone = await get_pending_message(db, pending_lookup_for_message(message, PENDING_AMBIGUOUS_TIMEZONE_KIND));
    if (pending_timezone) {
      await log_service_event(logger, {
        source: 'telegram',
        operation: 'telegram.pending.matched',
        message: 'Handling pending timezone reply.',
        user_id,
        details: { pending_kind: PENDING_AMBIGUOUS_TIMEZONE_KIND },
      });
      const pending_outgoing = await handle_pending_timezone_reply(db, user_id, pending_timezone, message, text, timezone, now, logger);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }

    const pending_meridiem = await get_pending_message(db, pending_lookup_for_message(message));
    if (pending_meridiem) {
      await log_service_event(logger, {
        source: 'telegram',
        operation: 'telegram.pending.matched',
        message: 'Handling pending AM/PM reply.',
        user_id,
        details: { pending_kind: PENDING_AMBIGUOUS_MERIDIEM_KIND },
      });
      const pending_outgoing = await handle_pending_meridiem_reply(db, user_id, pending_meridiem, message, text, timezone, now, logger);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }

    const pending_workout_timezone = await get_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_AMBIGUOUS_TIMEZONE_KIND));
    if (pending_workout_timezone) {
      await log_service_event(logger, {
        source: 'telegram',
        operation: 'telegram.pending.matched',
        message: 'Handling pending workout timezone reply.',
        user_id,
        details: { pending_kind: PENDING_WORKOUT_AMBIGUOUS_TIMEZONE_KIND },
      });
      const pending_outgoing = await handle_pending_workout_timezone_reply(db, user_id, pending_workout_timezone, message, text, timezone, now, logger);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }

    const pending_workout_meridiem = await get_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_AMBIGUOUS_MERIDIEM_KIND));
    if (pending_workout_meridiem) {
      await log_service_event(logger, {
        source: 'telegram',
        operation: 'telegram.pending.matched',
        message: 'Handling pending workout AM/PM reply.',
        user_id,
        details: { pending_kind: PENDING_WORKOUT_AMBIGUOUS_MERIDIEM_KIND },
      });
      const pending_outgoing = await handle_pending_workout_meridiem_reply(db, user_id, pending_workout_meridiem, message, text, timezone, now, logger);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }

    const pending_workout_list = await get_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_LIST_KIND));
    if (pending_workout_list) {
      await log_service_event(logger, {
        source: 'telegram',
        operation: 'telegram.pending.matched',
        message: 'Handling pending workout list reply.',
        user_id,
        details: { pending_kind: PENDING_WORKOUT_LIST_KIND },
      });
      const pending_outgoing = await handle_pending_workout_list_reply(db, user_id, pending_workout_list, message, text, timezone, now, logger);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }

    const pending_workout_time = await get_pending_message(db, pending_lookup_for_message(message, PENDING_WORKOUT_TIME_KIND));
    if (pending_workout_time) {
      await log_service_event(logger, {
        source: 'telegram',
        operation: 'telegram.pending.matched',
        message: 'Handling pending workout time reply.',
        user_id,
        details: { pending_kind: PENDING_WORKOUT_TIME_KIND },
      });
      const pending_outgoing = await handle_pending_workout_time_reply(db, user_id, pending_workout_time, message, text, timezone, now, logger);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }

    const pending_list_choice = await get_pending_message(db, pending_lookup_for_message(message, PENDING_LIST_CHOICE_KIND));
    if (pending_list_choice) {
      await log_service_event(logger, {
        source: 'telegram',
        operation: 'telegram.pending.matched',
        message: 'Handling pending list choice reply.',
        user_id,
        details: { pending_kind: PENDING_LIST_CHOICE_KIND },
      });
      const pending_outgoing = await handle_pending_list_choice_reply(db, user_id, pending_list_choice, message, text, timezone, now);
      await mark_processed_message(db, message);
      return pending_outgoing;
    }
  }

  let outgoing;
  const route = classify_telegram_route(text, { channel: message.channel, timezone, now });
  await log_service_event(logger, {
    source: message.channel === 'telegram' ? 'telegram' : 'journal',
    operation: 'telegram.route.selected',
    message: 'Selected Telegram route.',
    level: route.route === 'finance_parse_failed' ? 'warn' : 'info',
    user_id,
    details: route_log_details(route),
  });

  if (route.route === 'command') {
    try {
      outgoing = await handle_known_command(db, user_id, message, route.normalized_text || text, timezone, now);
    } catch (error) {
      outgoing = { text: error.message };
    }
    if (!outgoing) outgoing = { text: UNKNOWN_COMMAND_TEXT };
  } else if (route.route === 'workout') {
    const workout_match = route.parsed;
    await log_service_event(logger, {
      source: 'telegram',
      operation: 'telegram.workout.matched',
      message: 'Telegram message matched workout scheduling route.',
      user_id,
      details: {
        workout_number: workout_match.workout_number,
        date_time_text: workout_match.date_time_text,
        direct: true,
      },
    });
    outgoing = await handle_workout_schedule_match(db, user_id, message, workout_match, { timezone, now, direct: true, logger });
  } else if (route.route === 'finance') {
    const finance = route.parsed;
    await log_service_event(logger, {
      source: 'telegram',
      operation: 'telegram.finance.matched',
      message: 'Telegram message matched finance parser.',
      user_id,
      details: {
        entry_kind: finance.entry_kind,
        amount_cents: finance.amount_cents,
        principal_cents: finance.principal_cents || null,
        due_date: finance.due_date || null,
        description: finance.description,
        lender: finance.lender || null,
        tags: finance.tags || [],
      },
    });
    const created = await create_finance_from_parsed(db, user_id, finance, {
      timezone,
      source: message.channel,
      raw_input: text,
      now,
      logger,
    });
    outgoing = { text: created.text };
  } else if (route.route === 'finance_parse_failed') {
    await log_service_event(logger, {
      level: 'warn',
      source: 'telegram',
      operation: 'telegram.finance.parse_failed',
      message: 'Telegram message looked like finance but did not parse.',
      user_id,
      details: { message_text: text },
    });
    outgoing = { text: 'I could not parse that finance entry. Try: spent $5 on pizza' };
  } else {
    await log_service_event(logger, {
      source: 'telegram',
      operation: 'telegram.parser.route',
      message: 'Routing Telegram message to Journal parser.',
      user_id,
      details: { route: 'journal' },
    });
    const time_abstractions = await list_time_abstractions(db, user_id, { include_disabled: false });
    let parsed;
    try {
      parsed = parse_journal_input(text, { timezone, now, time_abstractions });
    } catch (error) {
      await log_service_event(logger, {
        level: 'warn',
        source: 'telegram',
        operation: 'telegram.parser.error',
        message: 'Journal input could not be parsed.',
        user_id,
        details: {
          message_text: text,
          error: error?.message || String(error),
        },
      });
      outgoing = { text: error?.message || 'I could not parse that Journal entry.' };
    }
    if (!parsed) {
      await mark_processed_message(db, message);
      return outgoing;
    }
    await log_service_event(logger, {
      source: 'telegram',
      operation: 'telegram.parser.result',
      message: `Parsed Telegram message as ${parsed.kind === 'note' ? 'note' : parsed.entry_type || 'event'}.`,
      user_id,
      details: {
        message_text: text,
        ...parsed_journal_log_details(parsed),
      },
    });
    if (!parsed.title) return { text: 'I could not find a Journal title. Try: remind me to pay rent Friday' };

    if (parsed.needs_timezone && message.channel === 'telegram') {
      outgoing = await prompt_for_timezone(db, user_id, message, parsed, { timezone, raw_input: text, now });
    } else if (parsed.needs_timezone) {
      outgoing = { text: format_time_zone_clarification(parsed.ambiguous_timezone?.options || []) };
    } else if (parsed.needs_meridiem && message.channel === 'telegram') {
      outgoing = await prompt_for_meridiem(db, user_id, message, parsed, { timezone, raw_input: text, now });
    } else if (parsed.needs_meridiem) {
      outgoing = { text: AM_PM_PROMPT };
    } else {
      const entry = await create_journal_entry_from_parsed(db, user_id, parsed, {
        timezone,
        source: message.channel,
        raw_input: text,
        now,
        logger,
      });

      outgoing = { text: format_journal_created(entry) };
    }
  }

  await mark_processed_message(db, message);
  return outgoing;
}
