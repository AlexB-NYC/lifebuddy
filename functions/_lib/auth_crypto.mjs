const DEFAULT_PBKDF2_ITERATIONS = 600000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const TOKEN_BYTES = 32;
const TELEGRAM_CODE_BYTES = 8;

const text_encoder = new TextEncoder();

function bytes_to_base64url(bytes) {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64url_to_bytes(value) {
  const padded = String(value || '').replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(value || '').length / 4) * 4, '=');
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function random_bytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

async function sha256_bytes(value) {
  const input = typeof value === 'string' ? text_encoder.encode(value) : value;
  return new Uint8Array(await crypto.subtle.digest('SHA-256', input));
}

function timing_safe_equal(left, right) {
  const left_bytes = left instanceof Uint8Array ? left : base64url_to_bytes(left);
  const right_bytes = right instanceof Uint8Array ? right : base64url_to_bytes(right);
  let diff = left_bytes.length ^ right_bytes.length;
  const length = Math.max(left_bytes.length, right_bytes.length);
  for (let index = 0; index < length; index += 1) {
    diff |= (left_bytes[index] || 0) ^ (right_bytes[index] || 0);
  }
  return diff === 0;
}

export function validate_password(password) {
  const value = String(password || '');
  if (value.length < 12) throw new Error('Password must be at least 12 characters.');
  if (value.length > 256) throw new Error('Password must be 256 characters or fewer.');
  return value;
}

export async function hash_password(password, { iterations = DEFAULT_PBKDF2_ITERATIONS } = {}) {
  const clean_password = validate_password(password);
  const salt = random_bytes(SALT_BYTES);
  const key = await crypto.subtle.importKey(
    'raw',
    text_encoder.encode(clean_password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    HASH_BYTES * 8,
  );
  return {
    password_hash: bytes_to_base64url(new Uint8Array(bits)),
    password_algorithm: 'PBKDF2-HMAC-SHA-256',
    password_params_json: JSON.stringify({
      iterations,
      salt: bytes_to_base64url(salt),
      hash_bytes: HASH_BYTES,
    }),
  };
}

export async function verify_password(password, user) {
  if (!user || user.password_algorithm !== 'PBKDF2-HMAC-SHA-256') return false;
  const params = JSON.parse(user.password_params_json || '{}');
  const salt = base64url_to_bytes(params.salt);
  const iterations = Number(params.iterations || 0);
  const hash_bytes = Number(params.hash_bytes || HASH_BYTES);
  if (!salt.length || !iterations || !hash_bytes) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    text_encoder.encode(String(password || '')),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    hash_bytes * 8,
  );
  return timing_safe_equal(new Uint8Array(bits), base64url_to_bytes(user.password_hash));
}

export function random_session_token() {
  return bytes_to_base64url(random_bytes(TOKEN_BYTES));
}

export async function hash_session_token(token) {
  return bytes_to_base64url(await sha256_bytes(token));
}

export function random_telegram_link_code() {
  return bytes_to_base64url(random_bytes(TELEGRAM_CODE_BYTES)).toUpperCase();
}

export async function hash_telegram_link_code(code) {
  return bytes_to_base64url(await sha256_bytes(String(code || '').trim().toUpperCase()));
}
