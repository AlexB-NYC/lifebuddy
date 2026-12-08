import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { reader_fixture } from './reader_fixture.mjs';
import {
  authenticate_reader, handle_reader_grants, handle_reader_revoke, handle_reader_sign_in,
  handle_reader_sign_out, has_reader_cookie,
} from '../functions/_lib/reader_grants.mjs';

const origin = 'https://fixture.example';
const owner = 'grant-test-owner';
const other = 'grant-test-other';

function form(data, headers = {}, base = origin) {
  return new Request(base, {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data),
  });
}

function fixture(t) {
  const state = reader_fixture();
  t.after(() => state.close());
  for (const id of [owner, other]) {
    state.sqlite.prepare(`
      INSERT INTO users (id, email, email_normalized, password_hash, password_algorithm, password_params_json,
                         password_updated_at, created_at, updated_at)
      VALUES (?, ?, ?, 'fixture', 'fixture', '{}', '2026-01-01', '2026-01-01', '2026-01-01')
    `).run(id, id + '@example.test', id + '@example.test');
  }
  return state;
}

async function issue(db) {
  const response = await handle_reader_grants(form({ label: 'Kit', days: 2 }), db, owner);
  assert.equal(response.status, 201);
  assert.match(response.headers.get('cache-control'), /no-store/);
  return (await response.json()).data;
}

async function redeem(db, code) {
  const response = await handle_reader_sign_in(form({ code }), db);
  assert.equal(response.status, 200);
  const cookie = response.headers.get('Set-Cookie');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Expires=']) {
    assert.ok(cookie.includes(flag));
  }
  assert.ok(!cookie.includes('Domain='));
  assert.ok(!cookie.includes(code));
  return new Request(origin, { headers: { cookie: cookie.split(';')[0] } });
}

test('one-time sign-in creates an independent reader cookie and stores only hashes', async (t) => {
  const { db, sqlite } = fixture(t);
  const grant = await issue(db);
  const pending = sqlite.prepare('SELECT code_hash, session_hash FROM reader_grants WHERE id = ?').get(grant.id);
  assert.ok(pending.code_hash && pending.code_hash !== grant.code);
  assert.equal(pending.session_hash, null);

  const owner_cookie = '__Host-lifebuddy_session=owner-fixture';
  assert.equal((await handle_reader_sign_in(form({ code: grant.code }, { cookie: owner_cookie }), db)).status, 409);
  const attempts = await Promise.all([1, 2].map(() => handle_reader_sign_in(form({ code: grant.code }), db)));
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 401]);
  const cookie = attempts.find((r) => r.ok).headers.get('Set-Cookie').split(';')[0];
  const request = new Request(origin, { headers: { cookie } });
  const active = sqlite.prepare('SELECT code_hash, session_hash FROM reader_grants WHERE id = ?').get(grant.id);
  assert.equal(active.code_hash, null);
  assert.ok(active.session_hash && active.session_hash !== cookie.split('=')[1]);
  assert.equal(has_reader_cookie(request), true);
  assert.equal((await authenticate_reader(request, db)).user_id, owner);
  assert.equal(await authenticate_reader(new Request(origin, { headers: { cookie: owner_cookie } }), db), null);
  assert.equal(await authenticate_reader(new Request(origin, {
    headers: { cookie: '__Host-lifebuddy_reader=' + grant.code },
  }), db), null);

  const listed = await (await handle_reader_grants(new Request(origin), db, owner)).json();
  assert.ok(listed.data.some((row) => row.id === grant.id && row.redeemed_at));
  assert.deepEqual(Object.keys(listed.data[0]).sort(),
    ['code_expires_at', 'created_at', 'expires_at', 'id', 'label', 'redeemed_at', 'revoked_at']);
});

test('owner-scoped revoke and expiry take effect on the next request with the same cookie', async (t) => {
  const { db, sqlite } = fixture(t);
  const grant = await issue(db);
  const request = await redeem(db, grant.code);
  assert.deepEqual((await (await handle_reader_grants(new Request(origin), db, other)).json()).data, []);
  assert.equal((await handle_reader_revoke(form({}), db, other, grant.id)).status, 404);
  assert.ok(await authenticate_reader(request, db));
  assert.equal((await handle_reader_revoke(form({}), db, owner, grant.id)).status, 200);
  assert.equal(await authenticate_reader(request, db), null);

  const expiring = await issue(db);
  const expiring_request = await redeem(db, expiring.code);
  sqlite.prepare("UPDATE reader_grants SET expires_at = '2000-01-01' WHERE id = ?").run(expiring.id);
  assert.equal(await authenticate_reader(expiring_request, db), null);

  const unused = await issue(db);
  sqlite.prepare("UPDATE reader_grants SET code_expires_at = '2000-01-01' WHERE id = ?").run(unused.id);
  assert.equal((await handle_reader_sign_in(form({ code: unused.code }), db)).status, 401);
  const cancelled = await issue(db);
  await handle_reader_revoke(form({}), db, owner, cancelled.id);
  assert.equal((await handle_reader_sign_in(form({ code: cancelled.code }), db)).status, 401);
});

