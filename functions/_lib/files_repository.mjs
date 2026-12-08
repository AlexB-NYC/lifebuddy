const DEFAULT_MAX_FILE_BYTES = 25 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 2 * 1024 * 1024 * 1024;
const DEFAULT_MAX_FILE_COUNT = 500;
const DEFAULT_GLOBAL_MAX_TOTAL_BYTES = 5 * 1024 * 1024 * 1024;

function integer_env(env, key, fallback) {
  const value = Number(env?.[key]);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.trunc(value);
}

export function my_files_limits(env = {}) {
  return {
    max_file_bytes: integer_env(env, 'MY_FILES_MAX_FILE_BYTES', DEFAULT_MAX_FILE_BYTES),
    max_total_bytes: integer_env(env, 'MY_FILES_MAX_TOTAL_BYTES', DEFAULT_MAX_TOTAL_BYTES),
    max_file_count: integer_env(env, 'MY_FILES_MAX_FILE_COUNT', DEFAULT_MAX_FILE_COUNT),
    global_max_total_bytes: integer_env(env, 'MY_FILES_GLOBAL_MAX_TOTAL_BYTES', DEFAULT_GLOBAL_MAX_TOTAL_BYTES),
  };
}

function basename(value, fallback = 'upload') {
  const name = String(value || fallback)
    .replace(/[\x00-\x1f\x7f]/g, '')
    .split(/[/\\]+/)
    .filter(Boolean)
    .pop();
  return (name || fallback).trim() || fallback;
}

