CREATE TABLE IF NOT EXISTS pending_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  provider TEXT NOT NULL,
  external_user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (provider, external_user_id, kind)
);

CREATE INDEX IF NOT EXISTS idx_pending_messages_user
ON pending_messages (user_id, provider, external_user_id);
