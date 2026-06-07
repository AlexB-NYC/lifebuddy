CREATE TABLE IF NOT EXISTS todos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  title TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'normal',
  due_date TEXT,
  due_time TEXT,
  timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
  source TEXT NOT NULL DEFAULT 'api',
  raw_input TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,

  -- Existing dashboard compatibility fields.
  name TEXT NOT NULL,
  description TEXT,
  due_at TEXT,
  do_at TEXT,
  project TEXT,
  completed INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_todos_user_status_due
ON todos (user_id, status, due_date);

CREATE INDEX IF NOT EXISTS idx_todos_user_created
ON todos (user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos (completed);
CREATE INDEX IF NOT EXISTS idx_todos_due_at ON todos (due_at);
CREATE INDEX IF NOT EXISTS idx_todos_do_at ON todos (do_at);
CREATE INDEX IF NOT EXISTS idx_todos_project ON todos (project);

CREATE TABLE IF NOT EXISTS user_identities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  external_user_id TEXT NOT NULL,
  display_name TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (provider, external_user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_identities_user
ON user_identities (user_id);

CREATE TABLE IF NOT EXISTS processed_messages (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  external_message_id TEXT NOT NULL,
  processed_at TEXT NOT NULL,
  UNIQUE (provider, external_message_id)
);
