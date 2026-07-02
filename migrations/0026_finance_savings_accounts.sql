ALTER TABLE finance_accounts ADD COLUMN bank_account_type TEXT NOT NULL DEFAULT 'checking';

UPDATE finance_accounts
SET bank_account_type = 'checking'
WHERE is_bank_account = 1
  AND (bank_account_type IS NULL OR bank_account_type = '' OR bank_account_type NOT IN ('checking', 'savings'));

UPDATE finance_accounts
SET bank_account_type = 'checking'
WHERE bank_account_type IS NULL OR bank_account_type = '';

CREATE INDEX IF NOT EXISTS idx_finance_accounts_user_bank_type
  ON finance_accounts (user_id, is_bank_account, bank_account_type, is_archived);
