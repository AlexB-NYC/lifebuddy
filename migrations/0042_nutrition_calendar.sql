-- Old meals and logs have no recorded time. Keep them on their original day.
ALTER TABLE nutrition_meal_plans ADD COLUMN plan_time TEXT;
ALTER TABLE nutrition_log_entries ADD COLUMN entry_time TEXT;

-- A saved meal is an independent recipe. Scheduling it copies its food
-- snapshots into nutrition_meal_plan_items, with no link back to the recipe.
CREATE TABLE nutrition_meal_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'other')),
  notes TEXT,
  items_json TEXT NOT NULL CHECK (json_array_length(items_json) > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_nutrition_meal_templates_user_title
  ON nutrition_meal_templates(user_id, title COLLATE NOCASE);

-- Refresh calendars cached before existing nutrition entries appeared on them.
INSERT INTO sync_changes (user_id, entity_type, entity_id, operation, changed_at, scope_json, source)
SELECT user_id, 'nutrition', 'calendar', 'update', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
       '{"modules":["calendar"]}', 'migration'
FROM (
  SELECT user_id FROM nutrition_meal_plans
  UNION SELECT user_id FROM nutrition_log_entries
);
