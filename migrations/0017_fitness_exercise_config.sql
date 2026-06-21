ALTER TABLE fitness_exercises
ADD COLUMN show_reps INTEGER NOT NULL DEFAULT 0;

ALTER TABLE fitness_exercises
ADD COLUMN show_duration INTEGER NOT NULL DEFAULT 0;

ALTER TABLE fitness_exercises
ADD COLUMN show_distance INTEGER NOT NULL DEFAULT 0;

ALTER TABLE fitness_exercises
ADD COLUMN show_sets INTEGER NOT NULL DEFAULT 0;

ALTER TABLE fitness_exercises
ADD COLUMN default_reps INTEGER;

ALTER TABLE fitness_exercises
ADD COLUMN default_duration_seconds INTEGER;

ALTER TABLE fitness_exercises
ADD COLUMN default_distance_value REAL;

ALTER TABLE fitness_exercises
ADD COLUMN default_distance_unit TEXT NOT NULL DEFAULT 'km';

ALTER TABLE fitness_exercises
ADD COLUMN default_sets INTEGER NOT NULL DEFAULT 1;

DELETE FROM fitness_exercises
WHERE user_id = 'default'
  AND COALESCE(is_default, 0) = 1
  AND NOT EXISTS (
    SELECT 1
    FROM fitness_workout_block_items
    WHERE fitness_workout_block_items.exercise_id = fitness_exercises.id
  );
