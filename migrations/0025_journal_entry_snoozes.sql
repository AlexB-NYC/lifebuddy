CREATE TABLE IF NOT EXISTS entry_snoozes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  snoozed_until TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(user_id, entity_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_entry_snoozes_user_until
  ON entry_snoozes(user_id, snoozed_until);

CREATE INDEX IF NOT EXISTS idx_entry_snoozes_entity
  ON entry_snoozes(user_id, entity_type, entity_id);
