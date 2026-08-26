UPDATE knowledge_flash_cards
SET last_snooze_option = CASE
  WHEN snooze_stage = 1 THEN '1_day'
  WHEN snooze_stage = 2 THEN '1_week'
  WHEN snooze_stage = 3 THEN '1_month'
  ELSE '1_day'
END
WHERE snoozed_forever = 0
  AND snoozed_until IS NOT NULL
  AND snoozed_until <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  AND last_snooze_option IS NULL;
