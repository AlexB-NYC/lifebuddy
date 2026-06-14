CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT NOT NULL DEFAULT 'default',
  setting_key TEXT NOT NULL,
  setting_value TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, setting_key)
);

CREATE INDEX IF NOT EXISTS idx_user_settings_user_id
ON user_settings (user_id);
