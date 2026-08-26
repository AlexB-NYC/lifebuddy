ALTER TABLE knowledge_flash_cards
ADD COLUMN last_snooze_option TEXT;

-- Existing rows predate exact option tracking. Available cards remain Learning.
-- Active progressive snoozes map from their stored stage; the long stage is split
-- by remaining duration so current one-month and 90-day snoozes stay distinct.
UPDATE knowledge_flash_cards
SET last_snooze_option = CASE
  WHEN snoozed_forever = 1 THEN 'forever'
  WHEN snoozed_until IS NULL
    OR snoozed_until <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now') THEN NULL
  WHEN snooze_stage = 1 THEN '1_day'
  WHEN snooze_stage = 2 THEN '1_week'
  WHEN snooze_stage = 3
    AND snoozed_until > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+45 days') THEN '90_days'
  WHEN snooze_stage = 3 THEN '1_month'
  ELSE '1_day'
END;
