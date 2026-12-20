import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

function css_block(css, selector) {
  const escaped_selector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped_selector}\\s*\\{([^}]*)\\}`))?.[1] || '';
}

test('hidden UI elements cannot be overridden by component display rules', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');

  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(css, /\.finance-panel\s*\{\s*display:\s*grid;/);
});

test('calendar Journal snippets do not use a visible prefix badge', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');

  assert.doesNotMatch(css, /calendar-line--journal::before/);
  assert.doesNotMatch(css, /calendar-detail-list__item--journal::before/);
  assert.doesNotMatch(css, /content:\s*["']Journal["']/i);
});

test('day-detail work shifts expose a compact edit affordance', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const edit_block = css_block(css, '.calendar-detail-item-edit');

  assert.match(edit_block, /color:\s*var\(--color-accent\)/);
  assert.match(edit_block, /text-decoration:\s*underline/);
  assert.match(edit_block, /cursor:\s*pointer/);
});

test('calendar schedules contribute their full height to the row', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const timeline = css_block(css, '.calendar-day__timeline');

  assert.match(timeline, /display:\s*grid/);
  assert.doesNotMatch(timeline, /\bheight:|overflow:\s*hidden/);
  assert.doesNotMatch(css_block(css, '.calendar-line--timeline'), /position:\s*absolute/);
  assert.match(css_block(css, '.calendar-line'), /overflow-wrap:\s*anywhere/);
});

test('calendar work labels use at most two lines aligned with the shift times', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const label = css_block(css, '.calendar-line--work .calendar-line__label');
  const times = css_block(css, '.calendar-line--work .calendar-line__times');

  assert.match(label, /-webkit-line-clamp:\s*2\b/);
  assert.match(label, /overflow:\s*hidden/);
  assert.match(label, /align-self:\s*start/);
  assert.match(times, /align-self:\s*start/);
  assert.match(times, /line-height:\s*inherit/);
  assert.match(times, /gap:\s*0\b/);
});

test('desktop calendar width and balance label stay readable', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const balance_block = css_block(css, '.day-card-finance-balance');

  assert.match(css, /@media\s*\(min-width:\s*780px\)[\s\S]*body\.is-calendar-view \.main\s*\{[^}]*width:\s*100%;[^}]*max-width:\s*none;/);
  assert.match(balance_block, /min-width:\s*11ch/);
  assert.match(balance_block, /white-space:\s*nowrap/);
  assert.match(balance_block, /font-variant-numeric:\s*tabular-nums/);
  assert.doesNotMatch(balance_block, /text-overflow:\s*ellipsis/);
});

test('finance amount colors use semantic debit and credit classes', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const amount_block = css_block(css, '.finance-amount');

  assert.doesNotMatch(amount_block, /color:/);
  assert.match(css_block(css, '.finance-amount--debit'), /color:\s*var\(--color-accent-2\)\s*!important/);
  assert.match(css_block(css, '.finance-amount--credit'), /color:\s*#86efac\s*!important/);
});

test('calendar daily finance badges use high-contrast debit and credit treatments', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const finance_block = css_block(css, '.calendar-day__finance-amount');

  assert.match(finance_block, /background:\s*rgba\(3,\s*8,\s*18,\s*\.76\)/);
  assert.match(finance_block, /font-variant-numeric:\s*tabular-nums/);
  assert.match(finance_block, /white-space:\s*nowrap/);
  assert.match(css_block(css, '.calendar-day__finance--debits'), /color:\s*#fca5a5/);
  assert.match(css_block(css, '.calendar-day__finance--credits'), /color:\s*#86efac/);
});

test('calendar card color styling uses border-only separation and non-bold shift times', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const grid_block = css_block(css, '.calendar-grid');
  const day_block = css_block(css, '.calendar-day');
  const today_block = css_block(css, '.calendar-day--today');
  const work_block = css_block(css, '.calendar-day--has-work');
  const today_work_block = css_block(css, '.calendar-day--today.calendar-day--has-work');
  const past_block = css_block(css, '.calendar-day--past::after');
  const time_block = css_block(css, '.calendar-line__times');

  assert.match(grid_block, /gap:\s*\.[0-9]+rem/);
  assert.match(day_block, /border:\s*2px solid var\(--calendar-day-border/);
  assert.match(day_block, /background-clip:\s*padding-box/);
  assert.doesNotMatch(day_block, /box-shadow/);
  assert.doesNotMatch(today_block, /box-shadow/);
  assert.doesNotMatch(work_block, /box-shadow/);
  assert.doesNotMatch(today_work_block, /box-shadow/);
  assert.match(today_block, /outline:\s*2px solid var\(--color-accent\)/);
  assert.match(past_block, /pointer-events:\s*none/);
  assert.match(past_block, /background:\s*rgba\(3,\s*8,\s*18,\s*\.44\)/);
  assert.match(time_block, /font-weight:\s*400/);
  assert.doesNotMatch(time_block, /font-weight:\s*800/);
});
