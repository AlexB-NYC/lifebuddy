-- The curriculum and generated problems live in code. Only learning state and
-- small attempt receipts (for retry-safe grading) are persisted.
CREATE TABLE knowledge_mathematics_progress (
  user_id TEXT NOT NULL DEFAULT 'default',
  subject TEXT NOT NULL,
  concept_id TEXT NOT NULL,
  category INTEGER NOT NULL DEFAULT 0 CHECK (category BETWEEN 0 AND 5),
  correct_streak INTEGER NOT NULL DEFAULT 0 CHECK (correct_streak BETWEEN 0 AND 2),
  incorrect_streak INTEGER NOT NULL DEFAULT 0 CHECK (incorrect_streak BETWEEN 0 AND 2),
  PRIMARY KEY (user_id, subject, concept_id)
);

CREATE TABLE knowledge_mathematics_subject_progress (
  user_id TEXT NOT NULL DEFAULT 'default',
  subject TEXT NOT NULL,
  unlocked_chapter INTEGER NOT NULL DEFAULT 1 CHECK (unlocked_chapter >= 1),
  PRIMARY KEY (user_id, subject)
);

CREATE TABLE knowledge_mathematics_attempts (
  user_id TEXT NOT NULL DEFAULT 'default',
  subject TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  concept_id TEXT NOT NULL,
  seed INTEGER NOT NULL CHECK (seed BETWEEN 0 AND 4294967295),
  result TEXT NOT NULL CHECK (result IN ('correct', 'incorrect')),
  PRIMARY KEY (user_id, subject, attempt_id)
);
