import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  expand_template_for_ui,
  build_transfer_description,
  finance_amount_class,
  finance_overview_subtitle,
  normalize_finance_range,
  normalize_monthly_days_input,
  render_balance_chart_svg,
  sort_finance_entries,
  transfer_default_account_ids,
} from '../public/js/finances.js';

test('finance amount class maps expenses to debit and income to credit styling', () => {
  assert.equal(finance_amount_class('expense'), 'finance-amount finance-amount--debit');
  assert.equal(finance_amount_class('income'), 'finance-amount finance-amount--credit');
  assert.equal(finance_amount_class('journal'), 'finance-amount finance-amount--debit');
});

test('finance markup uses add entry modal and orders journal, recurring, then accounts', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const open_button_index = html.indexOf('id="open-finance-entry-modal"');
  const overview_index = html.indexOf('id="finance-overview-title"');
  const journal_index = html.indexOf('id="finance-journal-title"');
  const recurring_index = html.indexOf('id="finance-recurring-title"');
  const accounts_index = html.indexOf('id="finance-accounts-title"');
  const modal_index = html.indexOf('id="finance-entry-modal"');
  const form_index = html.indexOf('id="finance-entry-form"');

  assert.ok(open_button_index > -1);
  assert.ok(overview_index > open_button_index);
  assert.ok(journal_index > overview_index);
  assert.ok(recurring_index > journal_index);
  assert.ok(accounts_index > recurring_index);
  assert.ok(modal_index > accounts_index);
  assert.ok(form_index > modal_index);
  assert.match(html, /<div class="modal-backdrop" id="finance-entry-modal" hidden>/);
  assert.match(html, /id="cancel-finance-entry-modal"/);
  assert.match(html, /id="finance-monthly-days" hidden/);
  assert.match(html, /id="finance-monthly-days-grid"/);
  assert.match(html, /id="finance-entry-sort"/);
  assert.match(html, />Newest first<\/option>/);
  assert.match(html, />Oldest first<\/option>/);
  assert.match(html, /<label>Tags <input name="tags"/);
  assert.match(html, /<details class="finance-add-account" id="finance-add-account-details">\s*<summary>Add bank account<\/summary>/);
  assert.doesNotMatch(html, /<details class="finance-add-account"[^>]*open/);
});

test('finance transfer description uses visible account names', () => {
  assert.equal(
    build_transfer_description({ name: 'Chase Checking' }, { name: 'Ally Savings' }),
    'Chase Checking xfer to Ally Savings',
  );
  assert.equal(build_transfer_description({ name: 'Checking' }, null), '');
});

test('finance transfer defaults choose default checking source and first savings destination', () => {
  assert.deepEqual(transfer_default_account_ids([
    { id: 'checking-first', name: 'Backup Checking', is_bank_account: true, bank_account_type: 'checking' },
    { id: 'checking-default', name: 'Main Checking', is_bank_account: true, bank_account_type: 'checking', is_default_bank_account: true },
    { id: 'savings-first', name: 'Savings', is_bank_account: true, bank_account_type: 'savings' },
    { id: 'savings-second', name: 'Vacation', is_bank_account: true, bank_account_type: 'savings' },
  ]), {
    source_account_id: 'checking-default',
    destination_account_id: 'savings-first',
  });
});

test('finance transfer defaults do not select the same account when checking and savings exist', () => {
  const defaults = transfer_default_account_ids([
    { id: 'checking', name: 'Checking', is_bank_account: true, bank_account_type: 'checking' },
    { id: 'savings', name: 'Savings', is_bank_account: true, bank_account_type: 'savings' },
  ]);
  assert.notEqual(defaults.source_account_id, defaults.destination_account_id);
  assert.deepEqual(defaults, {
    source_account_id: 'checking',
    destination_account_id: 'savings',
  });
});

