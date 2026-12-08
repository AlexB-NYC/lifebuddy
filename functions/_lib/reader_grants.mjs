import { hash_session_token, random_session_token } from './auth_crypto.mjs';
import { parse_cookie_header, session_token_from_request } from './auth_repository.mjs';

const COOKIE = '__Host-lifebuddy_reader';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const DAY = 86400000;
const REDEMPTION_WINDOW = 15 * 60000;

function trusted_transport(request) {
  const url = new URL(request.url);
  return url.protocol === 'https:' || (url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
}

function reply(status, data, error = null, headers = {}) {
  return Response.json({ success: status < 400, data, error }, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', ...headers },
  });
}

async function read_form(request, allowed_fields) {
  if (request.method !== 'POST') return { error: reply(405, null, 'POST required.') };
  const url = new URL(request.url);
  if (!trusted_transport(request) || request.headers.get('Origin') !== url.origin) {
    return { error: reply(403, null, 'A secure, same-origin request is required.') };
  }
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (url.search || type !== 'application/json') return { error: reply(400, null, 'Send a JSON form.') };
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).some((key) => !allowed_fields.includes(key))) {
    return { error: reply(400, null, 'Invalid form fields.') };
  }
  return { data };
}

// A fresh session is needed per authorization decision, even when D1 read replicas are enabled.
function primary(db) {
  return db.withSession ? db.withSession('first-primary') : db;
}

// Keep these two statements in sync with migration 0042. Pages Functions cannot
// import a raw SQL migration in both Wrangler and the native Node test runner.
const grant_schema = [
  `CREATE TABLE IF NOT EXISTS reader_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  code_expires_at TEXT NOT NULL,
  code_hash TEXT UNIQUE,
  session_hash TEXT UNIQUE,
  redeemed_at TEXT,
  revoked_at TEXT
);`,
  `CREATE INDEX IF NOT EXISTS idx_reader_grants_user ON reader_grants (user_id, created_at DESC);`,
];

function grant_table_missing(error) {
  return [error?.message, error?.cause?.message].some((message) =>
    typeof message === 'string' && /\bno such table: (?:main\.)?reader_grants(?:$|: SQLITE_ERROR\b)/i.test(message));
}

async function initialize_grant_schema(db) {
  if (db.batch) {
    await db.batch(grant_schema.map((sql) => db.prepare(sql)));
  } else {
    for (const sql of grant_schema) await db.prepare(sql).run();
  }
}

export function has_reader_cookie(request) {
  return parse_cookie_header(request.headers.get('cookie')).has(COOKIE);
}

export async function authenticate_reader(request, db) {
  if (!trusted_transport(request)) return null;
  const token = parse_cookie_header(request.headers.get('cookie')).get(COOKIE);
  if (!token || !TOKEN_PATTERN.test(token)) return null;
  const hash = await hash_session_token(token);
  return primary(db).prepare(`
    SELECT id, user_id, expires_at FROM reader_grants
    WHERE session_hash = ? AND revoked_at IS NULL AND expires_at > ?
  `).bind(hash, new Date().toISOString()).first();
}

// owner_id must come exclusively from the existing authenticated owner session.
export async function handle_reader_grants(request, db, owner_id) {
  if (!owner_id) return reply(401, null, 'Owner sign-in required.');
  if (!trusted_transport(request)) return reply(403, null, 'Secure access required.');
  if (request.method === 'GET') {
    try {
      const result = await primary(db).prepare(`
        SELECT id, label, created_at, expires_at, code_expires_at, redeemed_at, revoked_at
        FROM reader_grants WHERE user_id = ? ORDER BY created_at DESC, id
      `).bind(owner_id).all();
      return reply(200, result.results);
    } catch (error) {
      if (grant_table_missing(error)) return reply(200, []);
      throw error;
    }
  }

  const { data, error } = await read_form(request, ['label', 'days']);
  if (error) return error;
  const { label = 'Kit', days = 7 } = data;
  if (typeof label !== 'string' || !label.trim() || label.trim().length > 80 ||
      !Number.isInteger(days) || days < 1 || days > 30) {
    return reply(400, null, 'Use a label of 1–80 characters and an expiry of 1–30 days.');
  }

  const now = new Date();
  const id = crypto.randomUUID();
  const code = random_session_token();
  const expires_at = new Date(now.getTime() + days * DAY).toISOString();
  const code_expires_at = new Date(now.getTime() + REDEMPTION_WINDOW).toISOString();
  const code_hash = await hash_session_token(code);
  const insert_grant = () => db.prepare(`
    INSERT INTO reader_grants (id, user_id, label, created_at, expires_at, code_expires_at, code_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(id, owner_id, label.trim(), now.toISOString(), expires_at, code_expires_at, code_hash).run();
  try {
    await insert_grant();
  } catch (error) {
    if (!grant_table_missing(error)) throw error;
    await initialize_grant_schema(db);
    await insert_grant();
  }
  return reply(201, { id, code, expires_at, code_expires_at });
}

export async function handle_reader_revoke(request, db, owner_id, grant_id) {
  if (!owner_id) return reply(401, null, 'Owner sign-in required.');
  const { error } = await read_form(request, []);
  if (error) return error;
  const result = await db.prepare(`
    UPDATE reader_grants SET revoked_at = COALESCE(revoked_at, ?), session_hash = NULL, code_hash = NULL
    WHERE user_id = ? AND id = ? RETURNING id, revoked_at
  `).bind(new Date().toISOString(), owner_id, grant_id).first();
  return result ? reply(200, result) : reply(404, null, 'Grant not found.');
}

export async function handle_reader_sign_in(request, db) {
  const { data, error } = await read_form(request, ['code']);
  if (error) return error;
  if (session_token_from_request(request)) {
    return reply(409, null, 'Open the reader sign-in in a separate browser profile.');
  }
  const invalid = () => reply(401, null, 'The sign-in code is invalid or expired.');
  if (typeof data.code !== 'string' || !TOKEN_PATTERN.test(data.code)) return invalid();
  const token = random_session_token();
  const now = new Date().toISOString();
  // One conditional UPDATE consumes the code and installs the independent browser credential.
  const grant = await db.prepare(`
    UPDATE reader_grants SET redeemed_at = ?1, code_hash = NULL, session_hash = ?2
    WHERE code_hash = ?3 AND redeemed_at IS NULL AND revoked_at IS NULL
      AND expires_at > ?1 AND code_expires_at > ?1
    RETURNING expires_at
  `).bind(now, await hash_session_token(token), await hash_session_token(data.code)).first();
  if (!grant) return invalid();
  const expires = new Date(grant.expires_at).toUTCString();
  return reply(200, { expires_at: grant.expires_at }, null, {
    'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Expires=${expires}`,
  });
}

export async function handle_reader_sign_out(request) {
  const { error } = await read_form(request, []);
  if (error) return error;
  return reply(200, null, null, {
    'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`,
  });
}
