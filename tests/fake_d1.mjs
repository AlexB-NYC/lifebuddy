import assert from 'node:assert/strict';

function todo_from_binds(values) {
  return {
    id: values[0],
    user_id: values[1],
    title: values[2],
    notes: values[3],
    status: values[4],
    priority: values[5],
    due_date: values[6],
    due_time: values[7],
    timezone: values[8],
    source: values[9],
    raw_input: values[10],
    created_at: values[11],
    updated_at: values[12],
    completed_at: values[13],
    name: values[14],
    description: values[15],
    due_at: values[16],
    do_at: values[17],
    project: values[18],
    completed: values[19],
    time_abstraction_id: values[20],
    time_abstraction_name: values[21],
    due_start_time: values[22],
    due_duration_minutes: values[23],
    entry_type: values[24] || 'todo',
  };
}

function sort_todos(todos) {
  return [...todos].sort((a, b) => {
    const due_a = a.due_date || '9999-99-99';
    const due_b = b.due_date || '9999-99-99';
    if (due_a !== due_b) return due_a.localeCompare(due_b);
    const time_a = a.due_start_time || a.due_time || '';
    const time_b = b.due_start_time || b.due_time || '';
    if (time_a !== time_b) return time_a.localeCompare(time_b);
    return String(a.created_at).localeCompare(String(b.created_at));
  });
}

function journal_entry_from_binds(values) {
  return {
    id: values[0],
    user_id: values[1],
    kind: values[2],
    title: values[3],
    body: values[4],
    status: values[5],
    priority: values[6],
    entry_date: values[7],
    start_time: values[8],
    end_time: values[9],
    duration_minutes: values[10],
    timezone: values[11],
    source: values[12],
    raw_input: values[13],
    source_timezone: values[14],
    start_at: values[15],
    end_at: values[16],
    time_abstraction_id: values[17],
    time_abstraction_name: values[18],
    created_at: values[19],
    updated_at: values[20],
    completed_at: values[21],
    migrated_from_todo_id: values[22],
    entry_type: values[23] || (values[22] ? 'todo' : 'event'),
    end_date: values[24] ?? null,
  };
}

function is_general_journal_todo(entry = {}) {
  return entry.kind === 'entry' && (entry.entry_type || 'event') === 'todo' && !entry.entry_date;
}

function compare_general_journal_todos(left, right) {
  const left_general = is_general_journal_todo(left);
  const right_general = is_general_journal_todo(right);
  if (left_general !== right_general) return left_general ? -1 : 1;
  if (!left_general) return null;
  const created = String(left.created_at || '').localeCompare(String(right.created_at || ''));
  return created || null;
}

function sort_journal_entries(entries) {
  return [...entries].sort((a, b) => {
    const general_order = compare_general_journal_todos(a, b);
    if (general_order !== null) return general_order;
    const date_a = a.entry_date || '9999-99-99';
    const date_b = b.entry_date || '9999-99-99';
    if (date_a !== date_b) return date_a.localeCompare(date_b);
    const time_a = a.start_time || '';
    const time_b = b.start_time || '';
    if (time_a !== time_b) return time_a.localeCompare(time_b);
    return String(a.created_at).localeCompare(String(b.created_at));
  });
}

function valid_hhmm(value) {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(value || ''));
}

