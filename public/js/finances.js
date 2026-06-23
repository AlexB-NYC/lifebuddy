import { finance_api } from './api.js';
import { setup_modal } from './modal.js';

const FREQUENCY_LABELS = {
  daily: 'Daily',
  weekly: 'Weekly',
  biweekly: 'Biweekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

function pad2(value) {
  return String(value).padStart(2, '0');
}

function date_string(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function today_string() {
  return date_string(new Date());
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
  const amount = Number(cents || 0);
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}$${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`;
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
  return store.accounts.find((account) => account.is_default_bank_account && account.is_bank_account)
    || store.accounts.find((account) => account.is_bank_account);
}

function bank_accounts(store) {
  return store.accounts.filter((account) => account.is_bank_account && !account.is_archived);
}

function set_default_ranges(store) {
  const today = today_string();
  const [year, month] = today.split('-');
  store.start_date = `${year}-${month}-01`;
  store.end_date = add_days(today, 60);
}

export function create_finance_store() {
  const store = {
    accounts: [],
    entries: [],
    recurring: [],
    balances: [],
    is_loading: false,
    initialized: false,
    start_date: null,
    end_date: null,
  };
  set_default_ranges(store);
  return store;
}

export async function load_finance_data(store) {
  if (!store.start_date || !store.end_date) set_default_ranges(store);
  store.is_loading = true;
  set_status('Loading finances...');
  debug_finances('load_finance_data request', {
    range: { start_date: store.start_date, end_date: store.end_date },
  });
  const [accounts, entries, recurring, balances] = await Promise.all([
    finance_api.accounts.list(),
    finance_api.entries.list(store.start_date, store.end_date),
    finance_api.recurring.list(),
    finance_api.balances(store.start_date, store.end_date),
  ]);
  store.accounts = accounts || [];
  store.entries = entries || [];
  store.recurring = recurring || [];
  store.balances = balances?.balances || [];
  store.is_loading = false;
  store.initialized = true;
  debug_finances('load_finance_data response', {
    range: { start_date: store.start_date, end_date: store.end_date },
    account_count: store.accounts.length,
    entry_count: store.entries.length,
    recurring_count: store.recurring.length,
    balance_count: store.balances.length,
  });
  set_status('');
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
        <span>${escape_html(account.currency || 'USD')} initial ${format_cents(account.initial_balance_cents)}</span>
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
}

function render_default_balance(store) {
  const target = document.getElementById('finance-default-balance');
  if (!target) return;
  const bank = default_bank_account(store);
  const ending = store.balances[store.balances.length - 1];
  target.textContent = bank && ending ? `${bank.name}: ${ending.balance}` : '';
}

export function finance_amount_class(entry_kind) {
  return `finance-amount ${entry_kind === 'income' ? 'finance-amount--credit' : 'finance-amount--debit'}`;
}

function finance_entry_amount_class(entry = {}) {
  if (entry.entry_kind === 'reconciliation') {
    return `finance-amount ${Number(entry.amount_cents || 0) >= 0 ? 'finance-amount--credit' : 'finance-amount--debit'}`;
  }
  return finance_amount_class(entry.entry_kind);
}

function finance_entry_amount_label(entry = {}) {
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

function render_journal(store) {
  const list = document.getElementById('finance-journal-list');
  if (!list) return;
  if (!store.entries.length) {
    list.innerHTML = '<p class="finance-empty">No finance entries in this range.</p>';
    return;
  }
  list.innerHTML = '';
  store.entries.forEach((entry) => {
    const row = document.createElement('article');
    row.className = `finance-row finance-row--${entry.entry_kind || 'journal'} ${entry.is_recurring ? 'finance-row--recurring' : ''}`;
    row.innerHTML = `
      <div class="finance-row__main">
        <span class="finance-row__date">${escape_html(entry.entry_date)}</span>
        <strong>${escape_html(entry.description)}</strong>
        ${finance_tag_badges_html(entry.tags)}
        <span>${escape_html(entry.is_recurring ? 'Recurring' : entry.source || 'web')}</span>
      </div>
      <div class="finance-row__meta">
        <span class="${finance_entry_amount_class(entry)}">${escape_html(finance_entry_amount_label(entry))}</span>
        <span>${escape_html(entry.lines?.map((line) => line.account?.name || account_name(store, line.account_id)).join(' / ') || '')}</span>
        ${entry.is_virtual ? '' : `<button class="btn-subtle btn-danger" type="button" data-finance-delete-entry="${escape_html(entry.id)}">Delete</button>`}
      </div>
    `;
    list.appendChild(row);
  });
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
      <button class="btn-subtle btn-danger" type="button" data-finance-delete-recurring="${escape_html(template.id)}">Archive recurring</button>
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
    list.appendChild(item);
  });
}

export function render_finances(store) {
  const start = document.getElementById('finance-range-start');
  const end = document.getElementById('finance-range-end');
  if (start && !start.value) start.value = store.start_date;
  if (end && !end.value) end.value = store.end_date;

  render_account_list(store);
  render_account_selects(store);
  render_default_balance(store);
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
    if (is_loan) repeat_toggle.checked = false;
    repeat_toggle.disabled = is_loan;
  }
  if (repeat_control) repeat_control.hidden = is_loan;
  sync_repeat_fields();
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
    await refresh();
  });

  account_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_status('Saving account...');
    try {
      await finance_api.accounts.create({
        name: clean_form_value(account_form, 'name'),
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
    const default_id = event.target.closest('[data-finance-default-account]')?.dataset.financeDefaultAccount;
    const delete_account_id = event.target.closest('[data-finance-delete-account]')?.dataset.financeDeleteAccount;
    const delete_entry_id = event.target.closest('[data-finance-delete-entry]')?.dataset.financeDeleteEntry;
    const delete_recurring_id = event.target.closest('[data-finance-delete-recurring]')?.dataset.financeDeleteRecurring;
    if (!default_id && !delete_account_id && !delete_entry_id && !delete_recurring_id) return;
    try {
      if (default_id) await finance_api.accounts.update(default_id, { is_default_bank_account: true });
      if (delete_account_id) await finance_api.accounts.delete(delete_account_id);
      if (delete_entry_id) await finance_api.entries.delete(delete_entry_id);
      if (delete_recurring_id) await finance_api.recurring.delete(delete_recurring_id);
      await refresh();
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
