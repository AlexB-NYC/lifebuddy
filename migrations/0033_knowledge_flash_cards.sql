CREATE TABLE IF NOT EXISTS knowledge_flash_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL DEFAULT 'default',
  subject TEXT NOT NULL COLLATE NOCASE,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  snooze_stage INTEGER NOT NULL DEFAULT 0 CHECK (snooze_stage BETWEEN 0 AND 3),
  snoozed_until TEXT,
  snoozed_forever INTEGER NOT NULL DEFAULT 0 CHECK (snoozed_forever IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_knowledge_flash_cards_user_subject_available
  ON knowledge_flash_cards (user_id, subject, snoozed_forever, snoozed_until, id);
