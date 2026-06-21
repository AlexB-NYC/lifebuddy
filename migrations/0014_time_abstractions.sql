CREATE TABLE IF NOT EXISTS calendar_time_abstractions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  aliases TEXT NOT NULL,
  start_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_builtin INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_calendar_time_abstractions_user
ON calendar_time_abstractions (user_id);

CREATE INDEX IF NOT EXISTS idx_calendar_time_abstractions_user_name
ON calendar_time_abstractions (user_id, name);

CREATE INDEX IF NOT EXISTS idx_calendar_time_abstractions_user_enabled
ON calendar_time_abstractions (user_id, is_enabled, sort_order);

ALTER TABLE todos ADD COLUMN time_abstraction_id TEXT;
ALTER TABLE todos ADD COLUMN time_abstraction_name TEXT;
ALTER TABLE todos ADD COLUMN due_start_time TEXT;
ALTER TABLE todos ADD COLUMN due_duration_minutes INTEGER;

CREATE INDEX IF NOT EXISTS idx_todos_user_due_start
ON todos (user_id, due_date, due_start_time);
