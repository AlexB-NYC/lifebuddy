ALTER TABLE fitness_workout_block_items
ADD COLUMN reps_delta INTEGER;

ALTER TABLE fitness_workout_block_items
ADD COLUMN duration_delta_seconds INTEGER;

ALTER TABLE fitness_workout_block_items
ADD COLUMN distance_delta_value REAL;

ALTER TABLE fitness_exercises
ADD COLUMN show_delta INTEGER NOT NULL DEFAULT 0;

ALTER TABLE fitness_exercises
ADD COLUMN default_reps_delta INTEGER;

ALTER TABLE fitness_exercises
ADD COLUMN default_duration_delta_seconds INTEGER;

ALTER TABLE fitness_exercises
ADD COLUMN default_distance_delta_value REAL;
