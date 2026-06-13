const OPERATIONS = new Set(['create', 'update', 'delete', 'archive']);

function parse_json(value, fallback = null) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function stringify_json(value) {
  if (value === undefined || value === null) return null;
  return JSON.stringify(value);
}

function normalize_positive_int(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.trunc(number) : fallback;
}

export function normalize_sync_change(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: row.user_id || 'default',
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    operation: row.operation,
    changed_at: row.changed_at,
    record: parse_json(row.record_json, null),
    scope: parse_json(row.scope_json, null),
    source: row.source || 'api',
  };
}

export async function record_sync_change(db, change) {
  const operation = change.operation || 'update';
  if (!OPERATIONS.has(operation)) throw new Error('Invalid sync change operation.');
  const changed_at = change.changed_at || new Date().toISOString();
  await db.prepare(`
    INSERT INTO sync_changes (
      user_id, entity_type, entity_id, operation, changed_at, record_json, scope_json, source
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
  `).bind(
    change.user_id || 'default',
    change.entity_type,
    String(change.entity_id),
    operation,
    changed_at,
    stringify_json(change.record_json ?? change.record ?? null),
    stringify_json(change.scope_json ?? change.scope ?? null),
    change.source || 'api',
  ).run();
}

export async function list_sync_changes(db, { user_id, since_id = 0, since_at = null, limit = 500 }) {
  const safe_since_id = normalize_positive_int(since_id, 0);
  const safe_limit = Math.min(Math.max(normalize_positive_int(limit, 500), 1), 1000);
  if (!safe_since_id && since_at) {
    const result = await db.prepare(`
      SELECT id, user_id, entity_type, entity_id, operation, changed_at, record_json, scope_json, source
      FROM sync_changes
      WHERE user_id = ?1 AND changed_at > ?2
      ORDER BY id ASC
      LIMIT ?3
    `).bind(user_id || 'default', since_at, safe_limit).all();

    return (result.results || []).map(normalize_sync_change).filter(Boolean);
  }

  const result = await db.prepare(`
    SELECT id, user_id, entity_type, entity_id, operation, changed_at, record_json, scope_json, source
    FROM sync_changes
    WHERE user_id = ?1 AND id > ?2
    ORDER BY id ASC
    LIMIT ?3
  `).bind(user_id || 'default', safe_since_id, safe_limit).all();

  return (result.results || []).map(normalize_sync_change).filter(Boolean);
}

export async function latest_sync_cursor(db, user_id = 'default') {
  const row = await db.prepare(`
    SELECT id, changed_at
    FROM sync_changes
    WHERE user_id = ?1
    ORDER BY id DESC
    LIMIT 1
  `).bind(user_id).first();

  return {
    latest_change_id: row ? Number(row.id) : 0,
    latest_changed_at: row?.changed_at || null,
  };
}
