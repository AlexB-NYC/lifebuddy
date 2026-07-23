import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const project_file = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('desktop sidebar is an off-canvas overlay with an edge trigger', async () => {
  const [html, css] = await Promise.all([
    project_file('public/index.html'),
    project_file('public/css/app.css'),
  ]);

  assert.match(html, /class="desktop-nav-edge"[^>]*aria-hidden="true"/);
  assert.match(css, /@media\s*\(min-width:\s*780px\)[\s\S]*\.layout\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(css, /\.desktop-nav-edge\s*\{[\s\S]*width:\s*10px;/);
  assert.match(css, /@media\s*\(min-width:\s*780px\)[\s\S]*\.sidebar\s*\{[\s\S]*width:\s*250px;[\s\S]*pointer-events:\s*none;[\s\S]*transform:\s*translateX/);
  assert.match(css, /body\.is-desktop-nav-open \.sidebar\s*\{[\s\S]*pointer-events:\s*auto;[\s\S]*transform:\s*translateX\(0\);/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.sidebar\s*\{[^}]*transition-duration:\s*1ms,\s*0s;/);
});

test('desktop sidebar controller handles pointer, focus, inert state, and Escape', async () => {
  const javascript = await project_file('public/js/app.js');

  assert.match(javascript, /edge\?\.addEventListener\('pointerenter'/);
  assert.match(javascript, /sidebar\?\.addEventListener\('pointerleave', schedule_desktop_nav_close\)/);
  assert.match(javascript, /sidebar\?\.addEventListener\('focusin', cancel_desktop_nav_close\)/);
  assert.match(javascript, /sidebar\.inert = !is_open/);
  assert.match(javascript, /event\.key !== 'Escape'/);
  assert.match(javascript, /close_desktop_nav\(\{ return_focus: true \}\)/);
  assert.match(javascript, /mobile_nav_query\.addEventListener\('change'[\s\S]*classList\.remove\('is-nav-open', 'is-desktop-nav-open'\)/);
});
