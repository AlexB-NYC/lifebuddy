import assert from 'node:assert/strict';
import test from 'node:test';
import { format_currency_cents, format_savings_balance_cents } from '../public/js/finance_format.js';

test('savings balance formatting rounds to whole dollars without cents', () => {
  assert.equal(format_savings_balance_cents(150000), '$1,500');
  assert.equal(format_savings_balance_cents(150049), '$1,500');
  assert.equal(format_savings_balance_cents(150050), '$1,501');
  assert.equal(format_savings_balance_cents(-24250), '-$243');
});

test('checking currency formatting keeps cents', () => {
  assert.equal(format_currency_cents(359518), '$3,595.18');
  assert.equal(format_currency_cents(-24250), '-$242.50');
});