function journal_feed_occurrence_ms(entry = {}) {
  if (entry.start_at && !valid_hhmm(entry.start_time)) {
    const parsed = Date.parse(entry.start_at);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (!entry.entry_date) return null;
  const time = valid_hhmm(entry.start_time) ? entry.start_time : '06:00';
  const [year, month, day] = String(entry.entry_date).split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const occurrence = new Date(year, month - 1, day, hour, minute, 0, 0);
  const ms = occurrence.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function sort_journal_feed_entries(entries) {
  return [...entries].sort((left, right) => {
    const general_order = compare_general_journal_todos(left, right);
    if (general_order !== null) return general_order;
    const left_occurrence = journal_feed_occurrence_ms(left);
    const right_occurrence = journal_feed_occurrence_ms(right);
    if ((left_occurrence !== null) !== (right_occurrence !== null)) return left_occurrence !== null ? -1 : 1;
    if (left_occurrence !== right_occurrence) return Number(right_occurrence || 0) - Number(left_occurrence || 0);
    const left_updated = Date.parse(left.updated_at || '') || 0;
    const right_updated = Date.parse(right.updated_at || '') || 0;
    if (left_updated !== right_updated) return right_updated - left_updated;
    const left_created = Date.parse(left.created_at || '') || 0;
    const right_created = Date.parse(right.created_at || '') || 0;
    if (left_created !== right_created) return right_created - left_created;
    return String(left.id || '').localeCompare(String(right.id || ''));
  });
}

function platform_log_from_binds(values, id) {
  return {
    id,
    created_at: new Date().toISOString(),
    request_id: values[0],
    level: values[1],
    source: values[2],
    operation: values[3],
    message: values[4],
    user_id: values[5],
    details_json: values[6],
  };
}

function nutrition_food_from_binds(values, id) {
  return {
    id,
    user_id: values[0],
    name: values[1],
    normalized_name: values[2],
    brand: values[3],
    normalized_brand: values[4],
    serving_amount: values[5],
    serving_unit: values[6],
    calories: values[7],
    protein_g: values[8],
    carbs_g: values[9],
    fat_g: values[10],
    fiber_g: values[11],
    sugar_g: values[12],
    sodium_mg: values[13],
    notes: values[14],
    source: values[15],
    archived_at: null,
    created_at: values[16],
    updated_at: values[17],
  };
}

function nutrition_log_entry_from_binds(values, id) {
  return {
    id,
    user_id: values[0],
    food_id: values[1],
    entry_date: values[2],
    meal_type: values[3],
    food_name: values[4],
    serving_quantity: values[5],
    serving_unit: values[6],
    calories: values[7],
    protein_g: values[8],
    carbs_g: values[9],
    fat_g: values[10],
    fiber_g: values[11],
    sugar_g: values[12],
    sodium_mg: values[13],
    notes: values[14],
    source: values[15],
    raw_input: values[16],
    created_at: values[17],
    updated_at: values[18],
    entry_time: values[19],
  };
}

function nutrition_meal_plan_from_binds(values, id) {
  return {
    id,
    user_id: values[0],
    plan_date: values[1],
    meal_type: values[2],
    title: values[3],
    notes: values[4],
    status: values[5],
    eaten_at: null,
    created_at: values[6],
    updated_at: values[7],
    plan_time: values[8],
  };
}

function sort_nutrition_foods(rows) {
  return [...rows].sort((left, right) => (
    String(left.normalized_name || '').localeCompare(String(right.normalized_name || ''))
    || String(left.normalized_brand || '').localeCompare(String(right.normalized_brand || ''))
    || Number(left.id) - Number(right.id)
  ));
}

function sort_nutrition_log_entries(rows) {
  return [...rows].sort((left, right) => (
    String(left.entry_date).localeCompare(String(right.entry_date))
    || String(left.meal_type).localeCompare(String(right.meal_type))
    || String(left.created_at).localeCompare(String(right.created_at))
    || Number(left.id) - Number(right.id)
  ));
}

function sort_nutrition_meal_plans(rows) {
  return [...rows].sort((left, right) => (
    String(left.plan_date).localeCompare(String(right.plan_date))
    || String(left.meal_type).localeCompare(String(right.meal_type))
    || String(left.created_at).localeCompare(String(right.created_at))
    || Number(left.id) - Number(right.id)
  ));
}

function time_abstraction_from_binds(values, is_builtin = false) {
  return {
    id: values[0],
    user_id: values[1],
    name: values[2],
    aliases: values[3],
    start_time: values[4],
    duration_minutes: values[5],
    sort_order: values[6],
    is_builtin: is_builtin ? 1 : 0,
    is_enabled: is_builtin ? 1 : values[7],
    created_at: is_builtin ? values[7] : values[8],
    updated_at: is_builtin ? values[8] : values[9],
  };
}

function finance_account_from_binds(values) {
  return {
    id: values[0],
    user_id: values[1],
    name: values[2],
    account_type: values[3],
    bank_account_type: values.length >= 13 ? values[4] : 'checking',
    currency: values.length >= 13 ? values[5] : values[4],
    initial_balance_cents: values.length >= 13 ? values[6] : values[5],
    is_bank_account: values.length >= 13 ? values[7] : values[6],
    is_default_bank_account: values.length >= 13 ? values[8] : values[7],
    is_system: values.length >= 13 ? values[9] : values[8],
    is_archived: values.length >= 13 ? values[10] : values[9],
    created_at: values.length >= 13 ? values[11] : values[10],
    updated_at: values.length >= 13 ? values[12] : values[11],
  };
}

function sort_finance_accounts(accounts) {
  return [...accounts].sort((left, right) => (
    Number(right.is_bank_account || 0) - Number(left.is_bank_account || 0)
    || Number(right.is_default_bank_account || 0) - Number(left.is_default_bank_account || 0)
    || Number(left.is_system || 0) - Number(right.is_system || 0)
    || String(left.name).localeCompare(String(right.name))
  ));
}

function sort_finance_entries(entries) {
  return [...entries].sort((left, right) => (
    String(left.entry_date).localeCompare(String(right.entry_date))
    || String(left.created_at).localeCompare(String(right.created_at))
  ));
}

function work_employer_from_binds(values) {
  return {
    id: values[0],
    user_id: values[1],
    name: values[2],
    job_title: values[3],
    location: values[4],
    notes: values[5],
    is_archived: values[6],
    created_at: values[7],
    updated_at: values[8],
  };
}

function work_shift_template_from_binds(values) {
  return {
    id: values[0],
    user_id: values[1],
    employer_id: values[2],
    title: values[3],
    job_title_override: values[4],
    start_date: values[5],
    end_date: values[6],
    start_time: values[7],
    end_time: values[8],
    weekdays_json: values[9],
    notes: values[10],
    is_archived: values[11],
    created_at: values[12],
    updated_at: values[13],
  };
}

function work_shift_occurrence_override_from_binds(values) {
  return {
    id: values[0],
    user_id: values[1],
    shift_template_id: values[2],
    occurrence_date: values[3],
    effective_date: values[4],
    employer_name: values[5],
    job_title: values[6],
    start_time: values[7],
    end_time: values[8],
    notes: values[9],
    created_at: values[10],
    updated_at: values[11],
  };
}

function fitness_exercise_from_binds(values, id) {
  if (values.length >= 18) {
    return {
      id,
      user_id: values[0],
      name: values[1],
      normalized_name: values[2],
      is_default: 0,
      show_reps: values[3],
      show_duration: values[4],
      show_distance: values[5],
      show_sets: values[6],
      show_delta: values[7],
      default_reps: values[8],
      default_duration_seconds: values[9],
      default_distance_value: values[10],
      default_distance_unit: values[11],
      default_sets: values[12],
      default_reps_delta: values[13],
      default_duration_delta_seconds: values[14],
      default_distance_delta_value: values[15],
      created_at: values[16],
      updated_at: values[17],
    };
  }
  return {
    id,
    user_id: values[0],
    name: values[1],
    normalized_name: values[2],
    is_default: values[3],
    show_reps: 0,
    show_duration: 0,
    show_distance: 0,
    show_sets: 0,
    show_delta: 0,
    default_reps: null,
    default_duration_seconds: null,
    default_distance_value: null,
    default_distance_unit: 'km',
    default_sets: 1,
    default_reps_delta: null,
    default_duration_delta_seconds: null,
    default_distance_delta_value: null,
    created_at: values[4],
    updated_at: values[5],
  };
}

const FITNESS_EXERCISE_BASE_COLUMNS = [
  'id',
  'user_id',
  'name',
  'normalized_name',
  'is_default',
  'created_at',
  'updated_at',
];

const FITNESS_EXERCISE_CONFIG_COLUMN_DEFAULTS = {
  show_reps: 0,
  show_duration: 0,
  show_distance: 0,
  show_sets: 0,
  show_delta: 0,
  default_reps: null,
  default_duration_seconds: null,
  default_distance_value: null,
  default_distance_unit: 'km',
  default_sets: 1,
  default_reps_delta: null,
  default_duration_delta_seconds: null,
  default_distance_delta_value: null,
};

const FITNESS_WORKOUT_BLOCK_ITEM_BASE_COLUMNS = [
  'id',
  'block_id',
  'round_number',
  'position',
  'exercise_id',
  'reps',
  'duration_seconds',
  'distance_value',
  'distance_unit',
  'sets',
  'notes',
  'created_at',
  'updated_at',
];

const FITNESS_WORKOUT_BLOCK_ITEM_DELTA_COLUMN_DEFAULTS = {
  reps_delta: null,
  duration_delta_seconds: null,
  distance_delta_value: null,
};

function fitness_workout_from_binds(values, id) {
  return {
    id,
    user_id: values[0],
    name: values[1],
    notes: values[2],
    archived_at: null,
    created_at: values[3],
    updated_at: values[4],
  };
}

function fitness_workout_block_from_binds(values, id) {
  if (values.length >= 10) {
    return {
      id,
      workout_id: values[0],
      position: values[1],
      block_type: values[2],
      name: values[3],
      repeat_count: values[4],
      variation_mode: values[5],
      referenced_workout_id: values[6],
      notes: values[7],
      created_at: values[8],
      updated_at: values[9],
    };
  }
  return {
    id,
    workout_id: values[0],
    position: values[1],
    block_type: values[2],
    name: values[3],
    repeat_count: values[4],
    variation_mode: values[5],
    referenced_workout_id: null,
    notes: values[6],
    created_at: values[7],
    updated_at: values[8],
  };
}

function fitness_workout_block_item_from_binds(values, id) {
  return {
    id,
    block_id: values[0],
    round_number: values[1],
    position: values[2],
    exercise_id: values[3],
    reps: values[4],
    duration_seconds: values[5],
    distance_value: values[6],
    distance_unit: values[7],
    reps_delta: values.length >= 15 ? values[8] : null,
    duration_delta_seconds: values.length >= 15 ? values[9] : null,
    distance_delta_value: values.length >= 15 ? values[10] : null,
    sets: values.length >= 15 ? values[11] : values[8],
    notes: values.length >= 15 ? values[12] : values[9],
    created_at: values.length >= 15 ? values[13] : values[10],
    updated_at: values.length >= 15 ? values[14] : values[11],
  };
}

function fitness_scheduled_workout_from_binds(values, id) {
  return {
    id,
    user_id: values[0],
    workout_id: values[1],
    scheduled_date: values[2],
    start_time: values[3],
    duration_minutes: values[4],
    notes: values[5],
    completed_at: null,
    created_at: values[6],
    updated_at: values[7],
  };
}

function user_file_from_binds(values) {
  return {
    id: values[0],
    user_id: values[1],
    storage_key: values[2],
    original_filename: values[3],
    safe_filename: values[4],
    content_type: values[5],
    size_bytes: values[6],
    source: values[7],
    status: 'active',
    created_at: values[8],
    updated_at: values[9],
    deleted_at: null,
  };
}

function user_from_binds(values) {
  return {
    id: values[0],
    email: values[1],
    email_normalized: values[2],
    password_hash: values[3],
    password_algorithm: values[4],
    password_params_json: values[5],
    password_updated_at: values[6],
    created_at: values[7],
    updated_at: values[8],
    last_login_at: values[9],
  };
}

function join_work_shift(db, template) {
  const employer = db.work_employers.get(template.employer_id);
  return {
    ...template,
    employer_name: employer?.name || null,
    employer_job_title: employer?.job_title || null,
    employer_location: employer?.location || null,
  };
}

function join_fitness_workout_block_item(db, row) {
  const block = db.fitness_workout_blocks.get(Number(row.block_id));
  const exercise = db.fitness_exercises.get(Number(row.exercise_id));
  return {
    ...row,
    workout_id: block?.workout_id || null,
    exercise_name: exercise?.name || null,
  };
}

function join_scheduled_fitness_workout(db, row) {
  const workout = db.fitness_workouts.get(Number(row.workout_id));
  return {
    ...row,
    workout_name: workout?.name || null,
    workout_notes: workout?.notes || null,
    workout_archived_at: workout?.archived_at || null,
    workout_created_at: workout?.created_at || null,
    workout_updated_at: workout?.updated_at || null,
  };
}

class FakeStatement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
    this.values = [];
  }

  bind(...values) {
    this.values = values;
    return this;
  }

  async run() {
    const normalized = this.sql.replace(/\s+/g, ' ').trim().toLowerCase();
    if (normalized.startsWith('update knowledge_flash_cards set snooze_stage =')) {
      const [
        user_id,
        card_id,
        snooze_stage,
        snoozed_until,
        snoozed_forever,
        last_snooze_option,
      ] = this.values;
      const card = this.db.knowledge_flash_cards.get(Number(card_id));
      if (card?.user_id === user_id) {
        Object.assign(card, {
          snooze_stage,
          snoozed_until,
          snoozed_forever,
          last_snooze_option,
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into todos')) {
      this.db.todos.set(this.values[0], todo_from_binds(this.values));
      return { success: true };
    }
    if (normalized.startsWith('insert into journal_entries')) {
      this.db.journal_entries.set(this.values[0], journal_entry_from_binds(this.values));
      return { success: true };
    }
    if (normalized.startsWith('insert into entry_snoozes')) {
      const [user_id, entity_type, entity_id, snoozed_until, created_at, updated_at] = this.values;
      const key = `${user_id}:${entity_type}:${entity_id}`;
      const current = this.db.entry_snoozes.get(key);
      this.db.entry_snoozes.set(key, {
        id: current?.id || this.db.next_entry_snooze_id++,
        user_id,
        entity_type,
        entity_id,
        snoozed_until,
        created_at: current?.created_at || created_at,
        updated_at,
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into platform_operation_logs')) {
      const id = this.db.next_platform_log_id++;
      this.db.platform_operation_logs.set(id, platform_log_from_binds(this.values, id));
      return { success: true };
    }
    if (normalized.startsWith('insert into nutrition_foods')) {
      const id = this.db.next_nutrition_food_id++;
      this.db.nutrition_foods.set(id, nutrition_food_from_binds(this.values, id));
      return { success: true, meta: { last_row_id: id } };
    }
    if (normalized.startsWith('update nutrition_foods set name =')) {
      const [
        user_id,
        food_id,
        name,
        normalized_name,
        brand,
        normalized_brand,
        serving_amount,
        serving_unit,
        calories,
        protein_g,
        carbs_g,
        fat_g,
        fiber_g,
        sugar_g,
        sodium_mg,
        notes,
        source,
        updated_at,
      ] = this.values;
      const food = this.db.nutrition_foods.get(Number(food_id));
      if (food && food.user_id === user_id) {
        Object.assign(food, {
          name,
          normalized_name,
          brand,
          normalized_brand,
          serving_amount,
          serving_unit,
          calories,
          protein_g,
          carbs_g,
          fat_g,
          fiber_g,
          sugar_g,
          sodium_mg,
          notes,
          source,
          updated_at,
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('update nutrition_foods set archived_at =')) {
      const [user_id, food_id, timestamp] = this.values;
      const food = this.db.nutrition_foods.get(Number(food_id));
      if (food && food.user_id === user_id) {
        food.archived_at = food.archived_at || timestamp;
        food.updated_at = timestamp;
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into nutrition_log_entries')) {
      const id = this.db.next_nutrition_log_entry_id++;
      this.db.nutrition_log_entries.set(id, nutrition_log_entry_from_binds(this.values, id));
      return { success: true, meta: { last_row_id: id } };
    }
    if (normalized.startsWith('update nutrition_log_entries set food_id =')) {
      const [
        user_id,
        entry_id,
        food_id,
        entry_date,
        meal_type,
        food_name,
        serving_quantity,
        serving_unit,
        calories,
        protein_g,
        carbs_g,
        fat_g,
        fiber_g,
        sugar_g,
        sodium_mg,
        notes,
        source,
        raw_input,
        updated_at,
        entry_time,
      ] = this.values;
      const entry = this.db.nutrition_log_entries.get(Number(entry_id));
      if (entry && entry.user_id === user_id) {
        Object.assign(entry, {
          food_id,
          entry_date,
          meal_type,
          food_name,
          serving_quantity,
          serving_unit,
          calories,
          protein_g,
          carbs_g,
          fat_g,
          fiber_g,
          sugar_g,
          sodium_mg,
          notes,
          source,
          raw_input,
          updated_at,
          entry_time,
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from nutrition_log_entries')) {
      const [user_id, entry_id] = this.values;
      const entry = this.db.nutrition_log_entries.get(Number(entry_id));
      if (entry?.user_id === user_id) this.db.nutrition_log_entries.delete(Number(entry_id));
      return { success: true };
    }
    if (normalized.startsWith('insert into nutrition_meal_plans')) {
      const id = this.db.next_nutrition_meal_plan_id++;
      this.db.nutrition_meal_plans.set(id, nutrition_meal_plan_from_binds(this.values, id));
      return { success: true, meta: { last_row_id: id } };
    }
    if (normalized.startsWith('update nutrition_meal_plans set plan_date =')) {
      const [user_id, plan_id, plan_date, meal_type, title, notes, status, updated_at, plan_time] = this.values;
      const plan = this.db.nutrition_meal_plans.get(Number(plan_id));
      if (plan && plan.user_id === user_id) {
        Object.assign(plan, { plan_date, meal_type, title, notes, status, updated_at, plan_time });
      }
      return { success: true };
    }
    if (normalized.startsWith("update nutrition_meal_plans set status = 'eaten'")) {
      const [user_id, plan_id, timestamp] = this.values;
      const plan = this.db.nutrition_meal_plans.get(Number(plan_id));
      if (plan && plan.user_id === user_id) {
        plan.status = 'eaten';
        plan.eaten_at = timestamp;
        plan.updated_at = timestamp;
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from nutrition_meal_plan_items')) {
      const plan_id = Number(this.values[0]);
      for (const [id, item] of [...this.db.nutrition_meal_plan_items.entries()]) {
        if (Number(item.plan_id) === plan_id) this.db.nutrition_meal_plan_items.delete(id);
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from nutrition_meal_plans')) {
      const [user_id, plan_id] = this.values;
      const plan = this.db.nutrition_meal_plans.get(Number(plan_id));
      if (plan?.user_id === user_id) this.db.nutrition_meal_plans.delete(Number(plan_id));
      return { success: true };
    }
    if (normalized.startsWith('insert into nutrition_meal_plan_items')) {
      const [plan_id, items_json, timestamp] = this.values;
      for (const item of JSON.parse(items_json)) {
        const id = this.db.next_nutrition_meal_plan_item_id++;
        this.db.nutrition_meal_plan_items.set(id, {
          ...item, id, plan_id: plan_id ?? this.db.next_nutrition_meal_plan_id - 1,
          created_at: timestamp, updated_at: timestamp,
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into calendar_time_abstractions')) {
      const is_builtin = this.values.length === 9;
      const abstraction = time_abstraction_from_binds(this.values, is_builtin);
      if (![...this.db.calendar_time_abstractions.values()]
        .some((existing) => existing.user_id === abstraction.user_id && existing.name === abstraction.name)) {
        this.db.calendar_time_abstractions.set(abstraction.id, abstraction);
      }
      return { success: true };
    }
    if (normalized.startsWith('update calendar_time_abstractions set name =')) {
      const [user_id, id, name, aliases, start_time, duration_minutes, sort_order, is_enabled, updated_at] = this.values;
      const abstraction = this.db.calendar_time_abstractions.get(id);
      if (abstraction && abstraction.user_id === user_id) {
        Object.assign(abstraction, { name, aliases, start_time, duration_minutes, sort_order, is_enabled, updated_at });
      }
      return { success: true };
    }
    if (normalized.startsWith('update calendar_time_abstractions set is_enabled = 0')) {
      const [user_id, id, updated_at] = this.values;
      const abstraction = this.db.calendar_time_abstractions.get(id);
      if (abstraction && abstraction.user_id === user_id) {
        abstraction.is_enabled = 0;
        abstraction.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into users')) {
      const user = user_from_binds(this.values);
      if ([...this.db.users.values()].some((existing) => existing.email_normalized === user.email_normalized)) {
        throw new Error('UNIQUE constraint failed: users.email_normalized');
      }
      this.db.users.set(user.id, user);
      return { success: true };
    }
    if (normalized.startsWith('update users set last_login_at =')) {
      const [timestamp, user_id] = this.values;
      const user = this.db.users.get(user_id);
      if (user) {
        user.last_login_at = timestamp;
        user.updated_at = timestamp;
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into auth_sessions')) {
      this.db.auth_sessions.set(this.values[0], {
        id: this.values[0],
        user_id: this.values[1],
        token_hash: this.values[2],
        created_at: this.values[3],
        last_seen_at: this.values[4],
        expires_at: this.values[5],
        revoked_at: null,
        user_agent: this.values[6],
        ip_hint: this.values[7],
      });
      return { success: true };
    }
    if (normalized.startsWith('update auth_sessions set last_seen_at =')) {
      const [timestamp, session_id] = this.values;
      const session = this.db.auth_sessions.get(session_id);
      if (session) session.last_seen_at = timestamp;
      return { success: true };
    }
    if (normalized.startsWith('update auth_sessions set revoked_at =')) {
      const [timestamp, token_hash] = this.values;
      for (const session of this.db.auth_sessions.values()) {
        if (session.token_hash === token_hash && !session.revoked_at) session.revoked_at = timestamp;
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into telegram_link_codes')) {
      this.db.telegram_link_codes.set(this.values[0], {
        id: this.values[0],
        user_id: this.values[1],
        code_hash: this.values[2],
        created_at: this.values[3],
        expires_at: this.values[4],
        used_at: null,
      });
      return { success: true };
    }
    if (normalized.startsWith('update telegram_link_codes set used_at =')) {
      const [timestamp, code_id] = this.values;
      const code = this.db.telegram_link_codes.get(code_id);
      if (code) code.used_at = timestamp;
      return { success: true };
    }
    if (normalized.startsWith('insert into sync_changes')) {
      const id = this.db.next_sync_change_id++;
      this.db.sync_changes.set(id, {
        id,
        user_id: this.values[0],
        entity_type: this.values[1],
        entity_id: this.values[2],
        operation: this.values[3],
        changed_at: this.values[4],
        record_json: this.values[5],
        scope_json: this.values[6],
        source: this.values[7],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into user_files')) {
      const file = user_file_from_binds(this.values);
      this.db.user_files.set(file.id, file);
      return { success: true };
    }
    if (normalized.startsWith('update user_files set status =')) {
      const [deleted_at, user_id, file_id] = this.values;
      const file = this.db.user_files.get(file_id);
      if (file && file.user_id === user_id && file.status === 'active') {
        file.status = 'deleted';
        file.deleted_at = deleted_at;
        file.updated_at = deleted_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into user_settings')) {
      const [user_id, setting_key, setting_value, created_at, updated_at] = this.values;
      const key = `${user_id}:${setting_key}`;
      const current = this.db.user_settings.get(key);
      this.db.user_settings.set(key, {
        user_id,
        setting_key,
        setting_value,
        created_at: current?.created_at || created_at,
        updated_at,
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into calendar_days')) {
      const key = `${this.values[1]}:${this.values[2]}`;
      const current = [...this.db.calendar_days.values()].find((day) => `${day.user_id}:${day.date}` === key);
      const id = current?.id || this.values[0];
      this.db.calendar_days.set(id, {
        id,
        user_id: this.values[1],
        date: this.values[2],
        location: this.values[3],
        lodging_name: this.values[4],
        lodging_type: this.values[5],
        notes: this.values[6],
        created_at: current?.created_at || this.values[7],
        updated_at: this.values[8],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into calendar_entries')) {
      this.db.calendar_entries.set(this.values[0], {
        id: this.values[0],
        user_id: this.values[1],
        date: this.values[2],
        kind: this.values[3],
        title: this.values[4],
        start_time: this.values[5],
        end_time: this.values[6],
        origin: this.values[7],
        destination: this.values[8],
        mode: this.values[9],
        sort_order: this.values[10],
        details_json: this.values[11],
        created_at: this.values[12],
        updated_at: this.values[13],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into work_employers')) {
      this.db.work_employers.set(this.values[0], work_employer_from_binds(this.values));
      return { success: true };
    }
    if (normalized.startsWith('update work_employers set name =')) {
      const [name, job_title, location, notes, updated_at, user_id, employer_id] = this.values;
      const employer = this.db.work_employers.get(employer_id);
      if (employer && employer.user_id === user_id) {
        Object.assign(employer, { name, job_title, location, notes, updated_at });
      }
      return { success: true };
    }
    if (normalized.startsWith('update work_employers set is_archived = 1')) {
      const [updated_at, user_id, employer_id] = this.values;
      const employer = this.db.work_employers.get(employer_id);
      if (employer && employer.user_id === user_id) {
        employer.is_archived = 1;
        employer.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into work_shift_templates')) {
      this.db.work_shift_templates.set(this.values[0], work_shift_template_from_binds(this.values));
      return { success: true };
    }
    if (normalized.startsWith('insert into work_shift_occurrence_overrides')) {
      const row = work_shift_occurrence_override_from_binds(this.values);
      const key = `${row.user_id}:${row.shift_template_id}:${row.occurrence_date}`;
      const current = this.db.work_shift_occurrence_overrides.get(key);
      this.db.work_shift_occurrence_overrides.set(key, {
        ...row,
        id: current?.id || row.id,
        created_at: current?.created_at || row.created_at,
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into fitness_exercises')) {
      const duplicate = [...this.db.fitness_exercises.values()]
        .find((exercise) => exercise.user_id === this.values[0] && exercise.normalized_name === this.values[2]);
      if (duplicate) throw new Error('UNIQUE constraint failed: fitness_exercises.user_id, fitness_exercises.normalized_name');
      const id = this.db.next_fitness_exercise_id++;
      this.db.fitness_exercises.set(id, fitness_exercise_from_binds(this.values, id));
      return { success: true, meta: { last_row_id: id } };
    }
    if (normalized.startsWith('update fitness_exercises set name =')) {
      const [
        name,
        normalized_name,
        show_reps,
        show_duration,
        show_distance,
        show_sets,
        show_delta,
        default_reps,
        default_duration_seconds,
        default_distance_value,
        default_distance_unit,
        default_sets,
        default_reps_delta,
        default_duration_delta_seconds,
        default_distance_delta_value,
        updated_at,
        user_id,
        exercise_id,
      ] = this.values;
      const exercise = this.db.fitness_exercises.get(Number(exercise_id));
      if (exercise && exercise.user_id === user_id) {
        Object.assign(exercise, {
          name,
          normalized_name,
          show_reps,
          show_duration,
          show_distance,
          show_sets,
          show_delta,
          default_reps,
          default_duration_seconds,
          default_distance_value,
          default_distance_unit,
          default_sets,
          default_reps_delta,
          default_duration_delta_seconds,
          default_distance_delta_value,
          updated_at,
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('update fitness_exercises set is_default = 0')) {
      const [
        show_reps,
        show_duration,
        show_distance,
        show_sets,
        show_delta,
        default_reps,
        default_duration_seconds,
        default_distance_value,
        default_distance_unit,
        default_sets,
        default_reps_delta,
        default_duration_delta_seconds,
        default_distance_delta_value,
        updated_at,
        user_id,
        exercise_id,
      ] = this.values;
      const exercise = this.db.fitness_exercises.get(Number(exercise_id));
      if (exercise && exercise.user_id === user_id) {
        Object.assign(exercise, {
          is_default: 0,
          show_reps,
          show_duration,
          show_distance,
          show_sets,
          show_delta,
          default_reps,
          default_duration_seconds,
          default_distance_value,
          default_distance_unit,
          default_sets,
          default_reps_delta,
          default_duration_delta_seconds,
          default_distance_delta_value,
          updated_at,
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('alter table fitness_exercises add column')) {
      const match = normalized.match(/^alter table fitness_exercises add column\s+([a-z_]+)/);
      const column = match?.[1];
      if (!column) throw new Error(`Unsupported ALTER SQL: ${this.sql}`);
      if (this.db.fitness_exercise_columns.has(column)) {
        throw new Error(`duplicate column name: ${column}`);
      }
      this.db.fitness_exercise_columns.add(column);
      const fallback = Object.prototype.hasOwnProperty.call(FITNESS_EXERCISE_CONFIG_COLUMN_DEFAULTS, column)
        ? FITNESS_EXERCISE_CONFIG_COLUMN_DEFAULTS[column]
        : null;
      for (const exercise of this.db.fitness_exercises.values()) {
        if (exercise[column] === undefined) exercise[column] = fallback;
      }
      return { success: true };
    }
    if (normalized.startsWith('alter table fitness_workout_block_items add column')) {
      const match = normalized.match(/^alter table fitness_workout_block_items add column\s+([a-z_]+)/);
      const column = match?.[1];
      if (!column) throw new Error(`Unsupported ALTER SQL: ${this.sql}`);
      if (this.db.fitness_workout_block_item_columns.has(column)) {
        throw new Error(`duplicate column name: ${column}`);
      }
      this.db.fitness_workout_block_item_columns.add(column);
      const fallback = Object.prototype.hasOwnProperty.call(FITNESS_WORKOUT_BLOCK_ITEM_DELTA_COLUMN_DEFAULTS, column)
        ? FITNESS_WORKOUT_BLOCK_ITEM_DELTA_COLUMN_DEFAULTS[column]
        : null;
      for (const item of this.db.fitness_workout_block_items.values()) {
        if (item[column] === undefined) item[column] = fallback;
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into fitness_workouts')) {
      const id = this.db.next_fitness_workout_id++;
      this.db.fitness_workouts.set(id, fitness_workout_from_binds(this.values, id));
      return { success: true, meta: { last_row_id: id } };
    }
    if (normalized.startsWith('insert into fitness_workout_blocks')) {
      const id = this.db.next_fitness_workout_block_id++;
      this.db.fitness_workout_blocks.set(id, fitness_workout_block_from_binds(this.values, id));
      return { success: true, meta: { last_row_id: id } };
    }
    if (normalized.startsWith('insert into fitness_workout_block_items')) {
      const id = this.db.next_fitness_workout_block_item_id++;
      this.db.fitness_workout_block_items.set(id, fitness_workout_block_item_from_binds(this.values, id));
      return { success: true, meta: { last_row_id: id } };
    }
    if (normalized.startsWith('insert into fitness_scheduled_workouts')) {
      const id = this.db.next_fitness_scheduled_workout_id++;
      this.db.fitness_scheduled_workouts.set(id, fitness_scheduled_workout_from_binds(this.values, id));
      return { success: true, meta: { last_row_id: id } };
    }
    if (normalized.startsWith('update fitness_scheduled_workouts set scheduled_date =')) {
      const has_start_time = normalized.includes('start_time =');
      const [scheduled_date, maybe_start_time, maybe_updated_at, maybe_user_id, maybe_scheduled_workout_id] = this.values;
      const start_time = has_start_time ? maybe_start_time : null;
      const updated_at = has_start_time ? maybe_updated_at : maybe_start_time;
      const user_id = has_start_time ? maybe_user_id : maybe_updated_at;
      const scheduled_workout_id = has_start_time ? maybe_scheduled_workout_id : maybe_user_id;
      const workout = this.db.fitness_scheduled_workouts.get(Number(scheduled_workout_id));
      if (workout && workout.user_id === user_id) {
        workout.scheduled_date = scheduled_date;
        if (has_start_time) workout.start_time = start_time;
        workout.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from fitness_scheduled_workouts')) {
      const [user_id, scheduled_workout_id] = this.values;
      const workout = this.db.fitness_scheduled_workouts.get(Number(scheduled_workout_id));
      if (workout?.user_id === user_id) this.db.fitness_scheduled_workouts.delete(Number(scheduled_workout_id));
      return { success: true };
    }
    if (normalized.startsWith('update fitness_workouts set archived_at =')) {
      const [archived_at, user_id, workout_id] = this.values;
      const workout = this.db.fitness_workouts.get(Number(workout_id));
      if (workout && workout.user_id === user_id && !workout.archived_at) {
        workout.archived_at = archived_at;
        workout.updated_at = archived_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('update fitness_workouts set name =')) {
      const [name, notes, updated_at, user_id, workout_id] = this.values;
      const workout = this.db.fitness_workouts.get(Number(workout_id));
      if (workout && workout.user_id === user_id && !workout.archived_at) {
        workout.name = name;
        workout.notes = notes;
        workout.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('update fitness_workouts set updated_at =')) {
      const [updated_at, user_id, workout_id] = this.values;
      const workout = this.db.fitness_workouts.get(Number(workout_id));
      if (workout && workout.user_id === user_id) workout.updated_at = updated_at;
      return { success: true };
    }
    if (normalized.startsWith('update fitness_workout_blocks set position =')) {
      const [position, updated_at, block_id] = this.values;
      const block = this.db.fitness_workout_blocks.get(Number(block_id));
      if (block) {
        block.position = position;
        block.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from fitness_workout_block_items where block_id =')) {
      const block_id = Number(this.values[0]);
      for (const [id, item] of [...this.db.fitness_workout_block_items.entries()]) {
        if (Number(item.block_id) === block_id) this.db.fitness_workout_block_items.delete(id);
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from fitness_workout_blocks where id =')) {
      this.db.fitness_workout_blocks.delete(Number(this.values[0]));
      return { success: true };
    }
    if (normalized.startsWith('update work_shift_templates set employer_id =')) {
      const [employer_id, title, job_title_override, start_date, end_date, start_time, end_time, weekdays_json, notes, updated_at, user_id, shift_id] = this.values;
      const template = this.db.work_shift_templates.get(shift_id);
      if (template && template.user_id === user_id) {
        Object.assign(template, { employer_id, title, job_title_override, start_date, end_date, start_time, end_time, weekdays_json, notes, updated_at });
      }
      return { success: true };
    }
    if (normalized.startsWith('update work_shift_templates set is_archived = 1')) {
      const template = this.db.work_shift_templates.get(this.values.at(-1));
      const user_id = this.values.at(-2);
      if (template && template.user_id === user_id) {
        template.is_archived = 1;
        if (normalized.includes('end_date = ?1')) {
          template.end_date = this.values[0];
          template.updated_at = this.values[1];
        } else {
          template.updated_at = this.values[0];
        }
      }
      return { success: true };
    }
    if (normalized.startsWith('insert or ignore into work_shift_skips')) {
      const key = `${this.values[1]}:${this.values[2]}:${this.values[3]}`;
      if (!this.db.work_shift_skips.has(key)) {
        this.db.work_shift_skips.set(key, {
          id: this.values[0],
          user_id: this.values[1],
          shift_template_id: this.values[2],
          occurrence_date: this.values[3],
          created_at: this.values[4],
          updated_at: this.values[5],
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from work_shift_skips')) {
      this.db.work_shift_skips.delete(`${this.values[0]}:${this.values[1]}:${this.values[2]}`);
      return { success: true };
    }
    if (normalized.startsWith('insert or ignore into finance_accounts')) {
      if (!this.db.finance_accounts.has(this.values[0])) {
        this.db.finance_accounts.set(this.values[0], finance_account_from_binds(this.values));
      }
      return { success: true };
    }
    if (normalized.startsWith('update finance_accounts set is_default_bank_account = 0')) {
      const [updated_at, user_id] = this.values;
      for (const account of this.db.finance_accounts.values()) {
        if (account.user_id === user_id && Number(account.is_bank_account || 0) === 1) {
          account.is_default_bank_account = 0;
          account.updated_at = updated_at;
        }
      }
      return { success: true };
    }
    if (normalized.startsWith('update finance_accounts set is_default_bank_account = 1')) {
      const [updated_at, user_id, account_id] = this.values;
      const account = this.db.finance_accounts.get(account_id);
      if (account && account.user_id === user_id) {
        account.is_default_bank_account = 1;
        account.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('update finance_accounts set name =')) {
      const [name, currency, initial_balance_cents, updated_at, user_id, account_id] = this.values;
      const account = this.db.finance_accounts.get(account_id);
      if (account && account.user_id === user_id) {
        account.name = name;
        account.currency = currency;
        account.initial_balance_cents = initial_balance_cents;
        account.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('update finance_accounts set is_archived = 1')) {
      const [updated_at, user_id, account_id] = this.values;
      const account = this.db.finance_accounts.get(account_id);
      if (account && account.user_id === user_id) {
        account.is_archived = 1;
        account.is_default_bank_account = 0;
        account.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('update finance_accounts set is_bank_account = 1')) {
      const [updated_at, user_id, account_id] = this.values;
      const account = this.db.finance_accounts.get(account_id);
      if (account && account.user_id === user_id) {
        account.is_bank_account = 1;
        account.is_default_bank_account = 1;
        account.is_archived = 0;
        account.is_system = 1;
        account.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into finance_journal_entries')) {
      this.db.finance_journal_entries.set(this.values[0], {
        id: this.values[0],
        user_id: this.values[1],
        entry_date: this.values[2],
        description: this.values[3],
        source: this.values[4],
        raw_input: this.values[5],
        recurring_template_id: this.values[6],
        occurrence_date: this.values[7],
        created_at: this.values[8],
        updated_at: this.values[9],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into finance_journal_lines')) {
      this.db.finance_journal_lines.set(this.values[0], {
        id: this.values[0],
        entry_id: this.values[1],
        account_id: this.values[2],
        debit_cents: this.values[3],
        credit_cents: this.values[4],
        memo: this.values[5],
        created_at: this.values[6],
      });
      return { success: true };
    }
    if (normalized.startsWith('delete from finance_journal_lines')) {
      for (const [key, line] of this.db.finance_journal_lines.entries()) {
        if (line.entry_id === this.values[0]) this.db.finance_journal_lines.delete(key);
      }
      return { success: true };
    }
    if (normalized.startsWith('update finance_journal_entries set recurring_template_id =')) {
      const [recurring_template_id, occurrence_date, updated_at, user_id, entry_id] = this.values;
      const entry = this.db.finance_journal_entries.get(entry_id);
      if (entry && entry.user_id === user_id) Object.assign(entry, { recurring_template_id, occurrence_date, updated_at });
      return { success: true };
    }
    if (normalized.startsWith('update finance_journal_entries set entry_date =')) {
      const [entry_date, description, source, raw_input, updated_at, user_id, entry_id] = this.values;
      const entry = this.db.finance_journal_entries.get(entry_id);
      if (entry && entry.user_id === user_id) {
        Object.assign(entry, { entry_date, description, source, raw_input, updated_at });
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from finance_journal_entries')) {
      const [user_id, entry_id] = this.values;
      const entry = this.db.finance_journal_entries.get(entry_id);
      if (entry?.user_id === user_id) this.db.finance_journal_entries.delete(entry_id);
      return { success: true };
    }
    if (normalized.startsWith('insert into finance_recurring_templates')) {
      this.db.finance_recurring_templates.set(this.values[0], {
        id: this.values[0],
        user_id: this.values[1],
        description: this.values[2],
        start_date: this.values[3],
        end_date: this.values[4],
        frequency: this.values[5],
        interval: this.values[6],
        bank_account_id: this.values[7],
        offset_account_id: this.values[8],
        amount_cents: this.values[9],
        entry_kind: this.values[10],
        source: this.values[11],
        raw_input: this.values[12],
        is_archived: this.values[13],
        monthly_days: this.values[14],
        created_at: this.values[15],
        updated_at: this.values[16],
      });
      return { success: true };
    }
    if (normalized.startsWith('update finance_recurring_templates set description =')) {
      const [
        description,
        start_date,
        end_date,
        frequency,
        interval,
        bank_account_id,
        offset_account_id,
        amount_cents,
        entry_kind,
        monthly_days,
        updated_at,
        user_id,
        template_id,
      ] = this.values;
      const template = this.db.finance_recurring_templates.get(template_id);
      if (template && template.user_id === user_id) {
        Object.assign(template, {
          description,
          start_date,
          end_date,
          frequency,
          interval,
          bank_account_id,
          offset_account_id,
          amount_cents,
          entry_kind,
          monthly_days,
          updated_at,
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('update finance_recurring_templates set is_archived = 1')) {
      const [updated_at, user_id, template_id] = this.values;
      const template = this.db.finance_recurring_templates.get(template_id);
      if (template && template.user_id === user_id) {
        template.is_archived = 1;
        template.updated_at = updated_at;
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from finance_recurring_templates')) {
      const [user_id, template_id] = this.values;
      const template = this.db.finance_recurring_templates.get(template_id);
      if (template?.user_id === user_id) this.db.finance_recurring_templates.delete(template_id);
      return { success: true };
    }
    if (normalized.startsWith('insert into finance_recurring_occurrence_overrides')) {
      this.db.finance_recurring_occurrence_overrides.set(`${this.values[1]}:${this.values[2]}:${this.values[3]}`, {
        id: this.values[0], user_id: this.values[1], recurring_entry_id: this.values[2], occurrence_date: this.values[3],
        journal_entry_id: this.values[4], created_at: this.values[5], updated_at: this.values[6],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into finance_entry_edit_history')) {
      this.db.finance_entry_edit_history.set(this.values[0], {
        id: this.values[0], user_id: this.values[1], target_type: this.values[2], journal_entry_id: this.values[3],
        recurring_entry_id: this.values[4], occurrence_date: this.values[5], edited_at: this.values[6], note: this.values[7],
        before_snapshot_json: this.values[8], after_snapshot_json: this.values[9], changed_fields_json: this.values[10],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert or ignore into finance_recurring_skips')) {
      const key = `${this.values[1]}:${this.values[2]}`;
      if (!this.db.finance_recurring_skips.has(key)) {
        this.db.finance_recurring_skips.set(key, {
          id: this.values[0],
          recurring_template_id: this.values[1],
          occurrence_date: this.values[2],
          created_at: this.values[3],
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from finance_recurring_skips')) {
      if (this.values.length === 1 || !normalized.includes('occurrence_date')) {
        for (const [key, skip] of this.db.finance_recurring_skips.entries()) {
          if (skip.recurring_template_id === this.values[0]) this.db.finance_recurring_skips.delete(key);
        }
      } else {
        this.db.finance_recurring_skips.delete(`${this.values[0]}:${this.values[1]}`);
      }
      return { success: true };
    }
    if (normalized.startsWith('update todos')) {
      const current = this.db.todos.get(this.values[0]);
      assert.ok(current, 'todo should exist before update');
      this.db.todos.set(this.values[0], {
        ...current,
        title: this.values[1],
        notes: this.values[2],
        status: this.values[3],
        priority: this.values[4],
        due_date: this.values[5],
        due_time: this.values[6],
        timezone: this.values[7],
        source: this.values[8],
        raw_input: this.values[9],
        updated_at: this.values[10],
        completed_at: this.values[11],
        name: this.values[12],
        description: this.values[13],
        due_at: this.values[14],
        do_at: this.values[15],
        project: this.values[16],
        completed: this.values[17],
        time_abstraction_id: this.values[18],
        time_abstraction_name: this.values[19],
        due_start_time: this.values[20],
        due_duration_minutes: this.values[21],
        entry_type: this.values[22] || current.entry_type || 'todo',
      });
      return { success: true };
    }
    if (normalized.startsWith('update journal_entries')) {
      const current = this.db.journal_entries.get(this.values[0]);
      assert.ok(current, 'journal entry should exist before update');
      this.db.journal_entries.set(this.values[0], {
        ...current,
        kind: this.values[1],
        title: this.values[2],
        body: this.values[3],
        status: this.values[4],
        priority: this.values[5],
        entry_date: this.values[6],
        start_time: this.values[7],
        end_time: this.values[8],
        duration_minutes: this.values[9],
        timezone: this.values[10],
        source: this.values[11],
        raw_input: this.values[12],
        source_timezone: this.values[13],
        start_at: this.values[14],
        end_at: this.values[15],
        time_abstraction_id: this.values[16],
        time_abstraction_name: this.values[17],
        updated_at: this.values[18],
        completed_at: this.values[19],
        migrated_from_todo_id: this.values[20],
        entry_type: this.values[21] || current.entry_type || 'event',
        end_date: this.values[22] ?? null,
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into user_identities')) {
      this.db.user_identities.set(`${this.values[2]}:${this.values[3]}`, {
        id: this.values[0],
        user_id: this.values[1],
        provider: this.values[2],
        external_user_id: this.values[3],
        display_name: this.values[4],
        created_at: this.values[5],
        updated_at: this.values[6],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert or ignore into tags')) {
      const key = `${this.values[1]}:${this.values[3]}`;
      if (!this.db.tags.has(key)) {
        this.db.tags.set(key, {
          id: this.values[0],
          user_id: this.values[1],
          name: this.values[2],
          slug: this.values[3],
          created_at: this.values[4],
          updated_at: this.values[5],
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from taggings')) {
      for (const [key, tagging] of this.db.taggings.entries()) {
        if (
          tagging.user_id === this.values[0]
          && tagging.entity_type === this.values[1]
          && tagging.entity_id === this.values[2]
        ) {
          this.db.taggings.delete(key);
        }
      }
      return { success: true };
    }
    if (normalized.startsWith('insert or ignore into taggings')) {
      const key = `${this.values[0]}:${this.values[2]}:${this.values[3]}:${this.values[1]}`;
      if (!this.db.taggings.has(key)) {
        this.db.taggings.set(key, {
          user_id: this.values[0],
          tag_id: this.values[1],
          entity_type: this.values[2],
          entity_id: this.values[3],
          created_at: this.values[4],
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('insert or ignore into processed_messages')) {
      const key = `${this.values[1]}:${this.values[2]}`;
      if (!this.db.processed_messages.has(key)) {
        this.db.processed_messages.set(key, {
          id: this.values[0],
          provider: this.values[1],
          external_message_id: this.values[2],
          processed_at: this.values[3],
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('insert into pending_messages')) {
      const key = `${this.values[2]}:${this.values[3]}:${this.values[4]}`;
      const current = this.db.pending_messages.get(key);
      this.db.pending_messages.set(key, {
        id: current?.id || this.values[0],
        user_id: this.values[1],
        provider: this.values[2],
        external_user_id: this.values[3],
        kind: this.values[4],
        payload: this.values[5],
        created_at: current?.created_at || this.values[6],
        updated_at: this.values[7],
      });
      return { success: true };
    }
    if (normalized.startsWith('delete from pending_messages')) {
      this.db.pending_messages.delete(`${this.values[0]}:${this.values[1]}:${this.values[2]}`);
      return { success: true };
    }
    if (normalized.startsWith('delete from entry_snoozes')) {
      const [user_id, entity_type, entity_id] = this.values;
      this.db.entry_snoozes.delete(`${user_id}:${entity_type}:${entity_id}`);
      return { success: true };
    }
    throw new Error(`Unsupported run SQL: ${this.sql}`);
  }

  async first() {
    const normalized = this.sql.replace(/\s+/g, ' ').trim().toLowerCase();
    if (
      normalized.includes('from knowledge_flash_cards')
      && normalized.includes('as learning')
      && normalized.includes('as known')
    ) {
      const [user_id, subject] = this.values;
      const counts = {
        learning: 0,
        familiar: 0,
        learned: 0,
        memorized: 0,
        review: 0,
        known: 0,
      };
      const option_categories = {
        '1_day': 'familiar',
        '1_week': 'learned',
        '1_month': 'memorized',
        '90_days': 'review',
      };
      for (const card of this.db.knowledge_flash_cards.values()) {
        if (card.user_id !== user_id) continue;
        if (String(card.subject).toLowerCase() !== String(subject).toLowerCase()) continue;
        if (Number(card.snoozed_forever || 0) === 1) {
          counts.known += 1;
          continue;
        }
        const category = option_categories[card.last_snooze_option];
        if (category) counts[category] += 1;
        else counts.learning += 1;
      }
      return counts;
    }
    if (normalized.includes('from knowledge_flash_cards') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, card_id] = this.values;
      const card = this.db.knowledge_flash_cards.get(Number(card_id));
      return card?.user_id === user_id ? card : null;
    }
    if (normalized.includes('count(*) as count from users')) {
      return { count: this.db.users.size };
    }
    if (normalized.includes('from users') && normalized.includes('where email_normalized = ?1')) {
      const [email_normalized] = this.values;
      return [...this.db.users.values()].find((user) => user.email_normalized === email_normalized) || null;
    }
    if (normalized.includes('from users') && normalized.includes('where id = ?1')) {
      return this.db.users.get(this.values[0]) || null;
    }
    if (normalized.includes('from auth_sessions s') && normalized.includes('join users u')) {
      const [token_hash, timestamp] = this.values;
      const session = [...this.db.auth_sessions.values()]
        .find((candidate) => (
          candidate.token_hash === token_hash
          && !candidate.revoked_at
          && String(candidate.expires_at) > String(timestamp)
        ));
      if (!session) return null;
      const user = this.db.users.get(session.user_id);
      if (!user) return null;
      return {
        id: session.id,
        user_id: session.user_id,
        token_hash: session.token_hash,
        created_at: session.created_at,
        last_seen_at: session.last_seen_at,
        expires_at: session.expires_at,
        revoked_at: session.revoked_at,
        email: user.email,
        email_normalized: user.email_normalized,
        user_created_at: user.created_at,
        user_updated_at: user.updated_at,
        last_login_at: user.last_login_at,
      };
    }
    if (normalized.includes('from telegram_link_codes') && normalized.includes('where code_hash = ?1')) {
      const [code_hash, timestamp] = this.values;
      return [...this.db.telegram_link_codes.values()]
        .find((code) => (
          code.code_hash === code_hash
          && !code.used_at
          && String(code.expires_at) > String(timestamp)
        )) || null;
    }
    if (normalized.includes('from user_identities') && normalized.includes('where provider = ?1 and external_user_id = ?2')) {
      const [provider, external_user_id] = this.values;
      return this.db.user_identities.get(`${provider}:${external_user_id}`) || null;
    }
    if (normalized.includes('count(*) as file_count') && normalized.includes('from user_files')) {
      const [user_id] = this.values;
      const rows = [...this.db.user_files.values()]
        .filter((file) => file.user_id === user_id && file.status === 'active');
      return {
        file_count: rows.length,
        used_bytes: rows.reduce((sum, file) => sum + Number(file.size_bytes || 0), 0),
      };
    }
    if (normalized.includes('sum(size_bytes)') && normalized.includes('from user_files') && !normalized.includes('user_id =')) {
      const rows = [...this.db.user_files.values()].filter((file) => file.status === 'active');
      return { used_bytes: rows.reduce((sum, file) => sum + Number(file.size_bytes || 0), 0) };
    }
    if (normalized.includes('from user_files') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, file_id] = this.values;
      const file = this.db.user_files.get(file_id);
      return file?.user_id === user_id && file.status === 'active' ? file : null;
    }
    if (normalized.includes('from todos where id = ?1 and user_id = ?2')) {
      const todo = this.db.todos.get(this.values[0]);
      return todo?.user_id === this.values[1] ? todo : null;
    }
    if (normalized.includes('from todos where id = ?1')) {
      return this.db.todos.get(this.values[0]) || null;
    }
    if (normalized.includes('from journal_entries where id = ?1 and user_id = ?2')) {
      const entry = this.db.journal_entries.get(this.values[0]);
      return entry?.user_id === this.values[1] ? entry : null;
    }
    if (normalized.includes('from journal_entries where id = ?1')) {
      return this.db.journal_entries.get(this.values[0]) || null;
    }
    if (normalized.includes('from entry_snoozes') && normalized.includes('where user_id = ?1 and entity_type = ?2 and entity_id = ?3')) {
      const [user_id, entity_type, entity_id] = this.values;
      return this.db.entry_snoozes.get(`${user_id}:${entity_type}:${entity_id}`) || null;
    }
    if (normalized.includes('from calendar_time_abstractions') && normalized.includes('where user_id = ?1 and name = ?2')) {
      const [user_id, name] = this.values;
      return [...this.db.calendar_time_abstractions.values()]
        .find((abstraction) => abstraction.user_id === user_id && abstraction.name === name) || null;
    }
    if (normalized.includes('from calendar_time_abstractions') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, id] = this.values;
      const abstraction = this.db.calendar_time_abstractions.get(id);
      return abstraction?.user_id === user_id ? abstraction : null;
    }
    if (normalized.includes('from processed_messages')) {
      return this.db.processed_messages.get(`${this.values[0]}:${this.values[1]}`) || null;
    }
    if (normalized.includes('from pending_messages')) {
      return this.db.pending_messages.get(`${this.values[0]}:${this.values[1]}:${this.values[2]}`) || null;
    }
    if (normalized.includes('from nutrition_foods') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, food_id, include_archived] = this.values;
      const food = this.db.nutrition_foods.get(Number(food_id));
      if (!food || food.user_id !== user_id) return null;
      if (Number(include_archived || 0) !== 1 && food.archived_at) return null;
      return food;
    }
    if (normalized.includes('from nutrition_log_entries') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, entry_id] = this.values;
      const entry = this.db.nutrition_log_entries.get(Number(entry_id));
      return entry?.user_id === user_id ? entry : null;
    }
    if (normalized.includes('from nutrition_meal_plans') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, plan_id] = this.values;
      const plan = this.db.nutrition_meal_plans.get(Number(plan_id));
      return plan?.user_id === user_id ? plan : null;
    }
    if (normalized.includes('from sync_changes') && normalized.includes('order by id desc')) {
      const [user_id] = this.values;
      const rows = [...this.db.sync_changes.values()]
        .filter((change) => change.user_id === user_id)
        .sort((left, right) => Number(right.id) - Number(left.id));
      return rows[0] || null;
    }
    if (normalized.includes('from calendar_days') && normalized.includes('where user_id = ?1 and date = ?2')) {
      const [user_id, date] = this.values;
      return [...this.db.calendar_days.values()].find((day) => day.user_id === user_id && day.date === date) || null;
    }
    if (normalized.includes('from finance_accounts') && normalized.includes('where user_id = ?1 and name = ?2')) {
      const [user_id, name] = this.values;
      return [...this.db.finance_accounts.values()].find((account) => account.user_id === user_id && account.name === name) || null;
    }
    if (normalized.includes('from finance_accounts') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, account_id] = this.values;
      const account = this.db.finance_accounts.get(account_id);
      return account?.user_id === user_id ? account : null;
    }
    if (normalized.includes('from finance_accounts') && normalized.includes('is_default_bank_account = 1')) {
      const [user_id] = this.values;
      const rows = [...this.db.finance_accounts.values()]
        .filter((account) => account.user_id === user_id && Number(account.is_bank_account || 0) === 1 && Number(account.is_default_bank_account || 0) === 1 && Number(account.is_archived || 0) === 0)
        .sort((left, right) => String(right.updated_at).localeCompare(String(left.updated_at)));
      return rows[0] || null;
    }
    if (normalized.includes('from finance_journal_lines') && normalized.includes('where account_id = ?1')) {
      const [account_id] = this.values;
      return [...this.db.finance_journal_lines.values()].find((line) => line.account_id === account_id) || null;
    }
    if (normalized.includes('from finance_recurring_templates') && normalized.includes('where bank_account_id = ?1 or offset_account_id = ?1')) {
      const [account_id] = this.values;
      return [...this.db.finance_recurring_templates.values()]
        .find((template) => template.bank_account_id === account_id || template.offset_account_id === account_id) || null;
    }
    if (normalized.includes('from finance_journal_entries') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, entry_id] = this.values;
      const entry = this.db.finance_journal_entries.get(entry_id);
      return entry?.user_id === user_id ? entry : null;
    }
    if (normalized.includes('from finance_journal_entries') && normalized.includes('recurring_template_id = ?2')) {
      const [user_id, template_id] = this.values;
      return [...this.db.finance_journal_entries.values()]
        .find((entry) => entry.user_id === user_id && entry.recurring_template_id === template_id) || null;
    }
    if (normalized.includes('from finance_recurring_occurrence_overrides')) {
      const [user_id, ...rest] = this.values;
      const dates = normalized.includes('occurrence_date >=');
      const start = dates ? rest.at(-2) : null;
      const end = dates ? rest.at(-1) : null;
      const template_ids = new Set(dates ? rest.slice(0, -2) : rest);
      return { results: [...this.db.finance_recurring_occurrence_overrides.values()]
        .filter((row) => row.user_id === user_id && template_ids.has(row.recurring_entry_id))
        .filter((row) => !dates || (row.occurrence_date >= start && row.occurrence_date <= end)) };
    }
    if (normalized.includes('from finance_entry_edit_history')) {
      const [user_id, id, occurrence_date] = this.values;
      let rows = [...this.db.finance_entry_edit_history.values()].filter((row) => row.user_id === user_id);
      if (normalized.includes('recurring_entry_id = ?2')) rows = rows.filter((row) => row.recurring_entry_id === id && row.occurrence_date === occurrence_date);
      else rows = rows.filter((row) => row.journal_entry_id === id);
      rows.sort((a, b) => String(b.edited_at).localeCompare(String(a.edited_at)));
      return { results: rows };
    }
    if (normalized.includes('from finance_recurring_templates') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, template_id] = this.values;
      const template = this.db.finance_recurring_templates.get(template_id);
      return template?.user_id === user_id ? template : null;
    }
    if (normalized.includes('from work_employers') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, employer_id] = this.values;
      const employer = this.db.work_employers.get(employer_id);
      return employer?.user_id === user_id ? employer : null;
    }
    if (normalized.includes('from work_shift_templates') && normalized.includes('where t.user_id = ?1 and t.id = ?2')) {
      const [user_id, shift_id] = this.values;
      const template = this.db.work_shift_templates.get(shift_id);
      return template?.user_id === user_id ? join_work_shift(this.db, template) : null;
    }
    if (normalized.includes('from work_shift_occurrence_overrides')) {
      const [user_id, shift_template_id, occurrence_date] = this.values;
      return this.db.work_shift_occurrence_overrides.get(`${user_id}:${shift_template_id}:${occurrence_date}`) || null;
    }
    if (normalized.includes('from fitness_exercises') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, exercise_id] = this.values;
      const exercise = this.db.fitness_exercises.get(Number(exercise_id));
      return exercise?.user_id === user_id ? exercise : null;
    }
    if (normalized.includes('from fitness_exercises') && normalized.includes('where user_id = ?1 and normalized_name = ?2')) {
      const [user_id, normalized_name] = this.values;
      return [...this.db.fitness_exercises.values()]
        .find((exercise) => exercise.user_id === user_id && exercise.normalized_name === normalized_name) || null;
    }
    if (normalized.includes('from fitness_workouts') && normalized.includes('where user_id = ?1 and id = ?2')) {
      const [user_id, workout_id] = this.values;
      const workout = this.db.fitness_workouts.get(Number(workout_id));
      if (workout?.user_id !== user_id) return null;
      if (normalized.includes('archived_at is null') && workout.archived_at) return null;
      return workout;
    }
    if (normalized.includes('from fitness_scheduled_workouts s') && normalized.includes('where s.user_id = ?1 and s.id = ?2')) {
      const [user_id, scheduled_workout_id] = this.values;
      const workout = this.db.fitness_scheduled_workouts.get(Number(scheduled_workout_id));
      return workout?.user_id === user_id ? join_scheduled_fitness_workout(this.db, workout) : null;
    }
    if (normalized.includes('from tags') && normalized.includes('lower(name) = lower(?2)')) {
      const [user_id, name] = this.values;
      return [...this.db.tags.values()]
        .filter((tag) => tag.user_id === user_id && String(tag.name).toLowerCase() === String(name).toLowerCase())
        .sort((left, right) => String(left.created_at).localeCompare(String(right.created_at)) || String(left.id).localeCompare(String(right.id)))[0] || null;
    }
    if (normalized.includes('from tags') && normalized.includes('where user_id = ?1 and slug = ?2')) {
      const [user_id, slug] = this.values;
      return [...this.db.tags.values()]
        .filter((tag) => tag.user_id === user_id && tag.slug === slug)
        .sort((left, right) => String(left.created_at).localeCompare(String(right.created_at)) || String(left.id).localeCompare(String(right.id)))[0] || null;
    }
    if (normalized.includes('from calendar_days') && normalized.includes('order by date desc limit 1')) {
      const [user_id, date] = this.values;
      const rows = [...this.db.calendar_days.values()]
        .filter((day) => day.user_id === user_id && day.date <= date && String(day.location || '').trim())
        .sort((left, right) => right.date.localeCompare(left.date));
      return rows[0] || null;
    }
    throw new Error(`Unsupported first SQL: ${this.sql}`);
  }

  async all() {
    const normalized = this.sql.replace(/\s+/g, ' ').trim().toLowerCase();
    if (normalized.includes('from knowledge_flash_cards')) {
      const [user_id, subject, category_or_current_time] = this.values;
      let rows = [...this.db.knowledge_flash_cards.values()]
        .filter((card) => card.user_id === user_id)
        .filter((card) => String(card.subject).toLowerCase() === String(subject).toLowerCase());
      if (normalized.includes("?3 = 'learning'")) {
        const option_categories = {
          '1_day': 'familiar',
          '1_week': 'learned',
          '1_month': 'memorized',
          '90_days': 'review',
        };
        rows = rows.filter((card) => {
          const category = Number(card.snoozed_forever || 0) === 1
            ? 'known'
            : option_categories[card.last_snooze_option] || 'learning';
          return category === category_or_current_time;
        });
      } else {
        rows = rows
          .filter((card) => Number(card.snoozed_forever || 0) === 0)
          .filter((card) => (
            !card.snoozed_until
            || String(card.snoozed_until) <= String(category_or_current_time)
          ));
      }
      rows.sort((left, right) => Number(left.id) - Number(right.id));
      return { results: rows };
    }
    if (normalized === 'pragma table_info(fitness_exercises)') {
      return {
        results: [...this.db.fitness_exercise_columns].map((name, index) => ({
          cid: index,
          name,
        })),
      };
    }
    if (normalized === 'pragma table_info(fitness_workout_block_items)') {
      return {
        results: [...this.db.fitness_workout_block_item_columns].map((name, index) => ({
          cid: index,
          name,
        })),
      };
    }

    if (normalized.includes('from calendar_days')) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.calendar_days.values()]
        .filter((day) => day.user_id === user_id && day.date >= start_date && day.date <= end_date)
        .sort((left, right) => left.date.localeCompare(right.date));
      return { results: rows };
    }

    if (normalized.includes('from calendar_entries')) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.calendar_entries.values()]
        .filter((entry) => entry.user_id === user_id && entry.date >= start_date && entry.date <= end_date)
        .sort((left, right) => (
          left.date.localeCompare(right.date)
          || Number(left.sort_order || 0) - Number(right.sort_order || 0)
          || String(left.start_time || '').localeCompare(String(right.start_time || ''))
        ));
      return { results: rows };
    }

    if (normalized.includes('from calendar_time_abstractions')) {
      const [user_id] = this.values;
      const rows = [...this.db.calendar_time_abstractions.values()]
        .filter((abstraction) => abstraction.user_id === user_id)
        .filter((abstraction) => !normalized.includes('is_enabled = 1') || Number(abstraction.is_enabled || 0) === 1)
        .sort((left, right) => Number(left.sort_order || 0) - Number(right.sort_order || 0) || String(left.name).localeCompare(String(right.name)));
      return { results: rows };
    }

    if (normalized.includes('from finance_accounts')) {
      const [user_id, include_archived] = this.values;
      const rows = [...this.db.finance_accounts.values()]
        .filter((account) => account.user_id === user_id)
        .filter((account) => !normalized.includes('is_bank_account = 1') || Number(account.is_bank_account || 0) === 1)
        .filter((account) => Number(include_archived || 0) === 1 || Number(account.is_archived || 0) === 0);
      return { results: sort_finance_accounts(rows) };
    }

    if (normalized.includes('from finance_journal_entries')) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.finance_journal_entries.values()]
        .filter((entry) => entry.user_id === user_id && entry.entry_date >= start_date && entry.entry_date <= end_date);
      return { results: sort_finance_entries(rows) };
    }

    if (normalized.includes('from finance_journal_lines')) {
      const entry_ids = new Set(this.values);
      const rows = [...this.db.finance_journal_lines.values()]
        .filter((line) => entry_ids.has(line.entry_id))
        .sort((left, right) => String(left.created_at).localeCompare(String(right.created_at)));
      return { results: rows };
    }

    if (normalized.includes('from finance_recurring_templates')) {
      const [user_id, include_archived] = this.values;
      const rows = [...this.db.finance_recurring_templates.values()]
        .filter((template) => template.user_id === user_id)
        .filter((template) => Number(include_archived || 0) === 1 || Number(template.is_archived || 0) === 0)
        .sort((left, right) => String(left.start_date).localeCompare(String(right.start_date)) || String(left.description).localeCompare(String(right.description)));
      return { results: rows };
    }

    if (normalized.includes('from finance_recurring_occurrence_overrides')) {
      const [user_id, ...rest] = this.values;
      const dates = normalized.includes('occurrence_date >=');
      const start = dates ? rest.at(-2) : null;
      const end = dates ? rest.at(-1) : null;
      const template_ids = new Set(dates ? rest.slice(0, -2) : rest);
      const rows = [...this.db.finance_recurring_occurrence_overrides.values()]
        .filter((row) => row.user_id === user_id && template_ids.has(row.recurring_entry_id))
        .filter((row) => !dates || (row.occurrence_date >= start && row.occurrence_date <= end));
      return { results: rows };
    }

    if (normalized.includes('from finance_entry_edit_history')) {
      const [user_id, id, occurrence_date] = this.values;
      let rows = [...this.db.finance_entry_edit_history.values()].filter((row) => row.user_id === user_id);
      if (normalized.includes('recurring_entry_id = ?2')) rows = rows.filter((row) => row.recurring_entry_id === id && row.occurrence_date === occurrence_date);
      else rows = rows.filter((row) => row.journal_entry_id === id);
      rows.sort((a, b) => String(b.edited_at).localeCompare(String(a.edited_at)));
      return { results: rows };
    }

    if (normalized.includes('from finance_recurring_skips')) {
      const template_ids = new Set(this.values);
      const rows = [...this.db.finance_recurring_skips.values()]
        .filter((skip) => template_ids.has(skip.recurring_template_id))
        .sort((left, right) => String(left.occurrence_date).localeCompare(String(right.occurrence_date)));
      return { results: rows };
    }

    if (normalized.includes('from work_employers')) {
      const [user_id, include_archived] = this.values;
      const rows = [...this.db.work_employers.values()]
        .filter((employer) => employer.user_id === user_id)
        .filter((employer) => Number(include_archived || 0) === 1 || Number(employer.is_archived || 0) === 0)
        .sort((left, right) => Number(left.is_archived || 0) - Number(right.is_archived || 0) || String(left.name).localeCompare(String(right.name)));
      return { results: rows };
    }

    if (normalized.includes('from work_shift_templates')) {
      const [user_id, include_archived] = this.values;
      const rows = [...this.db.work_shift_templates.values()]
        .filter((template) => template.user_id === user_id)
        .filter((template) => Number(include_archived || 0) === 1 || Number(template.is_archived || 0) === 0)
        .map((template) => join_work_shift(this.db, template))
        .sort((left, right) => String(left.start_date).localeCompare(String(right.start_date)) || String(left.start_time).localeCompare(String(right.start_time)));
      return { results: rows };
    }

    if (normalized.includes('from work_shift_occurrence_overrides')) {
      const user_id = this.values[0];
      const template_ids = new Set(this.values.slice(1));
      const rows = [...this.db.work_shift_occurrence_overrides.values()]
        .filter((override) => override.user_id === user_id && template_ids.has(override.shift_template_id))
        .sort((left, right) => String(left.effective_date).localeCompare(String(right.effective_date)) || String(left.start_time).localeCompare(String(right.start_time)));
      return { results: rows };
    }

    if (normalized.includes('from work_shift_skips')) {
      const user_id = this.values[0];
      const template_ids = new Set(this.values.slice(1));
      const rows = [...this.db.work_shift_skips.values()]
        .filter((skip) => skip.user_id === user_id && template_ids.has(skip.shift_template_id))
        .sort((left, right) => String(left.occurrence_date).localeCompare(String(right.occurrence_date)));
      return { results: rows };
    }

    if (normalized.includes('from fitness_exercises')) {
      const [user_id] = this.values;
      const rows = [...this.db.fitness_exercises.values()]
        .filter((exercise) => exercise.user_id === user_id)
        .filter((exercise) => !normalized.includes('coalesce(is_default, 0) = 0') || Number(exercise.is_default || 0) === 0)
        .sort((left, right) => String(left.name).localeCompare(String(right.name)));
      return { results: rows };
    }

    if (normalized.includes('from fitness_workout_block_items')) {
      const workout_ids = new Set(this.values.map(Number));
      const rows = [...this.db.fitness_workout_block_items.values()]
        .map((row) => join_fitness_workout_block_item(this.db, row))
        .filter((row) => workout_ids.has(Number(row.workout_id)))
        .sort((left, right) => {
          const left_block = this.db.fitness_workout_blocks.get(Number(left.block_id));
          const right_block = this.db.fitness_workout_blocks.get(Number(right.block_id));
          return Number(left.workout_id) - Number(right.workout_id)
            || Number(left_block?.position || 0) - Number(right_block?.position || 0)
            || Number(left.round_number) - Number(right.round_number)
            || Number(left.position) - Number(right.position)
            || Number(left.id) - Number(right.id);
        });
      return { results: rows };
    }

    if (normalized.includes('from fitness_workout_blocks b') && normalized.includes('count(b.id) as reference_count')) {
      const [user_id, target_id] = this.values;
      const grouped = new Map();
      for (const block of this.db.fitness_workout_blocks.values()) {
        const workout = this.db.fitness_workouts.get(Number(block.workout_id));
        if (
          workout?.user_id === user_id
          && !workout.archived_at
          && block.block_type === 'workout_ref'
          && Number(block.referenced_workout_id) === Number(target_id)
        ) {
          const current = grouped.get(Number(workout.id)) || { id: workout.id, name: workout.name, reference_count: 0 };
          current.reference_count += 1;
          grouped.set(Number(workout.id), current);
        }
      }
      const rows = [...grouped.values()]
        .sort((left, right) => String(left.name).localeCompare(String(right.name)) || Number(left.id) - Number(right.id));
      return { results: rows };
    }

    if (normalized.includes('from fitness_workout_blocks b') && normalized.includes('select b.id, b.workout_id')) {
      const [user_id, target_id] = this.values;
      const rows = [...this.db.fitness_workout_blocks.values()]
        .filter((block) => {
          const workout = this.db.fitness_workouts.get(Number(block.workout_id));
          return workout?.user_id === user_id
            && !workout.archived_at
            && block.block_type === 'workout_ref'
            && Number(block.referenced_workout_id) === Number(target_id);
        })
        .map((block) => {
          const workout = this.db.fitness_workouts.get(Number(block.workout_id));
          return {
            id: block.id,
            workout_id: block.workout_id,
            position: block.position,
            workout_name: workout?.name || null,
          };
        })
        .sort((left, right) => Number(left.workout_id) - Number(right.workout_id) || Number(left.position) - Number(right.position) || Number(left.id) - Number(right.id));
      return { results: rows };
    }

    if (normalized.includes('from fitness_workout_blocks b') && normalized.includes('referenced_workout_id')) {
      const [user_id] = this.values;
      const rows = [...this.db.fitness_workout_blocks.values()]
        .filter((block) => block.block_type === 'workout_ref' && block.referenced_workout_id)
        .filter((block) => {
          const workout = this.db.fitness_workouts.get(Number(block.workout_id));
          return workout?.user_id === user_id && !workout.archived_at;
        })
        .map((block) => ({
          workout_id: block.workout_id,
          referenced_workout_id: block.referenced_workout_id,
        }));
      return { results: rows };
    }

    if (normalized.includes('from fitness_workout_blocks')) {
      const workout_ids = new Set(this.values.map(Number));
      const rows = [...this.db.fitness_workout_blocks.values()]
        .filter((row) => workout_ids.has(Number(row.workout_id)))
        .sort((left, right) => Number(left.workout_id) - Number(right.workout_id) || Number(left.position) - Number(right.position) || Number(left.id) - Number(right.id));
      return { results: rows };
    }

    if (normalized.includes('from fitness_scheduled_workouts')) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.fitness_scheduled_workouts.values()]
        .filter((row) => row.user_id === user_id && row.scheduled_date >= start_date && row.scheduled_date <= end_date)
        .map((row) => join_scheduled_fitness_workout(this.db, row))
        .sort((left, right) => String(left.scheduled_date).localeCompare(String(right.scheduled_date)) || String(left.start_time).localeCompare(String(right.start_time)) || Number(left.id) - Number(right.id));
      return { results: rows };
    }

    if (normalized.includes('from fitness_workouts')) {
      const [user_id] = this.values;
      const rows = [...this.db.fitness_workouts.values()]
        .filter((workout) => workout.user_id === user_id)
        .filter((workout) => !normalized.includes('archived_at is null') || !workout.archived_at)
        .sort((left, right) => String(left.name).localeCompare(String(right.name)) || String(left.created_at).localeCompare(String(right.created_at)));
      return { results: rows };
    }

    if (normalized.includes('from sync_changes')) {
      const [user_id, since_value, limit] = this.values;
      const rows = [...this.db.sync_changes.values()]
        .filter((change) => {
          if (change.user_id !== user_id) return false;
          if (normalized.includes('changed_at >')) return String(change.changed_at) > String(since_value || '');
          return Number(change.id) > Number(since_value || 0);
        })
        .sort((left, right) => Number(left.id) - Number(right.id))
        .slice(0, Number(limit || 500));
      return { results: rows };
    }

    if (normalized.includes('from user_settings')) {
      const [user_id] = this.values;
      const rows = [...this.db.user_settings.values()]
        .filter((setting) => setting.user_id === user_id)
        .sort((left, right) => String(left.setting_key).localeCompare(String(right.setting_key)));
      return { results: rows };
    }

    if (normalized.includes('from user_files')) {
      const [user_id] = this.values;
      const rows = [...this.db.user_files.values()]
        .filter((file) => file.user_id === user_id && file.status === 'active')
        .sort((left, right) => String(right.created_at).localeCompare(String(left.created_at)) || String(left.original_filename).localeCompare(String(right.original_filename)));
      return { results: rows };
    }

    if (normalized.includes('from taggings') && normalized.includes('join tags')) {
      const user_id = this.values[0];
      const entity_type = this.values[1];
      const entity_ids = new Set(this.values.slice(2));
      const rows = [];

      for (const tagging of this.db.taggings.values()) {
        if (tagging.user_id !== user_id || tagging.entity_type !== entity_type || !entity_ids.has(tagging.entity_id)) continue;
        const tag = [...this.db.tags.values()].find((_tag) => _tag.user_id === user_id && _tag.id === tagging.tag_id);
        if (!tag) continue;
        rows.push({
          entity_id: tagging.entity_id,
          id: tag.id,
          name: tag.name,
          slug: tag.slug,
        });
      }

      rows.sort((left, right) => left.name.toLowerCase().localeCompare(right.name.toLowerCase()) || left.name.localeCompare(right.name));
      return { results: rows };
    }

    if (normalized.includes('from entry_snoozes')) {
      const [user_id, entity_type] = this.values;
      const entity_ids = new Set(this.values.slice(2).map(String));
      const rows = [...this.db.entry_snoozes.values()]
        .filter((snooze) => (
          snooze.user_id === user_id
          && snooze.entity_type === entity_type
          && (!entity_ids.size || entity_ids.has(String(snooze.entity_id)))
        ))
        .sort((left, right) => String(left.entity_id).localeCompare(String(right.entity_id)));
      return { results: rows };
    }

    if (normalized.includes('from tags')) {
      const user_id = this.values[0];
      const rows = [...this.db.tags.values()]
        .filter((tag) => tag.user_id === user_id)
        .map((tag) => ({ id: tag.id, name: tag.name, slug: tag.slug }))
        .sort((left, right) => left.name.toLowerCase().localeCompare(right.name.toLowerCase()) || left.name.localeCompare(right.name));
      return { results: rows };
    }

    if (normalized.includes('from platform_operation_logs')) {
      let index = 0;
      let rows = [...this.db.platform_operation_logs.values()];
      if (normalized.includes('id > ?')) {
        const after_id = Number(this.values[index++]);
        rows = rows.filter((row) => Number(row.id) > after_id);
      }
      if (normalized.includes('source = ?')) {
        const source = this.values[index++];
        rows = rows.filter((row) => row.source === source);
      }
      if (normalized.includes('level = ?')) {
        const level = this.values[index++];
        rows = rows.filter((row) => row.level === level);
      }
      if (normalized.includes('request_id = ?')) {
        const request_id = this.values[index++];
        rows = rows.filter((row) => row.request_id === request_id);
      }
      if (normalized.includes('message like ?')) {
        const query = String(this.values[index++] || '').replace(/^%|%$/g, '').toLowerCase();
        index += 2;
        rows = rows.filter((row) => [
          row.message,
          row.operation,
          row.details_json,
        ].some((value) => String(value || '').toLowerCase().includes(query)));
      }
      const limit = Number(this.values[this.values.length - 1] || 200);
      rows.sort((left, right) => Number(left.id) - Number(right.id));
      if (normalized.includes('order by id desc')) rows.reverse();
      return { results: rows.slice(0, limit) };
    }

    if (normalized.includes('from nutrition_foods')) {
      const [user_id, include_archived, query] = this.values;
      const normalized_query = String(query || '').replace(/^%|%$/g, '');
      let rows = [...this.db.nutrition_foods.values()]
        .filter((food) => food.user_id === user_id)
        .filter((food) => Number(include_archived || 0) === 1 || !food.archived_at);
      if (normalized_query) {
        rows = rows.filter((food) => (
          String(food.normalized_name || '').includes(normalized_query)
          || String(food.normalized_brand || '').includes(normalized_query)
        ));
      }
      return { results: sort_nutrition_foods(rows) };
    }

    if (normalized.includes('from nutrition_meal_plans') && normalized.includes('union all')) {
      const [user_id, start, end] = this.values;
      const in_range = (user, date) => user === user_id && date >= start && date <= end;
      const plans = [...this.db.nutrition_meal_plans.values()]
        .filter(p => p.status !== 'eaten' && in_range(p.user_id, p.plan_date))
        .map(p => ({ id: p.id, kind: 'plan', date: p.plan_date, start_time: p.plan_time, title: p.title, status: p.status }));
      const logs = [...this.db.nutrition_log_entries.values()]
        .filter(e => in_range(e.user_id, e.entry_date))
        .map(e => ({ id: e.id, kind: 'log', date: e.entry_date, start_time: e.entry_time, title: e.food_name, status: 'logged' }));
      return { results: [...plans, ...logs] };
    }

    if (normalized.includes('from nutrition_log_entries')) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.nutrition_log_entries.values()]
        .filter((entry) => entry.user_id === user_id && entry.entry_date >= start_date && entry.entry_date <= end_date);
      return { results: sort_nutrition_log_entries(rows) };
    }

    if (normalized.includes('from nutrition_meal_plans')) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.nutrition_meal_plans.values()]
        .filter((plan) => plan.user_id === user_id && plan.plan_date >= start_date && plan.plan_date <= end_date);
      return { results: sort_nutrition_meal_plans(rows) };
    }

    if (normalized.includes('from nutrition_meal_plan_items')) {
      const [plan_id] = this.values;
      const rows = [...this.db.nutrition_meal_plan_items.values()]
        .filter((item) => Number(item.plan_id) === Number(plan_id))
        .sort((left, right) => Number(left.position || 0) - Number(right.position || 0) || Number(left.id) - Number(right.id));
      return { results: rows };
    }

    if (normalized.includes('from journal_entries')) {
      if (normalized.includes("status != 'cancelled'")) {
        const [user_id, start_date, end_date] = this.values;
        let rows = [...this.db.journal_entries.values()]
          .filter((entry) => entry.user_id === user_id && entry.status !== 'cancelled')
          .filter((entry) => (
            entry.entry_date
            && entry.entry_date <= end_date
            && (entry.end_date || entry.entry_date) >= start_date
          ));
        if (normalized.includes("kind != 'note'")) rows = rows.filter((entry) => entry.kind !== 'note');
        return { results: sort_journal_entries(rows) };
      }

      let index = 0;
      let entries = [...this.db.journal_entries.values()];
      if (normalized.includes('user_id = ?')) {
        const user_id = this.values[index++];
        entries = entries.filter((entry) => entry.user_id === user_id);
      }
      if (normalized.includes('status = ?')) {
        const status = this.values[index++];
        entries = entries.filter((entry) => entry.status === status);
      }
      if (normalized.includes('kind = ?')) {
        const kind = this.values[index++];
        entries = entries.filter((entry) => entry.kind === kind);
      }
      if (normalized.includes('entry_type = ?')) {
        const entry_type = this.values[index++];
        entries = entries.filter((entry) => (entry.entry_type || 'event') === entry_type);
      }
      if (normalized.includes('coalesce(end_date, entry_date) >= ?')) {
        const end_date = this.values[index++];
        const start_date = this.values[index++];
        entries = entries.filter((entry) => (
          entry.entry_date
          && entry.entry_date <= end_date
          && (entry.end_date || entry.entry_date) >= start_date
        ));
      } else if (normalized.includes('entry_date = ?')) {
        const entry_date = this.values[index++];
        entries = entries.filter((entry) => entry.entry_date === entry_date);
      }
      const sorted = normalized.includes('case when entry_date is null')
        ? sort_journal_feed_entries(entries)
        : sort_journal_entries(entries);
      return { results: sorted.slice(0, 100) };
    }

    if (!normalized.includes('from todos')) throw new Error(`Unsupported all SQL: ${this.sql}`);

    if (normalized.includes("status != 'cancelled'")) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.todos.values()]
        .filter((todo) => todo.user_id === user_id && todo.status !== 'cancelled')
        .filter((todo) => {
          const dates = [todo.due_date, todo.due_at && String(todo.due_at).slice(0, 10), todo.do_at && String(todo.do_at).slice(0, 10)].filter(Boolean);
          return dates.some((date) => date >= start_date && date <= end_date);
        });
      return { results: sort_todos(rows) };
    }

    let index = 0;
    let todos = [...this.db.todos.values()];
    if (normalized.includes('user_id = ?')) {
      const user_id = this.values[index++];
      todos = todos.filter((todo) => todo.user_id === user_id);
    }
    if (normalized.includes('status = ?')) {
      const status = this.values[index++];
      todos = todos.filter((todo) => todo.status === status);
    }
    if (normalized.includes('due_date = ?')) {
      const due_date = this.values[index++];
      todos = todos.filter((todo) => todo.due_date === due_date);
    }
    if (normalized.includes('entry_type = ?')) {
      const entry_type = this.values[index++];
      todos = todos.filter((todo) => (todo.entry_type || 'todo') === entry_type);
    }
    return { results: sort_todos(todos) };
  }
}

export class FakeD1 {
  constructor() {
    this.users = new Map();
    this.auth_sessions = new Map();
    this.telegram_link_codes = new Map();
    this.todos = new Map();
    this.journal_entries = new Map();
    this.entry_snoozes = new Map();
    this.knowledge_flash_cards = new Map();
    this.calendar_days = new Map();
    this.calendar_entries = new Map();
    this.calendar_time_abstractions = new Map();
    this.work_employers = new Map();
    this.work_shift_templates = new Map();
    this.work_shift_occurrence_overrides = new Map();
    this.work_shift_skips = new Map();
    this.fitness_exercises = new Map();
    this.fitness_exercise_columns = new Set([
      ...FITNESS_EXERCISE_BASE_COLUMNS,
      ...Object.keys(FITNESS_EXERCISE_CONFIG_COLUMN_DEFAULTS),
    ]);
    this.fitness_workouts = new Map();
    this.fitness_workout_blocks = new Map();
    this.fitness_workout_block_items = new Map();
    this.fitness_workout_block_item_columns = new Set([
      ...FITNESS_WORKOUT_BLOCK_ITEM_BASE_COLUMNS,
      ...Object.keys(FITNESS_WORKOUT_BLOCK_ITEM_DELTA_COLUMN_DEFAULTS),
    ]);
    this.fitness_scheduled_workouts = new Map();
    this.nutrition_foods = new Map();
    this.nutrition_log_entries = new Map();
    this.nutrition_meal_plans = new Map();
    this.nutrition_meal_plan_items = new Map();
    this.finance_accounts = new Map();
    this.finance_journal_entries = new Map();
    this.finance_journal_lines = new Map();
    this.finance_recurring_templates = new Map();
    this.finance_recurring_skips = new Map();
    this.finance_recurring_occurrence_overrides = new Map();
    this.finance_entry_edit_history = new Map();
    this.tags = new Map();
    this.taggings = new Map();
    this.user_identities = new Map();
    this.processed_messages = new Map();
    this.pending_messages = new Map();
    this.platform_operation_logs = new Map();
    this.sync_changes = new Map();
    this.user_settings = new Map();
    this.user_files = new Map();
    this.next_platform_log_id = 1;
    this.next_entry_snooze_id = 1;
    this.next_sync_change_id = 1;
    this.next_fitness_exercise_id = 1;
    this.next_fitness_workout_id = 1;
    this.next_fitness_workout_block_id = 1;
    this.next_fitness_workout_block_item_id = 1;
    this.next_fitness_scheduled_workout_id = 1;
    this.next_nutrition_food_id = 1;
    this.next_nutrition_log_entry_id = 1;
    this.next_nutrition_meal_plan_id = 1;
    this.next_nutrition_meal_plan_item_id = 1;
    this.prepared_sql = [];
  }

  prepare(sql) {
    this.prepared_sql.push(sql);
    return new FakeStatement(this, sql);
  }

  async batch(statements) {
    const results = [];
    for (const statement of statements) {
      results.push(await statement.run());
    }
    return results;
  }
}
