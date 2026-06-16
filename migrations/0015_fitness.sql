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
ON fitness_workouts (user_id, archived_at, name);

CREATE TABLE IF NOT EXISTS fitness_workout_exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL,
  exercise_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  sets INTEGER NOT NULL,
  reps INTEGER NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fitness_workout_exercises_workout_position
ON fitness_workout_exercises (workout_id, position);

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
ON fitness_scheduled_workouts (user_id, scheduled_date, start_time);

CREATE INDEX IF NOT EXISTS idx_fitness_scheduled_workouts_workout
ON fitness_scheduled_workouts (workout_id);

INSERT OR IGNORE INTO fitness_exercises (user_id, name, normalized_name, is_default)
VALUES
  ('default', 'Squat', 'squat', 1),
  ('default', 'Deadlift', 'deadlift', 1),
  ('default', 'Bench Press', 'bench press', 1),
  ('default', 'Overhead Press', 'overhead press', 1),
  ('default', 'Pull-Up', 'pull up', 1),
  ('default', 'Push-Up', 'push up', 1),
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
