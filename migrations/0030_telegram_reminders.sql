CREATE TABLE IF NOT EXISTS telegram_reminders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  lead_minutes INTEGER NOT NULL CHECK (lead_minutes >= 0),
  anchor_at TEXT,
  scheduled_at TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  delivery_state TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_state IN ('pending', 'sending', 'sent', 'failed', 'cancelled', 'expired')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  claimed_at TEXT,
  next_retry_at TEXT,
  sent_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_telegram_reminders_entity
  ON telegram_reminders (user_id, entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_telegram_reminders_due
  ON telegram_reminders (enabled, delivery_state, next_retry_at, scheduled_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_telegram_reminders_unique_active_lead
  ON telegram_reminders (user_id, entity_type, entity_id, lead_minutes)
  WHERE delivery_state != 'cancelled';
