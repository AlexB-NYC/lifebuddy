DELETE FROM calendar_entries
WHERE id LIKE 'seed-cal-entry-%';

DELETE FROM calendar_days
WHERE id LIKE 'seed-cal-day-%';
