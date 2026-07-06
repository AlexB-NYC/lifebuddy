PRAGMA foreign_keys = off;

CREATE TABLE journal_entries_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  kind TEXT NOT NULL DEFAULT 'entry',
  title TEXT NOT NULL,
  body TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'normal',
  entry_date TEXT,
  start_time TEXT,
  end_time TEXT,
  duration_minutes INTEGER,
  timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
  source TEXT NOT NULL DEFAULT 'web',
  raw_input TEXT,
  source_timezone TEXT,
  source_time_text TEXT,
  start_at TEXT,
  end_at TEXT,
  time_abstraction_id TEXT,
  time_abstraction_name TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  migrated_from_todo_id TEXT,
  entry_type TEXT NOT NULL DEFAULT 'event'
    CHECK (entry_type IN ('event', 'todo'))
);

INSERT INTO journal_entries_new (
  id, user_id, kind, title, body, status, priority, entry_date, start_time, end_time,
  duration_minutes, timezone, source, raw_input, source_timezone, source_time_text,
  start_at, end_at, time_abstraction_id, time_abstraction_name, created_at, updated_at,
  completed_at, migrated_from_todo_id, entry_type
)
SELECT
  id, user_id, kind, title, body, status, priority, entry_date, start_time, end_time,
  duration_minutes, timezone, source, raw_input, source_timezone, source_time_text,
  start_at, end_at, time_abstraction_id, time_abstraction_name, created_at, updated_at,
  completed_at, migrated_from_todo_id, entry_type
FROM journal_entries;

DROP TABLE journal_entries;
ALTER TABLE journal_entries_new RENAME TO journal_entries;

CREATE INDEX IF NOT EXISTS idx_journal_user_date
ON journal_entries (user_id, entry_date);

CREATE INDEX IF NOT EXISTS idx_journal_user_kind_date
ON journal_entries (user_id, kind, entry_date);

CREATE INDEX IF NOT EXISTS idx_journal_user_status_date
ON journal_entries (user_id, status, entry_date);

CREATE INDEX IF NOT EXISTS idx_journal_migrated_todo
ON journal_entries (migrated_from_todo_id);

CREATE INDEX IF NOT EXISTS idx_journal_user_entry_type_date
ON journal_entries (user_id, entry_type, entry_date);

PRAGMA foreign_keys = on;
