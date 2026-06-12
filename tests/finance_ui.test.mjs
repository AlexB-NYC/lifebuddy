import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { finance_amount_class } from '../public/js/finances.js';

test('finance amount class maps expenses to debit and income to credit styling', () => {
  assert.equal(finance_amount_class('expense'), 'finance-amount finance-amount--debit');
  assert.equal(finance_amount_class('income'), 'finance-amount finance-amount--credit');
  assert.equal(finance_amount_class('journal'), 'finance-amount finance-amount--debit');
});

test('finance markup orders entry, journal, recurring, then account management', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const entry_index = html.indexOf('id="finance-entry-title"');
  const journal_index = html.indexOf('id="finance-journal-title"');
  const recurring_index = html.indexOf('id="finance-recurring-title"');
  const accounts_index = html.indexOf('id="finance-accounts-title"');

  assert.ok(entry_index > -1);
  assert.ok(journal_index > entry_index);
  assert.ok(recurring_index > journal_index);
  assert.ok(accounts_index > recurring_index);
  assert.match(html, /<details class="finance-add-account" id="finance-add-account-details">\s*<summary>Add bank account<\/summary>/);
  assert.doesNotMatch(html, /<details class="finance-add-account"[^>]*open/);
});
