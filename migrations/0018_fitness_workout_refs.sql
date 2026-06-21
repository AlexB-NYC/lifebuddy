ALTER TABLE fitness_workout_blocks
ADD COLUMN referenced_workout_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_fitness_workout_blocks_referenced_workout
ON fitness_workout_blocks (referenced_workout_id);
