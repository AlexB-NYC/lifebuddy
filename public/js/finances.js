import { finance_api } from './api.js';
import { setup_modal } from './modal.js';
import { format_currency_cents, format_savings_balance_cents } from './finance_format.js';

const FREQUENCY_LABELS = {
  daily: 'Daily',
  weekly: 'Weekly',
  biweekly: 'Biweekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};
const FINANCE_ENTRY_SORT_KEY = 'lifebuddy.finance.entriesSort';
const FINANCE_ENTRY_SORT_DIRECTIONS = new Set(['desc', 'asc']);

function pad2(value) {
  return String(value).padStart(2, '0');
}

function date_string(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function today_string() {
  return date_string(new Date());
}

function is_finance_date(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function finance_debug_enabled() {
  try {
    if (new URLSearchParams(window.location.search).get('debug_finances') === '1') return true;
  } catch {
    // Ignore URL parsing errors.
  }
  try {
    return window.localStorage?.getItem('lifebuddy.debug.finances') === '1';
  } catch {
    return false;
  }
}

function debug_finances(message, facts = {}) {
  if (!finance_debug_enabled()) return;
  console.info('[lifebuddy:finances]', message, facts);
}

function add_days(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return date_string(new Date(year, month - 1, day + days));
}

export function normalize_finance_range({ start_date = null, end_date = null, today = today_string(), days = 30 } = {}) {
  const window_days = Math.max(2, Math.min(370, Number(days) || 30));
  let start = start_date || null;
  let end = end_date || null;
  if (start && !is_finance_date(start)) throw new Error('Start date must be valid.');
  if (end && !is_finance_date(end)) throw new Error('End date must be valid.');
  if (!start && !end) {
    end = today;
    start = add_days(end, -(window_days - 1));
  } else if (!start) {
    start = add_days(end, -(window_days - 1));
  } else if (!end) {
    end = start > today ? start : today;
  }
  if (start > end) throw new Error('Choose an end date on or after the start date.');
  return { start_date: start, end_date: end };
}

function last_day_of_month(year, month) {
  return new Date(year, month, 0).getDate();
}

export function normalize_monthly_days_input(value) {
  if (value === undefined || value === null || value === '') return null;
  let raw_days = value;
  if (typeof value === 'string') {
    try {
      raw_days = JSON.parse(value);
    } catch {
      raw_days = value.split(',');
    }
  }
  if (!Array.isArray(raw_days)) return null;
  const days = raw_days
    .map((day) => Number(day))
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= 31);
  const normalized = [...new Set(days)].sort((left, right) => left - right);
  return normalized.length ? normalized : null;
}

function add_months(date, months, anchor_day = null) {
  const [year, month, day] = date.split('-').map(Number);
  const total = (year * 12) + (month - 1) + months;
  const next_year = Math.floor(total / 12);
  const next_month = (total % 12) + 1;
  const target_day = Math.min(anchor_day || day, last_day_of_month(next_year, next_month));
  return `${next_year}-${pad2(next_month)}-${pad2(target_day)}`;
}

function add_years(date, years, anchor_month = null, anchor_day = null) {
  const [year, month, day] = date.split('-').map(Number);
  const next_year = year + years;
  const next_month = anchor_month || month;
  const target_day = Math.min(anchor_day || day, last_day_of_month(next_year, next_month));
  return `${next_year}-${pad2(next_month)}-${pad2(target_day)}`;
}

function add_months_to_month(date, months) {
  const [year, month] = date.split('-').map(Number);
  const total = (year * 12) + (month - 1) + months;
  return {
    year: Math.floor(total / 12),
    month: (total % 12) + 1,
  };
}

function monthly_dates_for_month(year, month, days) {
  const last_day = last_day_of_month(year, month);
  return [...new Set(days.map((day) => date_string(new Date(year, month - 1, Math.min(day, last_day)))))]
    .sort();
}

function next_occurrence(template, index) {
  const interval = Math.max(1, Number(template.interval || 1));
  const [, anchor_month, anchor_day] = String(template.start_date).split('-').map(Number);
  if (template.frequency === 'daily') return add_days(template.start_date, index * interval);
  if (template.frequency === 'weekly') return add_days(template.start_date, index * interval * 7);
  if (template.frequency === 'biweekly') return add_days(template.start_date, index * interval * 14);
  if (template.frequency === 'monthly') return add_months(template.start_date, index * interval, anchor_day);
  if (template.frequency === 'yearly') return add_years(template.start_date, index * interval, anchor_month, anchor_day);
  return null;
}

export function expand_template_for_ui(template, start_date, end_date, limit = 24) {
  const rows = [];
  if (!template.start_date || !template.frequency) return rows;
  const skips = new Set(template.skips || []);
  const monthly_days = template.frequency === 'monthly' ? normalize_monthly_days_input(template.monthly_days) : null;
  if (monthly_days?.length) {
    const interval = Math.max(1, Number(template.interval || 1));
    for (let index = 0; index < 2000 && rows.length < limit; index += 1) {
      const { year, month } = add_months_to_month(template.start_date, index * interval);
      const dates = monthly_dates_for_month(year, month, monthly_days);
      for (const occurrence_date of dates) {
        if (template.end_date && occurrence_date > template.end_date) return rows;
        if (occurrence_date > end_date) return rows;
        if (occurrence_date >= template.start_date && occurrence_date >= start_date) {
          rows.push({
            date: occurrence_date,
            skipped: skips.has(occurrence_date),
          });
          if (rows.length >= limit) return rows;
        }
      }
    }
    return rows;
  }
  for (let index = 0; index < 2000 && rows.length < limit; index += 1) {
    const occurrence_date = next_occurrence(template, index);
    if (!occurrence_date) break;
    if (template.end_date && occurrence_date > template.end_date) break;
    if (occurrence_date > end_date) break;
    if (occurrence_date >= start_date) {
      rows.push({
        date: occurrence_date,
        skipped: skips.has(occurrence_date),
      });
    }
  }
  return rows;
}

function clean_form_value(form, name) {
  return String(new FormData(form).get(name) || '').trim();
}

function set_status(message) {
  const status = document.getElementById('finance-status');
  if (status) status.textContent = message || '';
}

function set_entry_message(message) {
  const status = document.getElementById('finance-entry-form-message');
  if (status) status.textContent = message || '';
}

function account_name(store, account_id) {
  return store.accounts.find((account) => account.id === account_id)?.name || 'Account';
}

function format_cents(cents) {
  return format_currency_cents(cents);
}

function escape_html(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function default_bank_account(store) {
  return store.accounts.find((account) => account.is_default_bank_account && account.is_bank_account && (account.bank_account_type || 'checking') === 'checking')
    || store.accounts.find((account) => account.is_bank_account && (account.bank_account_type || 'checking') === 'checking')
    || store.accounts.find((account) => account.is_bank_account);
}

function bank_accounts(store) {
  return store.accounts.filter((account) => account.is_bank_account && !account.is_archived);
}

function savings_accounts(store) {
  return bank_accounts(store).filter((account) => account.bank_account_type === 'savings');
}

function first_bank_account_by_type(store, account_type) {
  const accounts = bank_accounts(store);
  return accounts.find((account) => account.is_default_bank_account && (account.bank_account_type || 'checking') === account_type)
    || accounts.find((account) => (account.bank_account_type || 'checking') === account_type)
    || null;
}

export function transfer_default_account_ids(accounts = []) {
  const store = { accounts };
  return {
    source_account_id: first_bank_account_by_type(store, 'checking')?.id || '',
    destination_account_id: first_bank_account_by_type(store, 'savings')?.id || '',
  };
}

export function build_transfer_description(source_account, destination_account) {
  const source = source_account?.name || '';
  const destination = destination_account?.name || '';
  if (!source || !destination) return '';
  return `${source} xfer to ${destination}`;
}

function account_for_select_value(store, select_id) {
  const value = document.getElementById(select_id)?.value || '';
  return bank_accounts(store).find((account) => account.id === value) || null;
}

function normalized_entry_sort_direction(value) {
  return FINANCE_ENTRY_SORT_DIRECTIONS.has(value) ? value : 'desc';
}

function read_entry_sort_direction() {
  try {
    return normalized_entry_sort_direction(window.localStorage?.getItem(FINANCE_ENTRY_SORT_KEY));
  } catch {
    return 'desc';
  }
}

function write_entry_sort_direction(value) {
  try {
    window.localStorage?.setItem(FINANCE_ENTRY_SORT_KEY, normalized_entry_sort_direction(value));
  } catch {
    // Ignore storage failures; the in-memory selection still applies.
  }
}

function entry_sort_key(entry = {}) {
  return String(entry.updated_at || entry.created_at || entry.id || '');
}

export function sort_finance_entries(entries = [], direction = 'desc') {
  const multiplier = normalized_entry_sort_direction(direction) === 'asc' ? 1 : -1;
  return [...entries].map((entry, index) => ({ entry, index })).sort((left, right) => {
    const left_date = String(left.entry.entry_date || '');
    const right_date = String(right.entry.entry_date || '');
    const date_order = left_date.localeCompare(right_date);
    if (date_order) return date_order * multiplier;
    const secondary_order = entry_sort_key(left.entry).localeCompare(entry_sort_key(right.entry));
    if (secondary_order) return secondary_order * multiplier;
    return left.index - right.index;
  }).map((row) => row.entry);
}

function set_default_ranges(store) {
  const range = normalize_finance_range();
  store.start_date = range.start_date;
  store.end_date = range.end_date;
}

function sync_range_inputs(store) {
  const start = document.getElementById('finance-range-start');
  const end = document.getElementById('finance-range-end');
  if (start) start.value = store.start_date || '';
  if (end) end.value = store.end_date || '';
}

function finance_error_message(error) {
  if (/end must be on or after start|start must be before|on or after/i.test(error?.message || '')) {
    return 'Choose an end date on or after the start date.';
  }
  return error?.message || 'Could not load finance details.';
}

export function create_finance_store() {
  const store = {
    accounts: [],
    entries: [],
    recurring: [],
    balances: [],
    overview: null,
    load_error: null,
    overview_error: null,
    is_loading: false,
    initialized: false,
    editing_entry_id: null,
    editing_recurring_id: null,
    entry_history: {},
    start_date: null,
    end_date: null,
    entry_sort_direction: read_entry_sort_direction(),
  };
  set_default_ranges(store);
  return store;
}

export async function load_finance_data(store) {
  const range = normalize_finance_range({
    start_date: store.start_date,
    end_date: store.end_date,
  });
  store.start_date = range.start_date;
  store.end_date = range.end_date;
  store.is_loading = true;
  store.load_error = null;
  store.overview_error = null;
  sync_range_inputs(store);
  set_status('Loading finances...');
  debug_finances('load_finance_data request', {
    range: { start_date: store.start_date, end_date: store.end_date },
  });
  const [accounts, entries, recurring, balances, overview] = await Promise.allSettled([
    finance_api.accounts.list(),
    finance_api.entries.list(store.start_date, store.end_date),
    finance_api.recurring.list(),
    finance_api.balances(store.start_date, store.end_date),
    finance_api.overview(30),
  ]);
  if (accounts.status === 'fulfilled') store.accounts = accounts.value || [];
  if (entries.status === 'fulfilled') store.entries = entries.value || [];
  if (recurring.status === 'fulfilled') store.recurring = recurring.value || [];
  if (balances.status === 'fulfilled') store.balances = balances.value?.balances || [];
  if (overview.status === 'fulfilled') store.overview = overview.value || null;
  else store.overview_error = finance_error_message(overview.reason);
  const failures = [accounts, entries, recurring, balances]
    .filter((result) => result.status === 'rejected')
    .map((result) => finance_error_message(result.reason));
  store.load_error = failures[0] || null;
  store.is_loading = false;
  store.initialized = true;
  debug_finances('load_finance_data response', {
    range: { start_date: store.start_date, end_date: store.end_date },
    account_count: store.accounts.length,
    entry_count: store.entries.length,
    recurring_count: store.recurring.length,
    balance_count: store.balances.length,
    overview_count: store.overview?.balances?.length || 0,
  });
  set_status(store.load_error || '');
}

function render_account_list(store) {
  const list = document.getElementById('finance-account-list');
  if (!list) return;
  const banks = bank_accounts(store);
  if (!banks.length) {
    list.innerHTML = '<p class="finance-empty">No bank accounts yet.</p>';
    return;
  }
  list.innerHTML = '';
  banks.forEach((account) => {
    const item = document.createElement('article');
    item.className = `finance-account ${account.is_default_bank_account ? 'finance-account--default' : ''}`;
    item.innerHTML = `
      <div>
        <strong>${escape_html(account.name)}</strong>
        <span>${escape_html(account.bank_account_type || 'checking')} · ${escape_html(account.currency || 'USD')} initial ${format_cents(account.initial_balance_cents)}</span>
      </div>
      <div class="finance-account__actions">
        ${account.is_default_bank_account ? '<span class="finance-pill">Default</span>' : `<button class="btn-subtle" type="button" data-finance-default-account="${escape_html(account.id)}">Set default</button>`}
        ${account.is_system ? '' : `<button class="btn-subtle btn-danger" type="button" data-finance-delete-account="${escape_html(account.id)}">Archive</button>`}
      </div>
    `;
    list.appendChild(item);
  });
}

function render_account_selects(store) {
  window.lifebuddyFinanceAccounts = store.accounts;
  const select = document.getElementById('finance-entry-bank');
  if (!select) return;
  const current = select.value;
  select.innerHTML = '';
  bank_accounts(store).forEach((account) => {
    const option = document.createElement('option');
    option.value = account.id;
    option.textContent = `${account.name}${account.is_default_bank_account ? ' (default)' : ''}`;
    select.appendChild(option);
  });
  const default_bank = default_bank_account(store);
  select.value = current || default_bank?.id || select.options[0]?.value || '';

  ['finance-transfer-source', 'finance-transfer-destination'].forEach((id) => {
    const transfer_select = document.getElementById(id);
    if (!transfer_select) return;
    const transfer_current = transfer_select.value;
    transfer_select.innerHTML = bank_accounts(store).map((account) => (
      `<option value="${escape_html(account.id)}">${escape_html(account.name)} (${escape_html(account.bank_account_type || 'checking')})</option>`
    )).join('');
    transfer_select.value = transfer_current || transfer_select.options[0]?.value || '';
  });
  apply_transfer_defaults(store);
}

function render_default_balance(store) {
  const target = document.getElementById('finance-default-balance');
  if (!target) return;
  const ending = store.balances[store.balances.length - 1];
  const label = store.overview?.label || 'All bank accounts';
  target.textContent = ending ? `${label}: ${ending.balance}` : '';
}

function chart_points_for_balances(balances = []) {
  const rows = balances.filter((row) => row?.date && Number.isFinite(Number(row.balance_cents)));
  if (!rows.length) return { points: '', min: 0, max: 0 };
  const values = rows.map((row) => Number(row.balance_cents));
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 100;
    max += 100;
  }
  const width = 320;
  const height = 104;
  const pad = 12;
  const span = max - min || 1;
  const last_index = Math.max(1, rows.length - 1);
  const points = rows.map((row, index) => {
    const x = pad + ((width - (pad * 2)) * index / last_index);
    const y = height - pad - ((height - (pad * 2)) * (Number(row.balance_cents) - min) / span);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return { points, min, max };
}

export function render_balance_chart_svg(balances = []) {
  const rows = balances.filter((row) => row?.date && Number.isFinite(Number(row.balance_cents)));
  if (!rows.length) return '<p class="finance-empty">No balance history yet.</p>';
  const { points, min, max } = chart_points_for_balances(rows);
  const savings_rows = rows.map((row) => ({ ...row, balance_cents: row.savings_balance_cents, balance: row.savings_balance })).filter((row) => Number.isFinite(Number(row.balance_cents)));
  const savings = chart_points_for_balances(savings_rows);
  const first = rows[0];
  const last = rows[rows.length - 1];
  const trend = Number(last.balance_cents) - Number(first.balance_cents);
  const trend_text = trend === 0 ? 'flat' : trend > 0 ? `up ${format_cents(trend)}` : `down ${format_cents(trend)}`;
  const savings_label = Number.isFinite(Number(last.savings_balance_cents)) ? ` Savings ending balance ${format_savings_balance_cents(last.savings_balance_cents)}.` : '';
  const label = `Projected balance from ${first.date} to ${last.date}, ${trend_text}. Ending balance ${last.balance}.${savings_label}`;
  return `
    <svg class="finance-balance-chart__svg" viewBox="0 0 320 128" role="img" aria-label="${escape_html(label)}" preserveAspectRatio="none">
      <line class="finance-balance-chart__grid" x1="12" y1="12" x2="12" y2="104"></line>
      <line class="finance-balance-chart__grid" x1="12" y1="104" x2="308" y2="104"></line>
      <polyline class="finance-balance-chart__line" points="${escape_html(points)}"></polyline>
      ${savings_rows.length ? `<polyline class="finance-balance-chart__line finance-balance-chart__line--savings" points="${escape_html(savings.points)}"></polyline>` : ''}
      <circle class="finance-balance-chart__point" cx="${escape_html(points.split(' ').at(-1)?.split(',')[0] || '308')}" cy="${escape_html(points.split(' ').at(-1)?.split(',')[1] || '104')}" r="3"></circle>
      <text class="finance-balance-chart__label" x="12" y="122">${escape_html(first.date)}</text>
      <text class="finance-balance-chart__label finance-balance-chart__label--end" x="308" y="122">${escape_html(last.date)}</text>
      <text class="finance-balance-chart__label" x="14" y="18">${escape_html(format_cents(max))}</text>
      <text class="finance-balance-chart__label" x="14" y="101">${escape_html(format_cents(min))}</text>
      <text class="finance-balance-chart__label" x="220" y="18">Checking</text>
      <text class="finance-balance-chart__label finance-balance-chart__label--savings" x="220" y="30">Savings</text>
    </svg>
  `;
}

export function finance_overview_subtitle(overview = {}) {
  if (!overview) return '';
  const label = overview.scope === 'account'
    ? overview.account?.name || overview.label || 'Account'
    : overview.label || 'All bank accounts';
  return overview.today ? `${label} · ${overview.today}` : label;
}

function render_finance_overview(store) {
  const balance = document.getElementById('finance-overview-balance');
  const date = document.getElementById('finance-overview-date');
  const chart = document.getElementById('finance-balance-chart');
  const message = document.getElementById('finance-overview-message');
  const overview = store.overview;
  if (!balance || !date || !chart || !message) return;
  if (store.is_loading && !overview) {
    balance.textContent = 'Loading...';
    date.textContent = '';
    chart.innerHTML = '<p class="finance-empty">Loading balance history...</p>';
    message.textContent = '';
    return;
  }
  if (store.overview_error && !overview) {
    balance.textContent = 'Unavailable';
    date.textContent = '';
    chart.innerHTML = '<p class="finance-empty">Could not load balance history.</p>';
    message.textContent = store.overview_error;
    return;
  }
  if (!overview?.today_balance) {
    balance.textContent = '$0.00';
    date.textContent = '';
    chart.innerHTML = '<p class="finance-empty">No finance accounts yet.</p>';
    message.textContent = store.overview_error || 'Add a bank account to start projecting balances.';
    return;
  }
  const today = overview.today_balance || {};
  const checking = format_currency_cents(today.checking_balance_cents ?? today.balance_cents ?? 0);
  const savings = format_savings_balance_cents(today.savings_balance_cents ?? 0);
  const total = today.balance || format_currency_cents(today.balance_cents ?? 0);
  balance.innerHTML = `
    <span class="finance-overview-balance__line"><span>Checking</span><strong>${escape_html(checking)}</strong></span>
    <span class="finance-overview-balance__line finance-overview-balance__line--savings"><span>Savings</span><strong>${escape_html(savings)}</strong></span>
    <span class="finance-overview-balance__line finance-overview-balance__line--total"><span>Total</span><strong>${escape_html(total)}</strong></span>
  `;
  date.textContent = finance_overview_subtitle(overview);
  chart.innerHTML = render_balance_chart_svg(overview.balances || []);
  message.textContent = overview.balances?.length ? '' : 'No balance history yet.';
}

export function finance_amount_class(entry_kind) {
  return `finance-amount ${entry_kind === 'income' ? 'finance-amount--credit' : 'finance-amount--debit'}`;
}

function finance_entry_amount_class(entry = {}) {
  if (entry.entry_kind === 'transfer') return 'finance-amount finance-amount--neutral';
  if (entry.entry_kind === 'reconciliation') {
    return `finance-amount ${Number(entry.amount_cents || 0) >= 0 ? 'finance-amount--credit' : 'finance-amount--debit'}`;
  }
  return finance_amount_class(entry.entry_kind);
}

function finance_entry_amount_label(entry = {}) {
  if (entry.entry_kind === 'transfer') return entry.amount || '';
  if (entry.entry_kind === 'savings_deposit') return `+${entry.amount || ''}`;
  if (entry.entry_kind === 'savings_withdrawal') return `-${entry.amount || ''}`;
  if (entry.entry_kind === 'reconciliation') return entry.amount || '';
  return `${entry.entry_kind === 'expense' ? '-' : '+'}${entry.amount || ''}`;
}

function finance_tag_badges_html(tags = []) {
  const items = (tags || []).filter((tag) => tag?.name);
  if (!items.length) return '';
  return `
    <span class="finance-tags" aria-label="Tags">
      ${items.map((tag) => `<span class="finance-tag">${escape_html(tag.name)}</span>`).join('')}
    </span>
  `;
}

function amount_input_value(entry = {}) {
  return (Math.abs(Number(entry.amount_cents || 0)) / 100).toFixed(2);
}

function bank_options_html(store, selected_id = '') {
  return bank_accounts(store).map((account) => `
    <option value="${escape_html(account.id)}" ${account.id === selected_id ? 'selected' : ''}>${escape_html(account.name)}</option>
  `).join('');
}

function entry_bank_account_id(entry = {}) {
  return (entry.lines || []).find((line) => line.account?.is_bank_account)?.account_id || '';
}

function entry_transfer_from_account_id(entry = {}) {
  return (entry.lines || []).find((line) => line.account?.is_bank_account && Number(line.credit_cents || 0) > 0)?.account_id || '';
}

function entry_transfer_to_account_id(entry = {}) {
  return (entry.lines || []).find((line) => line.account?.is_bank_account && Number(line.debit_cents || 0) > 0)?.account_id || '';
}

function finance_entry_key(entry = {}) {
  return entry.entry_key || entry.stable_key || (entry.is_virtual || entry.recurring_template_id ? `recurring:${entry.recurring_template_id}:${entry.occurrence_date || entry.entry_date}` : `journal:${entry.id}`);
}

function can_edit_entry(entry = {}) {
  return entry.entry_kind === 'expense' || entry.entry_kind === 'income' || entry.entry_kind === 'transfer';
}

function entry_kind_label(kind) {
  return {
    expense: 'Expense',
    income: 'Income',
    transfer: 'Transfer',
    savings_deposit: 'Savings deposit',
    savings_withdrawal: 'Savings withdrawal',
    reconciliation: 'Reconciliation',
    loan: 'Loan',
  }[kind] || kind || 'Journal';
}

function render_entry_history(entry, store) {
  const key = finance_entry_key(entry);
  const history = store.entry_history[key];
  if (!history) return '<details class="finance-edit-history"><summary>Edit history</summary><p class="finance-empty">Loading edit history...</p></details>';
  if (!history.length) return '<details class="finance-edit-history"><summary>Edit history</summary><p class="finance-empty">No edits yet.</p></details>';
  return `<details class="finance-edit-history"><summary>Edit history</summary>${history.map((edit) => {
    const fields = (edit.changed_fields || []).join(', ') || 'metadata';
    const note = edit.note ? `<p class="finance-card__meta">Note: ${escape_html(edit.note)}</p>` : '';
    return `<article class="finance-history-row"><strong>${escape_html(new Date(edit.edited_at).toLocaleString())}</strong><p class="finance-card__meta">Changed: ${escape_html(fields)}</p>${note}</article>`;
  }).join('')}</details>`;
}

function render_entry_edit_form(entry, store) {
  if (entry.entry_kind === 'transfer') {
    return `
      <form class="finance-edit-form" data-finance-entry-edit-form="${escape_html(finance_entry_key(entry))}" data-finance-entry-kind="transfer" novalidate>
        <div class="app-form__row">
          <label>Date <input name="entry_date" type="date" required value="${escape_html(entry.entry_date)}"></label>
          <label>Amount <input name="amount" inputmode="decimal" required value="${escape_html(amount_input_value(entry))}"></label>
        </div>
        <label>Description <input name="description" required maxlength="240" value="${escape_html(entry.description)}"></label>
        <div class="app-form__row">
          <label>From account
            <select name="from_account_id" required>${bank_options_html(store, entry_transfer_from_account_id(entry))}</select>
          </label>
          <label>To account
            <select name="to_account_id" required>${bank_options_html(store, entry_transfer_to_account_id(entry))}</select>
          </label>
        </div>
        <label>Edit note <textarea name="edit_note" rows="2" maxlength="500" placeholder="Optional note for this edit only"></textarea></label>
        <div class="modal-actions">
          <button class="btn-primary" type="submit">Save transfer</button>
          <button class="btn-subtle" type="button" data-finance-cancel-edit-entry>Cancel</button>
        </div>
      </form>
    `;
  }
  return `
    <form class="finance-edit-form" data-finance-entry-edit-form="${escape_html(finance_entry_key(entry))}" novalidate>
      <div class="app-form__row">
        <label>Date <input name="entry_date" type="date" required value="${escape_html(entry.entry_date)}"></label>
        <label>Type
          <select name="entry_kind">
            <option value="expense" ${entry.entry_kind === 'expense' ? 'selected' : ''}>Expense</option>
            <option value="income" ${entry.entry_kind === 'income' ? 'selected' : ''}>Income</option>
          </select>
        </label>
        <label>Amount <input name="amount" inputmode="decimal" required value="${escape_html(amount_input_value(entry))}"></label>
      </div>
      <div class="app-form__row">
        <label>Description <input name="description" required maxlength="240" value="${escape_html(entry.description)}"></label>
        <label>Account
          <select name="bank_account_id" required>${bank_options_html(store, entry_bank_account_id(entry))}</select>
        </label>
      </div>
      <label>Edit note <textarea name="edit_note" rows="2" maxlength="500" placeholder="Optional note for this edit only"></textarea></label>
      <div class="modal-actions">
        <button class="btn-primary" type="submit">Save entry</button>
        <button class="btn-subtle" type="button" data-finance-cancel-edit-entry>Cancel</button>
      </div>
    </form>
  `;
}

function render_journal(store) {
  const list = document.getElementById('finance-journal-list');
  if (!list) return;
  if (!store.entries.length) {
    list.innerHTML = '<p class="finance-empty">No finance entries in this range.</p>';
    return;
  }
  list.innerHTML = '';
  sort_finance_entries(store.entries, store.entry_sort_direction).forEach((entry) => {
    const row = document.createElement('article');
    row.className = `finance-row finance-row--${entry.entry_kind || 'journal'} ${entry.is_recurring ? 'finance-row--recurring' : ''}`;
    row.innerHTML = `
      <div class="finance-row__main">
        <span class="finance-row__date">${escape_html(entry.entry_date)}</span>
        <strong>${escape_html(entry.description)}</strong>
        ${finance_tag_badges_html(entry.tags)}
        <span>${escape_html(entry_kind_label(entry.entry_kind))}${entry.is_recurring ? ' · Recurring' : ` · ${escape_html(entry.source || 'web')}`}</span>
      </div>
      <div class="finance-row__meta">
        <span class="${finance_entry_amount_class(entry)}">${escape_html(finance_entry_amount_label(entry))}</span>
        <span>${escape_html(entry.lines?.map((line) => line.account?.name || account_name(store, line.account_id)).join(' / ') || '')}</span>
        ${can_edit_entry(entry) ? `<button class="btn-subtle" type="button" data-finance-edit-entry="${escape_html(finance_entry_key(entry))}">Edit</button>` : ''}
        ${entry.is_virtual ? '' : `<button class="btn-subtle btn-danger" type="button" data-finance-delete-entry="${escape_html(entry.id)}">Delete</button>`}
      </div>
    `;
    if (store.editing_entry_id === finance_entry_key(entry)) row.insertAdjacentHTML('beforeend', render_entry_edit_form(entry, store) + render_entry_history(entry, store));
    list.appendChild(row);
  });
}

function render_recurring_edit_form(template, store) {
  const monthly_days = normalize_monthly_days_input(template.monthly_days)?.join(', ') || '';
  return `
    <form class="finance-edit-form" data-finance-recurring-edit-form="${escape_html(template.id)}" novalidate>
      <p class="finance-card__meta">Edits apply to future projected occurrences. Existing skips stay attached to this template.</p>
      <div class="app-form__row">
        <label>Start <input name="start_date" type="date" required value="${escape_html(template.start_date)}"></label>
        <label>End <input name="end_date" type="date" value="${escape_html(template.end_date || '')}"></label>
        <label>Frequency
          <select name="frequency">
            ${Object.entries(FREQUENCY_LABELS).map(([value, label]) => `<option value="${escape_html(value)}" ${template.frequency === value ? 'selected' : ''}>${escape_html(label)}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="app-form__row">
        <label>Type
          <select name="entry_kind">
            <option value="expense" ${template.entry_kind === 'expense' ? 'selected' : ''}>Expense</option>
            <option value="income" ${template.entry_kind === 'income' ? 'selected' : ''}>Income</option>
          </select>
        </label>
        <label>Amount <input name="amount" inputmode="decimal" required value="${escape_html(amount_input_value(template))}"></label>
        <label>Account <select name="bank_account_id" required>${bank_options_html(store, template.bank_account_id)}</select></label>
      </div>
      <div class="app-form__row">
        <label>Description <input name="description" required maxlength="240" value="${escape_html(template.description)}"></label>
        <label>Interval <input name="interval" type="number" min="1" step="1" value="${escape_html(template.interval || 1)}"></label>
        <label>Monthly days <input name="monthly_days" placeholder="1, 15" value="${escape_html(monthly_days)}"></label>
      </div>
      <div class="modal-actions">
        <button class="btn-primary" type="submit">Save recurring</button>
        <button class="btn-subtle" type="button" data-finance-cancel-edit-recurring>Cancel</button>
      </div>
    </form>
  `;
}

function render_recurring(store) {
  const list = document.getElementById('finance-recurring-list');
  if (!list) return;
  if (!store.recurring.length) {
    list.innerHTML = '<p class="finance-empty">No recurring entries yet.</p>';
    return;
  }

  const window_end = [store.end_date, add_months(store.start_date, 12)].sort().at(-1);
  list.innerHTML = '';
  store.recurring.forEach((template) => {
    const occurrences = expand_template_for_ui(template, store.start_date, window_end);
    const item = document.createElement('details');
    item.className = 'finance-recurring-item';
    item.innerHTML = `
      <summary>
        <span><strong>${escape_html(template.description)}</strong> ${escape_html(template.amount || '')}${finance_tag_badges_html(template.tags)}</span>
        <span>${escape_html(FREQUENCY_LABELS[template.frequency] || template.frequency)}</span>
      </summary>
      <div class="finance-occurrences"></div>
      <div class="finance-recurring-actions">
        <button class="btn-subtle" type="button" data-finance-edit-recurring="${escape_html(template.id)}">Edit</button>
        <button class="btn-subtle btn-danger" type="button" data-finance-delete-recurring="${escape_html(template.id)}">Delete recurring</button>
      </div>
    `;
    const occurrence_box = item.querySelector('.finance-occurrences');
    if (!occurrences.length) {
      occurrence_box.innerHTML = '<p class="finance-empty">No scheduled occurrences in the visible window.</p>';
    } else {
      occurrences.forEach((occurrence) => {
        const label = document.createElement('label');
        label.className = 'finance-occurrence app-toggle';
        label.innerHTML = `
          <input type="checkbox" ${occurrence.skipped ? '' : 'checked'} data-finance-skip="${escape_html(template.id)}" data-occurrence-date="${escape_html(occurrence.date)}">
          <span>${escape_html(occurrence.date)}</span>
        `;
        occurrence_box.appendChild(label);
      });
    }
    if (store.editing_recurring_id === template.id) item.insertAdjacentHTML('beforeend', render_recurring_edit_form(template, store));
    list.appendChild(item);
  });
}

export function render_finances(store) {
  const start = document.getElementById('finance-range-start');
  const end = document.getElementById('finance-range-end');
  if ((!store.start_date || !store.end_date) && !store.load_error) set_default_ranges(store);
  if (start && !start.value) start.value = store.start_date || '';
  if (end && !end.value) end.value = store.end_date || '';
  const refresh = document.getElementById('finance-refresh');
  if (refresh) refresh.disabled = !!store.is_loading;
  const sort_select = document.getElementById('finance-entry-sort');
  if (sort_select) sort_select.value = normalized_entry_sort_direction(store.entry_sort_direction);

  render_account_list(store);
  render_account_selects(store);
  render_default_balance(store);
  render_finance_overview(store);
  render_journal(store);
  render_recurring(store);

  const entry_date = document.querySelector('#finance-entry-form [name="entry_date"]');
  const start_date = document.querySelector('#finance-entry-form [name="start_date"]');
  if (entry_date && !entry_date.value) entry_date.value = today_string();
  if (start_date && !start_date.value) start_date.value = entry_date?.value || today_string();
  sync_repeat_fields();
}

function selected_monthly_days(form = document.getElementById('finance-entry-form')) {
  return [...(form?.querySelectorAll('[data-finance-month-day][aria-pressed="true"]') || [])]
    .map((button) => Number(button.dataset.financeMonthDay))
    .filter(Boolean)
    .sort((left, right) => left - right);
}

function default_monthly_day(form) {
  const date = clean_form_value(form, 'start_date') || clean_form_value(form, 'entry_date') || today_string();
  const day = Number(date.split('-')[2]);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : Number(today_string().split('-')[2]);
}

function set_selected_monthly_days(form, days, { touched = false } = {}) {
  const selected = new Set(days.map(Number));
  form?.querySelectorAll('[data-finance-month-day]').forEach((button) => {
    const is_selected = selected.has(Number(button.dataset.financeMonthDay));
    button.classList.toggle('is-selected', is_selected);
    button.setAttribute('aria-pressed', is_selected ? 'true' : 'false');
  });
  if (form) form.dataset.monthlyDaysTouched = touched ? 'true' : 'false';
}

function update_monthly_days_summary(form = document.getElementById('finance-entry-form')) {
  const summary = document.getElementById('finance-monthly-days-summary');
  if (!summary) return;
  const days = selected_monthly_days(form);
  summary.textContent = days.length ? `Selected: ${days.join(', ')}` : 'Selected: none';
}

function render_monthly_day_picker() {
  const grid = document.getElementById('finance-monthly-days-grid');
  if (!grid || grid.childElementCount) return;
  for (let day = 1; day <= 31; day += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'finance-monthly-day';
    button.dataset.financeMonthDay = String(day);
    button.setAttribute('aria-label', `Toggle day ${day}`);
    button.setAttribute('aria-pressed', 'false');
    button.textContent = String(day);
    grid.appendChild(button);
  }
}

function sync_repeat_fields({ force_monthly_default = false } = {}) {
  const toggle = document.getElementById('finance-repeat-toggle');
  const fields = document.getElementById('finance-repeat-fields');
  const monthly = document.getElementById('finance-monthly-days');
  const form = document.getElementById('finance-entry-form');
  const frequency = form?.querySelector('[name="frequency"]')?.value;
  if (fields) fields.hidden = !toggle?.checked;
  const show_monthly = !!toggle?.checked && frequency === 'monthly';
  if (monthly) monthly.hidden = !show_monthly;
  if (show_monthly && form && (force_monthly_default || form.dataset.monthlyDaysTouched !== 'true' || !selected_monthly_days(form).length)) {
    set_selected_monthly_days(form, [default_monthly_day(form)], { touched: false });
  }
  update_monthly_days_summary(form);
}

function sync_finance_entry_kind_fields() {
  const form = document.getElementById('finance-entry-form');
  if (!form) return;
  const kind = form.querySelector('[name="entry_kind"]')?.value || 'expense';
  const is_loan = kind === 'loan';
  const is_transfer = kind === 'transfer';
  const is_savings_external = kind === 'savings_deposit' || kind === 'savings_withdrawal';
  const description_label = form.querySelector('[data-finance-description-field]');
  const description_input = form.querySelector('[name="description"]');
  const lender_input = form.querySelector('[name="lender"]');
  const due_date_input = form.querySelector('[name="due_date"]');
  const charge_input = form.querySelector('[name="charge"]');
  const repeat_toggle = document.getElementById('finance-repeat-toggle');
  const repeat_control = document.getElementById('finance-repeat-control');

  form.querySelectorAll('[data-finance-loan-field]').forEach((field) => {
    field.hidden = !is_loan;
    field.querySelectorAll('input, select, textarea').forEach((control) => {
      control.disabled = !is_loan;
    });
  });
  form.querySelectorAll('[data-finance-transfer-field]').forEach((field) => {
    field.hidden = !is_transfer;
    field.querySelectorAll('input, select, textarea').forEach((control) => {
      control.disabled = !is_transfer;
    });
  });
  if (description_label) description_label.hidden = is_loan;
  if (description_input) {
    description_input.disabled = is_loan;
    description_input.required = !is_loan;
  }
  if (lender_input) lender_input.disabled = !is_loan;
  if (due_date_input) {
    due_date_input.disabled = !is_loan;
    due_date_input.required = is_loan;
    if (is_loan && !due_date_input.value) due_date_input.value = form.querySelector('[name="entry_date"]')?.value || today_string();
  }
  if (charge_input) charge_input.disabled = !is_loan;
  if (repeat_toggle) {
    if (is_loan || is_transfer || is_savings_external) repeat_toggle.checked = false;
    repeat_toggle.disabled = is_loan || is_transfer || is_savings_external;
  }
  if (repeat_control) repeat_control.hidden = is_loan || is_transfer || is_savings_external;
  const bank_label = form.querySelector('[name="bank_account_id"]')?.closest('label');
  if (bank_label) {
    bank_label.hidden = is_transfer;
    form.querySelector('[name="bank_account_id"]').disabled = is_transfer;
    if (is_savings_external) {
      const savings = savings_accounts({ accounts: window.lifebuddyFinanceAccounts || [] });
      if (savings.length) form.querySelector('[name="bank_account_id"]').value = savings[0].id;
    }
  }
  if (is_transfer) {
    apply_transfer_defaults({ accounts: window.lifebuddyFinanceAccounts || [] });
    sync_transfer_description({ accounts: window.lifebuddyFinanceAccounts || [] });
  } else if (description_input && description_input.value && description_input.value === form.dataset.lastAutoTransferDescription) {
    description_input.value = '';
    form.dataset.lastAutoTransferDescription = '';
  }
  sync_repeat_fields();
}

function apply_transfer_defaults(store) {
  const form = document.getElementById('finance-entry-form');
  const source_select = document.getElementById('finance-transfer-source');
  const destination_select = document.getElementById('finance-transfer-destination');
  if (!form || !source_select || !destination_select) return;
  const defaults = transfer_default_account_ids(store.accounts || []);
  if (defaults.source_account_id && (!source_select.value || source_select.value === destination_select.value)) {
    source_select.value = defaults.source_account_id;
  }
  if (defaults.destination_account_id && (!destination_select.value || destination_select.value === source_select.value)) {
    destination_select.value = defaults.destination_account_id;
  }
}

function sync_transfer_description(store) {
  const form = document.getElementById('finance-entry-form');
  const description_input = form?.querySelector('[name="description"]');
  if (!form || !description_input) return;
  if (form.querySelector('[name="entry_kind"]')?.value !== 'transfer') return;
  const next_description = build_transfer_description(
    account_for_select_value(store, 'finance-transfer-source'),
    account_for_select_value(store, 'finance-transfer-destination'),
  );
  const previous_auto = form.dataset.lastAutoTransferDescription || '';
  if (next_description && (!description_input.value || description_input.value === previous_auto)) {
    description_input.value = next_description;
    form.dataset.lastAutoTransferDescription = next_description;
  }
}

function prepare_entry_form() {
  const form = document.getElementById('finance-entry-form');
  if (!form) return;
  const entry_date = form.querySelector('[name="entry_date"]');
  const start_date = form.querySelector('[name="start_date"]');
  if (entry_date && !entry_date.value) entry_date.value = today_string();
  if (start_date && !start_date.value) start_date.value = entry_date?.value || today_string();
  sync_finance_entry_kind_fields();
}

export function wire_finance_controls(store, refresh) {
  const account_form = document.getElementById('finance-account-form');
  const entry_form = document.getElementById('finance-entry-form');
  const entry_modal = document.getElementById('finance-entry-modal');
  const open_entry_modal_button = document.getElementById('open-finance-entry-modal');
  const close_entry_modal_button = document.getElementById('close-finance-entry-modal');
  const cancel_entry_modal_button = document.getElementById('cancel-finance-entry-modal');
  const refresh_button = document.getElementById('finance-refresh');
  const range_start = document.getElementById('finance-range-start');
  const range_end = document.getElementById('finance-range-end');
  const repeat_toggle = document.getElementById('finance-repeat-toggle');
  const frequency_select = entry_form?.querySelector('[name="frequency"]');
  const entry_kind_select = entry_form?.querySelector('[name="entry_kind"]');
  const entry_sort_select = document.getElementById('finance-entry-sort');
  const transfer_source_select = document.getElementById('finance-transfer-source');
  const transfer_destination_select = document.getElementById('finance-transfer-destination');
  const start_date_input = entry_form?.querySelector('[name="start_date"]');
  const entry_date_input = entry_form?.querySelector('[name="entry_date"]');
  const amount_input = entry_form?.querySelector('[name="amount"]');
  const finance_modal = setup_modal({
    modal: entry_modal,
    open_button: open_entry_modal_button,
    close_button: close_entry_modal_button,
    cancel_button: cancel_entry_modal_button,
    form: entry_form,
    focus_on_open: amount_input,
    return_focus_to: open_entry_modal_button,
    on_open: () => {
      set_entry_message('');
      prepare_entry_form();
    },
    on_close: () => set_entry_message(''),
  });

  render_monthly_day_picker();
  repeat_toggle?.addEventListener('change', sync_repeat_fields);
  entry_kind_select?.addEventListener('change', sync_finance_entry_kind_fields);
  [transfer_source_select, transfer_destination_select].forEach((select) => {
    select?.addEventListener('change', () => sync_transfer_description(store));
  });
  entry_sort_select?.addEventListener('change', () => {
    store.entry_sort_direction = normalized_entry_sort_direction(entry_sort_select.value);
    write_entry_sort_direction(store.entry_sort_direction);
    render_finances(store);
  });
  frequency_select?.addEventListener('change', () => sync_repeat_fields({ force_monthly_default: frequency_select.value === 'monthly' }));
  start_date_input?.addEventListener('change', () => {
    if (entry_form?.dataset.monthlyDaysTouched !== 'true') sync_repeat_fields({ force_monthly_default: true });
  });
  entry_date_input?.addEventListener('change', () => {
    const due_date_input = entry_form?.querySelector('[name="due_date"]');
    if (entry_kind_select?.value === 'loan' && due_date_input && !due_date_input.value) due_date_input.value = entry_date_input.value;
    if (entry_form?.dataset.monthlyDaysTouched !== 'true' && !start_date_input?.value) sync_repeat_fields({ force_monthly_default: true });
  });
  document.getElementById('finance-monthly-days-grid')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-finance-month-day]');
    if (!button || !entry_form) return;
    const next_selected = button.getAttribute('aria-pressed') !== 'true';
    button.classList.toggle('is-selected', next_selected);
    button.setAttribute('aria-pressed', next_selected ? 'true' : 'false');
    entry_form.dataset.monthlyDaysTouched = 'true';
    update_monthly_days_summary(entry_form);
  });
  sync_finance_entry_kind_fields();

  refresh_button?.addEventListener('click', async () => {
    store.start_date = range_start?.value || store.start_date;
    store.end_date = range_end?.value || store.end_date;
    store.load_error = null;
    store.overview_error = null;
    await refresh();
  });

  account_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_status('Saving account...');
    try {
      await finance_api.accounts.create({
        name: clean_form_value(account_form, 'name'),
        bank_account_type: clean_form_value(account_form, 'bank_account_type') || 'checking',
        initial_balance: clean_form_value(account_form, 'initial_balance') || '0',
        currency: clean_form_value(account_form, 'currency') || 'USD',
        is_default_bank_account: new FormData(account_form).get('is_default') === 'on',
      });
      account_form.reset();
      account_form.querySelector('[name="currency"]').value = 'USD';
      const account_details = account_form.closest('details');
      if (account_details) account_details.open = false;
      await refresh();
    } catch (error) {
      set_status(error.message);
    }
  });

  entry_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_entry_message('Saving finance entry...');
    const data = new FormData(entry_form);
    const common = {
      entry_kind: clean_form_value(entry_form, 'entry_kind'),
      amount: clean_form_value(entry_form, 'amount'),
      description: clean_form_value(entry_form, 'description'),
      bank_account_id: clean_form_value(entry_form, 'bank_account_id') || null,
      tags: clean_form_value(entry_form, 'tags'),
    };
    try {
      if (common.entry_kind === 'loan') {
        await finance_api.entries.create({
          entry_kind: 'loan',
          amount: common.amount,
          lender: clean_form_value(entry_form, 'lender') || null,
          description: clean_form_value(entry_form, 'lender') || 'Loan',
          entry_date: clean_form_value(entry_form, 'entry_date'),
          due_date: clean_form_value(entry_form, 'due_date'),
          charge: clean_form_value(entry_form, 'charge') || null,
          bank_account_id: common.bank_account_id,
          tags: common.tags,
        });
      } else if (common.entry_kind === 'transfer') {
        const source_account_id = clean_form_value(entry_form, 'source_account_id');
        const destination_account_id = clean_form_value(entry_form, 'destination_account_id');
        if (!source_account_id || !destination_account_id || source_account_id === destination_account_id) {
          throw new Error('Choose two different accounts for a transfer.');
        }
        await finance_api.entries.create({
          entry_kind: 'transfer',
          amount: common.amount,
          description: common.description || 'Transfer',
          entry_date: clean_form_value(entry_form, 'entry_date'),
          source_account_id,
          destination_account_id,
          tags: common.tags,
        });
      } else if (common.entry_kind === 'savings_deposit' || common.entry_kind === 'savings_withdrawal') {
        await finance_api.entries.create({
          ...common,
          entry_date: clean_form_value(entry_form, 'entry_date'),
          savings_account_id: common.bank_account_id,
        });
      } else if (data.get('repeat') === 'on') {
        const frequency = clean_form_value(entry_form, 'frequency');
        const monthly_days = frequency === 'monthly'
          ? selected_monthly_days(entry_form).length
            ? selected_monthly_days(entry_form)
            : [default_monthly_day(entry_form)]
          : null;
        await finance_api.recurring.create({
          ...common,
          start_date: clean_form_value(entry_form, 'start_date') || clean_form_value(entry_form, 'entry_date'),
          end_date: clean_form_value(entry_form, 'end_date') || null,
          frequency,
          ...(monthly_days ? { monthly_days } : {}),
        });
      } else {
        await finance_api.entries.create({
          ...common,
          entry_date: clean_form_value(entry_form, 'entry_date'),
        });
      }
      entry_form.reset();
      entry_form.dataset.monthlyDaysTouched = 'false';
      sync_finance_entry_kind_fields();
      finance_modal?.close();
      await refresh();
      set_status('Finance entry saved.');
    } catch (error) {
      set_entry_message(error.message);
    }
  });

  document.addEventListener('click', async (event) => {
    const edit_entry_id = event.target.closest('[data-finance-edit-entry]')?.dataset.financeEditEntry;
    const cancel_edit_entry = event.target.closest('[data-finance-cancel-edit-entry]');
    const edit_recurring_id = event.target.closest('[data-finance-edit-recurring]')?.dataset.financeEditRecurring;
    const cancel_edit_recurring = event.target.closest('[data-finance-cancel-edit-recurring]');
    const default_id = event.target.closest('[data-finance-default-account]')?.dataset.financeDefaultAccount;
    const delete_account_id = event.target.closest('[data-finance-delete-account]')?.dataset.financeDeleteAccount;
    const delete_entry_id = event.target.closest('[data-finance-delete-entry]')?.dataset.financeDeleteEntry;
    const delete_recurring_id = event.target.closest('[data-finance-delete-recurring]')?.dataset.financeDeleteRecurring;
    if (edit_entry_id) {
      store.editing_entry_id = edit_entry_id;
      store.editing_recurring_id = null;
      render_finances(store);
      try {
        store.entry_history[edit_entry_id] = await finance_api.entries.history(edit_entry_id);
        render_finances(store);
      } catch (error) {
        store.entry_history[edit_entry_id] = [];
        set_status(error.message);
        render_finances(store);
      }
      return;
    }
    if (cancel_edit_entry) {
      store.editing_entry_id = null;
      render_finances(store);
      return;
    }
    if (edit_recurring_id) {
      store.editing_recurring_id = edit_recurring_id;
      store.editing_entry_id = null;
      render_finances(store);
      return;
    }
    if (cancel_edit_recurring) {
      store.editing_recurring_id = null;
      render_finances(store);
      return;
    }
    if (!default_id && !delete_account_id && !delete_entry_id && !delete_recurring_id) return;
    try {
      if (default_id) await finance_api.accounts.update(default_id, { is_default_bank_account: true });
      if (delete_account_id) {
        if (!window.confirm('Archive this bank account? Existing journal history will remain.')) return;
        await finance_api.accounts.delete(delete_account_id);
      }
      if (delete_entry_id) {
        if (!window.confirm('Delete this finance entry? This will remove its journal lines.')) return;
        await finance_api.entries.delete(delete_entry_id);
      }
      if (delete_recurring_id) {
        if (!window.confirm('Delete this recurring setup? This removes the template and future projected occurrences. It does not change an end date or delete posted one-off history.')) return;
        await finance_api.recurring.delete(delete_recurring_id);
        if (store.editing_recurring_id === delete_recurring_id) store.editing_recurring_id = null;
      }
      await refresh();
    } catch (error) {
      set_status(error.message);
    }
  });

  document.addEventListener('submit', async (event) => {
    const entry_edit_form = event.target.closest('[data-finance-entry-edit-form]');
    const recurring_edit_form = event.target.closest('[data-finance-recurring-edit-form]');
    if (!entry_edit_form && !recurring_edit_form) return;
    event.preventDefault();
    try {
      if (entry_edit_form) {
        const id = entry_edit_form.dataset.financeEntryEditForm;
        set_status('Saving entry...');
        const payload = entry_edit_form.dataset.financeEntryKind === 'transfer'
          ? {
            entry_date: clean_form_value(entry_edit_form, 'entry_date'),
            amount: clean_form_value(entry_edit_form, 'amount'),
            description: clean_form_value(entry_edit_form, 'description'),
            from_account_id: clean_form_value(entry_edit_form, 'from_account_id') || null,
            to_account_id: clean_form_value(entry_edit_form, 'to_account_id') || null,
            edit_note: clean_form_value(entry_edit_form, 'edit_note') || null,
          }
          : {
          entry_date: clean_form_value(entry_edit_form, 'entry_date'),
          entry_kind: clean_form_value(entry_edit_form, 'entry_kind'),
          amount: clean_form_value(entry_edit_form, 'amount'),
          description: clean_form_value(entry_edit_form, 'description'),
          bank_account_id: clean_form_value(entry_edit_form, 'bank_account_id') || null,
          edit_note: clean_form_value(entry_edit_form, 'edit_note') || null,
        };
        await finance_api.entries.update(id, payload);
        store.editing_entry_id = null;
      }
      if (recurring_edit_form) {
        const id = recurring_edit_form.dataset.financeRecurringEditForm;
        const frequency = clean_form_value(recurring_edit_form, 'frequency');
        set_status('Saving recurring template...');
        await finance_api.recurring.update(id, {
          start_date: clean_form_value(recurring_edit_form, 'start_date'),
          end_date: clean_form_value(recurring_edit_form, 'end_date') || null,
          frequency,
          interval: clean_form_value(recurring_edit_form, 'interval') || 1,
          entry_kind: clean_form_value(recurring_edit_form, 'entry_kind'),
          amount: clean_form_value(recurring_edit_form, 'amount'),
          description: clean_form_value(recurring_edit_form, 'description'),
          bank_account_id: clean_form_value(recurring_edit_form, 'bank_account_id') || null,
          monthly_days: frequency === 'monthly' ? clean_form_value(recurring_edit_form, 'monthly_days') : null,
        });
        store.editing_recurring_id = null;
      }
      await refresh();
      set_status('Finance changes saved.');
    } catch (error) {
      set_status(error.message);
    }
  });

  document.addEventListener('change', async (event) => {
    const checkbox = event.target.closest('[data-finance-skip]');
    if (!checkbox) return;
    try {
      await finance_api.recurring.set_skip(
        checkbox.dataset.financeSkip,
        checkbox.dataset.occurrenceDate,
        !checkbox.checked,
      );
      await refresh();
    } catch (error) {
      set_status(error.message);
    }
  });
}
