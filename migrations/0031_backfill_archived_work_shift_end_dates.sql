-- Bound legacy archived work shift schedules at their archive timestamp date.
UPDATE work_shift_templates
SET end_date = substr(updated_at, 1, 10)
WHERE is_archived = 1
  AND updated_at IS NOT NULL
  AND length(updated_at) >= 10
  AND (end_date IS NULL OR end_date > substr(updated_at, 1, 10));
