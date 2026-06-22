ALTER TABLE journal_entries
  ADD COLUMN entry_type TEXT NOT NULL DEFAULT 'event'
  CHECK (entry_type IN ('event', 'todo'));

UPDATE journal_entries
SET entry_type = 'todo'
WHERE migrated_from_todo_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_journal_user_entry_type_date
  ON journal_entries (user_id, entry_type, entry_date);
