import assert from 'node:assert/strict';
import test from 'node:test';
import { access_page, catalog_page, section_page, sign_in_page } from '../functions/_lib/reader_pages.mjs';

test('reader records and grant names render as inert text; downloads stay inside the reader', async () => {
  const filename = '<img src=x onerror="bad()">';
  const response = section_page('files', 'My files', [{ id: 'abc', original_filename: filename }], 1, false);
  const html = await response.text();
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes(filename));
  assert.ok(html.includes('href="/reader/files/abc"'));
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const grants = [{ id: '123', label: filename, created_at: '2026-01-01', expires_at: '2026-01-02' }];
  assert.ok(!(await access_page(grants).text()).includes(filename));
});

test('reader links preserve the projection date, link book chapters, and clear stale sessions on demand', async () => {
  const response = section_page('balances', 'Balances', [], 2, true, '2026-12-07');
  const html = await response.text();
  assert.ok(html.includes('?page=1&amp;date=2026-12-07'));
  assert.ok(html.includes('?page=3&amp;date=2026-12-07'));
  assert.match(response.headers.get('content-security-policy'), /form-action 'self'/);
  const catalog = await catalog_page({ balances: { label: 'Balances' } }).text();
  assert.ok(catalog.includes('/reader/sections/balances'));
  assert.ok(catalog.includes('/reader/references/01_prerequisites.pdf'));
  assert.ok(catalog.includes('method="post" action="/reader/sign-out"'));
  assert.ok((await sign_in_page(true).text()).includes('/reader/sign-out'));
});
