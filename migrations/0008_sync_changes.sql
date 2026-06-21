CREATE TABLE IF NOT EXISTS sync_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL DEFAULT 'default',
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('create', 'update', 'delete', 'archive')),
  changed_at TEXT NOT NULL,
  record_json TEXT,
  scope_json TEXT,
  source TEXT NOT NULL DEFAULT 'api'
);

CREATE INDEX IF NOT EXISTS idx_sync_changes_user_id
ON sync_changes (user_id, id);

CREATE INDEX IF NOT EXISTS idx_sync_changes_user_changed_at
ON sync_changes (user_id, changed_at, id);

CREATE INDEX IF NOT EXISTS idx_sync_changes_user_entity
ON sync_changes (user_id, entity_type, entity_id);
