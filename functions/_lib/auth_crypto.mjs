import { Buffer } from 'node:buffer';
import { createHash, pbkdf2, randomBytes, scrypt } from 'node:crypto';

const SCRYPT_PARAMS = Object.freeze({
  cost: 2 ** 14,
  block_size: 8,
  parallelization: 5,
  key_length: 64,
  maxmem: 64 * 1024 * 1024,
});
const PBKDF2_MAX_COMPAT_ITERATIONS = 100000;
const TOKEN_BYTES = 32;
const TELEGRAM_CODE_BYTES = 8;

function bytes_to_base64url(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

function base64url_to_bytes(value) {
  return Buffer.from(String(value || ''), 'base64url');
}

function random_bytes(length) {
  return randomBytes(length);
}

function sha256_base64url(value) {
  return createHash('sha256').update(value).digest('base64url');
}

function timing_safe_equal(left, right) {
  const left_bytes = Buffer.isBuffer(left) ? left : Buffer.from(left);
  const right_bytes = Buffer.isBuffer(right) ? right : Buffer.from(right);
  let diff = left_bytes.length ^ right_bytes.length;
  const length = Math.max(left_bytes.length, right_bytes.length);
  for (let index = 0; index < length; index += 1) {
    diff |= (left_bytes[index] || 0) ^ (right_bytes[index] || 0);
  }
  return diff === 0;
}

function scrypt_async(password, salt, key_length, params) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, key_length, {
      N: params.cost,
      r: params.block_size,
      p: params.parallelization,
      maxmem: params.maxmem || SCRYPT_PARAMS.maxmem,
    }, (error, derived_key) => {
      if (error) reject(error);
      else resolve(derived_key);
    });
  });
}

function pbkdf2_async(password, salt, iterations, key_length) {
  return new Promise((resolve, reject) => {
    pbkdf2(password, salt, iterations, key_length, 'sha256', (error, derived_key) => {
      if (error) reject(error);
      else resolve(derived_key);
    });
  });
}

function normalize_scrypt_params(input = {}) {
  return {
    cost: Number(input.cost || input.N || SCRYPT_PARAMS.cost),
    block_size: Number(input.block_size || input.r || SCRYPT_PARAMS.block_size),
    parallelization: Number(input.parallelization || input.p || SCRYPT_PARAMS.parallelization),
    key_length: Number(input.key_length || input.key_bytes || SCRYPT_PARAMS.key_length),
    maxmem: Number(input.maxmem || SCRYPT_PARAMS.maxmem),
  };
}

export function validate_password(password) {
  const value = String(password || '');
  if (value.length < 8) throw new Error('Password must be at least 8 characters.');
  if (value.length > 256) throw new Error('Password must be 256 characters or fewer.');
  return value;
}

export async function hash_password(password, { scrypt_params } = {}) {
  const clean_password = validate_password(password);
  const params = normalize_scrypt_params(scrypt_params);
  const salt = random_bytes(16);
  const derived_key = await scrypt_async(clean_password, salt, params.key_length, params);
  return {
    password_hash: bytes_to_base64url(derived_key),
    password_algorithm: 'scrypt',
    password_params_json: JSON.stringify({
      version: 1,
      salt: bytes_to_base64url(salt),
      cost: params.cost,
      block_size: params.block_size,
      parallelization: params.parallelization,
      key_length: params.key_length,
      encoding: 'base64url',
    }),
  };
}

async function verify_scrypt_password(password, user) {
  const params = JSON.parse(user.password_params_json || '{}');
  const salt = base64url_to_bytes(params.salt);
  const normalized = normalize_scrypt_params(params);
  if (!salt.length || !normalized.cost || !normalized.block_size || !normalized.parallelization || !normalized.key_length) {
    return false;
  }
  const derived_key = await scrypt_async(String(password || ''), salt, normalized.key_length, normalized);
  return timing_safe_equal(derived_key, base64url_to_bytes(user.password_hash));
}

async function verify_legacy_pbkdf2_password(password, user) {
  const params = JSON.parse(user.password_params_json || '{}');
  const salt = base64url_to_bytes(params.salt);
  const iterations = Number(params.iterations || 0);
  const hash_bytes = Number(params.hash_bytes || 32);
  if (!salt.length || !iterations || !hash_bytes || iterations > PBKDF2_MAX_COMPAT_ITERATIONS) return false;
  const derived_key = await pbkdf2_async(String(password || ''), salt, iterations, hash_bytes);
  return timing_safe_equal(derived_key, base64url_to_bytes(user.password_hash));
}

export async function verify_password(password, user) {
  if (!user) return false;
  if (user.password_algorithm === 'scrypt') return verify_scrypt_password(password, user);
  if (user.password_algorithm === 'PBKDF2-HMAC-SHA-256') return verify_legacy_pbkdf2_password(password, user);
  return false;
}

export function random_session_token() {
  return bytes_to_base64url(random_bytes(TOKEN_BYTES));
}

export async function hash_session_token(token) {
  return sha256_base64url(token);
}

export function random_telegram_link_code() {
  return bytes_to_base64url(random_bytes(TELEGRAM_CODE_BYTES)).toUpperCase();
}

export async function hash_telegram_link_code(code) {
  return sha256_base64url(String(code || '').trim().toUpperCase());
}