test('management and sign-in require same-origin JSON over a trustworthy transport', async (t) => {
  const { db } = fixture(t);
  for (const request of [
    form({}, { Origin: 'https://another.example' }),
    form({}, { Origin: '' }),
    form({}, {}, 'http://fixture.example'),
    form({}, {}, 'http://localhost.fixture.example'),
    form({}, { 'Content-Type': 'text/plain' }),
    form({ user_id: other }),
    form({ days: 31 }),
  ]) {
    const response = await handle_reader_grants(request, db, owner);
    assert.ok([400, 403].includes(response.status));
  }
  assert.equal((await handle_reader_grants(form({}), db, null)).status, 401);
  assert.equal((await handle_reader_revoke(new Request(origin), db, owner, 'missing')).status, 405);
  assert.equal((await handle_reader_sign_in(new Request(origin), db)).status, 405);
  const signed_out = await handle_reader_sign_out(form({}));
  assert.match(signed_out.headers.get('Set-Cookie'), /^__Host-lifebuddy_reader=;.*Max-Age=0/);
});


test('only a valid owner issue initializes missing grant storage', async (t) => {
  const { db, sqlite } = fixture(t);
  const migration = readFileSync(new URL('../migrations/0042_reader_grants.sql', import.meta.url), 'utf8');
  const grant_objects = () => sqlite.prepare(
    "SELECT type, name, sql FROM sqlite_schema WHERE tbl_name = 'reader_grants' ORDER BY name",
  ).all();
  sqlite.exec('DROP TABLE reader_grants');
  sqlite.exec(migration);
  const expected = grant_objects();
  sqlite.exec('DROP TABLE reader_grants');
  const existing_tables = () => sqlite.prepare(
    "SELECT type, name, sql FROM sqlite_schema WHERE tbl_name != 'reader_grants' ORDER BY name",
  ).all();
  const existing = existing_tables();
  const before = sqlite.prepare('SELECT total_changes() AS changes').get().changes;

  assert.deepEqual((await (await handle_reader_grants(new Request(origin), db, owner)).json()).data, []);
  assert.equal((await handle_reader_grants(form({}), db, null)).status, 401);
  assert.equal((await handle_reader_grants(form({ days: 0 }), db, owner)).status, 400);
  assert.equal((await handle_reader_grants(form({}, { Origin: 'https://other.example' }), db, owner)).status, 403);
  const code = 'X'.repeat(43);
  const cookie = '__Host-lifebuddy_reader=' + code;
  await assert.rejects(handle_reader_sign_in(form({ code }), db), /no such table/i);
  await assert.rejects(authenticate_reader(new Request(origin, { headers: { cookie } }), db), /no such table/i);
  await assert.rejects(handle_reader_revoke(form({}), db, owner, 'missing'), /no such table/i);
  assert.deepEqual(grant_objects(), []);
  assert.equal(sqlite.prepare('SELECT total_changes() AS changes').get().changes, before);

  const grants = await Promise.all([issue(db), issue(db)]);
  assert.equal(new Set(grants.map((g) => g.id)).size, 2);
  assert.deepEqual(grant_objects(), expected);
  assert.deepEqual(existing_tables(), existing);
  assert.equal(sqlite.prepare('SELECT total_changes() AS changes').get().changes - before, 2);
  sqlite.exec(migration);
  assert.deepEqual(grant_objects(), expected);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM reader_grants').get().n, 2);
});

test('unrelated storage errors propagate without attempting reader schema changes', async () => {
  for (const message of ['D1 temporarily unavailable', 'no such table: reader_grants_archive']) {
    const attempted = [];
    const db = {
      prepare(sql) {
        attempted.push(sql.trim().split(/\s+/)[0]);
        throw Error(message);
      },
    };
    await assert.rejects(handle_reader_grants(new Request(origin), db, owner), { message });
    await assert.rejects(handle_reader_grants(form({}), db, owner), { message });
    assert.deepEqual(attempted, ['SELECT', 'INSERT']);
  }
});
