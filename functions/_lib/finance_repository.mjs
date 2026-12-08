import { add_days_to_date_string, compare_date_strings, to_local_date_string } from './date_utils.mjs';
import { record_sync_change } from './sync_repository.mjs';
import { get_tags_for_entities, set_entity_tags } from './tag_repository.mjs';

const ACCOUNT_FIELDS = `
  id, user_id, name, account_type, bank_account_type, currency, initial_balance_cents, is_bank_account,
  is_default_bank_account, is_system, is_archived, created_at, updated_at
`;

const ENTRY_FIELDS = `
  id, user_id, entry_date, description, source, raw_input, recurring_template_id,
  occurrence_date, created_at, updated_at
`;

const LINE_FIELDS = 'id, entry_id, account_id, debit_cents, credit_cents, memo, created_at';

const TEMPLATE_FIELDS = `
  id, user_id, description, start_date, end_date, frequency, interval, bank_account_id,
  offset_account_id, amount_cents, entry_kind, source, raw_input, is_archived, monthly_days, created_at, updated_at
`;

const ACCOUNT_TYPES = new Set(['asset', 'liability', 'equity', 'income', 'expense']);
const BANK_ACCOUNT_TYPES = new Set(['checking', 'savings']);
const FREQUENCIES = new Set(['daily', 'weekly', 'biweekly', 'monthly', 'yearly']);
const ENTRY_KINDS = new Set(['expense', 'income']);
const SOURCES = new Set(['web', 'telegram', 'api', 'recurring']);
const MAX_MONEY_CENTS = 999999999999;
const MAX_OCCURRENCES = 2000;
const FINANCE_LIST_QUERY_BATCH_SIZE = 50;
const FINANCE_ENTRY_TAG_ENTITY = 'finance_entry';
const FINANCE_TEMPLATE_TAG_ENTITY = 'finance_recurring_template';

function clean_text(value) {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ');
  return text || null;
}

function now_iso(now = new Date()) {
  return now.toISOString();
}

function finance_sync_scope({ date = null, start_date = null } = {}) {
  const affected_date = date || start_date || null;
  return {
    modules: ['finances', 'calendar'],
    dates: affected_date ? [affected_date] : [],
    dirty_from: affected_date,
    finance_projection_dirty: true,
  };
}

export function is_finance_date(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function require_date(value, label = 'date') {
  if (!is_finance_date(value)) throw new Error(`${label} must be YYYY-MM-DD.`);
  return value;
}

function require_range(start_date, end_date) {
  require_date(start_date, 'start');
  require_date(end_date, 'end');
  if (compare_date_strings(start_date, end_date) > 0) throw new Error('end must be on or after start.');
}

export function normalize_finance_date_range({
  start_date = null,
  end_date = null,
  today,
  days = 30,
} = {}) {
  const resolved_today = require_date(today, 'today');
  const window_days = Math.max(2, Math.min(370, normalize_int(days) || 30));
  let start = start_date || null;
  let end = end_date || null;
  if (start && !is_finance_date(start)) throw new Error('start must be YYYY-MM-DD.');
  if (end && !is_finance_date(end)) throw new Error('end must be YYYY-MM-DD.');
  if (!start && !end) {
    end = resolved_today;
    start = add_days_to_date_string(end, -(window_days - 1));
  } else if (!start) {
    start = add_days_to_date_string(end, -(window_days - 1));
  } else if (!end) {
    end = compare_date_strings(start, resolved_today) > 0 ? start : resolved_today;
  }
  require_range(start, end);
  return { start_date: start, end_date: end };
}

function normalize_int(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

export function parse_money_to_cents(value) {
  const input = String(value ?? '').trim();
  if (!input) throw new Error('Amount is required.');
  if (/[-+]/.test(input)) throw new Error('Amount must be positive.');

  const normalized = input.replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) throw new Error('Amount must be a valid currency value.');

  const [dollars, cents = ''] = normalized.split('.');
  const amount = (BigInt(dollars) * 100n) + BigInt(cents.padEnd(2, '0'));
  if (amount <= 0n || amount > BigInt(MAX_MONEY_CENTS)) throw new Error('Amount is out of range.');
  return Number(amount);
}

function parse_signed_money_to_cents(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  const input = String(value ?? '').trim();
  if (!input) throw new Error('Amount is required.');
  const sign = input.startsWith('-') ? -1 : 1;
  const normalized = input.replace(/^[+-]/, '').replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) throw new Error('Amount must be a valid currency value.');
  return sign * parse_money_to_cents(normalized);
}

function parse_balance_to_cents(value) {
  if (value === undefined || value === null || value === '') return 0;
  const input = String(value).trim();
  if (/[-+]/.test(input)) throw new Error('Balance must not be negative.');
  const normalized = input.replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) throw new Error('Balance must be a valid currency value.');
  const [dollars, cents = ''] = normalized.split('.');
  const amount = (BigInt(dollars) * 100n) + BigInt(cents.padEnd(2, '0'));
  if (amount > BigInt(MAX_MONEY_CENTS)) throw new Error('Balance is out of range.');
  return Number(amount);
}

export function format_cents_usd(cents) {
  const amount = normalize_int(cents);
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const dollars = Math.floor(abs / 100).toLocaleString('en-US');
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}

function cents_to_decimal(cents) {
  return Number((normalize_int(cents) / 100).toFixed(2));
}

function normalize_account(row) {
  if (!row) return null;
  return {
    ...row,
    user_id: row.user_id || 'default',
    bank_account_type: BANK_ACCOUNT_TYPES.has(row.bank_account_type) ? row.bank_account_type : 'checking',
    initial_balance_cents: normalize_int(row.initial_balance_cents),
    is_bank_account: Number(row.is_bank_account || 0) ? 1 : 0,
    is_default_bank_account: Number(row.is_default_bank_account || 0) ? 1 : 0,
    is_system: Number(row.is_system || 0) ? 1 : 0,
    is_archived: Number(row.is_archived || 0) ? 1 : 0,
  };
}

function normalize_line(row, account = null) {
  if (!row) return null;
  return {
    ...row,
    debit_cents: normalize_int(row.debit_cents),
    credit_cents: normalize_int(row.credit_cents),
    account: account ? normalize_account(account) : row.account || null,
  };
}

export function normalize_monthly_days(value) {
  if (value === undefined || value === null || value === '') return null;
  let raw_days = value;
  if (typeof value === 'string') {
    try {
      const parsed_days = JSON.parse(value);
      raw_days = Array.isArray(parsed_days) ? parsed_days : [parsed_days];
    } catch {
      raw_days = value.split(',');
    }
  }
  if (!Array.isArray(raw_days)) throw new Error('monthly_days must be an array.');
  const days = [];
  for (const raw_day of raw_days) {
    const number = Number(raw_day);
    if (!Number.isInteger(number) || number < 1 || number > 31) {
      throw new Error('monthly_days must contain integers from 1 through 31.');
    }
    days.push(number);
  }
  const normalized = [...new Set(days)].sort((left, right) => left - right);
  if (!normalized.length) throw new Error('monthly_days must include at least one day.');
  return normalized;
}

function parse_stored_monthly_days(value) {
  try {
    return normalize_monthly_days(value);
  } catch {
    return null;
  }
}

function monthly_days_for_input(input, frequency, current = null) {
  if (frequency !== 'monthly') return null;
  if (Object.prototype.hasOwnProperty.call(input, 'monthly_days')) return normalize_monthly_days(input.monthly_days);
  return current ? parse_stored_monthly_days(current.monthly_days) : null;
}

function serialize_monthly_days(days) {
  return days?.length ? JSON.stringify(days) : null;
}

function normalize_template(row) {
  if (!row) return null;
  const frequency = row.frequency;
  return {
    ...row,
    user_id: row.user_id || 'default',
    interval: Math.max(1, normalize_int(row.interval) || 1),
    amount_cents: normalize_int(row.amount_cents),
    is_archived: Number(row.is_archived || 0) ? 1 : 0,
    monthly_days: frequency === 'monthly' ? parse_stored_monthly_days(row.monthly_days) : null,
    tags: row.tags || [],
  };
}

function tag_input_for(value = {}) {
  if (Object.prototype.hasOwnProperty.call(value, 'tags')) return value.tags;
  if (Object.prototype.hasOwnProperty.call(value, 'tag_names')) return value.tag_names;
  return undefined;
}

function has_tag_input(value = {}) {
  return Object.prototype.hasOwnProperty.call(value, 'tags')
    || Object.prototype.hasOwnProperty.call(value, 'tag_names');
}

async function attach_tags_to_entries(db, user_id, entries) {
  const rows = (entries || []).filter(Boolean);
  if (!rows.length) return rows;
  const tags_by_id = await get_tags_for_entities(db, user_id, FINANCE_ENTRY_TAG_ENTITY, rows.map((entry) => entry.id));
  return rows.map((entry) => ({
    ...entry,
    tags: tags_by_id[entry.id] || [],
  }));
}

async function attach_tags_to_templates(db, user_id, templates) {
  const rows = (templates || []).filter(Boolean);
  if (!rows.length) return rows;
  const tags_by_id = await get_tags_for_entities(db, user_id, FINANCE_TEMPLATE_TAG_ENTITY, rows.map((template) => template.id));
  return rows.map((template) => ({
    ...template,
    tags: tags_by_id[template.id] || [],
  }));
}

function system_account_id(user_id, key) {
  return `finance:${user_id}:${key}`;
}

function fallback_bank_account_id(user_id) {
  return system_account_id(user_id, 'default-checking');
}

async function get_account_by_name(db, user_id, name) {
  return normalize_account(await db.prepare(`
    SELECT ${ACCOUNT_FIELDS}
    FROM finance_accounts
    WHERE user_id = ?1 AND name = ?2
  `).bind(user_id, name).first());
}

