import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from '../functions/_middleware.js';
import { create_session } from '../functions/_lib/auth_repository.mjs';
import { reader_sections } from '../functions/_lib/reader_router.mjs';
import { reader_fixture, seed_organizer } from './reader_fixture.mjs';
import { seed_personal } from './reader_personal_fixture.mjs';

test('Pages middleware isolates the reader from owner APIs, other accounts and stale sessions', async (t) => {
  const { sqlite, db, env, objects, close } = reader_fixture();
  t.after(close);
  // Give the reader the non-default owner to catch accidental fallback to DEFAULT_USER_ID.
  const owner = 'fixture-reader-owner';
  const other = 'default';
  for (const id of [owner, other]) {
    sqlite.prepare(`INSERT INTO users (id,email,email_normalized,password_hash,password_algorithm,
      password_params_json,password_updated_at,created_at,updated_at)
      VALUES (?,?,?,'excluded-test-hash','fixture','{}','2026-01-01','2026-01-01','2026-01-01')`)
      .run(id, id+'@example.test', id+'@example.test');
    seed_organizer(sqlite, id);
  }
  seed_personal(sqlite, owner, other);
  const file_key = (user, last_digit) => 'users/' + user + '/f0000000-0000-4000-8000-00000000410' + last_digit + '/text.txt';
  objects.set(file_key(owner, 1), { body: 'my test attachment' });
  objects.set(file_key(other, 2), { body: 'private attachment' });
  let asset_requests = 0;
  env.ASSETS = { fetch: async (req) => {
    assert.equal(new URL(req.url).pathname, '/resources/mathematics/algebra/01_prerequisites.pdf');
    assert.equal(req.headers.get('cookie'), null);
    asset_requests++;
    return new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } });
  } };
  let forwards = 0;
  async function visit(path, cookie, method = 'GET', body) {
    const origin = 'https://preview.example.test';
    const headers = new Headers({ Origin: origin, 'Content-Type': 'application/json' });
    if (cookie) headers.set('Cookie', cookie);
    const request = new Request(origin + path, { headers, method, body: JSON.stringify(body) });
    const ctx = { request, env, data: {}, next: () => {
      forwards++;
      return new Response(ctx.data.current_user?.id || 'public');
    } };
    return onRequest(ctx);
  }
  const owner_cookie = '__Host-lifebuddy_session=' + (await create_session(db, owner)).token;
  assert.equal(await (await visit('/api/calendar', owner_cookie)).text(), owner);
  assert.match(await (await visit('/reader/access', owner_cookie)).text(), /Manage reader access/);
  assert.equal((await visit('/reader/sections/journal')).status, 401);
  const issue = await visit('/api/reader-grants', owner_cookie, 'POST', { label: 'Kit' });
  assert.equal(issue.status, 201);
  const { code, id } = (await issue.json()).data;
  const login = await visit('/reader/sign-in', '', 'POST', { code });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const catalog = await (await visit('/reader', cookie)).text();
  const changes = () => sqlite.prepare('SELECT total_changes() AS n').get().n;
  const starting_changes = changes();
  const forwarded_before = forwards;
  sqlite.exec('PRAGMA query_only = ON');
  for (const slug of Object.keys(reader_sections)) {
    assert.ok(catalog.includes('/reader/sections/' + slug), slug);
    const response = await visit('/reader/sections/' + slug + '?date=2026-12-07&user_id=default', cookie);
    assert.equal(response.status, 200, slug);
    const html = await response.text();
    assert.ok(html.includes('<article>'), slug);
    assert.doesNotMatch(html, /default-(?:job|bank|history|todo|city)|default example|excluded-test-hash|internal-only|private-object-key|excluded diagnostic/, slug);
  }
  const file = '/reader/files/f0000000-0000-4000-8000-00000000410';
  const attachment = await visit(file+'1', cookie);
  assert.equal(await attachment.text(), 'my test attachment');
  assert.match(attachment.headers.get('content-disposition'), /^attachment;/);
  assert.match(attachment.headers.get('cache-control'), /no-store/);
  assert.equal((await visit(file+'2', cookie)).status, 404);
  assert.equal((await visit('/reader/references/01_prerequisites.pdf', cookie)).status, 200);
  assert.equal((await visit('/reader/references/unlisted.pdf', cookie)).status, 404);
  assert.equal(asset_requests, 1);

  for (const [method, path] of [
    ['GET','/api/finance/overview'], ['GET','/api/knowledge/mathematics'], ['GET','/api/sync'],
    ['GET','/api/platform-logs'], ['POST','/api/telegram/webhook'], ['POST','/api/auth/signup'],
    ['POST','/api/auth/telegram-link-code'], ['POST','/api/reader-grants'], ['GET','/reader/access'],
    ['POST','/api/fitness/workouts/1/delete'], ['POST','/api/nutrition/plans/1/eat'],
    ['DELETE','/api/journal/123'], ['PATCH','/api/settings'], ['PUT','/reader/sections/journal'],
    ['DELETE',file+'1'], ['GET','/reader/sections/unknown'], ['GET','/reader/sections/constructor'],
  ]) {
    const response = await visit(path, cookie + '; ' + owner_cookie, method);
    assert.ok([403,404,405].includes(response.status), method + ' ' + path);
  }
  assert.equal(changes(), starting_changes);
  assert.equal(forwards, forwarded_before);
  sqlite.exec('PRAGMA query_only = OFF');
  // A damaged index row must not turn an owned file ID into another user's download.
  sqlite.prepare("UPDATE user_files SET storage_key = storage_key || '-old' WHERE user_id = ?").run(other);
  sqlite.prepare('UPDATE user_files SET storage_key = ? WHERE user_id = ?').run(file_key(other, 2), owner);
  assert.equal((await visit(file+'1', cookie)).status, 404);
  assert.equal((await visit('/api/reader-grants/'+id+'/revoke', owner_cookie, 'POST', {})).status, 200);
  assert.equal((await visit(file+'1', cookie)).status, 401);
  assert.equal((await visit('/reader/sections/journal', cookie)).status, 401);
  assert.equal(await (await visit('/api/calendar', owner_cookie)).text(), owner);
  delete env.READER_PREVIEW;
  assert.equal((await visit('/reader', cookie)).status, 404);
  assert.equal(await (await visit('/api/calendar', owner_cookie)).text(), owner);
});
