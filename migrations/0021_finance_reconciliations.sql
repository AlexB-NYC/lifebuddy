ALTER TABLE finance_journal_entries
  ADD COLUMN entry_kind TEXT;

CREATE INDEX IF NOT EXISTS idx_finance_journal_entries_user_kind_date
  ON finance_journal_entries (user_id, entry_kind, entry_date);