export async function get_finance_account(db, user_id, account_id) {
  return normalize_account(await db.prepare(`
    SELECT ${ACCOUNT_FIELDS}
    FROM finance_accounts
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, account_id).first());
}

async function insert_account(db, account) {
  await db.prepare(`
    INSERT OR IGNORE INTO finance_accounts (
      id, user_id, name, account_type, bank_account_type, currency, initial_balance_cents, is_bank_account,
      is_default_bank_account, is_system, is_archived, created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
  `).bind(
    account.id,
    account.user_id,
    account.name,
    account.account_type,
    account.bank_account_type || 'checking',
    account.currency || 'USD',
    account.initial_balance_cents || 0,
    account.is_bank_account ? 1 : 0,
    account.is_default_bank_account ? 1 : 0,
    account.is_system ? 1 : 0,
    account.is_archived ? 1 : 0,
    account.created_at,
    account.updated_at,
  ).run();
}

async function ensure_non_bank_system_accounts(db, user_id = 'default', now = new Date()) {
  const timestamp = now_iso(now);
  const system_accounts = [
    {
      id: system_account_id(user_id, 'uncategorized-expense'),
      name: 'Uncategorized Expense',
      account_type: 'expense',
      bank_account_type: 'checking',
      is_system: 1,
    },
    {
      id: system_account_id(user_id, 'uncategorized-income'),
      name: 'Uncategorized Income',
      account_type: 'income',
      bank_account_type: 'checking',
      is_system: 1,
    },
    {
      id: system_account_id(user_id, 'opening-balances-equity'),
      name: 'Opening Balances Equity',
      account_type: 'equity',
      bank_account_type: 'checking',
      is_system: 1,
    },
    {
      id: system_account_id(user_id, 'reconciliation-adjustments'),
      name: 'Reconciliation Adjustments',
      account_type: 'equity',
      bank_account_type: 'checking',
      is_system: 1,
    },
    {
      id: system_account_id(user_id, 'loans-payable'),
      name: 'Loans Payable',
      account_type: 'liability',
      bank_account_type: 'checking',
      is_system: 1,
    },
    {
      id: system_account_id(user_id, 'loan-fees-interest'),
      name: 'Loan Fees & Interest',
      account_type: 'expense',
      bank_account_type: 'checking',
      is_system: 1,
    },
  ];

  for (const account of system_accounts) {
    await insert_account(db, {
      ...account,
      user_id,
      currency: 'USD',
      initial_balance_cents: 0,
      is_bank_account: 0,
      is_default_bank_account: 0,
      is_archived: 0,
      created_at: timestamp,
      updated_at: timestamp,
    });
  }
}

async function list_active_bank_accounts(db, user_id) {
  const result = await db.prepare(`
    SELECT ${ACCOUNT_FIELDS}
    FROM finance_accounts
    WHERE user_id = ?1 AND is_bank_account = 1 AND is_archived = 0
    ORDER BY is_system ASC, created_at ASC, id ASC
  `).bind(user_id).all();
  return (result.results || []).map(normalize_account).filter(Boolean);
}

async function is_account_referenced(db, account_id) {
  const line = await db.prepare(`
    SELECT id
    FROM finance_journal_lines
    WHERE account_id = ?1
    LIMIT 1
  `).bind(account_id).first();
  if (line) return true;

  const template = await db.prepare(`
    SELECT id
    FROM finance_recurring_templates
    WHERE bank_account_id = ?1 OR offset_account_id = ?1
    LIMIT 1
  `).bind(account_id).first();
  return !!template;
}

async function archive_bank_account_direct(db, user_id, account_id, updated_at) {
  await db.prepare(`
    UPDATE finance_accounts
    SET is_archived = 1, is_default_bank_account = 0, updated_at = ?1
    WHERE user_id = ?2 AND id = ?3
  `).bind(updated_at, user_id, account_id).run();
}

function preferred_default_bank(left, right) {
  return Number(left.is_system || 0) - Number(right.is_system || 0)
    || String(right.updated_at || right.created_at || '').localeCompare(String(left.updated_at || left.created_at || ''))
    || String(left.id).localeCompare(String(right.id));
}

function stable_bank_choice(left, right) {
  return Number(left.is_system || 0) - Number(right.is_system || 0)
    || String(left.created_at || '').localeCompare(String(right.created_at || ''))
    || String(left.id).localeCompare(String(right.id));
}

export async function normalize_default_bank_account(db, user_id = 'default', now = new Date(), options = {}) {
  const timestamp = now_iso(now);
  if (!options.system_accounts_ready) await ensure_non_bank_system_accounts(db, user_id, now);

  let banks = await list_active_bank_accounts(db, user_id);
  const fallback_id = fallback_bank_account_id(user_id);
  const fallback = banks.find((account) => account.id === fallback_id);
  const user_banks = banks.filter((account) => account.id !== fallback_id);

  if (fallback && user_banks.length > 0 && !(await is_account_referenced(db, fallback.id))) {
    await archive_bank_account_direct(db, user_id, fallback.id, timestamp);
    banks = banks.filter((account) => account.id !== fallback.id);
  }

  if (!banks.length) {
    await insert_account(db, {
      id: fallback_id,
      user_id,
      name: 'Default Checking',
      account_type: 'asset',
      bank_account_type: 'checking',
      currency: 'USD',
      initial_balance_cents: 0,
      is_bank_account: 1,
      is_default_bank_account: 1,
      is_system: 1,
      is_archived: 0,
      created_at: timestamp,
      updated_at: timestamp,
    });
    await db.prepare(`
      UPDATE finance_accounts
      SET is_bank_account = 1, is_default_bank_account = 1, is_archived = 0, is_system = 1, updated_at = ?1
      WHERE user_id = ?2 AND id = ?3
    `).bind(timestamp, user_id, fallback_id).run();
    banks = await list_active_bank_accounts(db, user_id);
  }

  const defaults = banks.filter((account) => account.is_default_bank_account);
  const keep = (defaults.length ? [...defaults].sort(preferred_default_bank) : [...banks].sort(stable_bank_choice))[0];
  if (keep && (defaults.length !== 1 || defaults[0].id !== keep.id)) {
    await set_default_bank_account(db, user_id, keep.id, timestamp);
  }

  return keep ? get_finance_account(db, user_id, keep.id) : null;
}

export async function set_default_bank_account(db, user_id, account_id, updated_at = now_iso()) {
  const account = await get_finance_account(db, user_id, account_id);
  if (!account || !account.is_bank_account || account.is_archived) {
    throw new Error('Default account must be an active bank account.');
  }

  await db.prepare(`
    UPDATE finance_accounts
    SET is_default_bank_account = 0, updated_at = ?1
    WHERE user_id = ?2 AND is_bank_account = 1
  `).bind(updated_at, user_id).run();

  await db.prepare(`
    UPDATE finance_accounts
    SET is_default_bank_account = 1, updated_at = ?1
    WHERE user_id = ?2 AND id = ?3
  `).bind(updated_at, user_id, account_id).run();

  return get_finance_account(db, user_id, account_id);
}

export async function ensure_finance_system_accounts(db, user_id = 'default', now = new Date()) {
  await ensure_non_bank_system_accounts(db, user_id, now);
  await normalize_default_bank_account(db, user_id, now, { system_accounts_ready: true });
}

export async function list_finance_accounts(db, user_id, options = {}) {
  await ensure_finance_system_accounts(db, user_id);
  return read_finance_accounts(db, user_id, options);
}

async function read_finance_accounts(db, user_id, options = {}) {
  const result = await db.prepare(`
    SELECT ${ACCOUNT_FIELDS}
    FROM finance_accounts
    WHERE user_id = ?1
      AND (?2 = 1 OR is_archived = 0)
    ORDER BY is_bank_account DESC, is_default_bank_account DESC, is_system ASC, name ASC
  `).bind(user_id, options.include_archived ? 1 : 0).all();
  return (result.results || []).map(normalize_account).filter(Boolean);
}

export async function get_default_bank_account(db, user_id, options = {}) {
  if (options.ensure !== false) return normalize_default_bank_account(db, user_id);
  return normalize_account(await db.prepare(`
    SELECT ${ACCOUNT_FIELDS}
    FROM finance_accounts
    WHERE user_id = ?1 AND is_bank_account = 1 AND is_default_bank_account = 1 AND is_archived = 0
    ORDER BY updated_at DESC
    LIMIT 1
  `).bind(user_id).first());
}

export async function get_system_offset_account(db, user_id, entry_kind) {
  await ensure_finance_system_accounts(db, user_id);
  const name = entry_kind === 'income' ? 'Uncategorized Income' : 'Uncategorized Expense';
  return get_account_by_name(db, user_id, name);
}

export async function create_finance_account(db, user_id, input, now = new Date()) {
  await ensure_non_bank_system_accounts(db, user_id, now);
  const name = clean_text(input.name);
  if (!name) throw new Error('Account name is required.');
  const requested_bank_type = clean_text(input.bank_account_type || input.account_kind || input.account_category || (['checking', 'savings'].includes(input.account_type) ? input.account_type : null));
  const account_type = clean_text(['checking', 'savings'].includes(input.account_type) ? 'asset' : input.account_type || 'asset');
  if (!ACCOUNT_TYPES.has(account_type)) throw new Error('Unknown account type.');
  const bank_account_type = BANK_ACCOUNT_TYPES.has(requested_bank_type) ? requested_bank_type : 'checking';

  const timestamp = now_iso(now);
  const account = {
    id: input.id || crypto.randomUUID(),
    user_id,
    name,
    account_type,
    bank_account_type,
    currency: clean_text(input.currency) || 'USD',
    initial_balance_cents: input.initial_balance_cents ?? parse_balance_to_cents(input.initial_balance),
    is_bank_account: input.is_bank_account || account_type === 'asset' ? 1 : 0,
    is_default_bank_account: input.is_default_bank_account || input.is_default ? 1 : 0,
    is_system: input.is_system ? 1 : 0,
    is_archived: 0,
    created_at: timestamp,
    updated_at: timestamp,
  };

  await insert_account(db, account);
  if (account.is_bank_account && account.is_default_bank_account) {
    await set_default_bank_account(db, user_id, account.id, timestamp);
  }
  if (account.is_bank_account) await normalize_default_bank_account(db, user_id, now, { system_accounts_ready: true });
  const created = await get_finance_account(db, user_id, account.id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_account',
    entity_id: created.id,
    operation: 'create',
    record_json: created,
    scope_json: finance_sync_scope(),
    source: 'api',
  });
  return created;
}

export async function update_finance_account(db, user_id, account_id, updates, now = new Date()) {
  const current = await get_finance_account(db, user_id, account_id);
  if (!current) throw new Error('Account not found.');

  const next = {
    ...current,
    name: Object.prototype.hasOwnProperty.call(updates, 'name') ? clean_text(updates.name) : current.name,
    currency: Object.prototype.hasOwnProperty.call(updates, 'currency') ? clean_text(updates.currency) || 'USD' : current.currency,
    initial_balance_cents: Object.prototype.hasOwnProperty.call(updates, 'initial_balance_cents')
      ? normalize_int(updates.initial_balance_cents)
      : Object.prototype.hasOwnProperty.call(updates, 'initial_balance')
        ? parse_balance_to_cents(updates.initial_balance)
        : current.initial_balance_cents,
    updated_at: now_iso(now),
  };
  if (!next.name) throw new Error('Account name is required.');

  await db.prepare(`
    UPDATE finance_accounts
    SET name = ?1, currency = ?2, initial_balance_cents = ?3, updated_at = ?4
    WHERE user_id = ?5 AND id = ?6
  `).bind(next.name, next.currency, next.initial_balance_cents, next.updated_at, user_id, account_id).run();

  let updated;
  if (updates.is_default_bank_account || updates.is_default) updated = await set_default_bank_account(db, user_id, account_id, next.updated_at);
  else {
    await normalize_default_bank_account(db, user_id, now);
    updated = await get_finance_account(db, user_id, account_id);
  }
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_account',
    entity_id: updated.id,
    operation: 'update',
    record_json: updated,
    scope_json: finance_sync_scope(),
    source: 'api',
  });
  return updated;
}

export async function archive_finance_account(db, user_id, account_id, now = new Date()) {
  const current = await get_finance_account(db, user_id, account_id);
  if (!current) throw new Error('Account not found.');
  if (current.is_system) throw new Error('System accounts cannot be archived.');

  await db.prepare(`
    UPDATE finance_accounts
    SET is_archived = 1, is_default_bank_account = 0, updated_at = ?1
    WHERE user_id = ?2 AND id = ?3
  `).bind(now_iso(now), user_id, account_id).run();

  const default_bank = await get_default_bank_account(db, user_id, { ensure: false });
  if (!default_bank) await normalize_default_bank_account(db, user_id, now);
  const archived = await get_finance_account(db, user_id, account_id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_account',
    entity_id: archived.id,
    operation: 'archive',
    record_json: archived,
    scope_json: finance_sync_scope(),
    source: 'api',
  });
  return archived;
}

function validate_line(line) {
  const debit = normalize_int(line.debit_cents);
  const credit = normalize_int(line.credit_cents);
  if ((debit > 0 && credit > 0) || (debit <= 0 && credit <= 0)) {
    throw new Error('Each journal line must have exactly one debit or credit amount.');
  }
  return { ...line, debit_cents: debit, credit_cents: credit };
}

function validate_balanced_lines(lines) {
  const normalized = lines.map(validate_line);
  const debits = normalized.reduce((sum, line) => sum + line.debit_cents, 0);
  const credits = normalized.reduce((sum, line) => sum + line.credit_cents, 0);
  if (debits !== credits) throw new Error('Journal entry must balance.');
  return normalized;
}

export async function create_journal_entry(db, entry, now = new Date()) {
  const description = clean_text(entry.description);
  if (!description) throw new Error('Description is required.');
  const entry_date = require_date(entry.entry_date || entry.date, 'entry_date');
  const source = clean_text(entry.source) || 'web';
  if (!SOURCES.has(source)) throw new Error('Unknown finance source.');
  const lines = validate_balanced_lines(entry.lines || []);
  const timestamp = now_iso(now);
  const entry_id = entry.id || crypto.randomUUID();

  await db.prepare(`
    INSERT INTO finance_journal_entries (
      id, user_id, entry_date, description, source, raw_input, recurring_template_id,
      occurrence_date, created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
  `).bind(
    entry_id,
    entry.user_id,
    entry_date,
    description,
    source,
    entry.raw_input ?? null,
    entry.recurring_template_id ?? null,
    entry.occurrence_date ?? null,
    timestamp,
    timestamp,
  ).run();

  for (const line of lines) {
    await db.prepare(`
      INSERT INTO finance_journal_lines (
        id, entry_id, account_id, debit_cents, credit_cents, memo, created_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    `).bind(
      line.id || crypto.randomUUID(),
      entry_id,
      line.account_id,
      line.debit_cents,
      line.credit_cents,
      line.memo ?? null,
      timestamp,
    ).run();
  }

  if (has_tag_input(entry)) {
    await set_entity_tags(db, entry.user_id, FINANCE_ENTRY_TAG_ENTITY, entry_id, tag_input_for(entry));
  }

  const created = await get_journal_entry(db, entry.user_id, entry_id);
  await record_sync_change(db, {
    user_id: entry.user_id,
    entity_type: 'finance_entry',
    entity_id: created.id,
    operation: 'create',
    record_json: created,
    scope_json: finance_sync_scope({ date: created.entry_date }),
    source: created.source || 'api',
  });
  return created;
}

async function require_bank_and_offset(db, user_id, { entry_kind, bank_account_id, offset_account_id }) {
  await ensure_finance_system_accounts(db, user_id);
  const bank = bank_account_id
    ? await get_finance_account(db, user_id, bank_account_id)
    : await get_default_bank_account(db, user_id);
  if (!bank || !bank.is_bank_account || bank.is_archived) throw new Error('A valid bank account is required.');

  const offset = offset_account_id
    ? await get_finance_account(db, user_id, offset_account_id)
    : await get_system_offset_account(db, user_id, entry_kind);
  if (!offset || offset.is_archived) throw new Error('A valid offset account is required.');
  if (entry_kind === 'expense' && offset.account_type !== 'expense') throw new Error('Expense entries require an expense account.');
  if (entry_kind === 'income' && offset.account_type !== 'income') throw new Error('Income entries require an income account.');

  return { bank, offset };
}

export async function create_simple_finance_entry(db, {
  user_id,
  entry_kind,
  amount_cents,
  amount,
  entry_date,
  description,
  bank_account_id,
  offset_account_id,
  source = 'web',
  raw_input = null,
  tags,
  tag_names,
}, now = new Date()) {
  if (!ENTRY_KINDS.has(entry_kind)) throw new Error('entry_kind must be expense or income.');
  const parsed_amount = amount_cents ?? parse_money_to_cents(amount);
  if (parsed_amount <= 0) throw new Error('Amount must be positive.');
  const { bank, offset } = await require_bank_and_offset(db, user_id, { entry_kind, bank_account_id, offset_account_id });

  const lines = entry_kind === 'expense'
    ? [
      { account_id: offset.id, debit_cents: parsed_amount, credit_cents: 0 },
      { account_id: bank.id, debit_cents: 0, credit_cents: parsed_amount },
    ]
    : [
      { account_id: bank.id, debit_cents: parsed_amount, credit_cents: 0 },
      { account_id: offset.id, debit_cents: 0, credit_cents: parsed_amount },
    ];

  return create_journal_entry(db, {
    user_id,
    entry_date,
    description,
    source,
    raw_input,
    ...(tags !== undefined ? { tags } : {}),
    ...(tag_names !== undefined ? { tag_names } : {}),
    lines,
  }, now);
}

function require_transfer_bank_account(account, label) {
  if (!account || !account.is_bank_account || account.is_archived) throw new Error(`${label} must be an active bank account.`);
  if (!BANK_ACCOUNT_TYPES.has(account.bank_account_type || 'checking')) throw new Error(`${label} must be checking or savings.`);
  return account;
}

export async function create_finance_transfer(db, {
  user_id,
  amount_cents,
  amount,
  entry_date,
  date,
  source_account_id,
  destination_account_id,
  description = 'Transfer',
  source = 'web',
  raw_input = null,
  tags,
  tag_names,
}, now = new Date()) {
  const parsed_amount = amount_cents ?? parse_money_to_cents(amount);
  if (parsed_amount <= 0) throw new Error('Amount must be positive.');
  if (!source_account_id || !destination_account_id) throw new Error('Source and destination accounts are required.');
  if (source_account_id === destination_account_id) throw new Error('Source and destination accounts must be different.');
  await ensure_finance_system_accounts(db, user_id, now);
  const source_account = require_transfer_bank_account(await get_finance_account(db, user_id, source_account_id), 'Source account');
  const destination_account = require_transfer_bank_account(await get_finance_account(db, user_id, destination_account_id), 'Destination account');
  const resolved_description = clean_text(description)
    || `Transfer from ${source_account.name} to ${destination_account.name}`;
  return create_journal_entry(db, {
    user_id,
    entry_date: entry_date || date,
    description: resolved_description,
    source,
    raw_input,
    ...(tags !== undefined ? { tags } : {}),
    ...(tag_names !== undefined ? { tag_names } : {}),
    lines: [
      { account_id: destination_account.id, debit_cents: parsed_amount, credit_cents: 0, memo: 'Transfer in' },
      { account_id: source_account.id, debit_cents: 0, credit_cents: parsed_amount, memo: 'Transfer out' },
    ],
  }, now);
}

export async function create_external_savings_entry(db, {
  user_id,
  direction,
  amount_cents,
  amount,
  entry_date,
  date,
  savings_account_id,
  bank_account_id,
  description,
  source = 'web',
  raw_input = null,
  tags,
  tag_names,
}, now = new Date()) {
  const parsed_amount = amount_cents ?? parse_money_to_cents(amount);
  if (parsed_amount <= 0) throw new Error('Amount must be positive.');
  const normalized_direction = clean_text(direction);
  if (!['deposit', 'withdrawal'].includes(normalized_direction)) throw new Error('Savings direction must be deposit or withdrawal.');
  await ensure_finance_system_accounts(db, user_id, now);
  const savings = require_transfer_bank_account(await get_finance_account(db, user_id, savings_account_id || bank_account_id), 'Savings account');
  if (savings.bank_account_type !== 'savings') throw new Error('Savings account must be a savings account.');
  const entry_kind = normalized_direction === 'deposit' ? 'income' : 'expense';
  const offset = await get_system_offset_account(db, user_id, entry_kind);
  const resolved_description = clean_text(description)
    || (normalized_direction === 'deposit' ? `Savings deposit to ${savings.name}` : `Savings withdrawal from ${savings.name}`);
  const lines = normalized_direction === 'deposit'
    ? [
      { account_id: savings.id, debit_cents: parsed_amount, credit_cents: 0 },
      { account_id: offset.id, debit_cents: 0, credit_cents: parsed_amount },
    ]
    : [
      { account_id: offset.id, debit_cents: parsed_amount, credit_cents: 0 },
      { account_id: savings.id, debit_cents: 0, credit_cents: parsed_amount },
    ];
  return create_journal_entry(db, {
    user_id,
    entry_date: entry_date || date,
    description: resolved_description,
    source,
    raw_input,
    ...(tags !== undefined ? { tags } : {}),
    ...(tag_names !== undefined ? { tag_names } : {}),
    lines,
  }, now);
}

export async function create_reconciliation_entry(db, {
  user_id,
  amount_cents,
  amount,
  entry_date,
  description = 'Reconciliation',
  bank_account_id,
  source = 'web',
  raw_input = null,
  tags,
  tag_names,
}, now = new Date()) {
  const parsed_amount = amount_cents !== undefined && amount_cents !== null
    ? parse_signed_money_to_cents(amount_cents)
    : parse_signed_money_to_cents(amount);
  if (parsed_amount === 0) throw new Error('Reconciliation amount cannot be zero.');
  if (Math.abs(parsed_amount) > MAX_MONEY_CENTS) throw new Error('Amount is out of range.');

  await ensure_finance_system_accounts(db, user_id, now);
  const bank = bank_account_id
    ? await get_finance_account(db, user_id, bank_account_id)
    : await get_default_bank_account(db, user_id);
  if (!bank || !bank.is_bank_account || bank.is_archived) throw new Error('A valid bank account is required.');

  const timestamp = now_iso(now);
  const offset = {
    id: system_account_id(user_id, 'reconciliation-adjustments'),
    user_id,
    name: 'Reconciliation Adjustments',
    account_type: 'equity',
    currency: bank.currency || 'USD',
    initial_balance_cents: 0,
    bank_account_type: 'checking',
    is_bank_account: 0,
    is_default_bank_account: 0,
    is_system: 1,
    is_archived: 0,
    created_at: timestamp,
    updated_at: timestamp,
  };
  await insert_account(db, offset);

  const cents = Math.abs(parsed_amount);
  const lines = parsed_amount > 0
    ? [
      { account_id: bank.id, debit_cents: cents, credit_cents: 0 },
      { account_id: offset.id, debit_cents: 0, credit_cents: cents },
    ]
    : [
      { account_id: offset.id, debit_cents: cents, credit_cents: 0 },
      { account_id: bank.id, debit_cents: 0, credit_cents: cents },
    ];

  return create_journal_entry(db, {
    user_id,
    entry_date,
    description: clean_text(description) || 'Reconciliation',
    source,
    raw_input,
    ...(tags !== undefined ? { tags } : {}),
    ...(tag_names !== undefined ? { tag_names } : {}),
    lines,
  }, now);
}

function days_between_dates(start_date, end_date) {
  const [start_year, start_month, start_day] = String(start_date).split('-').map(Number);
  const [end_year, end_month, end_day] = String(end_date).split('-').map(Number);
  const start = Date.UTC(start_year, start_month - 1, start_day, 12, 0, 0);
  const end = Date.UTC(end_year, end_month - 1, end_day, 12, 0, 0);
  return Math.max(0, Math.round((end - start) / 86400000));
}

export function normalize_loan_charge(input = {}, { principal_cents, entry_date, due_date } = {}) {
  const charge_text = clean_text(
    typeof input === 'string'
      ? input
      : input.charge ?? input.interest_fee ?? input.fee ?? input.interest ?? null,
  );
  const principal = normalize_int(principal_cents);
  const empty = {
    charge_text: null,
    fee_cents: 0,
    interest_cents: 0,
    total_charge_cents: 0,
    interest_rate_percent: null,
    interest_is_apr: false,
  };
  if (!charge_text) return empty;
  if (principal <= 0) throw new Error('Principal amount must be positive.');

  if (/%|\bpct\b|\bpercent\b/i.test(charge_text)) {
    const match = charge_text.match(/(\d+(?:\.\d+)?)\s*(?:%|\bpct\b|\bpercent\b)/i);
    if (!match) throw new Error('Interest rate must be a valid percentage.');
    const rate_percent = Number(match[1]);
    if (!Number.isFinite(rate_percent) || rate_percent <= 0) throw new Error('Interest rate must be positive.');
    const is_apr = /\bapr\b/i.test(charge_text);
    const days = is_apr ? days_between_dates(entry_date, due_date) : 365;
    const interest_cents = Math.round(principal * (rate_percent / 100) * (days / 365));
    return {
      charge_text,
      fee_cents: 0,
      interest_cents,
      total_charge_cents: interest_cents,
      interest_rate_percent: rate_percent,
      interest_is_apr: is_apr,
    };
  }

  const fee_cents = parse_money_to_cents(charge_text.replace(/\s+/g, ''));
  return {
    charge_text,
    fee_cents,
    interest_cents: 0,
    total_charge_cents: fee_cents,
    interest_rate_percent: null,
    interest_is_apr: false,
  };
}

export async function create_loan_finance_entry(db, {
  user_id,
  principal_cents,
  amount_cents,
  amount,
  entry_date,
  borrowed_date,
  due_date,
  lender,
  description,
  charge,
  interest_fee,
  fee,
  interest,
  bank_account_id,
  source = 'web',
  raw_input = null,
  tags,
  tag_names,
}, now = new Date()) {
  const principal = principal_cents !== undefined && principal_cents !== null
    ? normalize_int(principal_cents)
    : amount_cents !== undefined && amount_cents !== null
      ? normalize_int(amount_cents)
      : parse_money_to_cents(amount);
  if (principal <= 0) throw new Error('Principal amount must be positive.');
  const borrowed = require_date(entry_date || borrowed_date || now_iso(now).slice(0, 10), 'entry_date');
  const due = require_date(due_date, 'due_date');
  if (compare_date_strings(due, borrowed) < 0) throw new Error('due_date must be on or after entry_date.');

  await ensure_finance_system_accounts(db, user_id, now);
  const bank = bank_account_id
    ? await get_finance_account(db, user_id, bank_account_id)
    : await get_default_bank_account(db, user_id);
  if (!bank || !bank.is_bank_account || bank.is_archived) throw new Error('A valid bank account is required.');

  const loans_payable = await get_account_by_name(db, user_id, 'Loans Payable');
  const fees_account = await get_account_by_name(db, user_id, 'Loan Fees & Interest');
  if (!loans_payable || loans_payable.account_type !== 'liability') throw new Error('Loans Payable account is not configured.');
  if (!fees_account || fees_account.account_type !== 'expense') throw new Error('Loan Fees & Interest account is not configured.');

  const charge_summary = normalize_loan_charge({ charge, interest_fee, fee, interest }, {
    principal_cents: principal,
    entry_date: borrowed,
    due_date: due,
  });
  const total_due_cents = principal + charge_summary.total_charge_cents;
  const lender_name = clean_text(lender ?? description);
  const has_lender = lender_name && lender_name.toLowerCase() !== 'loan';
  const tag_payload = {
    ...(tags !== undefined ? { tags } : {}),
    ...(tag_names !== undefined ? { tag_names } : {}),
  };

  const borrowed_entry = await create_journal_entry(db, {
    user_id,
    entry_date: borrowed,
    description: has_lender ? `Loan from ${lender_name}` : 'Loan',
    source,
    raw_input,
    ...tag_payload,
    lines: [
      { account_id: bank.id, debit_cents: principal, credit_cents: 0 },
      { account_id: loans_payable.id, debit_cents: 0, credit_cents: principal },
    ],
  }, now);

  const repayment_lines = [
    { account_id: loans_payable.id, debit_cents: principal, credit_cents: 0 },
    ...(charge_summary.total_charge_cents > 0
      ? [{ account_id: fees_account.id, debit_cents: charge_summary.total_charge_cents, credit_cents: 0 }]
      : []),
    { account_id: bank.id, debit_cents: 0, credit_cents: total_due_cents },
  ];
  const repayment_entry = await create_journal_entry(db, {
    user_id,
    entry_date: due,
    description: has_lender ? `Loan repayment to ${lender_name}` : 'Loan repayment',
    source,
    raw_input,
    ...tag_payload,
    lines: repayment_lines,
  }, now);

  return {
    entry_kind: 'loan',
    principal_cents: principal,
    principal: format_cents_usd(principal),
    lender: has_lender ? lender_name : null,
    entry_date: borrowed,
    due_date: due,
    fee_cents: charge_summary.fee_cents,
    interest_cents: charge_summary.interest_cents,
    total_due_cents,
    total_due: format_cents_usd(total_due_cents),
    interest_rate_percent: charge_summary.interest_rate_percent,
    interest_is_apr: charge_summary.interest_is_apr,
    charge_text: charge_summary.charge_text,
    bank_account: bank,
    borrowed_entry,
    repayment_entry,
    entries: [borrowed_entry, repayment_entry],
  };
}

async function list_journal_lines_for_entries(db, entry_ids) {
  if (!entry_ids.length) return new Map();
  const by_entry = new Map();
  for (let offset = 0; offset < entry_ids.length; offset += FINANCE_LIST_QUERY_BATCH_SIZE) {
    const batch = entry_ids.slice(offset, offset + FINANCE_LIST_QUERY_BATCH_SIZE);
    const placeholders = batch.map((_, index) => `?${index + 1}`).join(', ');
    const result = await db.prepare(`
      SELECT ${LINE_FIELDS}
      FROM finance_journal_lines
      WHERE entry_id IN (${placeholders})
      ORDER BY created_at ASC
    `).bind(...batch).all();

    for (const row of result.results || []) {
      if (!by_entry.has(row.entry_id)) by_entry.set(row.entry_id, []);
      by_entry.get(row.entry_id).push(normalize_line(row));
    }
  }
  return by_entry;
}

export async function get_journal_entry(db, user_id, entry_id) {
  const entry = await db.prepare(`
    SELECT ${ENTRY_FIELDS}
    FROM finance_journal_entries
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, entry_id).first();
  if (!entry) return null;
  const lines = await list_journal_lines_for_entries(db, [entry_id]);
  const accounts = new Map((await list_finance_accounts(db, user_id, { include_archived: true })).map((account) => [account.id, account]));
  const [tagged] = await attach_tags_to_entries(db, user_id, [
    normalize_entry_with_lines(entry, lines.get(entry_id) || [], accounts),
  ]);
  return tagged || null;
}

function normalize_entry_with_lines(entry, lines, account_map = new Map()) {
  const normalized_lines = lines.map((line) => normalize_line(line, account_map.get(line.account_id)));
  const bank_lines = normalized_lines.filter((line) => line.account?.is_bank_account);
  const bank_line = bank_lines[0];
  let entry_kind = 'journal';
  let amount_cents = normalized_lines.reduce((sum, line) => sum + line.debit_cents, 0);
  if (bank_lines.length >= 2 && bank_lines.some((line) => line.debit_cents > 0) && bank_lines.some((line) => line.credit_cents > 0)) {
    entry_kind = 'transfer';
    amount_cents = Math.max(...bank_lines.map((line) => line.debit_cents || line.credit_cents));
  } else if (bank_line) {
    if (entry.description === 'Reconciliation') {
      entry_kind = 'reconciliation';
      amount_cents = bank_line.debit_cents - bank_line.credit_cents;
    } else if (bank_line.account?.bank_account_type === 'savings') {
      entry_kind = bank_line.debit_cents > 0 ? 'savings_deposit' : 'savings_withdrawal';
      amount_cents = bank_line.credit_cents || bank_line.debit_cents;
    } else {
      entry_kind = bank_line.credit_cents > 0 ? 'expense' : 'income';
      amount_cents = bank_line.credit_cents || bank_line.debit_cents;
    }
  }

  return {
    ...entry,
    lines: normalized_lines,
    entry_kind,
    amount_cents,
    amount: format_cents_usd(amount_cents),
    is_recurring: false,
    is_virtual: false,
    entry_key: finance_entry_key(entry),
    stable_key: finance_entry_key(entry),
  };
}

export async function list_journal_entries(db, range) {
  require_range(range.start_date, range.end_date);
  await ensure_finance_system_accounts(db, range.user_id);
  return read_journal_entries(db, range);
}

async function read_journal_entries(db, { user_id, start_date, end_date }) {
  require_range(start_date, end_date);
  const entry_result = await db.prepare(`
    SELECT ${ENTRY_FIELDS}
    FROM finance_journal_entries
    WHERE user_id = ?1 AND entry_date >= ?2 AND entry_date <= ?3
    ORDER BY entry_date ASC, created_at ASC
  `).bind(user_id, start_date, end_date).all();
  const entries = entry_result.results || [];
  const lines = await list_journal_lines_for_entries(db, entries.map((entry) => entry.id));
  const accounts = new Map((await read_finance_accounts(db, user_id, { include_archived: true })).map((account) => [account.id, account]));
  return attach_tags_to_entries(
    db,
    user_id,
    entries.map((entry) => normalize_entry_with_lines(entry, lines.get(entry.id) || [], accounts)),
  );
}

function last_day_of_month(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function date_from_parts(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function add_months_clamped(date, months, anchor_day = null) {
  const [year, month, day] = date.split('-').map(Number);
  const total_month = (year * 12) + (month - 1) + months;
  const next_year = Math.floor(total_month / 12);
  const next_month = (total_month % 12) + 1;
  const target_day = Math.min(anchor_day || day, last_day_of_month(next_year, next_month));
  return date_from_parts(next_year, next_month, target_day);
}

function add_years_clamped(date, years, anchor_month = null, anchor_day = null) {
  const [year, month, day] = date.split('-').map(Number);
  const next_year = year + years;
  const next_month = anchor_month || month;
  const target_day = Math.min(anchor_day || day, last_day_of_month(next_year, next_month));
  return date_from_parts(next_year, next_month, target_day);
}

function add_months_to_month(date, months) {
  const [year, month] = date.split('-').map(Number);
  const total_month = (year * 12) + (month - 1) + months;
  return {
    year: Math.floor(total_month / 12),
    month: (total_month % 12) + 1,
  };
}

function monthly_dates_for_month(year, month, days) {
  const last_day = last_day_of_month(year, month);
  return [...new Set(days.map((day) => date_from_parts(year, month, Math.min(day, last_day))))].sort();
}

function next_occurrence_date(template, index) {
  const interval = Math.max(1, normalize_int(template.interval) || 1);
  const [year, month, day] = template.start_date.split('-').map(Number);
  if (template.frequency === 'daily') return add_days_to_date_string(template.start_date, index * interval);
  if (template.frequency === 'weekly') return add_days_to_date_string(template.start_date, index * interval * 7);
  if (template.frequency === 'biweekly') return add_days_to_date_string(template.start_date, index * interval * 14);
  if (template.frequency === 'monthly') return add_months_clamped(template.start_date, index * interval, day);
  if (template.frequency === 'yearly') return add_years_clamped(template.start_date, index * interval, month, day);
  throw new Error('Unknown frequency.');
}

export function expand_recurring_template(template, { start_date, end_date, skips = new Set() }) {
  require_range(start_date, end_date);
  const normalized = normalize_template(template);
  if (!normalized || normalized.is_archived) return [];

  const rows = [];
  if (normalized.frequency === 'monthly' && normalized.monthly_days?.length) {
    const interval = Math.max(1, normalize_int(normalized.interval) || 1);
    for (let index = 0; index < MAX_OCCURRENCES && rows.length < MAX_OCCURRENCES; index += 1) {
      const { year, month } = add_months_to_month(normalized.start_date, index * interval);
      const dates = monthly_dates_for_month(year, month, normalized.monthly_days);
      for (const occurrence_date of dates) {
        if (compare_date_strings(occurrence_date, normalized.start_date) < 0) continue;
        if (normalized.end_date && compare_date_strings(occurrence_date, normalized.end_date) > 0) return rows;
        if (compare_date_strings(occurrence_date, end_date) > 0) return rows;
        if (compare_date_strings(occurrence_date, start_date) >= 0 && !skips.has(occurrence_date)) {
          rows.push(recurring_occurrence_to_entry(normalized, occurrence_date));
        }
      }
    }
    return rows;
  }

  for (let index = 0; index < MAX_OCCURRENCES; index += 1) {
    const occurrence_date = next_occurrence_date(normalized, index);
    if (normalized.end_date && compare_date_strings(occurrence_date, normalized.end_date) > 0) break;
    if (compare_date_strings(occurrence_date, end_date) > 0) break;
    if (compare_date_strings(occurrence_date, start_date) >= 0 && !skips.has(occurrence_date)) {
      rows.push(recurring_occurrence_to_entry(normalized, occurrence_date));
    }
  }
  return rows;
}

function finance_entry_key(entry = {}) {
  if (entry.is_recurring || entry.is_virtual || entry.recurring_template_id) {
    return `recurring:${entry.recurring_template_id}:${entry.occurrence_date || entry.entry_date}`;
  }
  return `journal:${entry.id}`;
}

function recurring_occurrence_to_entry(template, occurrence_date, account_map = new Map()) {
  const bank = account_map.get(template.bank_account_id) || { id: template.bank_account_id, is_bank_account: 1 };
  const offset = account_map.get(template.offset_account_id) || { id: template.offset_account_id };
  const lines = template.entry_kind === 'expense'
    ? [
      { id: `${template.id}:${occurrence_date}:offset`, entry_id: `${template.id}:${occurrence_date}`, account_id: offset.id, debit_cents: template.amount_cents, credit_cents: 0, account: offset },
      { id: `${template.id}:${occurrence_date}:bank`, entry_id: `${template.id}:${occurrence_date}`, account_id: bank.id, debit_cents: 0, credit_cents: template.amount_cents, account: bank },
    ]
    : [
      { id: `${template.id}:${occurrence_date}:bank`, entry_id: `${template.id}:${occurrence_date}`, account_id: bank.id, debit_cents: template.amount_cents, credit_cents: 0, account: bank },
      { id: `${template.id}:${occurrence_date}:offset`, entry_id: `${template.id}:${occurrence_date}`, account_id: offset.id, debit_cents: 0, credit_cents: template.amount_cents, account: offset },
    ];

  return {
    id: `${template.id}:${occurrence_date}`,
    entry_key: `recurring:${template.id}:${occurrence_date}`,
    stable_key: `recurring:${template.id}:${occurrence_date}`,
    user_id: template.user_id,
    entry_date: occurrence_date,
    description: template.description,
    source: 'recurring',
    raw_input: template.raw_input || null,
    recurring_template_id: template.id,
    occurrence_date,
    created_at: template.created_at,
    updated_at: template.updated_at,
    lines: lines.map((line) => normalize_line(line, line.account)),
    entry_kind: template.entry_kind,
    amount_cents: template.amount_cents,
    amount: format_cents_usd(template.amount_cents),
    is_recurring: true,
    is_virtual: true,
    tags: template.tags || [],
    template,
  };
}

export async function create_recurring_template(db, user_id, input, now = new Date()) {
  const description = clean_text(input.description);
  if (!description) throw new Error('Description is required.');
  const entry_kind = clean_text(input.entry_kind || input.kind);
  if (!ENTRY_KINDS.has(entry_kind)) throw new Error('entry_kind must be expense or income.');
  const frequency = clean_text(input.frequency);
  if (!FREQUENCIES.has(frequency)) throw new Error('Unknown frequency.');
  const amount_cents = input.amount_cents ?? parse_money_to_cents(input.amount);
  if (amount_cents <= 0) throw new Error('Amount must be positive.');
  const start_date = require_date(input.start_date || input.entry_date, 'start_date');
  const end_date = input.end_date ? require_date(input.end_date, 'end_date') : null;
  if (end_date && compare_date_strings(start_date, end_date) > 0) throw new Error('end_date must be on or after start_date.');
  const monthly_days = monthly_days_for_input(input, frequency);
  const { bank, offset } = await require_bank_and_offset(db, user_id, {
    entry_kind,
    bank_account_id: input.bank_account_id,
    offset_account_id: input.offset_account_id,
  });
  const timestamp = now_iso(now);
  const template = {
    id: input.id || crypto.randomUUID(),
    user_id,
    description,
    start_date,
    end_date,
    frequency,
    interval: Math.max(1, normalize_int(input.interval) || 1),
    bank_account_id: bank.id,
    offset_account_id: offset.id,
    amount_cents,
    entry_kind,
    source: clean_text(input.source) || 'web',
    raw_input: input.raw_input ?? null,
    is_archived: 0,
    monthly_days,
    created_at: timestamp,
    updated_at: timestamp,
  };

  await db.prepare(`
    INSERT INTO finance_recurring_templates (
      id, user_id, description, start_date, end_date, frequency, interval, bank_account_id,
      offset_account_id, amount_cents, entry_kind, source, raw_input, is_archived, monthly_days, created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
  `).bind(
    template.id,
    template.user_id,
    template.description,
    template.start_date,
    template.end_date,
    template.frequency,
    template.interval,
    template.bank_account_id,
    template.offset_account_id,
    template.amount_cents,
    template.entry_kind,
    template.source,
    template.raw_input,
    template.is_archived,
    serialize_monthly_days(template.monthly_days),
    template.created_at,
    template.updated_at,
  ).run();

  if (has_tag_input(input)) {
    await set_entity_tags(db, user_id, FINANCE_TEMPLATE_TAG_ENTITY, template.id, tag_input_for(input));
  }

  const created = await get_recurring_template(db, user_id, template.id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_recurring_template',
    entity_id: created.id,
    operation: 'create',
    record_json: created,
    scope_json: finance_sync_scope({ start_date: created.start_date }),
    source: created.source || 'api',
  });
  return created;
}

export async function get_recurring_template(db, user_id, template_id) {
  const template = normalize_template(await db.prepare(`
    SELECT ${TEMPLATE_FIELDS}
    FROM finance_recurring_templates
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, template_id).first());
  if (!template) return null;
  const [tagged] = await attach_tags_to_templates(db, user_id, [template]);
  return tagged || null;
}

export async function list_recurring_templates(db, user_id, options = {}) {
  await ensure_finance_system_accounts(db, user_id);
  return read_recurring_templates(db, user_id, options);
}

async function read_recurring_templates(db, user_id, options = {}) {
  const result = await db.prepare(`
    SELECT ${TEMPLATE_FIELDS}
    FROM finance_recurring_templates
    WHERE user_id = ?1
      AND (?2 = 1 OR is_archived = 0)
    ORDER BY start_date ASC, description ASC
  `).bind(user_id, options.include_archived ? 1 : 0).all();
  const templates = await attach_tags_to_templates(db, user_id, (result.results || []).map(normalize_template).filter(Boolean));
  if (!templates.length) return templates;
  const skips = await list_recurring_skips(db, templates.map((template) => template.id));
  return templates.map((template) => ({
    ...template,
    skips: [...(skips.get(template.id) || new Set())],
  }));
}

export async function update_recurring_template(db, user_id, template_id, updates, now = new Date()) {
  const current = await get_recurring_template(db, user_id, template_id);
  if (!current) throw new Error('Recurring template not found.');
  const entry_kind = Object.prototype.hasOwnProperty.call(updates, 'entry_kind')
    ? clean_text(updates.entry_kind || updates.kind)
    : current.entry_kind;
  const next = {
    ...current,
    description: Object.prototype.hasOwnProperty.call(updates, 'description') ? clean_text(updates.description) : current.description,
    start_date: Object.prototype.hasOwnProperty.call(updates, 'start_date') ? require_date(updates.start_date, 'start_date') : current.start_date,
    end_date: Object.prototype.hasOwnProperty.call(updates, 'end_date') && updates.end_date ? require_date(updates.end_date, 'end_date') : updates.end_date === null ? null : current.end_date,
    frequency: Object.prototype.hasOwnProperty.call(updates, 'frequency') ? clean_text(updates.frequency) : current.frequency,
    interval: Object.prototype.hasOwnProperty.call(updates, 'interval') ? Math.max(1, normalize_int(updates.interval) || 1) : current.interval,
    amount_cents: Object.prototype.hasOwnProperty.call(updates, 'amount_cents') ? normalize_int(updates.amount_cents) : Object.prototype.hasOwnProperty.call(updates, 'amount') ? parse_money_to_cents(updates.amount) : current.amount_cents,
    entry_kind,
    updated_at: now_iso(now),
  };
  next.monthly_days = monthly_days_for_input(updates, next.frequency, current);
  if (!next.description) throw new Error('Description is required.');
  if (!FREQUENCIES.has(next.frequency)) throw new Error('Unknown frequency.');
  if (!ENTRY_KINDS.has(next.entry_kind)) throw new Error('entry_kind must be expense or income.');
  if (next.end_date && compare_date_strings(next.start_date, next.end_date) > 0) throw new Error('end_date must be on or after start_date.');
  if (next.amount_cents <= 0) throw new Error('Amount must be positive.');
  const { bank, offset } = await require_bank_and_offset(db, user_id, {
    entry_kind: next.entry_kind,
    bank_account_id: Object.prototype.hasOwnProperty.call(updates, 'bank_account_id') ? updates.bank_account_id : current.bank_account_id,
    offset_account_id: Object.prototype.hasOwnProperty.call(updates, 'offset_account_id')
      ? updates.offset_account_id
      : next.entry_kind === current.entry_kind
        ? current.offset_account_id
        : null,
  });
  next.bank_account_id = bank.id;
  next.offset_account_id = offset.id;

  await db.prepare(`
    UPDATE finance_recurring_templates
    SET description = ?1, start_date = ?2, end_date = ?3, frequency = ?4, interval = ?5,
      bank_account_id = ?6, offset_account_id = ?7, amount_cents = ?8, entry_kind = ?9,
      monthly_days = ?10, updated_at = ?11
    WHERE user_id = ?12 AND id = ?13
  `).bind(
    next.description,
    next.start_date,
    next.end_date,
    next.frequency,
    next.interval,
    next.bank_account_id,
    next.offset_account_id,
    next.amount_cents,
    next.entry_kind,
    serialize_monthly_days(next.monthly_days),
    next.updated_at,
    user_id,
    template_id,
  ).run();
  if (has_tag_input(updates)) {
    await set_entity_tags(db, user_id, FINANCE_TEMPLATE_TAG_ENTITY, template_id, tag_input_for(updates));
  }
  const updated = await get_recurring_template(db, user_id, template_id);
  const skips = await list_recurring_skips(db, [template_id]);
  const updated_with_skips = {
    ...updated,
    skips: [...(skips.get(template_id) || new Set())],
  };
  const dirty_from = [current.start_date, updated.start_date].filter(Boolean).sort()[0];
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_recurring_template',
    entity_id: updated.id,
    operation: 'update',
    record_json: updated_with_skips,
    scope_json: finance_sync_scope({ start_date: dirty_from }),
    source: updated.source || 'api',
  });
  return updated_with_skips;
}

function editable_simple_entry_kind(entry) {
  if (entry?.entry_kind === 'expense' || entry?.entry_kind === 'income') return entry.entry_kind;
  return null;
}

function transfer_account_ids(entry = {}) {
  const destination = (entry.lines || []).find((line) => line.account?.is_bank_account && line.debit_cents > 0);
  const source = (entry.lines || []).find((line) => line.account?.is_bank_account && line.credit_cents > 0);
  return {
    from_account_id: source?.account_id || null,
    to_account_id: destination?.account_id || null,
  };
}

async function apply_simple_finance_entry_update(db, user_id, entry_id, updates, now = new Date()) {
  const current = await get_journal_entry(db, user_id, entry_id);
  if (!current) throw new Error('Entry not found.');
  if (current.recurring_template_id && !updates.__allow_recurring_override) throw new Error('Generated recurring entries cannot be edited.');

  if (current.entry_kind === 'transfer') {
    if (current.recurring_template_id && !updates.__allow_recurring_override) throw new Error('Generated recurring transfers cannot be edited.');
    const current_transfer = transfer_account_ids(current);
    const amount_cents = Object.prototype.hasOwnProperty.call(updates, 'amount_cents')
      ? normalize_int(updates.amount_cents)
      : Object.prototype.hasOwnProperty.call(updates, 'amount')
        ? parse_money_to_cents(updates.amount)
        : current.amount_cents;
    if (amount_cents <= 0) throw new Error('Amount must be positive.');
    const entry_date = Object.prototype.hasOwnProperty.call(updates, 'entry_date') || Object.prototype.hasOwnProperty.call(updates, 'date')
      ? require_date(updates.entry_date || updates.date, 'entry_date')
      : current.entry_date;
    const description = Object.prototype.hasOwnProperty.call(updates, 'description')
      ? clean_text(updates.description)
      : current.description;
    if (!description) throw new Error('Description is required.');
    const from_account_id = Object.prototype.hasOwnProperty.call(updates, 'from_account_id') || Object.prototype.hasOwnProperty.call(updates, 'source_account_id')
      ? clean_text(updates.from_account_id || updates.source_account_id)
      : current_transfer.from_account_id;
    const to_account_id = Object.prototype.hasOwnProperty.call(updates, 'to_account_id') || Object.prototype.hasOwnProperty.call(updates, 'destination_account_id')
      ? clean_text(updates.to_account_id || updates.destination_account_id)
      : current_transfer.to_account_id;
    if (!from_account_id || !to_account_id) throw new Error('Source and destination accounts are required.');
    if (from_account_id === to_account_id) throw new Error('Source and destination accounts must be different.');
    const source_account = require_transfer_bank_account(await get_finance_account(db, user_id, from_account_id), 'Source account');
    const destination_account = require_transfer_bank_account(await get_finance_account(db, user_id, to_account_id), 'Destination account');
    const lines = [
      { account_id: destination_account.id, debit_cents: amount_cents, credit_cents: 0, memo: 'Transfer in' },
      { account_id: source_account.id, debit_cents: 0, credit_cents: amount_cents, memo: 'Transfer out' },
    ];
    validate_balanced_lines(lines);
    const timestamp = now_iso(now);
    await db.prepare(`
      UPDATE finance_journal_entries
      SET entry_date = ?1, description = ?2, source = ?3, raw_input = ?4, updated_at = ?5
      WHERE user_id = ?6 AND id = ?7
    `).bind(entry_date, description, current.source || 'web', current.raw_input ?? null, timestamp, user_id, entry_id).run();
    await db.prepare('DELETE FROM finance_journal_lines WHERE entry_id = ?1').bind(entry_id).run();
    for (const line of lines) {
      await db.prepare(`
        INSERT INTO finance_journal_lines (
          id, entry_id, account_id, debit_cents, credit_cents, memo, created_at
        )
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
      `).bind(crypto.randomUUID(), entry_id, line.account_id, line.debit_cents, line.credit_cents, line.memo, timestamp).run();
    }
    const updated = await get_journal_entry(db, user_id, entry_id);
    const dirty_from = [current.entry_date, updated.entry_date].filter(Boolean).sort()[0];
    await record_sync_change(db, {
      user_id,
      entity_type: 'finance_entry',
      entity_id: entry_id,
      operation: 'update',
      record_json: updated,
      scope_json: finance_sync_scope({ date: dirty_from }),
      source: updated.source || 'api',
    });
    return updated;
  }

  const current_kind = editable_simple_entry_kind(current);
  if (!current_kind) throw new Error('Only one-off income and expense entries can be edited here.');

  const next_entry_kind = Object.prototype.hasOwnProperty.call(updates, 'entry_kind')
    ? clean_text(updates.entry_kind || updates.kind)
    : current_kind;
  if (!ENTRY_KINDS.has(next_entry_kind)) throw new Error('entry_kind must be expense or income.');

  const amount_cents = Object.prototype.hasOwnProperty.call(updates, 'amount_cents')
    ? normalize_int(updates.amount_cents)
    : Object.prototype.hasOwnProperty.call(updates, 'amount')
      ? parse_money_to_cents(updates.amount)
      : current.amount_cents;
  if (amount_cents <= 0) throw new Error('Amount must be positive.');

  const entry_date = Object.prototype.hasOwnProperty.call(updates, 'entry_date') || Object.prototype.hasOwnProperty.call(updates, 'date')
    ? require_date(updates.entry_date || updates.date, 'entry_date')
    : current.entry_date;
  const description = Object.prototype.hasOwnProperty.call(updates, 'description')
    ? clean_text(updates.description)
    : current.description;
  if (!description) throw new Error('Description is required.');

  const current_bank_line = (current.lines || []).find((line) => line.account?.is_bank_account);
  const current_offset_line = (current.lines || []).find((line) => !line.account?.is_bank_account);
  const { bank, offset } = await require_bank_and_offset(db, user_id, {
    entry_kind: next_entry_kind,
    bank_account_id: Object.prototype.hasOwnProperty.call(updates, 'bank_account_id') ? updates.bank_account_id : current_bank_line?.account_id,
    offset_account_id: Object.prototype.hasOwnProperty.call(updates, 'offset_account_id')
      ? updates.offset_account_id
      : next_entry_kind === current_kind
        ? current_offset_line?.account_id
        : null,
  });

  const lines = next_entry_kind === 'expense'
    ? [
      { account_id: offset.id, debit_cents: amount_cents, credit_cents: 0 },
      { account_id: bank.id, debit_cents: 0, credit_cents: amount_cents },
    ]
    : [
      { account_id: bank.id, debit_cents: amount_cents, credit_cents: 0 },
      { account_id: offset.id, debit_cents: 0, credit_cents: amount_cents },
    ];
  validate_balanced_lines(lines);

  const timestamp = now_iso(now);
  await db.prepare(`
    UPDATE finance_journal_entries
    SET entry_date = ?1, description = ?2, source = ?3, raw_input = ?4, updated_at = ?5
    WHERE user_id = ?6 AND id = ?7
  `).bind(
    entry_date,
    description,
    clean_text(updates.source) || current.source || 'web',
    updates.raw_input ?? current.raw_input ?? null,
    timestamp,
    user_id,
    entry_id,
  ).run();
  await db.prepare('DELETE FROM finance_journal_lines WHERE entry_id = ?1').bind(entry_id).run();
  for (const line of lines) {
    await db.prepare(`
      INSERT INTO finance_journal_lines (
        id, entry_id, account_id, debit_cents, credit_cents, memo, created_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    `).bind(crypto.randomUUID(), entry_id, line.account_id, line.debit_cents, line.credit_cents, null, timestamp).run();
  }
  if (has_tag_input(updates)) {
    await set_entity_tags(db, user_id, FINANCE_ENTRY_TAG_ENTITY, entry_id, tag_input_for(updates));
  }

  const updated = await get_journal_entry(db, user_id, entry_id);
  const dirty_from = [current.entry_date, updated.entry_date].filter(Boolean).sort()[0];
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_entry',
    entity_id: entry_id,
    operation: 'update',
    record_json: updated,
    scope_json: finance_sync_scope({ date: dirty_from }),
    source: updated.source || 'api',
  });
  return updated;
}

export async function update_simple_finance_entry(db, user_id, entry_id, updates, now = new Date()) {
  const parsed = parse_finance_entry_key(entry_id);
  if (parsed.type === 'recurring') return edit_recurring_finance_occurrence(db, user_id, parsed.recurring_entry_id, parsed.occurrence_date, updates, now);
  const before_entry = await get_journal_entry(db, user_id, parsed.journal_entry_id);
  const updated = await apply_simple_finance_entry_update(db, user_id, parsed.journal_entry_id, updates, now);
  await record_finance_entry_edit(db, {
    user_id,
    target_type: 'journal_entry',
    journal_entry_id: parsed.journal_entry_id,
    note: updates.edit_note ?? updates.note ?? null,
    before_snapshot: history_snapshot(before_entry),
    after_snapshot: history_snapshot(updated),
  }, now);
  return { ...updated, history: await get_finance_entry_edit_history(db, user_id, `journal:${parsed.journal_entry_id}`) };
}

export async function edit_recurring_finance_occurrence(db, user_id, recurring_entry_id, occurrence_date, updates, now = new Date()) {
  require_date(occurrence_date, 'occurrence_date');
  const before_entry = await get_finance_entry_snapshot(db, user_id, `recurring:${recurring_entry_id}:${occurrence_date}`);
  if (!before_entry) throw new Error('Recurring occurrence not found.');
  const template = await get_recurring_template(db, user_id, recurring_entry_id);
  const overrides = await list_recurring_overrides(db, user_id, [recurring_entry_id], { start_date: occurrence_date, end_date: occurrence_date });
  const existing_override = overrides.get(`${recurring_entry_id}:${occurrence_date}`);
  let updated;
  if (existing_override?.journal_entry_id) {
    updated = await apply_simple_finance_entry_update(db, user_id, existing_override.journal_entry_id, { ...updates, __allow_recurring_override: true }, now);
  } else {
    const created = await create_simple_finance_entry(db, {
      user_id,
      entry_kind: updates.entry_kind || before_entry.entry_kind,
      amount_cents: Object.prototype.hasOwnProperty.call(updates, 'amount_cents') ? normalize_int(updates.amount_cents) : undefined,
      amount: Object.prototype.hasOwnProperty.call(updates, 'amount_cents') ? undefined : (updates.amount || Math.abs(before_entry.amount_cents) / 100),
      entry_date: updates.entry_date || updates.date || before_entry.entry_date,
      description: updates.description ?? before_entry.description,
      bank_account_id: Object.prototype.hasOwnProperty.call(updates, 'bank_account_id') ? updates.bank_account_id : template.bank_account_id,
      offset_account_id: Object.prototype.hasOwnProperty.call(updates, 'offset_account_id') ? updates.offset_account_id : template.offset_account_id,
      source: 'recurring',
      raw_input: before_entry.raw_input || null,
      tags: before_entry.tags || [],
    }, now);
    await db.prepare(`
      UPDATE finance_journal_entries
      SET recurring_template_id = ?1, occurrence_date = ?2, updated_at = ?3
      WHERE user_id = ?4 AND id = ?5
    `).bind(recurring_entry_id, occurrence_date, now_iso(now), user_id, created.id).run();
    const timestamp = now_iso(now);
    await db.prepare(`
      INSERT INTO finance_recurring_occurrence_overrides (id, user_id, recurring_entry_id, occurrence_date, journal_entry_id, created_at, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    `).bind(crypto.randomUUID(), user_id, recurring_entry_id, occurrence_date, created.id, timestamp, timestamp).run();
    updated = await get_journal_entry(db, user_id, created.id);
  }
  await record_finance_entry_edit(db, {
    user_id,
    target_type: 'recurring_occurrence',
    journal_entry_id: updated.id,
    recurring_entry_id,
    occurrence_date,
    note: updates.edit_note ?? updates.note ?? null,
    before_snapshot: history_snapshot(before_entry),
    after_snapshot: history_snapshot(updated),
  }, now);
  return { ...updated, history: await get_finance_entry_edit_history(db, user_id, `recurring:${recurring_entry_id}:${occurrence_date}`) };
}

export async function get_finance_entry_detail(db, user_id, entry_key_or_id) {
  const entry = await get_finance_entry_snapshot(db, user_id, entry_key_or_id);
  if (!entry) throw new Error('Entry not found.');
  return { ...entry, history: await get_finance_entry_edit_history(db, user_id, finance_entry_key(entry)) };
}

export async function archive_recurring_template(db, user_id, template_id, now = new Date()) {
  const current = await get_recurring_template(db, user_id, template_id);
  await db.prepare(`
    UPDATE finance_recurring_templates
    SET is_archived = 1, updated_at = ?1
    WHERE user_id = ?2 AND id = ?3
  `).bind(now_iso(now), user_id, template_id).run();
  const archived = await get_recurring_template(db, user_id, template_id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_recurring_template',
    entity_id: template_id,
    operation: 'archive',
    record_json: archived,
    scope_json: finance_sync_scope({ start_date: current?.start_date || archived?.start_date }),
    source: archived?.source || 'api',
  });
  return archived;
}

async function recurring_template_has_journal_entries(db, user_id, template_id) {
  const row = await db.prepare(`
    SELECT id
    FROM finance_journal_entries
    WHERE user_id = ?1 AND recurring_template_id = ?2
    LIMIT 1
  `).bind(user_id, template_id).first();
  return !!row;
}

export async function delete_recurring_template(db, user_id, template_id, now = new Date()) {
  const current = await get_recurring_template(db, user_id, template_id);
  if (!current) throw new Error('Recurring template not found.');

  const timestamp = now_iso(now);
  const has_posted_history = await recurring_template_has_journal_entries(db, user_id, template_id);
  await set_entity_tags(db, user_id, FINANCE_TEMPLATE_TAG_ENTITY, template_id, []);
  await db.prepare(`
    DELETE FROM finance_recurring_skips
    WHERE recurring_template_id = ?1
  `).bind(template_id).run();

  let deleted;
  if (has_posted_history) {
    await db.prepare(`
      UPDATE finance_recurring_templates
      SET is_archived = 1, updated_at = ?1
      WHERE user_id = ?2 AND id = ?3
    `).bind(timestamp, user_id, template_id).run();
    deleted = {
      ...(await get_recurring_template(db, user_id, template_id)),
      deleted: true,
      deletion_mode: 'soft',
      posted_history_preserved: true,
      skips: [],
    };
  } else {
    await db.prepare(`
      DELETE FROM finance_recurring_templates
      WHERE user_id = ?1 AND id = ?2
    `).bind(user_id, template_id).run();
    deleted = {
      ...current,
      deleted: true,
      deletion_mode: 'hard',
      posted_history_preserved: false,
      skips: [],
      updated_at: timestamp,
    };
  }

  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_recurring_template',
    entity_id: template_id,
    operation: 'delete',
    record_json: deleted,
    scope_json: finance_sync_scope({ start_date: current.start_date }),
    source: current.source || 'api',
  });
  return deleted;
}

export async function list_recurring_skips(db, template_ids = []) {
  if (!template_ids.length) return new Map();
  const map = new Map();
  for (let offset = 0; offset < template_ids.length; offset += FINANCE_LIST_QUERY_BATCH_SIZE) {
    const batch = template_ids.slice(offset, offset + FINANCE_LIST_QUERY_BATCH_SIZE);
    const placeholders = batch.map((_, index) => `?${index + 1}`).join(', ');
    const result = await db.prepare(`
      SELECT recurring_template_id, occurrence_date
      FROM finance_recurring_skips
      WHERE recurring_template_id IN (${placeholders})
      ORDER BY occurrence_date ASC
    `).bind(...batch).all();
    for (const row of result.results || []) {
      if (!map.has(row.recurring_template_id)) map.set(row.recurring_template_id, new Set());
      map.get(row.recurring_template_id).add(row.occurrence_date);
    }
  }
  return map;
}

export async function set_recurring_skip(db, user_id, template_id, occurrence_date, skipped, now = new Date()) {
  const template = await get_recurring_template(db, user_id, template_id);
  if (!template) throw new Error('Recurring template not found.');
  require_date(occurrence_date, 'occurrence_date');
  if (skipped) {
    await db.prepare(`
      INSERT OR IGNORE INTO finance_recurring_skips (id, recurring_template_id, occurrence_date, created_at)
      VALUES (?1, ?2, ?3, ?4)
    `).bind(crypto.randomUUID(), template_id, occurrence_date, now_iso(now)).run();
  } else {
    await db.prepare(`
      DELETE FROM finance_recurring_skips
      WHERE recurring_template_id = ?1 AND occurrence_date = ?2
    `).bind(template_id, occurrence_date).run();
  }
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_recurring_skip',
    entity_id: `${template_id}:${occurrence_date}`,
    operation: skipped ? 'create' : 'delete',
    record_json: skipped ? { template_id, occurrence_date, skipped: true } : null,
    scope_json: finance_sync_scope({ date: occurrence_date }),
    source: 'api',
  });
  return template;
}


async function list_recurring_overrides(db, user_id, template_ids = [], { start_date = null, end_date = null } = {}) {
  if (!template_ids.length) return new Map();
  const map = new Map();
  for (let offset = 0; offset < template_ids.length; offset += FINANCE_LIST_QUERY_BATCH_SIZE) {
    const batch = template_ids.slice(offset, offset + FINANCE_LIST_QUERY_BATCH_SIZE);
    const placeholders = batch.map((_, index) => `?${index + 2}`).join(', ');
    const binds = [user_id, ...batch];
    let date_filter = '';
    if (start_date && end_date) {
      date_filter = ` AND occurrence_date >= ?${binds.length + 1} AND occurrence_date <= ?${binds.length + 2}`;
      binds.push(start_date, end_date);
    }
    const result = await db.prepare(`
      SELECT id, user_id, recurring_entry_id, occurrence_date, journal_entry_id, created_at, updated_at
      FROM finance_recurring_occurrence_overrides
      WHERE user_id = ?1 AND recurring_entry_id IN (${placeholders})${date_filter}
    `).bind(...binds).all();
    for (const row of result.results || []) map.set(`${row.recurring_entry_id}:${row.occurrence_date}`, row);
  }
  return map;
}

function history_snapshot(entry = {}) {
  const transfer_accounts = entry?.entry_kind === 'transfer' ? transfer_account_ids(entry) : {};
  return {
    entry_key: finance_entry_key(entry),
    id: entry.id,
    entry_date: entry.entry_date,
    description: entry.description,
    entry_kind: entry.entry_kind,
    amount_cents: normalize_int(entry.amount_cents),
    bank_account_id: (entry.lines || []).find((line) => line.account?.is_bank_account)?.account_id || null,
    offset_account_id: (entry.lines || []).find((line) => !line.account?.is_bank_account)?.account_id || null,
    from_account_id: transfer_accounts.from_account_id || null,
    to_account_id: transfer_accounts.to_account_id || null,
    recurring_template_id: entry.recurring_template_id || null,
    occurrence_date: entry.occurrence_date || null,
    tags: entry.tags || [],
  };
}

function changed_fields(before_snapshot, after_snapshot) {
  const fields = ['entry_date', 'description', 'entry_kind', 'amount_cents'];
  if (before_snapshot.entry_kind === 'transfer' || after_snapshot.entry_kind === 'transfer') {
    fields.push('from_account_id', 'to_account_id');
  } else {
    fields.push('bank_account_id', 'offset_account_id');
  }
  return fields.filter((field) => JSON.stringify(before_snapshot[field] ?? null) !== JSON.stringify(after_snapshot[field] ?? null));
}

export async function record_finance_entry_edit(db, { user_id, target_type, journal_entry_id = null, recurring_entry_id = null, occurrence_date = null, note = null, before_snapshot, after_snapshot }, now = new Date()) {
  const trimmed_note = clean_text(note);
  const changed = changed_fields(before_snapshot, after_snapshot);
  const edited_at = now_iso(now);
  await db.prepare(`
    INSERT INTO finance_entry_edit_history (
      id, user_id, target_type, journal_entry_id, recurring_entry_id, occurrence_date,
      edited_at, note, before_snapshot_json, after_snapshot_json, changed_fields_json
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
  `).bind(
    crypto.randomUUID(), user_id, target_type, journal_entry_id, recurring_entry_id, occurrence_date,
    edited_at, trimmed_note, JSON.stringify(before_snapshot), JSON.stringify(after_snapshot), JSON.stringify(changed),
  ).run();
}

function normalize_history_row(row) {
  if (!row) return null;
  const parse = (value, fallback) => { try { return value ? JSON.parse(value) : fallback; } catch { return fallback; } };
  return {
    ...row,
    before_snapshot: parse(row.before_snapshot_json, null),
    after_snapshot: parse(row.after_snapshot_json, null),
    changed_fields: parse(row.changed_fields_json, []),
    before_snapshot_json: undefined,
    after_snapshot_json: undefined,
    changed_fields_json: undefined,
  };
}

export async function get_finance_entry_edit_history(db, user_id, entry_key_or_id) {
  const parsed = parse_finance_entry_key(entry_key_or_id);
  let result;
  if (parsed.type === 'recurring') {
    result = await db.prepare(`
      SELECT id, user_id, target_type, journal_entry_id, recurring_entry_id, occurrence_date, edited_at, note,
        before_snapshot_json, after_snapshot_json, changed_fields_json
      FROM finance_entry_edit_history
      WHERE user_id = ?1 AND recurring_entry_id = ?2 AND occurrence_date = ?3
      ORDER BY edited_at DESC
    `).bind(user_id, parsed.recurring_entry_id, parsed.occurrence_date).all();
  } else {
    result = await db.prepare(`
      SELECT id, user_id, target_type, journal_entry_id, recurring_entry_id, occurrence_date, edited_at, note,
        before_snapshot_json, after_snapshot_json, changed_fields_json
      FROM finance_entry_edit_history
      WHERE user_id = ?1 AND journal_entry_id = ?2
      ORDER BY edited_at DESC
    `).bind(user_id, parsed.journal_entry_id).all();
  }
  return (result.results || []).map(normalize_history_row).filter(Boolean);
}

function decode_finance_entry_key(value) {
  const text = String(value || '');
  try {
    return decodeURIComponent(text);
  } catch {
    throw new Error('Invalid finance entry key.');
  }
}

function parse_finance_entry_key(value) {
  const text = decode_finance_entry_key(value);
  if (text.startsWith('journal:')) return { type: 'journal', journal_entry_id: text.slice(8) };
  if (text.startsWith('recurring:')) {
    const [, recurring_entry_id, occurrence_date] = text.match(/^recurring:([^:]+):(\d{4}-\d{2}-\d{2})$/) || [];
    if (!recurring_entry_id || !occurrence_date) throw new Error('Invalid recurring entry key.');
    return { type: 'recurring', recurring_entry_id, occurrence_date };
  }
  return { type: 'journal', journal_entry_id: text };
}

export async function get_finance_entry_snapshot(db, user_id, entry_key_or_id) {
  const parsed = parse_finance_entry_key(entry_key_or_id);
  if (parsed.type === 'journal') return get_journal_entry(db, user_id, parsed.journal_entry_id);
  const template = await get_recurring_template(db, user_id, parsed.recurring_entry_id);
  if (!template) return null;
  const overrides = await list_recurring_overrides(db, user_id, [template.id], { start_date: parsed.occurrence_date, end_date: parsed.occurrence_date });
  const override = overrides.get(`${template.id}:${parsed.occurrence_date}`);
  if (override?.journal_entry_id) return get_journal_entry(db, user_id, override.journal_entry_id);
  const accounts = new Map((await list_finance_accounts(db, user_id, { include_archived: true })).map((account) => [account.id, account]));
  const skips = await list_recurring_skips(db, [template.id]);
  if ((skips.get(template.id) || new Set()).has(parsed.occurrence_date)) return null;
  const [occurrence] = expand_recurring_template(template, { start_date: parsed.occurrence_date, end_date: parsed.occurrence_date, skips: new Set() });
  return occurrence ? recurring_occurrence_to_entry(template, parsed.occurrence_date, accounts) : null;
}

export async function list_finance_entries(db, range) {
  require_range(range.start_date, range.end_date);
  await ensure_finance_system_accounts(db, range.user_id);
  return read_finance_entries(db, range);
}

async function read_finance_entries(db, { user_id, start_date, end_date }) {
  const [entries, templates] = await Promise.all([
    read_journal_entries(db, { user_id, start_date, end_date }),
    read_recurring_templates(db, user_id),
  ]);
  const accounts = new Map((await read_finance_accounts(db, user_id, { include_archived: true })).map((account) => [account.id, account]));
  const template_ids = templates.map((template) => template.id);
  const skips = await list_recurring_skips(db, template_ids);
  const overrides = await list_recurring_overrides(db, user_id, template_ids, { start_date, end_date });
  const recurring = templates.flatMap((template) => expand_recurring_template(template, {
    start_date,
    end_date,
    skips: skips.get(template.id) || new Set(),
  })
    .filter((entry) => !overrides.has(`${template.id}:${entry.occurrence_date}`))
    .map((entry) => recurring_occurrence_to_entry(template, entry.occurrence_date, accounts)));

  return [...entries, ...recurring].sort((left, right) => (
    left.entry_date.localeCompare(right.entry_date)
    || String(left.description).localeCompare(String(right.description))
  ));
}

function finance_summary_from_cents({ date, debits_cents = 0, credits_cents = 0, currency = 'USD' }) {
  return {
    date,
    debits_cents: normalize_int(debits_cents),
    credits_cents: normalize_int(credits_cents),
    debits_total: cents_to_decimal(debits_cents),
    credits_total: cents_to_decimal(credits_cents),
    debits_label: debits_cents > 0 ? `-${format_cents_usd(debits_cents)}` : null,
    credits_label: credits_cents > 0 ? `+${format_cents_usd(credits_cents)}` : null,
    currency,
  };
}

export async function daily_finance_totals(db, { user_id, start_date, end_date, account_id = null }) {
  require_range(start_date, end_date);
  await ensure_finance_system_accounts(db, user_id);
  const account = account_id ? await get_finance_account(db, user_id, account_id) : await get_default_bank_account(db, user_id);
  if (!account || !account.is_bank_account || account.is_archived) throw new Error('A valid bank account is required.');

  const entries = await list_finance_entries(db, { user_id, start_date, end_date });
  const by_date = new Map();
  for (const entry of entries) {
    if (entry.entry_kind === 'reconciliation') continue;
    const bank_line = (entry.lines || []).find((line) => line.account_id === account.id);
    if (!bank_line) continue;
    const current = by_date.get(entry.entry_date) || {
      date: entry.entry_date,
      debits_cents: 0,
      credits_cents: 0,
      currency: account.currency || 'USD',
    };
    if (bank_line.credit_cents > 0) current.debits_cents += bank_line.credit_cents;
    if (bank_line.debit_cents > 0) current.credits_cents += bank_line.debit_cents;
    by_date.set(entry.entry_date, current);
  }

  return new Map([...by_date.entries()].map(([date, summary]) => [
    date,
    finance_summary_from_cents(summary),
  ]));
}

function visible_bank_accounts(accounts = []) {
  return accounts.filter((account) => account.is_bank_account && !account.is_archived);
}

function account_delta_for_entry(entry = {}, account_id) {
  return (entry.lines || [])
    .filter((line) => line.account_id === account_id)
    .reduce((sum, line) => sum + normalize_int(line.debit_cents) - normalize_int(line.credit_cents), 0);
}

function source_kind_for_entry(entry = {}) {
  return entry.is_recurring || entry.is_virtual || entry.recurring_template_id ? 'recurring_occurrence' : 'journal_entry';
}

function display_status_for_entry(entry = {}, as_of_date) {
  if (source_kind_for_entry(entry) === 'recurring_occurrence') return 'scheduled';
  return compare_date_strings(entry.entry_date, as_of_date) <= 0 ? 'posted' : 'scheduled';
}

function summarize_finance_entry_for_day(entry = {}, account_map = new Map(), { as_of_date }) {
  const visible_lines = (entry.lines || []).filter((line) => account_map.has(line.account_id));
  if (!visible_lines.length) return null;

  const amount_cents = visible_lines.reduce((sum, line) => (
    sum + normalize_int(line.debit_cents) - normalize_int(line.credit_cents)
  ), 0);
  const movement_amount_cents = visible_lines.reduce((max, line) => (
    Math.max(max, normalize_int(line.debit_cents), normalize_int(line.credit_cents))
  ), 0);
  const display_amount_cents = entry.entry_kind === 'transfer' && amount_cents === 0
    ? movement_amount_cents
    : amount_cents;
  const first_account = account_map.get(visible_lines[0].account_id) || visible_lines[0].account || null;
  const source_kind = source_kind_for_entry(entry);
  const display_status = display_status_for_entry(entry, as_of_date);
  const is_actual = display_status === 'posted';

  return {
    id: entry.id,
    kind: display_status,
    source_kind,
    display_status,
    is_actual,
    is_projected: !is_actual,
    description: entry.description,
    account_id: visible_lines.length === 1 ? visible_lines[0].account_id : null,
    account_name: visible_lines.length === 1 ? first_account?.name || null : 'Multiple accounts',
    account_type: visible_lines.length === 1 ? first_account?.bank_account_type || 'checking' : 'multiple',
    amount_cents,
    amount: format_cents_usd(amount_cents),
    display_amount_cents,
    display_amount: format_cents_usd(display_amount_cents),
    transfer_amount_cents: entry.entry_kind === 'transfer' ? movement_amount_cents : null,
    date: entry.entry_date,
    entry_kind: entry.entry_kind || 'journal',
    recurring_entry_id: entry.recurring_template_id || null,
  };
}

function finance_date_relation(date, as_of_date) {
  if (date === as_of_date) return 'today';
  return compare_date_strings(date, as_of_date) < 0 ? 'past' : 'future';
}

export async function finance_day_detail(db, {
  user_id,
  date,
  as_of_date = null,
  app_timezone = 'America/Los_Angeles',
  now = new Date(),
  ensure_accounts = true,
} = {}) {
  require_date(date);
  const resolved_timezone = app_timezone || 'America/Los_Angeles';
  const resolved_as_of_date = as_of_date || to_local_date_string(now, resolved_timezone);
  require_date(resolved_as_of_date, 'as_of_date');
  if (ensure_accounts) await ensure_finance_system_accounts(db, user_id);

  const accounts = visible_bank_accounts(await read_finance_accounts(db, user_id, { include_archived: true }));
  const account_map = new Map(accounts.map((account) => [account.id, account]));
  const entries_through_day = accounts.length
    ? await read_finance_entries(db, { user_id, start_date: '0000-01-01', end_date: date })
    : [];
  const actual_end_date = compare_date_strings(date, resolved_as_of_date) <= 0 ? date : resolved_as_of_date;
  const actual_entries = accounts.length
    ? await read_journal_entries(db, { user_id, start_date: '0000-01-01', end_date: actual_end_date })
    : [];

  const balances_by_account = new Map(accounts.map((account) => [account.id, normalize_int(account.initial_balance_cents)]));
  const actual_balances_by_account = new Map(accounts.map((account) => [account.id, normalize_int(account.initial_balance_cents)]));
  const day_deltas_by_account = new Map(accounts.map((account) => [account.id, 0]));
  const day_entries = [];

  for (const entry of actual_entries) {
    for (const account of accounts) {
      const delta = account_delta_for_entry(entry, account.id);
      if (delta === 0) continue;
      actual_balances_by_account.set(account.id, (actual_balances_by_account.get(account.id) || 0) + delta);
    }
  }

  for (const entry of entries_through_day) {
    let has_visible_line = false;
    for (const account of accounts) {
      const delta = account_delta_for_entry(entry, account.id);
      if (delta === 0) continue;
      has_visible_line = true;
      balances_by_account.set(account.id, (balances_by_account.get(account.id) || 0) + delta);
      if (entry.entry_date === date) {
        day_deltas_by_account.set(account.id, (day_deltas_by_account.get(account.id) || 0) + delta);
      }
    }
    if (entry.entry_date === date && has_visible_line) {
      const summary = summarize_finance_entry_for_day(entry, account_map, { as_of_date: resolved_as_of_date });
      if (summary) day_entries.push(summary);
    }
  }

  const account_summaries = accounts.map((account) => {
    const projected_balance_cents = normalize_int(balances_by_account.get(account.id));
    const actual_balance_cents = normalize_int(actual_balances_by_account.get(account.id));
    const day_delta_cents = normalize_int(day_deltas_by_account.get(account.id));
    return {
      id: account.id,
      name: account.name,
      type: account.account_type,
      bank_account_type: account.bank_account_type || 'checking',
      currency: account.currency || 'USD',
      is_default: Number(account.is_default_bank_account || 0) === 1,
      is_system: Number(account.is_system || 0) === 1,
      projected_balance_cents,
      projected_balance: format_cents_usd(projected_balance_cents),
      actual_balance_cents,
      actual_balance: format_cents_usd(actual_balance_cents),
      day_delta_cents,
      day_delta: format_cents_usd(day_delta_cents),
    };
  });

  const projected_total_balance_cents = account_summaries.reduce((sum, account) => sum + account.projected_balance_cents, 0);
  const checking_projected_balance_cents = account_summaries
    .filter((account) => account.bank_account_type === 'checking')
    .reduce((sum, account) => sum + account.projected_balance_cents, 0);
  const savings_projected_balance_cents = account_summaries
    .filter((account) => account.bank_account_type === 'savings')
    .reduce((sum, account) => sum + account.projected_balance_cents, 0);
  const actual_total_balance_cents = account_summaries.reduce((sum, account) => sum + account.actual_balance_cents, 0);
  const day_delta_cents = account_summaries.reduce((sum, account) => sum + account.day_delta_cents, 0);
  const posted_day_delta_cents = day_entries
    .filter((entry) => entry.display_status === 'posted')
    .reduce((sum, entry) => sum + entry.amount_cents, 0);
  const scheduled_day_delta_cents = day_entries
    .filter((entry) => entry.display_status === 'scheduled')
    .reduce((sum, entry) => sum + entry.amount_cents, 0);
  const money_in_cents = day_entries.reduce((sum, entry) => sum + Math.max(0, entry.amount_cents), 0);
  const money_out_cents = day_entries.reduce((sum, entry) => sum + Math.max(0, -entry.amount_cents), 0);
  const currencies = new Set(account_summaries.map((account) => account.currency || 'USD'));
  const has_meaningful_balance = account_summaries.some((account) => (
    account.projected_balance_cents !== 0 || account.day_delta_cents !== 0 || normalize_int(account_map.get(account.id)?.initial_balance_cents) !== 0
  ));
  const has_accounts = account_summaries.some((account) => (
    !account.is_system || account.projected_balance_cents !== 0 || account.day_delta_cents !== 0
  ));

  return {
    date,
    as_of_date: resolved_as_of_date,
    currency: currencies.size === 1 ? [...currencies][0] : 'USD',
    date_relation: finance_date_relation(date, resolved_as_of_date),
    has_accounts,
    has_meaningful_balance,
    projected_total_balance_cents,
    projected_total_balance: format_cents_usd(projected_total_balance_cents),
    checking_projected_balance_cents,
    checking_projected_balance: format_cents_usd(checking_projected_balance_cents),
    savings_projected_balance_cents,
    savings_projected_balance: format_cents_usd(savings_projected_balance_cents),
    actual_total_balance_cents,
    actual_total_balance: format_cents_usd(actual_total_balance_cents),
    day_delta_cents,
    day_delta: format_cents_usd(day_delta_cents),
    posted_day_delta_cents,
    posted_day_delta: format_cents_usd(posted_day_delta_cents),
    scheduled_day_delta_cents,
    scheduled_day_delta: format_cents_usd(scheduled_day_delta_cents),
    money_in_cents,
    money_in: format_cents_usd(money_in_cents),
    money_out_cents,
    money_out: format_cents_usd(money_out_cents),
    debits_cents: money_out_cents,
    credits_cents: money_in_cents,
    debits_total: cents_to_decimal(money_out_cents),
    credits_total: cents_to_decimal(money_in_cents),
    debits_label: money_out_cents > 0 ? `-${format_cents_usd(money_out_cents)}` : null,
    credits_label: money_in_cents > 0 ? `+${format_cents_usd(money_in_cents)}` : null,
    accounts: has_accounts ? account_summaries : [],
    entries: day_entries.sort((left, right) => (
      String(left.kind).localeCompare(String(right.kind))
      || String(left.description).localeCompare(String(right.description))
      || String(left.id).localeCompare(String(right.id))
    )),
  };
}

export async function delete_journal_entry(db, user_id, entry_id) {
  const existing = await get_journal_entry(db, user_id, entry_id);
  if (!existing) throw new Error('Entry not found.');
  if (existing.recurring_template_id) throw new Error('Generated recurring entries cannot be deleted.');

  await set_entity_tags(db, user_id, FINANCE_ENTRY_TAG_ENTITY, entry_id, []);
  await db.prepare('DELETE FROM finance_journal_lines WHERE entry_id = ?1').bind(entry_id).run();
  await db.prepare('DELETE FROM finance_journal_entries WHERE user_id = ?1 AND id = ?2').bind(user_id, entry_id).run();
  await record_sync_change(db, {
    user_id,
    entity_type: 'finance_entry',
    entity_id: entry_id,
    operation: 'delete',
    record_json: null,
    scope_json: finance_sync_scope({ date: existing.entry_date }),
    source: 'api',
  });
  return existing;
}

function balance_row({ date, balance_cents, has_accounts, has_meaningful_balance }) {
  return {
    date,
    balance_cents,
    balance: format_cents_usd(balance_cents),
    projected_total_balance_cents: balance_cents,
    projected_total_balance: format_cents_usd(balance_cents),
    has_accounts,
    has_meaningful_balance,
  };
}

function balance_cents_for_type(accounts, balances_by_account, bank_account_type) {
  return accounts
    .filter((account) => (account.bank_account_type || 'checking') === bank_account_type)
    .reduce((sum, account) => sum + normalize_int(balances_by_account.get(account.id)), 0);
}

export async function finance_balance_series(db, { user_id, start_date, end_date, account_id = null }) {
  require_range(start_date, end_date);
  await ensure_finance_system_accounts(db, user_id);
  const all_accounts = await list_finance_accounts(db, user_id, { include_archived: true });
  const active_banks = visible_bank_accounts(all_accounts);
  const selected_accounts = account_id
    ? [await get_finance_account(db, user_id, account_id)].filter(Boolean)
    : active_banks;
  if (account_id && (!selected_accounts[0] || !selected_accounts[0].is_bank_account || selected_accounts[0].is_archived)) {
    throw new Error('A valid bank account is required.');
  }

  const account_ids = new Set(selected_accounts.map((account) => account.id));
  const balances_by_account = new Map(selected_accounts.map((account) => [account.id, normalize_int(account.initial_balance_cents)]));
  const deltas_by_date = new Map();
  const entries = selected_accounts.length
    ? await list_finance_entries(db, { user_id, start_date: '0000-01-01', end_date })
    : [];

  for (const entry of entries) {
    for (const account of selected_accounts) {
      const delta = account_delta_for_entry(entry, account.id);
      if (delta === 0) continue;
      if (compare_date_strings(entry.entry_date, start_date) < 0) {
        balances_by_account.set(account.id, (balances_by_account.get(account.id) || 0) + delta);
        continue;
      }
      if (!deltas_by_date.has(entry.entry_date)) deltas_by_date.set(entry.entry_date, new Map());
      const day = deltas_by_date.get(entry.entry_date);
      day.set(account.id, (day.get(account.id) || 0) + delta);
    }
  }

  const rows = [];
  for (let date = start_date; compare_date_strings(date, end_date) <= 0; date = add_days_to_date_string(date, 1)) {
    const day = deltas_by_date.get(date);
    if (day) {
      for (const [account_id_for_delta, delta] of day.entries()) {
        if (!account_ids.has(account_id_for_delta)) continue;
        balances_by_account.set(account_id_for_delta, (balances_by_account.get(account_id_for_delta) || 0) + delta);
      }
    }
    const total = selected_accounts.reduce((sum, account) => sum + normalize_int(balances_by_account.get(account.id)), 0);
    const checking_balance_cents = balance_cents_for_type(selected_accounts, balances_by_account, 'checking');
    const savings_balance_cents = balance_cents_for_type(selected_accounts, balances_by_account, 'savings');
    const has_meaningful_balance = selected_accounts.some((account) => (
      normalize_int(balances_by_account.get(account.id)) !== 0
      || normalize_int(account.initial_balance_cents) !== 0
    ));
    const has_accounts = selected_accounts.some((account) => (
      !account.is_system || normalize_int(balances_by_account.get(account.id)) !== 0 || normalize_int(account.initial_balance_cents) !== 0
    ));
    rows.push({
      ...balance_row({ date, balance_cents: total, has_accounts, has_meaningful_balance }),
      checking_balance_cents,
      checking_balance: format_cents_usd(checking_balance_cents),
      savings_balance_cents,
      savings_balance: format_cents_usd(savings_balance_cents),
    });
  }

  const account_summaries = selected_accounts.map((account) => {
    const projected_balance_cents = normalize_int(balances_by_account.get(account.id));
    return {
      id: account.id,
      name: account.name,
      type: account.account_type,
      bank_account_type: account.bank_account_type || 'checking',
      currency: account.currency || 'USD',
      is_default: Number(account.is_default_bank_account || 0) === 1,
      is_system: Number(account.is_system || 0) === 1,
      projected_balance_cents,
      projected_balance: format_cents_usd(projected_balance_cents),
    };
  });
  const has_meaningful_balance = rows.some((row) => row.has_meaningful_balance);
  const has_accounts = rows.some((row) => row.has_accounts);
  const scope = account_id ? 'account' : 'all_accounts';

  return {
    scope,
    account: account_id ? selected_accounts[0] || null : null,
    accounts: has_accounts || account_id ? account_summaries : [],
    label: account_id ? selected_accounts[0]?.name || 'Account' : 'All bank accounts',
    has_accounts,
    has_meaningful_balance,
    balances: rows,
  };
}

export async function projected_balances(db, { user_id, start_date, end_date, account_id = null }) {
  return finance_balance_series(db, { user_id, start_date, end_date, account_id });
}

export async function finance_overview(db, {
  user_id,
  today,
  days = 30,
  account_id = null,
} = {}) {
  require_date(today, 'today');
  const window_days = Math.max(2, Math.min(62, normalize_int(days) || 30));
  const { start_date, end_date } = normalize_finance_date_range({ today, days: window_days });
  const data = await projected_balances(db, {
    user_id,
    start_date,
    end_date,
    account_id,
  });
  const today_balance = data.balances[data.balances.length - 1] || null;
  return {
    today,
    start_date,
    end_date,
    days: window_days,
    scope: data.scope,
    account: data.account,
    accounts: data.accounts,
    label: data.label,
    has_accounts: data.has_accounts,
    has_meaningful_balance: data.has_meaningful_balance,
    today_balance,
    balances: data.balances,
  };
}
