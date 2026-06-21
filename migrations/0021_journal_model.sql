CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  kind TEXT NOT NULL DEFAULT 'entry',
  title TEXT NOT NULL,
  body TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'normal',
  entry_date TEXT NOT NULL,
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
  migrated_from_todo_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_journal_user_date
ON journal_entries (user_id, entry_date);

CREATE INDEX IF NOT EXISTS idx_journal_user_kind_date
ON journal_entries (user_id, kind, entry_date);

CREATE INDEX IF NOT EXISTS idx_journal_user_status_date
ON journal_entries (user_id, status, entry_date);

CREATE INDEX IF NOT EXISTS idx_journal_migrated_todo
ON journal_entries (migrated_from_todo_id);

INSERT OR IGNORE INTO journal_entries (
  id, user_id, kind, title, body, status, priority, entry_date, start_time, end_time,
  duration_minutes, timezone, source, raw_input, source_timezone, source_time_text,
  start_at, end_at, time_abstraction_id, time_abstraction_name, created_at, updated_at,
  completed_at, migrated_from_todo_id
)
SELECT
  id,
  user_id,
  'entry',
  title,
  notes,
  status,
  priority,
  COALESCE(due_date, substr(COALESCE(due_at, do_at, created_at), 1, 10)),
  COALESCE(due_start_time, due_time),
  NULL,
  due_duration_minutes,
  timezone,
  source,
  raw_input,
  NULL,
  due_time,
  COALESCE(due_at, do_at),
  NULL,
  time_abstraction_id,
  time_abstraction_name,
  created_at,
  updated_at,
  completed_at,
  id
FROM todos
WHERE COALESCE(due_date, substr(COALESCE(due_at, do_at, created_at), 1, 10)) IS NOT NULL;

UPDATE taggings
SET entity_type = 'journal_entry'
WHERE entity_type = 'todo'
  AND entity_id IN (SELECT migrated_from_todo_id FROM journal_entries WHERE migrated_from_todo_id IS NOT NULL);