test('finance entries sort newest first by default with deterministic same-date ordering', () => {
  const entries = [
    { id: 'a', entry_date: '2026-06-24', created_at: '2026-06-24T10:00:00Z' },
    { id: 'b', entry_date: '2026-06-26', created_at: '2026-06-26T10:00:00Z' },
    { id: 'c', entry_date: '2026-06-24', created_at: '2026-06-24T12:00:00Z' },
  ];
  assert.deepEqual(sort_finance_entries(entries).map((entry) => entry.id), ['b', 'c', 'a']);
});

test('finance entries can sort oldest first with deterministic same-date ordering', () => {
  const entries = [
    { id: 'newer-same-day', entry_date: '2026-06-24', created_at: '2026-06-24T12:00:00Z' },
    { id: 'oldest', entry_date: '2026-06-23', created_at: '2026-06-23T10:00:00Z' },
    { id: 'older-same-day', entry_date: '2026-06-24', created_at: '2026-06-24T10:00:00Z' },
  ];
  assert.deepEqual(sort_finance_entries(entries, 'asc').map((entry) => entry.id), ['oldest', 'older-same-day', 'newer-same-day']);
});

test('finance balance chart renderer produces accessible SVG for balance history', () => {
  const svg = render_balance_chart_svg([
    { date: '2026-06-23', balance_cents: 10000, balance: '$100.00', savings_balance_cents: 150000 },
    { date: '2026-06-24', balance_cents: 9500, balance: '$95.00', savings_balance_cents: 150050 },
  ]);
  assert.match(svg, /<svg class="finance-balance-chart__svg"/);
  assert.match(svg, /aria-label="Projected balance from 2026-06-23 to 2026-06-24/);
  assert.match(svg, /<polyline class="finance-balance-chart__line"/);
  assert.match(svg, /finance-balance-chart__line--savings/);
  assert.match(svg, /Savings ending balance \$1,501/);
});

test('finance overview subtitle supports all-account and account scopes', () => {
  assert.equal(finance_overview_subtitle({
    scope: 'all_accounts',
    label: 'All bank accounts',
    today: '2026-06-24',
  }), 'All bank accounts · 2026-06-24');
  assert.equal(finance_overview_subtitle({
    scope: 'account',
    account: { name: 'Checking' },
    today: '2026-06-24',
  }), 'Checking · 2026-06-24');
});

test('finance range helper defaults and validates first-load dates', () => {
  assert.deepEqual(normalize_finance_range({ today: '2026-06-24' }), {
    start_date: '2026-05-26',
    end_date: '2026-06-24',
  });
  assert.deepEqual(normalize_finance_range({ end_date: '2026-06-24', today: '2026-06-24' }), {
    start_date: '2026-05-26',
    end_date: '2026-06-24',
  });
  assert.deepEqual(normalize_finance_range({ start_date: '2026-06-30', today: '2026-06-24' }), {
    start_date: '2026-06-30',
    end_date: '2026-06-30',
  });
  assert.throws(
    () => normalize_finance_range({ start_date: '2026-06-24', end_date: '2026-06-01', today: '2026-06-24' }),
    /end date on or after the start date/,
  );
});

test('finance monthly day UI helpers normalize and expand selected days', () => {
  assert.deepEqual(normalize_monthly_days_input([15, '1', 15]), [1, 15]);
  assert.deepEqual(normalize_monthly_days_input('[31,30]'), [30, 31]);
  assert.equal(normalize_monthly_days_input(''), null);

  const occurrences = expand_template_for_ui({
    id: 'twice-monthly',
    start_date: '2026-06-10',
    frequency: 'monthly',
    interval: 1,
    monthly_days: [1, 15],
    skips: ['2026-07-15'],
  }, '2026-06-01', '2026-08-01');
  assert.deepEqual(occurrences.map((row) => [row.date, row.skipped]), [
    ['2026-06-15', false],
    ['2026-07-01', false],
    ['2026-07-15', true],
    ['2026-08-01', false],
  ]);
});
