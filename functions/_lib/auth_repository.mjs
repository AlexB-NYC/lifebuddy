import {
  hash_password,
  hash_session_token,
  hash_telegram_link_code,
  random_session_token,
  random_telegram_link_code,
  validate_password,
  verify_password,
} from './auth_crypto.mjs';
import { upsert_user_identity } from './journal_repository.mjs';

export const SESSION_COOKIE_NAME = '__Host-lifebuddy_session';
export const LOCAL_SESSION_COOKIE_NAME = 'lifebuddy_session';
const SESSION_DAYS = 30;
const TELEGRAM_LINK_MINUTES = 30;

function now_iso(now = new Date()) {
  return now.toISOString();
}

function add_days(now, days) {
  return new Date(now.getTime() + (days * 24 * 60 * 60 * 1000));
}

function add_minutes(now, minutes) {
  return new Date(now.getTime() + (minutes * 60 * 1000));
}

export function normalize_email(email) {
  const value = String(email || '').trim();
  const normalized = value.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('Valid email is required.');
  if (normalized.length > 254) throw new Error('Email must be 254 characters or fewer.');
  return { email: value, email_normalized: normalized };
}

function public_user(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    email_normalized: user.email_normalized,
    created_at: user.created_at,
    updated_at: user.updated_at,
    last_login_at: user.last_login_at || null,
  };
}

export function serialize_user(user) {
  return public_user(user);
}

export function parse_cookie_header(header = '') {
  const cookies = new Map();
  String(header || '').split(';').forEach((part) => {
    const [raw_name, ...raw_value] = part.trim().split('=');
    if (!raw_name) return;
    cookies.set(raw_name, raw_value.join('='));
  });
  return cookies;
}

export function session_token_from_request(request) {
  const cookies = parse_cookie_header(request.headers.get('cookie') || '');
  return cookies.get(SESSION_COOKIE_NAME) || cookies.get(LOCAL_SESSION_COOKIE_NAME) || null;
}

function cookie_name_for_request(request) {
  return new URL(request.url).protocol === 'https:' ? SESSION_COOKIE_NAME : LOCAL_SESSION_COOKIE_NAME;
}

