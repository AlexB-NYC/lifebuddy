CREATE TABLE work_shift_occurrence_overrides (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  shift_template_id TEXT NOT NULL,
  occurrence_date TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  employer_name TEXT NOT NULL,
  job_title TEXT,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, shift_template_id, occurrence_date),
  FOREIGN KEY (shift_template_id) REFERENCES work_shift_templates(id)
);

CREATE INDEX idx_work_shift_occurrence_overrides_effective_date
  ON work_shift_occurrence_overrides (user_id, effective_date, start_time);

CREATE INDEX idx_work_shift_occurrence_overrides_template
  ON work_shift_occurrence_overrides (user_id, shift_template_id, occurrence_date);
