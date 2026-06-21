const LOG_LEVELS = new Set(['debug', 'info', 'warn', 'error']);
const SENSITIVE_KEY_PATTERN = /token|secret|authorization|cookie|password|api[_-]?key|access[_-]?key|bot[_-]?token/i;
const MAX_DETAILS_JSON_BYTES = 8192;
const MAX_STRING_LENGTH = 1200;
const MAX_DEPTH = 7;

function normalize_level(level) {
  const next = String(level || 'info').trim().toLowerCase();
  return LOG_LEVELS.has(next) ? next : 'info';
}

function clean_text(value, fallback = '') {
  const next = String(value ?? '').replace(/\s+/g, ' ').trim();
  return next || fallback;
}

function truncate_string(value) {
  const text = String(value ?? '');
  if (text.length <= MAX_STRING_LENGTH) return text;
  return `${text.slice(0, MAX_STRING_LENGTH)}... [truncated ${text.length - MAX_STRING_LENGTH} chars]`;
}

function sanitize_value(value, key = '', seen = new WeakSet(), depth = 0) {
  if (SENSITIVE_KEY_PATTERN.test(String(key || ''))) return '[REDACTED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return truncate_string(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'function' || typeof value === 'symbol') return `[${typeof value}]`;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (depth >= MAX_DEPTH) return '[Max depth reached]';
  if (typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => sanitize_value(item, key, seen, depth + 1));
  }

  const next = {};
  for (const [entry_key, entry_value] of Object.entries(value).slice(0, 100)) {
    next[entry_key] = sanitize_value(entry_value, entry_key, seen, depth + 1);
  }
  return next;
}

export function sanitize_platform_log_details(details) {
  if (details === undefined) return null;
  return sanitize_value(details);
}

function details_json(details) {
  if (details === undefined) return null;
  const sanitized = sanitize_platform_log_details(details);
  if (sanitized === null) return null;

  let serialized;
  try {
    serialized = JSON.stringify(sanitized);
  } catch {
    serialized = JSON.stringify({ serialization_error: true, value: String(sanitized) });
  }

  if (serialized.length <= MAX_DETAILS_JSON_BYTES) return serialized;
  return JSON.stringify({
    truncated: true,
    original_length: serialized.length,
    preview: serialized.slice(0, MAX_DETAILS_JSON_BYTES),
  });
}

function console_method(level) {
  if (level === 'error') return console.error;
  if (level === 'warn') return console.warn;
  return console.log;
}

function console_fallback(event, error = null) {
  const level = normalize_level(event?.level);
  const method = console_method(level);
  const payload = {
    request_id: event?.request_id || null,
    level,
    source: clean_text(event?.source, 'api'),
    operation: clean_text(event?.operation, 'platform.log'),
    message: clean_text(event?.message, 'Platform log event'),
    user_id: event?.user_id || null,
    details: sanitize_platform_log_details(event?.details),
    log_error: error ? String(error?.message || error) : undefined,
  };
  method('[platform-log]', payload);
}

export function create_request_id() {
  if (globalThis.crypto?.randomUUID) return `req_${globalThis.crypto.randomUUID()}`;
  return `req_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export async function log_platform_event(env = {}, event = {}) {
  const level = normalize_level(event.level);
  const row = {
    request_id: event.request_id || null,
    level,
    source: clean_text(event.source, 'api'),
    operation: clean_text(event.operation, 'platform.log'),
    message: clean_text(event.message, 'Platform log event'),
    user_id: event.user_id || null,
    details_json: details_json(event.details),
  };

  const db = env?.DB || env?.db || null;
  if (!db?.prepare) {
    console_fallback({ ...row, details: event.details });
    return null;
  }

  try {
    await db.prepare(`
      INSERT INTO platform_operation_logs (
        request_id, level, source, operation, message, user_id, details_json
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    `).bind(
      row.request_id,
      row.level,
      row.source,
      row.operation,
      row.message,
      row.user_id,
      row.details_json,
    ).run();
    return row;
  } catch (error) {
    console_fallback({ ...event, ...row }, error);
    return null;
  }
}

export function create_platform_logger(env = {}, base = {}) {
  return async (event = {}) => log_platform_event(env, {
    ...base,
    ...event,
    details: {
      ...(base.details || {}),
      ...(event.details || {}),
    },
  });
}

function parse_details(row) {
  if (!row.details_json) return { details: null };
  try {
    return { details: JSON.parse(row.details_json) };
  } catch (error) {
    return {
      details: null,
      details_text: row.details_json,
      details_parse_error: String(error?.message || error),
    };
  }
}

export function normalize_platform_log(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    created_at: row.created_at,
    request_id: row.request_id || null,
    level: normalize_level(row.level),
    source: row.source || 'api',
    operation: row.operation || '',
    message: row.message || '',
    user_id: row.user_id || null,
    ...parse_details(row),
  };
}

export async function list_platform_logs(db, filters = {}) {
  const clauses = [];
  const binds = [];
  const limit = Math.min(Math.max(Number(filters.limit) || 200, 1), 500);

  if (filters.after_id != null) {
    clauses.push(`id > ?${binds.length + 1}`);
    binds.push(Number(filters.after_id));
  }
  if (filters.source) {
    clauses.push(`source = ?${binds.length + 1}`);
    binds.push(String(filters.source));
  }
  if (filters.level) {
    clauses.push(`level = ?${binds.length + 1}`);
    binds.push(normalize_level(filters.level));
  }
  if (filters.request_id) {
    clauses.push(`request_id = ?${binds.length + 1}`);
    binds.push(String(filters.request_id));
  }
  if (filters.q) {
    const parameter = `%${String(filters.q).trim()}%`;
    clauses.push(`(message LIKE ?${binds.length + 1} OR operation LIKE ?${binds.length + 2} OR details_json LIKE ?${binds.length + 3})`);
    binds.push(parameter, parameter, parameter);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const order = filters.after_id != null ? 'ASC' : 'DESC';
  const result = await db.prepare(`
    SELECT id, created_at, request_id, level, source, operation, message, user_id, details_json
    FROM platform_operation_logs
    ${where}
    ORDER BY id ${order}
    LIMIT ?${binds.length + 1}
  `).bind(...binds, limit).all();

  const rows = (result.results || []).map(normalize_platform_log).filter(Boolean);
  return filters.after_id != null ? rows : rows.reverse();
}
