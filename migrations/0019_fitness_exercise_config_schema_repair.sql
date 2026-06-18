-- Fitness exercise config columns are introduced by 0017_fitness_exercise_config.sql.
-- This marker migration records the schema repair follow-up without duplicating
-- ADD COLUMN statements that would fail on databases where 0017 already ran.
--
-- Runtime code also checks PRAGMA table_info(fitness_exercises) and adds only
-- missing config columns before selecting exercise config fields. That covers
-- D1 databases whose migration history and actual table shape drifted.
SELECT 1;
