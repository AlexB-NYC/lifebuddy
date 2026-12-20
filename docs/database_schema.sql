-- LifeBuddy D1 schema reference
-- Source: remote Cloudflare D1 database: lifebuddy_db
-- Generated: 2026-07-05
-- Updated through migration 0043_weight_entries.sql.
-- Method: Cloudflare D1 REST /query against sqlite_schema
-- Do not include production data in this file.
-- Regenerate after migrations that change database structure.

CREATE TABLE _cf_KV (
        key TEXT PRIMARY KEY,
        value BLOB
      ) WITHOUT ROWID;
CREATE TABLE auth_sessions (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL,   token_hash TEXT NOT NULL UNIQUE,   created_at TEXT NOT NULL,   last_seen_at TEXT NOT NULL,   expires_at TEXT NOT NULL,   revoked_at TEXT,   user_agent TEXT,   ip_hint TEXT );
CREATE TABLE calendar_days (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   date TEXT NOT NULL,   location TEXT,   lodging_name TEXT,   lodging_type TEXT,   notes TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   UNIQUE (user_id, date) );
CREATE TABLE calendar_entries (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   date TEXT NOT NULL,   kind TEXT NOT NULL,   title TEXT NOT NULL,   start_time TEXT,   end_time TEXT,   origin TEXT,   destination TEXT,   mode TEXT,   sort_order INTEGER NOT NULL DEFAULT 0,   details_json TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL );
CREATE TABLE calendar_time_abstractions (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   name TEXT NOT NULL,   aliases TEXT NOT NULL,   start_time TEXT NOT NULL,   duration_minutes INTEGER NOT NULL,   sort_order INTEGER NOT NULL DEFAULT 0,   is_builtin INTEGER NOT NULL DEFAULT 0,   is_enabled INTEGER NOT NULL DEFAULT 1,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   UNIQUE (user_id, name) );
CREATE TABLE d1_migrations(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE entry_snoozes (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL,   entity_type TEXT NOT NULL,   entity_id TEXT NOT NULL,   snoozed_until TEXT NOT NULL,   created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),   updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),   UNIQUE(user_id, entity_type, entity_id) );
CREATE TABLE finance_accounts (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   name TEXT NOT NULL,   account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'income', 'expense')),   currency TEXT NOT NULL DEFAULT 'USD',   initial_balance_cents INTEGER NOT NULL DEFAULT 0,   is_bank_account INTEGER NOT NULL DEFAULT 0,   is_default_bank_account INTEGER NOT NULL DEFAULT 0,   is_system INTEGER NOT NULL DEFAULT 0,   is_archived INTEGER NOT NULL DEFAULT 0,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL , bank_account_type TEXT NOT NULL DEFAULT 'checking');
CREATE TABLE finance_entry_edit_history (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   target_type TEXT NOT NULL CHECK (target_type IN ('journal_entry', 'recurring_occurrence')),   journal_entry_id TEXT,   recurring_entry_id TEXT,   occurrence_date TEXT,   edited_at TEXT NOT NULL,   note TEXT,   before_snapshot_json TEXT NOT NULL,   after_snapshot_json TEXT NOT NULL,   changed_fields_json TEXT NOT NULL,   FOREIGN KEY (journal_entry_id) REFERENCES finance_journal_entries(id),   FOREIGN KEY (recurring_entry_id) REFERENCES finance_recurring_templates(id) );
CREATE TABLE finance_journal_entries (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   entry_date TEXT NOT NULL,   description TEXT NOT NULL,   source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'telegram', 'api', 'recurring')),   raw_input TEXT,   recurring_template_id TEXT,   occurrence_date TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL );
CREATE TABLE finance_journal_lines (   id TEXT PRIMARY KEY,   entry_id TEXT NOT NULL,   account_id TEXT NOT NULL,   debit_cents INTEGER NOT NULL DEFAULT 0,   credit_cents INTEGER NOT NULL DEFAULT 0,   memo TEXT,   created_at TEXT NOT NULL,   FOREIGN KEY (entry_id) REFERENCES finance_journal_entries(id),   FOREIGN KEY (account_id) REFERENCES finance_accounts(id) );
CREATE TABLE finance_recurring_occurrence_overrides (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   recurring_entry_id TEXT NOT NULL,   occurrence_date TEXT NOT NULL,   journal_entry_id TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   UNIQUE (user_id, recurring_entry_id, occurrence_date),   FOREIGN KEY (recurring_entry_id) REFERENCES finance_recurring_templates(id),   FOREIGN KEY (journal_entry_id) REFERENCES finance_journal_entries(id) );
CREATE TABLE finance_recurring_skips (   id TEXT PRIMARY KEY,   recurring_template_id TEXT NOT NULL,   occurrence_date TEXT NOT NULL,   created_at TEXT NOT NULL,   UNIQUE (recurring_template_id, occurrence_date),   FOREIGN KEY (recurring_template_id) REFERENCES finance_recurring_templates(id) );
CREATE TABLE finance_recurring_templates (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   description TEXT NOT NULL,   start_date TEXT NOT NULL,   end_date TEXT,   frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'biweekly', 'monthly', 'yearly')),   interval INTEGER NOT NULL DEFAULT 1,   bank_account_id TEXT NOT NULL,   offset_account_id TEXT NOT NULL,   amount_cents INTEGER NOT NULL,   entry_kind TEXT NOT NULL CHECK (entry_kind IN ('expense', 'income')),   source TEXT NOT NULL DEFAULT 'web',   raw_input TEXT,   is_archived INTEGER NOT NULL DEFAULT 0,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL , monthly_days TEXT);
CREATE TABLE fitness_exercises (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL DEFAULT 'default',   name TEXT NOT NULL,   normalized_name TEXT NOT NULL,   is_default INTEGER NOT NULL DEFAULT 0,   created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,   updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP , show_reps INTEGER NOT NULL DEFAULT 0, show_duration INTEGER NOT NULL DEFAULT 0, show_distance INTEGER NOT NULL DEFAULT 0, show_sets INTEGER NOT NULL DEFAULT 0, default_reps INTEGER, default_duration_seconds INTEGER, default_distance_value REAL, default_distance_unit TEXT NOT NULL DEFAULT 'km', default_sets INTEGER NOT NULL DEFAULT 1, show_delta INTEGER NOT NULL DEFAULT 0, default_reps_delta INTEGER, default_duration_delta_seconds INTEGER, default_distance_delta_value REAL);
CREATE TABLE fitness_scheduled_workouts (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL,   workout_id INTEGER NOT NULL,   scheduled_date TEXT NOT NULL,   start_time TEXT NOT NULL,   duration_minutes INTEGER NOT NULL DEFAULT 60,   notes TEXT,   completed_at TEXT,   created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,   updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP );
CREATE TABLE fitness_workout_block_items (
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
, reps_delta INTEGER, duration_delta_seconds INTEGER, distance_delta_value REAL);
CREATE TABLE fitness_workout_blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  block_type TEXT NOT NULL,
  name TEXT,
  repeat_count INTEGER NOT NULL DEFAULT 1,
  variation_mode TEXT NOT NULL DEFAULT 'repeat',
  referenced_workout_id INTEGER,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE fitness_workout_exercises (   id INTEGER PRIMARY KEY AUTOINCREMENT,   workout_id INTEGER NOT NULL,   exercise_id INTEGER NOT NULL,   position INTEGER NOT NULL,   sets INTEGER NOT NULL,   reps INTEGER NOT NULL,   notes TEXT,   created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,   updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP );
