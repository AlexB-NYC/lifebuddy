CREATE TABLE fitness_workout_block_items_new (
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

INSERT INTO fitness_workout_block_items_new (
  id,
  block_id,
  round_number,
  position,
  exercise_id,
  reps,
  duration_seconds,
  distance_value,
  distance_unit,
  sets,
  notes,
  created_at,
  updated_at
)
SELECT
  id,
  block_id,
  round_number,
  position,
  exercise_id,
  CASE WHEN target_type = 'reps' THEN target_value ELSE NULL END,
  CASE WHEN target_type = 'duration' THEN target_value ELSE NULL END,
  NULL,
  NULL,
  sets,
  notes,
  created_at,
  updated_at
FROM fitness_workout_block_items;

DROP TABLE fitness_workout_block_items;

ALTER TABLE fitness_workout_block_items_new
RENAME TO fitness_workout_block_items;

CREATE INDEX IF NOT EXISTS idx_fitness_workout_block_items_block_round_position
ON fitness_workout_block_items (block_id, round_number, position);

CREATE INDEX IF NOT EXISTS idx_fitness_workout_block_items_exercise
ON fitness_workout_block_items (exercise_id);
