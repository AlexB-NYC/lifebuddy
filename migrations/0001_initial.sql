CREATE TABLE IF NOT EXISTS todos (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  due_at TEXT,
  do_at TEXT,
  project TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos (completed);
CREATE INDEX IF NOT EXISTS idx_todos_due_at ON todos (due_at);
CREATE INDEX IF NOT EXISTS idx_todos_do_at ON todos (do_at);
CREATE INDEX IF NOT EXISTS idx_todos_project ON todos (project);
