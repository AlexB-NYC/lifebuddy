CREATE TABLE IF NOT EXISTS finance_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'income', 'expense')),
  currency TEXT NOT NULL DEFAULT 'USD',
  initial_balance_cents INTEGER NOT NULL DEFAULT 0,
  is_bank_account INTEGER NOT NULL DEFAULT 0,
  is_default_bank_account INTEGER NOT NULL DEFAULT 0,
  is_system INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finance_accounts_user
  ON finance_accounts (user_id);

CREATE INDEX IF NOT EXISTS idx_finance_accounts_user_bank
  ON finance_accounts (user_id, is_bank_account);

CREATE INDEX IF NOT EXISTS idx_finance_accounts_user_default_bank
  ON finance_accounts (user_id, is_default_bank_account);

CREATE INDEX IF NOT EXISTS idx_finance_accounts_user_archived
  ON finance_accounts (user_id, is_archived);

CREATE TABLE IF NOT EXISTS finance_journal_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  entry_date TEXT NOT NULL,
  description TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'telegram', 'api', 'recurring')),
  raw_input TEXT,
  recurring_template_id TEXT,
  occurrence_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finance_journal_entries_user_date
  ON finance_journal_entries (user_id, entry_date);

CREATE INDEX IF NOT EXISTS idx_finance_journal_entries_user_source
  ON finance_journal_entries (user_id, source);

CREATE INDEX IF NOT EXISTS idx_finance_journal_entries_recurring_template
  ON finance_journal_entries (recurring_template_id);

CREATE TABLE IF NOT EXISTS finance_journal_lines (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  debit_cents INTEGER NOT NULL DEFAULT 0,
  credit_cents INTEGER NOT NULL DEFAULT 0,
  memo TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (entry_id) REFERENCES finance_journal_entries(id),
  FOREIGN KEY (account_id) REFERENCES finance_accounts(id)
);

CREATE INDEX IF NOT EXISTS idx_finance_journal_lines_entry
  ON finance_journal_lines (entry_id);

CREATE INDEX IF NOT EXISTS idx_finance_journal_lines_account
  ON finance_journal_lines (account_id);

CREATE TABLE IF NOT EXISTS finance_recurring_templates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  description TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'biweekly', 'monthly', 'yearly')),
  interval INTEGER NOT NULL DEFAULT 1,
  bank_account_id TEXT NOT NULL,
  offset_account_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  entry_kind TEXT NOT NULL CHECK (entry_kind IN ('expense', 'income')),
  source TEXT NOT NULL DEFAULT 'web',
  raw_input TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finance_recurring_templates_user
  ON finance_recurring_templates (user_id, is_archived);

CREATE INDEX IF NOT EXISTS idx_finance_recurring_templates_date
  ON finance_recurring_templates (user_id, start_date, end_date);

CREATE TABLE IF NOT EXISTS finance_recurring_skips (
  id TEXT PRIMARY KEY,
  recurring_template_id TEXT NOT NULL,
  occurrence_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (recurring_template_id, occurrence_date),
  FOREIGN KEY (recurring_template_id) REFERENCES finance_recurring_templates(id)
);

CREATE INDEX IF NOT EXISTS idx_finance_recurring_skips_template
  ON finance_recurring_skips (recurring_template_id, occurrence_date);