export function session_cookie_header(token, request, expires_at) {
  const secure = new URL(request.url).protocol === 'https:';
  const parts = [
    `${cookie_name_for_request(request)}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Expires=${expires_at.toUTCString()}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clear_session_cookie_headers(request) {
  const secure = new URL(request.url).protocol === 'https:';
  const expired = 'Expires=Thu, 01 Jan 1970 00:00:00 GMT';
  return [SESSION_COOKIE_NAME, LOCAL_SESSION_COOKIE_NAME].map((name) => {
    const parts = [`${name}=`, 'HttpOnly', 'Path=/', 'SameSite=Lax', expired];
    if (secure && name.startsWith('__Host-')) parts.push('Secure');
    return parts.join('; ');
  });
}

export async function count_auth_users(db) {
  const row = await db.prepare('SELECT COUNT(*) AS count FROM users').first();
  return Number(row?.count || 0);
}

export async function get_user_by_email(db, email_normalized) {
  return db.prepare(`
    SELECT id, email, email_normalized, password_hash, password_algorithm, password_params_json,
           password_updated_at, created_at, updated_at, last_login_at
    FROM users
    WHERE email_normalized = ?1
  `).bind(email_normalized).first();
}

export async function get_user_by_id(db, user_id) {
  return db.prepare(`
    SELECT id, email, email_normalized, password_hash, password_algorithm, password_params_json,
           password_updated_at, created_at, updated_at, last_login_at
    FROM users
    WHERE id = ?1
  `).bind(user_id).first();
}

export async function create_user_with_password(db, { email, password, default_user_id = 'default', now = new Date(), scrypt_params } = {}) {
  const normalized = normalize_email(email);
  validate_password(password);
  if (await get_user_by_email(db, normalized.email_normalized)) throw new Error('An account with that email already exists.');
  const first_user = await count_auth_users(db) === 0;
  const timestamp = now_iso(now);
  const password_data = await hash_password(password, { scrypt_params });
  const user = {
    id: first_user ? default_user_id : crypto.randomUUID(),
    email: normalized.email,
    email_normalized: normalized.email_normalized,
    ...password_data,
    password_updated_at: timestamp,
    created_at: timestamp,
    updated_at: timestamp,
    last_login_at: timestamp,
  };
  await db.prepare(`
    INSERT INTO users (
      id, email, email_normalized, password_hash, password_algorithm, password_params_json,
      password_updated_at, created_at, updated_at, last_login_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
  `).bind(
    user.id,
    user.email,
    user.email_normalized,
    user.password_hash,
    user.password_algorithm,
    user.password_params_json,
    user.password_updated_at,
    user.created_at,
    user.updated_at,
    user.last_login_at,
  ).run();
  return user;
}

export async function verify_login(db, { email, password, now = new Date() } = {}) {
  const { email_normalized } = normalize_email(email);
  const user = await get_user_by_email(db, email_normalized);
  if (!user || !await verify_password(password, user)) throw new Error('Invalid email or password.');
  const timestamp = now_iso(now);
  await db.prepare('UPDATE users SET last_login_at = ?1, updated_at = ?1 WHERE id = ?2').bind(timestamp, user.id).run();
  return { ...user, last_login_at: timestamp, updated_at: timestamp };
}

export async function create_session(db, user_id, { request = null, now = new Date() } = {}) {
  const token = random_session_token();
  const token_hash = await hash_session_token(token);
  const expires = add_days(now, SESSION_DAYS);
  const timestamp = now_iso(now);
  await db.prepare(`
    INSERT INTO auth_sessions (id, user_id, token_hash, created_at, last_seen_at, expires_at, revoked_at, user_agent, ip_hint)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7, ?8)
  `).bind(
    crypto.randomUUID(),
    user_id,
    token_hash,
    timestamp,
    timestamp,
    now_iso(expires),
    request?.headers.get('user-agent')?.slice(0, 240) || null,
    request?.headers.get('cf-connecting-ip') ? 'cf' : null,
  ).run();
  return { token, token_hash, expires_at: expires };
}

export async function get_session_by_token(db, token, now = new Date()) {
  if (!token) return null;
  const token_hash = await hash_session_token(token);
  const timestamp = now_iso(now);
  const row = await db.prepare(`
    SELECT s.id, s.user_id, s.token_hash, s.created_at, s.last_seen_at, s.expires_at, s.revoked_at,
           u.email, u.email_normalized, u.created_at AS user_created_at, u.updated_at AS user_updated_at,
           u.last_login_at
    FROM auth_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?1
      AND s.revoked_at IS NULL
      AND s.expires_at > ?2
  `).bind(token_hash, timestamp).first();
  if (!row) return null;
  await db.prepare('UPDATE auth_sessions SET last_seen_at = ?1 WHERE id = ?2').bind(timestamp, row.id).run();
  return {
    session: {
      id: row.id,
      user_id: row.user_id,
      token_hash: row.token_hash,
      created_at: row.created_at,
      last_seen_at: timestamp,
      expires_at: row.expires_at,
      revoked_at: row.revoked_at,
    },
    user: {
      id: row.user_id,
      email: row.email,
      email_normalized: row.email_normalized,
      created_at: row.user_created_at,
      updated_at: row.user_updated_at,
      last_login_at: row.last_login_at,
    },
  };
}

export async function revoke_session_token(db, token, now = new Date()) {
  if (!token) return false;
  const token_hash = await hash_session_token(token);
  await db.prepare('UPDATE auth_sessions SET revoked_at = ?1 WHERE token_hash = ?2 AND revoked_at IS NULL')
    .bind(now_iso(now), token_hash)
    .run();
  return true;
}

export async function create_telegram_link_code(db, user_id, now = new Date()) {
  const code = random_telegram_link_code();
  const code_hash = await hash_telegram_link_code(code);
  const timestamp = now_iso(now);
  const expires_at = now_iso(add_minutes(now, TELEGRAM_LINK_MINUTES));
  await db.prepare(`
    INSERT INTO telegram_link_codes (id, user_id, code_hash, created_at, expires_at, used_at)
    VALUES (?1, ?2, ?3, ?4, ?5, NULL)
  `).bind(crypto.randomUUID(), user_id, code_hash, timestamp, expires_at).run();
  return { code, expires_at };
}

export async function use_telegram_link_code(db, code, identity, now = new Date()) {
  const code_hash = await hash_telegram_link_code(code);
  const timestamp = now_iso(now);
  const row = await db.prepare(`
    SELECT id, user_id, expires_at, used_at
    FROM telegram_link_codes
    WHERE code_hash = ?1
      AND used_at IS NULL
      AND expires_at > ?2
  `).bind(code_hash, timestamp).first();
  if (!row) return null;
  await db.prepare('UPDATE telegram_link_codes SET used_at = ?1 WHERE id = ?2').bind(timestamp, row.id).run();
  await upsert_user_identity(db, {
    id: crypto.randomUUID(),
    user_id: row.user_id,
    provider: 'telegram',
    external_user_id: String(identity.external_user_id),
    display_name: identity.display_name || null,
    created_at: timestamp,
    updated_at: timestamp,
  });
  return { user_id: row.user_id };
}

export async function get_user_id_for_identity(db, provider, external_user_id) {
  const row = await db.prepare(`
    SELECT user_id
    FROM user_identities
    WHERE provider = ?1 AND external_user_id = ?2
  `).bind(provider, String(external_user_id)).first();
  return row?.user_id || null;
}

export async function authenticate_request(db, request, now = new Date()) {
  return get_session_by_token(db, session_token_from_request(request), now);
}

export function current_user_id(context, fallback = null) {
  return context.data?.current_user?.id || fallback || context.env?.DEFAULT_USER_ID || 'default';
}

export function auth_payload(user) {
  return { user: public_user(user) };
}

export function telegram_setup_payload({ code, expires_at, env = {} }) {
  const bot_username = String(env.TELEGRAM_BOT_USERNAME || '').trim();
  const bot_label = bot_username ? `@${bot_username.replace(/^@/, '')}` : 'your configured LifeBuddy Telegram bot';
  return {
    code,
    expires_at,
    bot_username: bot_username || null,
    instructions: [
      `Open ${bot_label}.`,
      `Send /link ${code} or /start ${code}.`,
      'Then try: remind me to pay rent Friday',
      'Finance example: spent $5 on pizza',
      'List and complete with: list, done 1',
    ],
  };
}