export function sanitize_filename(name, { fallback = 'upload', force_txt = false } = {}) {
  const base_name = basename(name, fallback);
  let cleaned = base_name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\x00-\x1f\x7f<>:"|?*]+/g, '-')
    .replace(/[^A-Za-z0-9._ -]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .replace(/^-+/, '')
    .slice(0, 160)
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') cleaned = fallback;
  if (force_txt && !cleaned.toLowerCase().endsWith('.txt')) cleaned += '.txt';
  return cleaned;
}

export function display_filename(name, options = {}) {
  const cleaned = basename(name, options.fallback || 'upload')
    .replace(/[\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 240)
    .trim();
  const display = cleaned || options.fallback || 'upload';
  if (options.force_txt && !display.toLowerCase().endsWith('.txt')) return `${display}.txt`;
  return display;
}

function safe_user_segment(user_id) {
  return String(user_id || 'user').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120) || 'user';
}

export function storage_key_for({ user_id, file_id, safe_filename }) {
  return `users/${safe_user_segment(user_id)}/${file_id}/${safe_filename}`;
}

export function safe_header_filename(name) {
  return String(name || 'download')
    .replace(/[/\\]/g, '-')
    .replace(/[\r\n"]/g, '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim()
    || 'download';
}

export function serialize_user_file(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.original_filename,
    original_filename: row.original_filename,
    safe_filename: row.safe_filename,
    content_type: row.content_type,
    size_bytes: Number(row.size_bytes || 0),
    source: row.source || 'upload',
    status: row.status || 'active',
    created_at: row.created_at,
    uploaded_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function user_file_usage(db, user_id) {
  const row = await db.prepare(`
    SELECT COUNT(*) AS file_count, COALESCE(SUM(size_bytes), 0) AS used_bytes
    FROM user_files
    WHERE user_id = ?1 AND status = 'active'
  `).bind(user_id).first();
  return {
    file_count: Number(row?.file_count || 0),
    used_bytes: Number(row?.used_bytes || 0),
  };
}

export async function global_file_usage(db) {
  const row = await db.prepare(`
    SELECT COALESCE(SUM(size_bytes), 0) AS used_bytes
    FROM user_files
    WHERE status = 'active'
  `).first();
  return { used_bytes: Number(row?.used_bytes || 0) };
}

export async function list_user_files(db, user_id) {
  const result = await db.prepare(`
    SELECT id, user_id, storage_key, original_filename, safe_filename, content_type,
           size_bytes, source, status, created_at, updated_at, deleted_at
    FROM user_files
    WHERE user_id = ?1 AND status = 'active'
    ORDER BY created_at DESC, original_filename ASC
  `).bind(user_id).all();
  return (result.results || []).map(serialize_user_file);
}

export async function get_active_user_file(db, user_id, file_id) {
  const row = await db.prepare(`
    SELECT id, user_id, storage_key, original_filename, safe_filename, content_type,
           size_bytes, source, status, created_at, updated_at, deleted_at
    FROM user_files
    WHERE user_id = ?1 AND id = ?2 AND status = 'active'
  `).bind(user_id, file_id).first();
  return row || null;
}

function normalize_source(value) {
  return value === 'text' ? 'text' : 'upload';
}

function validate_upload_file(file, limits) {
  if (!file || typeof file === 'string' || !file.name) throw new Error('Upload a file using form field "file".');
  const size = Number(file.size);
  if (!Number.isFinite(size) || size <= 0) throw new Error('File must not be empty.');
  if (size > limits.max_file_bytes) throw new Error('File exceeds the single-file size limit.');
  return Math.trunc(size);
}

async function assert_quota(db, user_id, size_bytes, limits) {
  const [usage, global_usage] = await Promise.all([
    user_file_usage(db, user_id),
    global_file_usage(db),
  ]);
  if (usage.file_count >= limits.max_file_count) throw new Error('File count limit reached.');
  if (usage.used_bytes + size_bytes > limits.max_total_bytes) throw new Error('Storage quota exceeded.');
  if (limits.global_max_total_bytes && global_usage.used_bytes + size_bytes > limits.global_max_total_bytes) {
    throw new Error('Global file storage limit reached.');
  }
  return usage;
}

export async function create_user_file(db, bucket, user_id, file, { env = {}, source = 'upload', now = new Date() } = {}) {
  if (!bucket) throw new Error('File storage bucket is not configured.');
  const limits = my_files_limits(env);
  const size_bytes = validate_upload_file(file, limits);
  const normalized_source = normalize_source(source);
  await assert_quota(db, user_id, size_bytes, limits);

  const file_id = crypto.randomUUID();
  const force_txt = normalized_source === 'text';
  const original_filename = display_filename(file.name, { force_txt });
  const safe_filename = sanitize_filename(file.name, { force_txt });
  const content_type = String(file.type || '').trim() || 'application/octet-stream';
  const storage_key = storage_key_for({ user_id, file_id, safe_filename });
  const timestamp = now.toISOString();

  await bucket.put(storage_key, file.stream(), {
    httpMetadata: { contentType: content_type },
    customMetadata: {
      fileId: file_id,
      userId: user_id,
      originalFilename: original_filename,
      uploadedAt: timestamp,
      contentType: content_type,
    },
  });

  try {
    await db.prepare(`
      INSERT INTO user_files (
        id, user_id, storage_key, original_filename, safe_filename, content_type,
        size_bytes, source, status, created_at, updated_at, deleted_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'active', ?9, ?10, NULL)
    `).bind(
      file_id,
      user_id,
      storage_key,
      original_filename,
      safe_filename,
      content_type,
      size_bytes,
      normalized_source,
      timestamp,
      timestamp,
    ).run();
  } catch (error) {
    await bucket.delete(storage_key).catch(() => {});
    throw error;
  }

  return serialize_user_file({
    id: file_id,
    user_id,
    storage_key,
    original_filename,
    safe_filename,
    content_type,
    size_bytes,
    source: normalized_source,
    status: 'active',
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null,
  });
}

export async function mark_user_file_deleted(db, user_id, file_id, now = new Date()) {
  const timestamp = now.toISOString();
  await db.prepare(`
    UPDATE user_files
    SET status = 'deleted', deleted_at = ?1, updated_at = ?1
    WHERE user_id = ?2 AND id = ?3 AND status = 'active'
  `).bind(timestamp, user_id, file_id).run();
}

export function usage_payload(usage, limits) {
  return {
    used_bytes: Number(usage?.used_bytes || 0),
    max_bytes: limits.max_total_bytes,
    file_count: Number(usage?.file_count || 0),
    max_file_count: limits.max_file_count,
    max_file_bytes: limits.max_file_bytes,
    global_max_bytes: limits.global_max_total_bytes,
  };
}
