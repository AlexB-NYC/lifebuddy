ALTER TABLE journal_entries
ADD COLUMN end_date TEXT;

CREATE INDEX IF NOT EXISTS idx_journal_user_end_date
  ON journal_entries (user_id, end_date)
  WHERE end_date IS NOT NULL;
