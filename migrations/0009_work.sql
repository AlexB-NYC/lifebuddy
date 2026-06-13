CREATE TABLE IF NOT EXISTS work_employers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  location TEXT,
  notes TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_shift_templates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  employer_id TEXT NOT NULL,
  title TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  weekdays_json TEXT NOT NULL,
  notes TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_shift_skips (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  shift_template_id TEXT NOT NULL,
  occurrence_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, shift_template_id, occurrence_date)
);

CREATE INDEX IF NOT EXISTS idx_work_employers_user
  ON work_employers (user_id, is_archived, name);

CREATE INDEX IF NOT EXISTS idx_work_shift_templates_user
  ON work_shift_templates (user_id, is_archived, start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_work_shift_templates_employer
  ON work_shift_templates (user_id, employer_id);

CREATE INDEX IF NOT EXISTS idx_work_shift_skips_template
  ON work_shift_skips (user_id, shift_template_id, occurrence_date);
