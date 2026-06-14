ALTER TABLE work_employers
  ADD COLUMN job_title TEXT;

ALTER TABLE work_shift_templates
  ADD COLUMN job_title_override TEXT;

UPDATE work_shift_templates
SET job_title_override = title
WHERE title IS NOT NULL
  AND trim(title) != ''
  AND job_title_override IS NULL;
