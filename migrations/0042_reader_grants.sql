CREATE TABLE IF NOT EXISTS reader_grants (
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
);
CREATE INDEX IF NOT EXISTS idx_reader_grants_user ON reader_grants (user_id, created_at DESC);