CREATE TABLE fitness_workouts (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL,   name TEXT NOT NULL,   notes TEXT,   archived_at TEXT,   created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,   updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP );
CREATE TABLE journal_entries (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   kind TEXT NOT NULL DEFAULT 'entry',   title TEXT NOT NULL,   body TEXT,   status TEXT NOT NULL DEFAULT 'open',   priority TEXT NOT NULL DEFAULT 'normal',   entry_date TEXT,   start_time TEXT,   end_time TEXT,   duration_minutes INTEGER,   timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',   source TEXT NOT NULL DEFAULT 'web',   raw_input TEXT,   source_timezone TEXT,   start_at TEXT,   end_at TEXT,   time_abstraction_id TEXT,   time_abstraction_name TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   completed_at TEXT,   migrated_from_todo_id TEXT , entry_type TEXT NOT NULL DEFAULT 'event'   CHECK (entry_type IN ('event', 'todo')), end_date TEXT);
CREATE TABLE knowledge_flash_cards (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL DEFAULT 'default',   subject TEXT NOT NULL COLLATE NOCASE,   front TEXT NOT NULL,   back TEXT NOT NULL,   snooze_stage INTEGER NOT NULL DEFAULT 0 CHECK (snooze_stage BETWEEN 0 AND 3),   snoozed_until TEXT,   snoozed_forever INTEGER NOT NULL DEFAULT 0 CHECK (snoozed_forever IN (0, 1)), last_snooze_option TEXT, inverse_snooze_stage INTEGER NOT NULL DEFAULT 0 CHECK (inverse_snooze_stage BETWEEN 0 AND 3), inverse_snoozed_until TEXT, inverse_snoozed_forever INTEGER NOT NULL DEFAULT 0 CHECK (inverse_snoozed_forever IN (0, 1)), inverse_last_snooze_option TEXT, conjugations_unlocked INTEGER NOT NULL DEFAULT 0 CHECK (conjugations_unlocked IN (0, 1)), inverse_conjugations_unlocked INTEGER NOT NULL DEFAULT 0 CHECK (inverse_conjugations_unlocked IN (0, 1)) );
CREATE TABLE knowledge_spanish_conjugation_overrides (
  infinitive TEXT NOT NULL,
  tense TEXT NOT NULL,
  person TEXT NOT NULL,
  form TEXT NOT NULL,
  PRIMARY KEY (infinitive, tense, person)
);

CREATE TABLE knowledge_flash_card_conjugation_progress (
  flash_card_id INTEGER NOT NULL,
  tense TEXT NOT NULL,
  person TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('normal', 'inverse')),
  snooze_stage INTEGER NOT NULL DEFAULT 0 CHECK (snooze_stage BETWEEN 0 AND 3),
  snoozed_until TEXT,
  snoozed_forever INTEGER NOT NULL DEFAULT 0 CHECK (snoozed_forever IN (0, 1)),
  last_snooze_option TEXT,
  PRIMARY KEY (flash_card_id, tense, person, direction),
  FOREIGN KEY (flash_card_id) REFERENCES knowledge_flash_cards(id) ON DELETE CASCADE
);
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
CREATE TABLE nutrition_foods (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL DEFAULT 'default',   name TEXT NOT NULL,   normalized_name TEXT NOT NULL,   brand TEXT,   normalized_brand TEXT,   serving_amount REAL,   serving_unit TEXT,   calories REAL NOT NULL DEFAULT 0,   protein_g REAL NOT NULL DEFAULT 0,   carbs_g REAL NOT NULL DEFAULT 0,   fat_g REAL NOT NULL DEFAULT 0,   fiber_g REAL,   sugar_g REAL,   sodium_mg REAL,   notes TEXT,   source TEXT NOT NULL DEFAULT 'web',   archived_at TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL );
CREATE TABLE nutrition_log_entries (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL,   food_id INTEGER,   entry_date TEXT NOT NULL,   meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'other')),   food_name TEXT NOT NULL,   serving_quantity REAL NOT NULL DEFAULT 1,   serving_unit TEXT,   calories REAL NOT NULL DEFAULT 0,   protein_g REAL NOT NULL DEFAULT 0,   carbs_g REAL NOT NULL DEFAULT 0,   fat_g REAL NOT NULL DEFAULT 0,   fiber_g REAL,   sugar_g REAL,   sodium_mg REAL,   notes TEXT,   source TEXT NOT NULL DEFAULT 'web',   raw_input TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   entry_time TEXT,   FOREIGN KEY (food_id) REFERENCES nutrition_foods(id) );
CREATE TABLE nutrition_meal_plan_items (   id INTEGER PRIMARY KEY AUTOINCREMENT,   plan_id INTEGER NOT NULL,   food_id INTEGER,   position INTEGER NOT NULL DEFAULT 0,   food_name TEXT NOT NULL,   serving_quantity REAL NOT NULL DEFAULT 1,   serving_unit TEXT,   calories REAL NOT NULL DEFAULT 0,   protein_g REAL NOT NULL DEFAULT 0,   carbs_g REAL NOT NULL DEFAULT 0,   fat_g REAL NOT NULL DEFAULT 0,   fiber_g REAL,   sugar_g REAL,   sodium_mg REAL,   notes TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   FOREIGN KEY (plan_id) REFERENCES nutrition_meal_plans(id) ON DELETE CASCADE,   FOREIGN KEY (food_id) REFERENCES nutrition_foods(id) );
CREATE TABLE nutrition_meal_plans (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL,   plan_date TEXT NOT NULL,   meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'other')),   title TEXT NOT NULL,   notes TEXT,   status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'eaten', 'skipped')),   eaten_at TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   plan_time TEXT );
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
CREATE TABLE pending_messages (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   provider TEXT NOT NULL,   external_user_id TEXT NOT NULL,   kind TEXT NOT NULL,   payload TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   UNIQUE (provider, external_user_id, kind) );
CREATE TABLE platform_operation_logs (   id INTEGER PRIMARY KEY AUTOINCREMENT,   created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),   request_id TEXT,   level TEXT NOT NULL DEFAULT 'info',   source TEXT NOT NULL,   operation TEXT NOT NULL,   message TEXT NOT NULL,   user_id TEXT,   details_json TEXT );
CREATE TABLE processed_messages (   id TEXT PRIMARY KEY,   provider TEXT NOT NULL,   external_message_id TEXT NOT NULL,   processed_at TEXT NOT NULL,   UNIQUE (provider, external_message_id) );
CREATE TABLE sync_changes (   id INTEGER PRIMARY KEY AUTOINCREMENT,   user_id TEXT NOT NULL DEFAULT 'default',   entity_type TEXT NOT NULL,   entity_id TEXT NOT NULL,   operation TEXT NOT NULL CHECK (operation IN ('create', 'update', 'delete', 'archive')),   changed_at TEXT NOT NULL,   record_json TEXT,   scope_json TEXT,   source TEXT NOT NULL DEFAULT 'api' );
CREATE TABLE taggings (   user_id TEXT NOT NULL DEFAULT 'default',   tag_id TEXT NOT NULL,   entity_type TEXT NOT NULL,   entity_id TEXT NOT NULL,   created_at TEXT NOT NULL,   PRIMARY KEY (user_id, entity_type, entity_id, tag_id) );
CREATE TABLE tags (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   name TEXT NOT NULL,   slug TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   UNIQUE (user_id, slug) );
CREATE TABLE telegram_link_codes (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL,   code_hash TEXT NOT NULL UNIQUE,   created_at TEXT NOT NULL,   expires_at TEXT NOT NULL,   used_at TEXT );
CREATE TABLE todos (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   title TEXT NOT NULL,   notes TEXT,   status TEXT NOT NULL DEFAULT 'open',   priority TEXT NOT NULL DEFAULT 'normal',   due_date TEXT,   due_time TEXT,   timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',   source TEXT NOT NULL DEFAULT 'api',   raw_input TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   completed_at TEXT,   name TEXT NOT NULL,   description TEXT,   due_at TEXT,   do_at TEXT,   project TEXT,   completed INTEGER NOT NULL DEFAULT 0 , time_abstraction_id TEXT, time_abstraction_name TEXT, due_start_time TEXT, due_duration_minutes INTEGER);
CREATE TABLE user_files (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL,   storage_key TEXT NOT NULL UNIQUE,   original_filename TEXT NOT NULL,   safe_filename TEXT NOT NULL,   content_type TEXT NOT NULL,   size_bytes INTEGER NOT NULL,   source TEXT NOT NULL DEFAULT 'upload',   status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   deleted_at TEXT );
CREATE TABLE user_identities (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL,   provider TEXT NOT NULL,   external_user_id TEXT NOT NULL,   display_name TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   UNIQUE (provider, external_user_id) );
CREATE TABLE user_settings (   user_id TEXT NOT NULL DEFAULT 'default',   setting_key TEXT NOT NULL,   setting_value TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   PRIMARY KEY (user_id, setting_key) );
CREATE TABLE users (   id TEXT PRIMARY KEY,   email TEXT NOT NULL,   email_normalized TEXT NOT NULL UNIQUE,   password_hash TEXT NOT NULL,   password_algorithm TEXT NOT NULL,   password_params_json TEXT NOT NULL,   password_updated_at TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   last_login_at TEXT );
CREATE TABLE weight_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  weight_kg REAL NOT NULL CHECK (weight_kg > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE work_employers (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   name TEXT NOT NULL,   location TEXT,   notes TEXT,   is_archived INTEGER NOT NULL DEFAULT 0,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL , job_title TEXT);
CREATE TABLE work_shift_occurrence_overrides (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   shift_template_id TEXT NOT NULL,   occurrence_date TEXT NOT NULL,   effective_date TEXT NOT NULL,   employer_name TEXT NOT NULL,   job_title TEXT,   start_time TEXT NOT NULL,   end_time TEXT NOT NULL,   notes TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   UNIQUE (user_id, shift_template_id, occurrence_date),   FOREIGN KEY (shift_template_id) REFERENCES work_shift_templates(id) );
CREATE TABLE work_shift_skips (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   shift_template_id TEXT NOT NULL,   occurrence_date TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   UNIQUE (user_id, shift_template_id, occurrence_date) );
CREATE TABLE work_shift_templates (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   employer_id TEXT NOT NULL,   title TEXT,   start_date TEXT NOT NULL,   end_date TEXT,   start_time TEXT NOT NULL,   end_time TEXT NOT NULL,   weekdays_json TEXT NOT NULL,   notes TEXT,   is_archived INTEGER NOT NULL DEFAULT 0,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL , job_title_override TEXT);
CREATE INDEX idx_auth_sessions_token_hash ON auth_sessions (token_hash);
CREATE INDEX idx_auth_sessions_user ON auth_sessions (user_id, expires_at);
CREATE INDEX idx_calendar_days_user_date ON calendar_days (user_id, date);
CREATE INDEX idx_calendar_entries_user_date_sort ON calendar_entries (user_id, date, sort_order);
CREATE INDEX idx_calendar_entries_user_kind ON calendar_entries (user_id, kind);
CREATE INDEX idx_calendar_time_abstractions_user ON calendar_time_abstractions (user_id);
CREATE INDEX idx_calendar_time_abstractions_user_enabled ON calendar_time_abstractions (user_id, is_enabled, sort_order);
CREATE INDEX idx_calendar_time_abstractions_user_name ON calendar_time_abstractions (user_id, name);
CREATE INDEX idx_entry_snoozes_entity   ON entry_snoozes(user_id, entity_type, entity_id);
CREATE INDEX idx_entry_snoozes_user_until   ON entry_snoozes(user_id, snoozed_until);
CREATE INDEX idx_finance_accounts_user   ON finance_accounts (user_id);
CREATE INDEX idx_finance_accounts_user_archived   ON finance_accounts (user_id, is_archived);
CREATE INDEX idx_finance_accounts_user_bank   ON finance_accounts (user_id, is_bank_account);
CREATE INDEX idx_finance_accounts_user_bank_type   ON finance_accounts (user_id, is_bank_account, bank_account_type, is_archived);
CREATE INDEX idx_finance_accounts_user_default_bank   ON finance_accounts (user_id, is_default_bank_account);
CREATE INDEX idx_finance_entry_edit_history_journal   ON finance_entry_edit_history (journal_entry_id, edited_at);
CREATE INDEX idx_finance_entry_edit_history_recurring_occurrence   ON finance_entry_edit_history (recurring_entry_id, occurrence_date, edited_at);
CREATE INDEX idx_finance_entry_edit_history_user_time   ON finance_entry_edit_history (user_id, edited_at);
CREATE INDEX idx_finance_journal_entries_recurring_template   ON finance_journal_entries (recurring_template_id);
CREATE INDEX idx_finance_journal_entries_user_date   ON finance_journal_entries (user_id, entry_date);
CREATE INDEX idx_finance_journal_entries_user_source   ON finance_journal_entries (user_id, source);
CREATE INDEX idx_finance_journal_lines_account   ON finance_journal_lines (account_id);
CREATE INDEX idx_finance_journal_lines_entry   ON finance_journal_lines (entry_id);
CREATE INDEX idx_finance_recurring_occurrence_overrides_journal   ON finance_recurring_occurrence_overrides (journal_entry_id);
CREATE INDEX idx_finance_recurring_occurrence_overrides_occurrence   ON finance_recurring_occurrence_overrides (user_id, recurring_entry_id, occurrence_date);
CREATE INDEX idx_finance_recurring_skips_template   ON finance_recurring_skips (recurring_template_id, occurrence_date);
CREATE INDEX idx_finance_recurring_templates_date   ON finance_recurring_templates (user_id, start_date, end_date);
CREATE INDEX idx_finance_recurring_templates_user   ON finance_recurring_templates (user_id, is_archived);
CREATE UNIQUE INDEX idx_fitness_exercises_user_normalized ON fitness_exercises (user_id, normalized_name);
CREATE INDEX idx_fitness_scheduled_workouts_user_date ON fitness_scheduled_workouts (user_id, scheduled_date, start_time);
CREATE INDEX idx_fitness_scheduled_workouts_user_date_time
ON fitness_scheduled_workouts (user_id, scheduled_date, start_time);
CREATE INDEX idx_fitness_scheduled_workouts_workout ON fitness_scheduled_workouts (workout_id);
CREATE INDEX idx_fitness_workout_block_items_block_round_position
ON fitness_workout_block_items (block_id, round_number, position);
CREATE INDEX idx_fitness_workout_block_items_exercise
ON fitness_workout_block_items (exercise_id);
CREATE INDEX idx_fitness_workout_blocks_referenced_workout
ON fitness_workout_blocks (referenced_workout_id);
CREATE INDEX idx_fitness_workout_blocks_workout_position
ON fitness_workout_blocks (workout_id, position);
CREATE INDEX idx_fitness_workout_exercises_workout_position ON fitness_workout_exercises (workout_id, position);
CREATE INDEX idx_fitness_workouts_user ON fitness_workouts (user_id, archived_at, name);
CREATE INDEX idx_fitness_workouts_user_archived
ON fitness_workouts (user_id, archived_at);
CREATE INDEX idx_journal_migrated_todo ON journal_entries (migrated_from_todo_id);
CREATE INDEX idx_journal_user_date ON journal_entries (user_id, entry_date);
CREATE INDEX idx_journal_user_end_date ON journal_entries (user_id, end_date) WHERE end_date IS NOT NULL;
CREATE INDEX idx_journal_user_entry_type_date   ON journal_entries (user_id, entry_type, entry_date);
CREATE INDEX idx_journal_user_kind_date ON journal_entries (user_id, kind, entry_date);
CREATE INDEX idx_journal_user_status_date ON journal_entries (user_id, status, entry_date);
CREATE INDEX idx_knowledge_flash_cards_user_subject_available ON knowledge_flash_cards (user_id, subject, snoozed_forever, snoozed_until, id);
CREATE INDEX idx_knowledge_flash_cards_user_subject_inverse_available ON knowledge_flash_cards (user_id, subject, inverse_snoozed_forever, inverse_snoozed_until, id);
CREATE INDEX idx_nutrition_foods_user_archived_name   ON nutrition_foods(user_id, archived_at, normalized_name);
CREATE INDEX idx_nutrition_foods_user_name_brand   ON nutrition_foods(user_id, normalized_name, normalized_brand);
CREATE INDEX idx_nutrition_log_entries_user_date_meal   ON nutrition_log_entries(user_id, entry_date, meal_type);
CREATE INDEX idx_nutrition_log_entries_user_food   ON nutrition_log_entries(user_id, food_id);
CREATE INDEX idx_nutrition_meal_plan_items_plan_position   ON nutrition_meal_plan_items(plan_id, position);
CREATE INDEX idx_nutrition_meal_plans_user_date_meal_status   ON nutrition_meal_plans(user_id, plan_date, meal_type, status);
CREATE INDEX idx_nutrition_meal_templates_user_title
  ON nutrition_meal_templates(user_id, title COLLATE NOCASE);
CREATE INDEX idx_pending_messages_user ON pending_messages (user_id, provider, external_user_id);
CREATE INDEX idx_platform_operation_logs_created_at   ON platform_operation_logs(created_at);
CREATE INDEX idx_platform_operation_logs_request_id   ON platform_operation_logs(request_id);
CREATE INDEX idx_platform_operation_logs_source_created_at   ON platform_operation_logs(source, created_at);
CREATE INDEX idx_sync_changes_user_changed_at ON sync_changes (user_id, changed_at, id);
CREATE INDEX idx_sync_changes_user_entity ON sync_changes (user_id, entity_type, entity_id);
CREATE INDEX idx_sync_changes_user_id ON sync_changes (user_id, id);
CREATE INDEX idx_taggings_entity ON taggings (user_id, entity_type, entity_id);
CREATE INDEX idx_taggings_tag ON taggings (user_id, tag_id);
CREATE INDEX idx_tags_user_slug ON tags (user_id, slug);
CREATE INDEX idx_telegram_link_codes_hash ON telegram_link_codes (code_hash);
CREATE INDEX idx_telegram_link_codes_user ON telegram_link_codes (user_id, expires_at);
CREATE INDEX idx_todos_completed ON todos (completed);
CREATE INDEX idx_todos_do_at ON todos (do_at);
CREATE INDEX idx_todos_due_at ON todos (due_at);
CREATE INDEX idx_todos_project ON todos (project);
CREATE INDEX idx_todos_user_created ON todos (user_id, created_at);
CREATE INDEX idx_todos_user_due_start ON todos (user_id, due_date, due_start_time);
CREATE INDEX idx_todos_user_status_due ON todos (user_id, status, due_date);
CREATE INDEX idx_user_files_status_size ON user_files (status, size_bytes);
CREATE INDEX idx_user_files_user_status ON user_files (user_id, status);
CREATE INDEX idx_user_files_user_status_created ON user_files (user_id, status, created_at DESC);
CREATE INDEX idx_user_identities_user ON user_identities (user_id);
CREATE INDEX idx_user_settings_user_id ON user_settings (user_id);
CREATE INDEX idx_users_email_normalized ON users (email_normalized);
CREATE INDEX idx_weight_entries_user_date ON weight_entries (user_id, entry_date);
CREATE INDEX idx_work_employers_user   ON work_employers (user_id, is_archived, name);
CREATE INDEX idx_work_shift_occurrence_overrides_effective_date   ON work_shift_occurrence_overrides (user_id, effective_date, start_time);
CREATE INDEX idx_work_shift_occurrence_overrides_template   ON work_shift_occurrence_overrides (user_id, shift_template_id, occurrence_date);
CREATE INDEX idx_work_shift_skips_template   ON work_shift_skips (user_id, shift_template_id, occurrence_date);
CREATE INDEX idx_work_shift_templates_employer   ON work_shift_templates (user_id, employer_id);
CREATE INDEX idx_work_shift_templates_user   ON work_shift_templates (user_id, is_archived, start_date, end_date);
CREATE TABLE telegram_reminders (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL DEFAULT 'default',   entity_type TEXT NOT NULL,   entity_id TEXT NOT NULL,   lead_minutes INTEGER NOT NULL CHECK (lead_minutes >= 0),   anchor_at TEXT,   scheduled_at TEXT,   enabled INTEGER NOT NULL DEFAULT 1,   delivery_state TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_state IN ('pending', 'sending', 'sent', 'failed', 'cancelled', 'expired')),   attempt_count INTEGER NOT NULL DEFAULT 0,   claimed_at TEXT,   next_retry_at TEXT,   sent_at TEXT,   last_error TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL );
CREATE INDEX idx_telegram_reminders_entity ON telegram_reminders (user_id, entity_type, entity_id);
CREATE INDEX idx_telegram_reminders_due ON telegram_reminders (enabled, delivery_state, next_retry_at, scheduled_at);
CREATE UNIQUE INDEX idx_telegram_reminders_unique_active_lead ON telegram_reminders (user_id, entity_type, entity_id, lead_minutes) WHERE delivery_state != 'cancelled';
