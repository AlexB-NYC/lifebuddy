CREATE TABLE IF NOT EXISTS calendar_days (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  date TEXT NOT NULL,
  location TEXT,
  lodging_name TEXT,
  lodging_type TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, date)
);

CREATE TABLE IF NOT EXISTS calendar_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  date TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  origin TEXT,
  destination TEXT,
  mode TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  details_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_calendar_days_user_date
ON calendar_days (user_id, date);

CREATE INDEX IF NOT EXISTS idx_calendar_entries_user_date_sort
ON calendar_entries (user_id, date, sort_order);

CREATE INDEX IF NOT EXISTS idx_calendar_entries_user_kind
ON calendar_entries (user_id, kind);

INSERT OR IGNORE INTO calendar_days
  (id, user_id, date, location, lodging_name, lodging_type, notes, created_at, updated_at)
VALUES
  ('seed-cal-day-2026-06-08', 'default', '2026-06-08', NULL, NULL, NULL, 'Admin and prep day before travel.', '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-09', 'default', '2026-06-09', 'Hanoi', 'Achie Home - Old Quarter', 'hotel', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-10', 'default', '2026-06-10', 'Hanoi', 'SE3 Sleeper Train', 'transport', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-11', 'default', '2026-06-11', 'Hue', 'Purple Hue Central Hub', 'hotel', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-12', 'default', '2026-06-12', 'Da Nang to Ho Chi Minh City', 'SE7 Train', 'transport', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-13', 'default', '2026-06-13', 'Da Nang to Ho Chi Minh City', 'SE1 Sleeper Train', 'transport', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-14', 'default', '2026-06-14', 'Ho Chi Minh City', 'The Rice 191 Bui Vien Hotel', 'hotel', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-15', 'default', '2026-06-15', 'Ho Chi Minh City', NULL, NULL, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-16', 'default', '2026-06-16', 'Sydney', 'The Capsule Hotel, Sydney', 'capsule', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-17', 'default', '2026-06-17', 'Auckland', 'Goodview Hotel, Auckland', 'hotel', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-18', 'default', '2026-06-18', 'Auckland', 'Goodview Hotel, Auckland', 'hotel', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-day-2026-06-19', 'default', '2026-06-19', 'Auckland', 'Goodview Hotel, Auckland', 'hotel', NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z');

INSERT OR IGNORE INTO calendar_entries
  (id, user_id, date, kind, title, start_time, end_time, origin, destination, mode, sort_order, details_json, created_at, updated_at)
VALUES
  ('seed-cal-entry-2026-06-08-1', 'default', '2026-06-08', 'activity', 'Fozzie goes to sitter', NULL, NULL, NULL, NULL, NULL, 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-09-1', 'default', '2026-06-09', 'transport', 'Flight to Hanoi', '06:55', '08:45', 'Bangkok', 'Hanoi', 'flight', 10, '{"confirmation":"sample"}', '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-09-2', 'default', '2026-06-09', 'lodging', 'Achie Home - Old Quarter', NULL, NULL, NULL, NULL, NULL, 20, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-10-1', 'default', '2026-06-10', 'transport', 'Sleeper train to Hue', '19:20', '09:00 +1', 'Hanoi', 'Hue', 'train', 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-10-2', 'default', '2026-06-10', 'lodging', 'SE3 Sleeper Train', NULL, NULL, NULL, NULL, NULL, 20, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-11-1', 'default', '2026-06-11', 'lodging', 'Purple Hue Central Hub', NULL, NULL, NULL, NULL, NULL, 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-12-1', 'default', '2026-06-12', 'transport', 'Train Hue to Da Nang', '07:05', '10:10', 'Hue', 'Da Nang', 'train', 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-12-2', 'default', '2026-06-12', 'transport', 'Train Da Nang to Dieu Tri', '23:03', '04:50 +1', 'Da Nang', 'Dieu Tri', 'train', 20, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-13-1', 'default', '2026-06-13', 'transport', 'Train Dieu Tri to Ho Chi Minh City', '17:52', '06:50 +1', 'Dieu Tri', 'Ho Chi Minh City', 'train', 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-14-1', 'default', '2026-06-14', 'lodging', 'The Rice 191 Bui Vien Hotel', NULL, NULL, NULL, NULL, NULL, 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-15-1', 'default', '2026-06-15', 'transport', 'Flight to Sydney', '19:30', '08:00 +1', 'Ho Chi Minh City', 'Sydney', 'flight', 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-16-1', 'default', '2026-06-16', 'lodging', 'The Capsule Hotel, Sydney', NULL, NULL, NULL, NULL, NULL, 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-17-1', 'default', '2026-06-17', 'transport', 'Flight Sydney to Auckland', '09:00', '14:10', 'Sydney', 'Auckland', 'flight', 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-17-2', 'default', '2026-06-17', 'lodging', 'Goodview Hotel, Auckland', NULL, NULL, NULL, NULL, NULL, 20, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-18-1', 'default', '2026-06-18', 'activity', 'Hobbiton and Rotorua Tour', '06:00', '20:00', NULL, NULL, NULL, 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z'),
  ('seed-cal-entry-2026-06-19-1', 'default', '2026-06-19', 'activity', 'City Kickboxing training', '17:45', NULL, NULL, NULL, NULL, 10, NULL, '2026-06-01T00:00:00.000Z', '2026-06-01T00:00:00.000Z');
