CREATE TABLE IF NOT EXISTS nutrition_foods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  brand TEXT,
  normalized_brand TEXT,
  serving_amount REAL,
  serving_unit TEXT,
  calories REAL NOT NULL DEFAULT 0,
  protein_g REAL NOT NULL DEFAULT 0,
  carbs_g REAL NOT NULL DEFAULT 0,
  fat_g REAL NOT NULL DEFAULT 0,
  fiber_g REAL,
  sugar_g REAL,
  sodium_mg REAL,
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'web',
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nutrition_foods_user_archived_name
  ON nutrition_foods(user_id, archived_at, normalized_name);

CREATE INDEX IF NOT EXISTS idx_nutrition_foods_user_name_brand
  ON nutrition_foods(user_id, normalized_name, normalized_brand);

CREATE TABLE IF NOT EXISTS nutrition_log_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  food_id INTEGER,
  entry_date TEXT NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'other')),
  food_name TEXT NOT NULL,
  serving_quantity REAL NOT NULL DEFAULT 1,
  serving_unit TEXT,
  calories REAL NOT NULL DEFAULT 0,
  protein_g REAL NOT NULL DEFAULT 0,
  carbs_g REAL NOT NULL DEFAULT 0,
  fat_g REAL NOT NULL DEFAULT 0,
  fiber_g REAL,
  sugar_g REAL,
  sodium_mg REAL,
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'web',
  raw_input TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (food_id) REFERENCES nutrition_foods(id)
);

CREATE INDEX IF NOT EXISTS idx_nutrition_log_entries_user_date_meal
  ON nutrition_log_entries(user_id, entry_date, meal_type);

CREATE INDEX IF NOT EXISTS idx_nutrition_log_entries_user_food
  ON nutrition_log_entries(user_id, food_id);

CREATE TABLE IF NOT EXISTS nutrition_meal_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  plan_date TEXT NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'other')),
  title TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'eaten', 'skipped')),
  eaten_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nutrition_meal_plans_user_date_meal_status
  ON nutrition_meal_plans(user_id, plan_date, meal_type, status);

CREATE TABLE IF NOT EXISTS nutrition_meal_plan_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id INTEGER NOT NULL,
  food_id INTEGER,
  position INTEGER NOT NULL DEFAULT 0,
  food_name TEXT NOT NULL,
  serving_quantity REAL NOT NULL DEFAULT 1,
  serving_unit TEXT,
  calories REAL NOT NULL DEFAULT 0,
  protein_g REAL NOT NULL DEFAULT 0,
  carbs_g REAL NOT NULL DEFAULT 0,
  fat_g REAL NOT NULL DEFAULT 0,
  fiber_g REAL,
  sugar_g REAL,
  sodium_mg REAL,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (plan_id) REFERENCES nutrition_meal_plans(id) ON DELETE CASCADE,
  FOREIGN KEY (food_id) REFERENCES nutrition_foods(id)
);

CREATE INDEX IF NOT EXISTS idx_nutrition_meal_plan_items_plan_position
  ON nutrition_meal_plan_items(plan_id, position);
