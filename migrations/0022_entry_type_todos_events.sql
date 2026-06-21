ALTER TABLE todos
  ADD COLUMN entry_type TEXT NOT NULL DEFAULT 'todo'
  CHECK (entry_type IN ('event', 'todo'));

CREATE INDEX IF NOT EXISTS idx_todos_user_entry_type_due
  ON todos (user_id, entry_type, due_date);
