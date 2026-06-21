CREATE TABLE IF NOT EXISTS platform_operation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  request_id TEXT,
  level TEXT NOT NULL DEFAULT 'info',
  source TEXT NOT NULL,
  operation TEXT NOT NULL,
  message TEXT NOT NULL,
  user_id TEXT,
  details_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_platform_operation_logs_created_at
  ON platform_operation_logs(created_at);

CREATE INDEX IF NOT EXISTS idx_platform_operation_logs_request_id
  ON platform_operation_logs(request_id);

CREATE INDEX IF NOT EXISTS idx_platform_operation_logs_source_created_at
  ON platform_operation_logs(source, created_at);
