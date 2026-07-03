CREATE TABLE IF NOT EXISTS finance_recurring_occurrence_overrides (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  recurring_entry_id TEXT NOT NULL,
  occurrence_date TEXT NOT NULL,
  journal_entry_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, recurring_entry_id, occurrence_date),
  FOREIGN KEY (recurring_entry_id) REFERENCES finance_recurring_templates(id),
  FOREIGN KEY (journal_entry_id) REFERENCES finance_journal_entries(id)
);

CREATE INDEX IF NOT EXISTS idx_finance_recurring_occurrence_overrides_occurrence
  ON finance_recurring_occurrence_overrides (user_id, recurring_entry_id, occurrence_date);

CREATE INDEX IF NOT EXISTS idx_finance_recurring_occurrence_overrides_journal
  ON finance_recurring_occurrence_overrides (journal_entry_id);

CREATE TABLE IF NOT EXISTS finance_entry_edit_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  target_type TEXT NOT NULL CHECK (target_type IN ('journal_entry', 'recurring_occurrence')),
  journal_entry_id TEXT,
  recurring_entry_id TEXT,
  occurrence_date TEXT,
  edited_at TEXT NOT NULL,
  note TEXT,
  before_snapshot_json TEXT NOT NULL,
  after_snapshot_json TEXT NOT NULL,
  changed_fields_json TEXT NOT NULL,
  FOREIGN KEY (journal_entry_id) REFERENCES finance_journal_entries(id),
  FOREIGN KEY (recurring_entry_id) REFERENCES finance_recurring_templates(id)
);

CREATE INDEX IF NOT EXISTS idx_finance_entry_edit_history_journal
  ON finance_entry_edit_history (journal_entry_id, edited_at);

CREATE INDEX IF NOT EXISTS idx_finance_entry_edit_history_recurring_occurrence
  ON finance_entry_edit_history (recurring_entry_id, occurrence_date, edited_at);

CREATE INDEX IF NOT EXISTS idx_finance_entry_edit_history_user_time
  ON finance_entry_edit_history (user_id, edited_at);
