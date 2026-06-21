import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { pbkdf2Sync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  hash_password,
  verify_password,
} from '../functions/_lib/auth_crypto.mjs';
import {
  SESSION_COOKIE_NAME,
  LOCAL_SESSION_COOKIE_NAME,
  create_session,
  create_telegram_link_code,
  create_user_with_password,
  get_session_by_token,
  get_user_id_for_identity,
  parse_cookie_header,
  session_cookie_header,
  use_telegram_link_code,
  verify_login,
} from '../functions/_lib/auth_repository.mjs';
import { onRequest as authMiddleware } from '../functions/_middleware.js';
import { onRequestPost as login } from '../functions/api/auth/login.js';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestGet as listJournalEntries, onRequestPost as createJournalEntry } from '../functions/api/journal/index.js';
import { FakeD1 } from './fake_d1.mjs';

function json_request(url, body) {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function env(db) {
  return {
    DB: db,
    DEFAULT_USER_ID: 'default',
    APP_TIMEZONE: 'America/Anchorage',
  };
}

function base64url(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

class FailingUserInsertD1 extends FakeD1 {
  prepare(sql) {
    if (sql.replace(/\s+/g, ' ').trim().toLowerCase().startsWith('insert into users')) {
      return {
        bind() {
          return this;
        },
        async run() {
          throw new Error('Pbkdf2 failed: iteration counts above 100000 are not supported (requested 600000).');
        },
      };
    }
    return super.prepare(sql);
  }
}

test('password hashing stores scrypt metadata and verifies correct password only', async () => {
  const hashed = await hash_password('correct horse battery staple');
  const user = { ...hashed };
  const params = JSON.parse(hashed.password_params_json);

  assert.equal(hashed.password_algorithm, 'scrypt');
  assert.equal(params.version, 1);
  assert.equal(params.cost, 2 ** 14);
  assert.equal(params.block_size, 8);
  assert.equal(params.parallelization, 5);
  assert.equal(params.key_length, 64);
  assert.equal(params.encoding, 'base64url');
  assert.ok(params.salt);
  assert.equal(await verify_password('correct horse battery staple', user), true);
  assert.equal(await verify_password('wrong horse battery staple', user), false);
});

test('password validation accepts eight characters and rejects shorter values', async () => {
  const hashed = await hash_password('12345678');
  assert.equal(await verify_password('12345678', hashed), true);
  await assert.rejects(
    () => hash_password('1234567'),
    /Password must be at least 8 characters\./,
  );
});

test('legacy PBKDF2 hashes still verify when stored iterations are compatible', async () => {
  const salt = Buffer.from('legacy salt value');
  const password_hash = pbkdf2Sync('legacy password', salt, 1000, 32, 'sha256');
  const user = {
    password_algorithm: 'PBKDF2-HMAC-SHA-256',
    password_hash: base64url(password_hash),
    password_params_json: JSON.stringify({
      iterations: 1000,
      salt: base64url(salt),
      hash_bytes: 32,
    }),
  };

  assert.equal(await verify_password('legacy password', user), true);
  assert.equal(await verify_password('wrong password', user), false);
});

test('legacy PBKDF2 hashes above the compatibility iteration cap fail closed', async () => {
  const salt = Buffer.from('legacy salt value');
  const user = {
    password_algorithm: 'PBKDF2-HMAC-SHA-256',
    password_hash: base64url(Buffer.alloc(32)),
    password_params_json: JSON.stringify({
      iterations: 600000,
      salt: base64url(salt),
      hash_bytes: 32,
    }),
  };

  assert.equal(await verify_password('legacy password', user), false);
});

test('first signup uses default user id and later signup uses a random id', async () => {
  const db = new FakeD1();
  const first = await create_user_with_password(db, {
    email: 'First@Example.com',
    password: 'first secure password',
    default_user_id: 'default',
  });
  const second = await create_user_with_password(db, {
    email: 'second@example.com',
    password: 'second secure password',
    default_user_id: 'default',
  });

  assert.equal(first.id, 'default');
  assert.notEqual(second.id, 'default');
  assert.match(second.id, /^[0-9a-f-]{36}$/i);
});

test('login rejects wrong password with a generic failure', async () => {
  const db = new FakeD1();
  await create_user_with_password(db, {
    email: 'user@example.com',
    password: 'correct secure password',
  });

  await assert.rejects(
    () => verify_login(db, { email: 'user@example.com', password: 'wrong secure password' }),
    /Invalid email or password/,
  );
});

test('session tokens are hashed, cookie helpers parse, and lookup returns the user', async () => {
  const db = new FakeD1();
  const user = await create_user_with_password(db, {
    email: 'user@example.com',
    password: 'correct secure password',
  });
  const request = new Request('https://example.com/');
  const session = await create_session(db, user.id, { request });
  const stored = [...db.auth_sessions.values()][0];

  assert.ok(session.token);
  assert.notEqual(stored.token_hash, session.token);

  const cookie = session_cookie_header(session.token, request, session.expires_at);
  assert.ok(cookie.includes(`${SESSION_COOKIE_NAME}=`));
  assert.ok(cookie.includes('HttpOnly'));
  assert.ok(cookie.includes('Secure'));
  const cookies = parse_cookie_header(cookie);
  assert.equal(cookies.get(SESSION_COOKIE_NAME), session.token);

  const http_cookie = session_cookie_header(session.token, new Request('http://localhost/'), session.expires_at);
  assert.ok(http_cookie.includes(`${LOCAL_SESSION_COOKIE_NAME}=`));

  const auth = await get_session_by_token(db, session.token);
  assert.equal(auth.user.id, user.id);
  assert.equal(auth.session.user_id, user.id);
});

test('telegram link codes can be consumed once and resolve linked identity', async () => {
  const db = new FakeD1();
  const user = await create_user_with_password(db, {
    email: 'telegram@example.com',
    password: 'correct secure password',
  });
  const link = await create_telegram_link_code(db, user.id);
  const linked = await use_telegram_link_code(db, link.code, {
    external_user_id: '12345',
    display_name: 'Alex',
  });

  assert.deepEqual(linked, { user_id: user.id });
  assert.equal(await get_user_id_for_identity(db, 'telegram', '12345'), user.id);
  assert.equal(await use_telegram_link_code(db, link.code, { external_user_id: '999' }), null);
});

test('signup endpoint creates a session and returns Telegram setup instructions', async () => {
  const db = new FakeD1();
  const response = await signup({
    request: json_request('https://example.com/api/auth/signup', {
      email: 'signup@example.com',
      password: 'signup secure password',
      password_confirm: 'signup secure password',
    }),
    env: {
      ...env(db),
      AUTH_PBKDF2_ITERATIONS: '600000',
      TELEGRAM_BOT_USERNAME: 'lifebuddy_test_bot',
    },
  });
  const body = await response.json();
  const created_user = [...db.users.values()][0];

  assert.equal(response.status, 201);
  assert.equal(body.success, true);
  assert.equal(body.data.user.id, 'default');
  assert.equal(created_user.password_algorithm, 'scrypt');
  assert.ok(body.data.telegram_setup.code);
  assert.match(body.data.telegram_setup.instructions.join('\n'), /@lifebuddy_test_bot/);
  assert.match(response.headers.get('set-cookie'), /__Host-lifebuddy_session=/);
});

test('signup form includes password confirmation and centered secondary auth buttons', () => {
  const html = readFileSync(new URL('../public/login.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');
  const auth_js = readFileSync(new URL('../public/js/auth.js', import.meta.url), 'utf8');

  assert.match(html, /Confirm password/);
  assert.match(html, /name="password_confirm"/);
  assert.match(html, /autocomplete="new-password"/);
  assert.doesNotMatch(html, /minlength="12"/);
  assert.match(html, /minlength="8"/);
  assert.match(css, /\.auth-switch\s*{[^}]*justify-self:\s*center/s);
  assert.match(auth_js, /Passwords do not match\./);
});

test('signup endpoint rejects missing password confirmation', async () => {
  const db = new FakeD1();
  const response = await signup({
    request: json_request('https://example.com/api/auth/signup', {
      email: 'signup@example.com',
      password: 'signup secure password',
    }),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.error, 'Password confirmation is required.');
  assert.equal(db.users.size, 0);
});

test('signup endpoint rejects mismatched password confirmation', async () => {
  const db = new FakeD1();
  const response = await signup({
    request: json_request('https://example.com/api/auth/signup', {
      email: 'signup@example.com',
      password: 'signup secure password',
      password_confirm: 'different secure password',
    }),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.error, 'Passwords do not match.');
  assert.equal(db.users.size, 0);
});

test('login endpoint still creates a session without password confirmation', async () => {
  const db = new FakeD1();
  await create_user_with_password(db, {
    email: 'login@example.com',
    password: 'login secure password',
  });
  const response = await login({
    request: json_request('https://example.com/api/auth/login', {
      email: 'login@example.com',
      password: 'login secure password',
    }),
    env: env(db),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.match(response.headers.get('set-cookie'), /__Host-lifebuddy_session=/);
});

test('signup endpoint does not leak unexpected crypto or storage errors', async () => {
  const db = new FailingUserInsertD1();
  const original_error = console.error;
  console.error = () => {};
  try {
    const response = await signup({
      request: json_request('https://example.com/api/auth/signup', {
        email: 'signup@example.com',
        password: 'signup secure password',
        password_confirm: 'signup secure password',
      }),
      env: env(db),
    });
    const body = await response.json();

    assert.equal(response.status, 500);
    assert.equal(body.error, 'Unable to create account right now.');
    assert.doesNotMatch(JSON.stringify(body), /Pbkdf2 failed|600000/);
  } finally {
    console.error = original_error;
  }
});

test('protected API requests without a session return JSON 401', async () => {
  const db = new FakeD1();
  const response = await authMiddleware({
    request: new Request('https://example.com/api/journal'),
    env: env(db),
    data: {},
    next: () => new Response('should not run'),
  });
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.deepEqual(body, { success: false, data: null, error: 'Authentication required.' });
});

test('telegram webhook remains public while telegram link-code API stays protected', async () => {
  const db = new FakeD1();
  const webhook_response = await authMiddleware({
    request: new Request('https://example.com/api/telegram/webhook', { method: 'POST' }),
    env: env(db),
    data: {},
    next: () => new Response('webhook public', { status: 200 }),
  });
  assert.equal(webhook_response.status, 200);
  assert.equal(await webhook_response.text(), 'webhook public');

  const unauth_link_code = await authMiddleware({
    request: new Request('https://example.com/api/auth/telegram-link-code', { method: 'POST' }),
    env: env(db),
    data: {},
    next: () => new Response('should not run'),
  });
  assert.equal(unauth_link_code.status, 401);

  const user = await create_user_with_password(db, {
    email: 'link-code@example.com',
    password: 'correct secure password',
  });
  const session = await create_session(db, user.id, {
    request: new Request('https://example.com/'),
  });
  const authed_context = {
    request: new Request('https://example.com/api/auth/telegram-link-code', {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE_NAME}=${session.token}` },
    }),
    env: env(db),
    data: {},
    next: () => new Response('protected link code ok', { status: 200 }),
  };
  const authed_link_code = await authMiddleware(authed_context);
  assert.equal(authed_link_code.status, 200);
  assert.equal(authed_context.data.current_user.id, user.id);
});

test('unauthenticated browser requests redirect to canonical clean login path', async () => {
  const db = new FakeD1();
  const response = await authMiddleware({
    request: new Request('https://example.com/'),
    env: env(db),
    data: {},
    next: () => new Response('should not run'),
  });

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://example.com/login');
});

test('clean and html login paths are public for unauthenticated users', async () => {
  const db = new FakeD1();
  for (const path of ['/login', '/login.html']) {
    const response = await authMiddleware({
      request: new Request(`https://example.com${path}`),
      env: env(db),
      data: {},
      next: () => new Response(`public ${path}`, { status: 200 }),
    });

    assert.equal(response.status, 200);
    assert.equal(await response.text(), `public ${path}`);
  }
});

test('authenticated users visiting login paths redirect to the app', async () => {
  const db = new FakeD1();
  const user = await create_user_with_password(db, {
    email: 'authed@example.com',
    password: 'correct secure password',
  });
  const session = await create_session(db, user.id, {
    request: new Request('https://example.com/'),
  });

  for (const path of ['/login', '/login.html']) {
    const response = await authMiddleware({
      request: new Request(`https://example.com${path}`, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${session.token}` },
      }),
      env: env(db),
      data: {},
      next: () => new Response('should not run'),
    });

    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://example.com/');
  }
});

test('journal API scopes list results to the authenticated user', async () => {
  const db = new FakeD1();
  await createJournalEntry({
    request: json_request('https://example.com/api/journal', { name: 'alpha journal entry' }),
    env: env(db),
    data: { current_user: { id: 'user-alpha' } },
  });
  await createJournalEntry({
    request: json_request('https://example.com/api/journal', { name: 'beta journal entry' }),
    env: env(db),
    data: { current_user: { id: 'user-beta' } },
  });

  const response = await listJournalEntries({
    request: new Request('https://example.com/api/journal'),
    env: env(db),
    data: { current_user: { id: 'user-alpha' } },
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.data.map((entry) => entry.title), ['alpha journal entry']);
});
