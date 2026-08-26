ALTER TABLE knowledge_flash_cards
ADD COLUMN last_snooze_option TEXT;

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
