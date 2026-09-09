-- Keep normal progress intact; inverse practice starts independently in Learning.
ALTER TABLE knowledge_flash_cards ADD COLUMN inverse_snooze_stage INTEGER NOT NULL DEFAULT 0 CHECK (inverse_snooze_stage BETWEEN 0 AND 3);
ALTER TABLE knowledge_flash_cards ADD COLUMN inverse_snoozed_until TEXT;
ALTER TABLE knowledge_flash_cards ADD COLUMN inverse_snoozed_forever INTEGER NOT NULL DEFAULT 0 CHECK (inverse_snoozed_forever IN (0, 1));
ALTER TABLE knowledge_flash_cards ADD COLUMN inverse_last_snooze_option TEXT;

CREATE INDEX idx_knowledge_flash_cards_user_subject_inverse_available
  ON knowledge_flash_cards (user_id, subject, inverse_snoozed_forever, inverse_snoozed_until, id);
