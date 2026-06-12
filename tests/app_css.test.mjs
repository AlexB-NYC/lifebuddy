import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('hidden UI elements cannot be overridden by component display rules', async () => {
  const css = await readFile(new URL('../public/css/app.css', import.meta.url), 'utf8');

  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(css, /\.finance-panel\s*\{\s*display:\s*grid;/);
});
