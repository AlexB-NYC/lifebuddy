CREATE TABLE IF NOT EXISTS fitness_exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fitness_exercises_user_normalized
ON fitness_exercises (user_id, normalized_name);

CREATE TABLE IF NOT EXISTS fitness_workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  notes TEXT,
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fitness_workouts_user
ON fitness_workouts (user_id);

CREATE INDEX IF NOT EXISTS idx_fitness_workouts_user_archived
ON fitness_workouts (user_id, archived_at);

CREATE TABLE IF NOT EXISTS fitness_workout_blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  block_type TEXT NOT NULL,
  name TEXT,
  repeat_count INTEGER NOT NULL DEFAULT 1,
  variation_mode TEXT NOT NULL DEFAULT 'repeat',
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fitness_workout_blocks_workout_position
ON fitness_workout_blocks (workout_id, position);

CREATE TABLE IF NOT EXISTS fitness_workout_block_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  block_id INTEGER NOT NULL,
  round_number INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL,
  exercise_id INTEGER NOT NULL,
  reps INTEGER,
  duration_seconds INTEGER,
  distance_value REAL,
  distance_unit TEXT,
  sets INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fitness_workout_block_items_block_round_position
ON fitness_workout_block_items (block_id, round_number, position);

CREATE INDEX IF NOT EXISTS idx_fitness_workout_block_items_exercise
ON fitness_workout_block_items (exercise_id);

CREATE TABLE IF NOT EXISTS fitness_scheduled_workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  workout_id INTEGER NOT NULL,
  scheduled_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  notes TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fitness_scheduled_workouts_user_date
ON fitness_scheduled_workouts (user_id, scheduled_date);

CREATE INDEX IF NOT EXISTS idx_fitness_scheduled_workouts_workout
ON fitness_scheduled_workouts (workout_id);

CREATE INDEX IF NOT EXISTS idx_fitness_scheduled_workouts_user_date_time
ON fitness_scheduled_workouts (user_id, scheduled_date, start_time);

INSERT OR IGNORE INTO fitness_exercises (user_id, name, normalized_name, is_default)
VALUES
  ('default', 'Heavy Bag', 'heavy bag', 1),
  ('default', 'Jump Rope', 'jump rope', 1),
  ('default', 'Bodyweight Squat', 'bodyweight squat', 1),
  ('default', 'Push-Up', 'push up', 1),
  ('default', 'Leg Raise', 'leg raise', 1),
  ('default', 'Crunch', 'crunch', 1),
  ('default', 'Dead Hang Pull-Up', 'dead hang pull up', 1),
  ('default', 'Squat', 'squat', 1),
  ('default', 'Deadlift', 'deadlift', 1),
  ('default', 'Bench Press', 'bench press', 1),
  ('default', 'Overhead Press', 'overhead press', 1),
  ('default', 'Pull-Up', 'pull up', 1),
  ('default', 'Bent-Over Row', 'bent over row', 1),
  ('default', 'Dumbbell Row', 'dumbbell row', 1),
  ('default', 'Lunge', 'lunge', 1),
  ('default', 'Romanian Deadlift', 'romanian deadlift', 1),
  ('default', 'Lat Pulldown', 'lat pulldown', 1),
  ('default', 'Biceps Curl', 'biceps curl', 1),
  ('default', 'Triceps Pushdown', 'triceps pushdown', 1),
  ('default', 'Plank', 'plank', 1),
  ('default', 'Sit-Up', 'sit up', 1),
  ('default', 'Calf Raise', 'calf raise', 1);
