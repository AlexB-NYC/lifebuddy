import { record_sync_change } from "./sync_repository.mjs";
import { normalize_hhmm } from "./time_format.mjs";

export const NUTRITION_MEAL_TYPES = new Set(["breakfast", "lunch", "dinner", "snack", "other"]);
export const NUTRITION_PLAN_STATUSES = new Set(["planned", "eaten", "skipped"]);

const FOOD_COLUMNS = `
  id,
  user_id,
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
  archived_at,
  created_at,
  updated_at
`;

const LOG_COLUMNS = `
  id,
  user_id,
  food_id,
  entry_date,
  entry_time,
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
  created_at,
  updated_at
`;

const PLAN_COLUMNS = `
  id,
  user_id,
  plan_date,
  plan_time,
  meal_type,
  title,
  notes,
  status,
  eaten_at,
  created_at,
  updated_at
`;

const PLAN_ITEM_COLUMNS = `
  id,
  plan_id,
  food_id,
  position,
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
  created_at,
  updated_at
`;

function iso_now(now = new Date()) {
  return now instanceof Date ? now.toISOString() : String(now);
}

function sync_nutrition_change(db, user_id, operation, entry, previous_date) {
  const date = entry.plan_date || entry.entry_date;
  return record_sync_change(db, {
    user_id,
    entity_type: entry.plan_date ? "nutrition_meal_plan" : "nutrition_log_entry",
    entity_id: entry.id,
    operation,
    scope_json: {
      modules: ["calendar"],
      dates: previous_date && previous_date !== date ? [previous_date, date] : [date],
    },
  });
}

function clean_whitespace(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function required_text(value, label, max_length) {
  const text = clean_whitespace(value);
  if (!text) {
    throw new Error(`${label} is required.`);
  }
  if (max_length && text.length > max_length) {
    throw new Error(`${label} must be ${max_length} characters or fewer.`);
  }
  return text;
}

function optional_text(value, label, max_length) {
  const text = clean_whitespace(value);
  if (!text) {
    return null;
  }
  if (max_length && text.length > max_length) {
    throw new Error(`${label} must be ${max_length} characters or fewer.`);
  }
  return text;
}

function has_value(input, key) {
  if (!input || input[key] === undefined || input[key] === null) {
    return false;
  }
  if (typeof input[key] === "string" && !input[key].trim()) {
    return false;
  }
  return true;
}

export function normalize_food_name(value) {
  return clean_whitespace(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\w\s]+/g, " ")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalize_brand(value) {
  const text = optional_text(value, "Brand", 120);
  return text ? normalize_food_name(text) : null;
}

export function validate_nutrition_date(value, label = "Date") {
  const text = clean_whitespace(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new Error(`${label} must be a YYYY-MM-DD date.`);
  }
  const [year, month, day] = text.split("-").map((part) => Number(part));
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error(`${label} must be a real calendar date.`);
  }
  return text;
}

export function validate_meal_type(value) {
  const meal_type = clean_whitespace(value || "other").toLowerCase();
  if (!NUTRITION_MEAL_TYPES.has(meal_type)) {
    throw new Error("Meal type must be breakfast, lunch, dinner, snack, or other.");
  }
  return meal_type;
}

function validate_plan_status(value) {
  const status = clean_whitespace(value || "planned").toLowerCase();
  if (!NUTRITION_PLAN_STATUSES.has(status)) {
    throw new Error("Meal plan status must be planned, eaten, or skipped.");
  }
  return status;
}

function normalize_number(value, label, { nullable = false, positive = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (nullable) return null;
    if (positive) throw new Error(`${label} must be greater than zero.`);
    return 0;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new Error(`${label} must be a finite number.`);
  }
  if (positive ? number <= 0 : number < 0) {
    throw new Error(`${label} must be ${positive ? "greater than zero" : "non-negative"}.`);
  }
  return number;
}

export function normalize_macro_value(value, label, { nullable = false } = {}) {
  return normalize_number(value, label, { nullable, positive: false });
}

function normalize_serving_quantity(value) {
  return normalize_number(value ?? 1, "Serving quantity", { positive: true });
}

function normalize_serving_amount(value) {
  return normalize_number(value, "Serving amount", { nullable: true, positive: true });
}

function scale_value(value, quantity) {
  if (value === null || value === undefined) {
    return null;
  }
  return Number(value) * quantity;
}

export function normalize_food_payload(input = {}) {
  const name = required_text(input.name, "Food name", 160);
  const brand = optional_text(input.brand, "Brand", 120);
  return {
    name,
    normalized_name: normalize_food_name(name),
    brand,
    normalized_brand: normalize_brand(brand),
    serving_amount: normalize_serving_amount(input.serving_amount),
    serving_unit: optional_text(input.serving_unit, "Serving unit", 40),
    calories: normalize_macro_value(input.calories, "Calories"),
    protein_g: normalize_macro_value(input.protein_g, "Protein"),
    carbs_g: normalize_macro_value(input.carbs_g, "Carbs"),
    fat_g: normalize_macro_value(input.fat_g, "Fat"),
    fiber_g: normalize_macro_value(input.fiber_g, "Fiber", { nullable: true }),
    sugar_g: normalize_macro_value(input.sugar_g, "Sugar", { nullable: true }),
    sodium_mg: normalize_macro_value(input.sodium_mg, "Sodium", { nullable: true }),
    notes: optional_text(input.notes, "Notes", 1000),
    source: optional_text(input.source, "Source", 40) || "web",
  };
}

function normalize_food_snapshot(input = {}, { existing_food = null } = {}) {
  const serving_quantity = normalize_serving_quantity(input.serving_quantity);
  const food_name = existing_food
    ? required_text(input.food_name || existing_food.name, "Food name", 160)
    : required_text(input.food_name || input.name, "Food name", 160);
  const serving_unit = optional_text(
    input.serving_unit === undefined ? existing_food?.serving_unit : input.serving_unit,
    "Serving unit",
    40,
  );
  const from_food = Boolean(existing_food);
  const macro_value = (key, label, { nullable = false } = {}) => {
    if (has_value(input, key) || (nullable && input[key] === null)) {
      return normalize_macro_value(input[key], label, { nullable });
    }
    if (from_food) {
      return scale_value(existing_food[key], serving_quantity) ?? (nullable ? null : 0);
    }
    return normalize_macro_value(input[key], label, { nullable });
  };
  return {
    food_id: existing_food?.id ? Number(existing_food.id) : input.food_id ? Number(input.food_id) : null,
    food_name,
    serving_quantity,
    serving_unit,
    calories: macro_value("calories", "Calories"),
    protein_g: macro_value("protein_g", "Protein"),
    carbs_g: macro_value("carbs_g", "Carbs"),
    fat_g: macro_value("fat_g", "Fat"),
    fiber_g: macro_value("fiber_g", "Fiber", { nullable: true }),
    sugar_g: macro_value("sugar_g", "Sugar", { nullable: true }),
    sodium_mg: macro_value("sodium_mg", "Sodium", { nullable: true }),
    notes: optional_text(input.notes, "Notes", 1000),
  };
}

export function normalize_log_entry_payload(input = {}, { existing_food = null } = {}) {
  return {
    ...normalize_food_snapshot(input, { existing_food }),
    entry_date: validate_nutrition_date(input.entry_date, "Entry date"),
    entry_time: normalize_hhmm(input.entry_time) ?? null,
    meal_type: validate_meal_type(input.meal_type),
    source: optional_text(input.source, "Source", 40) || "web",
    raw_input: optional_text(input.raw_input, "Raw input", 1000),
  };
}

function normalize_plan_item_payload(input = {}, { existing_food = null, position = 0 } = {}) {
  const snapshot = normalize_food_snapshot(input, { existing_food });
  return {
    ...snapshot,
    position: Number.isFinite(Number(input.position)) ? Number(input.position) : position,
  };
}

function normalize_meal_fields(input) {
  return {
    meal_type: validate_meal_type(input.meal_type),
    title: required_text(input.title, "Meal title", 160),
    notes: optional_text(input.notes, "Notes", 1000),
  };
}

export function normalize_meal_plan_payload(input = {}) {
  return {
    ...normalize_meal_fields(input),
    plan_date: validate_nutrition_date(input.plan_date, "Plan date"),
    plan_time: normalize_hhmm(input.plan_time) ?? null,
    status: validate_plan_status(input.status),
  };
}

function number_or_null(value) {
  return value === null || value === undefined ? null : Number(value);
}

function map_food(row) {
  if (!row) {
    return null;
  }
  return {
    ...row,
    id: Number(row.id),
    serving_amount: number_or_null(row.serving_amount),
    calories: Number(row.calories || 0),
    protein_g: Number(row.protein_g || 0),
    carbs_g: Number(row.carbs_g || 0),
    fat_g: Number(row.fat_g || 0),
    fiber_g: number_or_null(row.fiber_g),
    sugar_g: number_or_null(row.sugar_g),
    sodium_mg: number_or_null(row.sodium_mg),
  };
}

function map_log_entry(row) {
  if (!row) {
    return null;
  }
  return {
    ...row,
    id: Number(row.id),
    food_id: number_or_null(row.food_id),
    serving_quantity: Number(row.serving_quantity || 0),
    calories: Number(row.calories || 0),
    protein_g: Number(row.protein_g || 0),
    carbs_g: Number(row.carbs_g || 0),
    fat_g: Number(row.fat_g || 0),
    fiber_g: number_or_null(row.fiber_g),
    sugar_g: number_or_null(row.sugar_g),
    sodium_mg: number_or_null(row.sodium_mg),
  };
}

function map_plan(row) {
  if (!row) {
    return null;
  }
  return {
    ...row,
    id: Number(row.id),
    items: row.items || [],
  };
}

function map_plan_item(row) {
  if (!row) {
    return null;
  }
  return {
    ...row,
    id: Number(row.id),
    plan_id: Number(row.plan_id),
    food_id: number_or_null(row.food_id),
    position: Number(row.position || 0),
    serving_quantity: Number(row.serving_quantity || 0),
    calories: Number(row.calories || 0),
    protein_g: Number(row.protein_g || 0),
    carbs_g: Number(row.carbs_g || 0),
    fat_g: Number(row.fat_g || 0),
    fiber_g: number_or_null(row.fiber_g),
    sugar_g: number_or_null(row.sugar_g),
    sodium_mg: number_or_null(row.sodium_mg),
  };
}

async function get_nutrition_food(db, user_id, food_id, { include_archived = false } = {}) {
  const id = Number(food_id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Food ID must be a positive integer.");
  }
  const row = await db
    .prepare(
      `SELECT ${FOOD_COLUMNS}
       FROM nutrition_foods
       WHERE user_id = ?1 AND id = ?2 AND (?3 = 1 OR archived_at IS NULL)`,
    )
    .bind(user_id, id, include_archived ? 1 : 0)
    .first();
  if (!row) {
    throw new Error("Food not found.");
  }
  return map_food(row);
}

async function get_nutrition_log_entry(db, user_id, entry_id) {
  const id = Number(entry_id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Log entry ID must be a positive integer.");
  }
  const row = await db
    .prepare(
      `SELECT ${LOG_COLUMNS}
       FROM nutrition_log_entries
       WHERE user_id = ?1 AND id = ?2`,
    )
    .bind(user_id, id)
    .first();
  if (!row) {
    throw new Error("Nutrition log entry not found.");
  }
  return map_log_entry(row);
}

async function get_nutrition_meal_plan(db, user_id, plan_id) {
  const id = Number(plan_id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Meal plan ID must be a positive integer.");
  }
  const row = await db
    .prepare(
      `SELECT ${PLAN_COLUMNS}
       FROM nutrition_meal_plans
       WHERE user_id = ?1 AND id = ?2`,
    )
    .bind(user_id, id)
    .first();
  if (!row) {
    throw new Error("Meal plan not found.");
  }
  const plan = map_plan(row);
  plan.items = await list_nutrition_meal_plan_items(db, plan.id);
  return plan;
}

async function list_nutrition_meal_plan_items(db, plan_id) {
  const result = await db
    .prepare(
      `SELECT ${PLAN_ITEM_COLUMNS}
       FROM nutrition_meal_plan_items
       WHERE plan_id = ?1
       ORDER BY position ASC, id ASC`,
    )
    .bind(Number(plan_id))
    .all();
  return (result.results || []).map(map_plan_item);
}

export async function list_nutrition_foods(db, user_id, filters = {}) {
  const query = normalize_food_name(filters.q || "");
  const result = await db
    .prepare(
      `SELECT ${FOOD_COLUMNS}
       FROM nutrition_foods
       WHERE user_id = ?1
         AND (?2 = 1 OR archived_at IS NULL)
         AND (?3 IS NULL OR normalized_name LIKE ?3 OR normalized_brand LIKE ?3)
       ORDER BY normalized_name ASC, normalized_brand ASC, id ASC`,
    )
    .bind(user_id, filters.include_archived ? 1 : 0, query ? `%${query}%` : null)
    .all();
  return (result.results || []).map(map_food);
}

export async function create_nutrition_food(db, user_id, input, now = new Date()) {
  const payload = normalize_food_payload(input);
  const timestamp = iso_now(now);
  const result = await db
    .prepare(
      `INSERT INTO nutrition_foods (
        user_id, name, normalized_name, brand, normalized_brand, serving_amount, serving_unit,
        calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, notes, source,
        created_at, updated_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)`,
    )
    .bind(
      user_id,
      payload.name,
      payload.normalized_name,
      payload.brand,
      payload.normalized_brand,
      payload.serving_amount,
      payload.serving_unit,
      payload.calories,
      payload.protein_g,
      payload.carbs_g,
      payload.fat_g,
      payload.fiber_g,
      payload.sugar_g,
      payload.sodium_mg,
      payload.notes,
      payload.source,
      timestamp,
      timestamp,
    )
    .run();
  return get_nutrition_food(db, user_id, result.meta.last_row_id, { include_archived: true });
}

export async function update_nutrition_food(db, user_id, food_id, updates, now = new Date()) {
  await get_nutrition_food(db, user_id, food_id, { include_archived: true });
  const payload = normalize_food_payload(updates);
  const timestamp = iso_now(now);
  await db
    .prepare(
      `UPDATE nutrition_foods
       SET name = ?3,
           normalized_name = ?4,
           brand = ?5,
           normalized_brand = ?6,
           serving_amount = ?7,
           serving_unit = ?8,
           calories = ?9,
           protein_g = ?10,
           carbs_g = ?11,
           fat_g = ?12,
           fiber_g = ?13,
           sugar_g = ?14,
           sodium_mg = ?15,
           notes = ?16,
           source = ?17,
           updated_at = ?18
       WHERE user_id = ?1 AND id = ?2`,
    )
    .bind(
      user_id,
      Number(food_id),
      payload.name,
      payload.normalized_name,
      payload.brand,
      payload.normalized_brand,
      payload.serving_amount,
      payload.serving_unit,
      payload.calories,
      payload.protein_g,
      payload.carbs_g,
      payload.fat_g,
      payload.fiber_g,
      payload.sugar_g,
      payload.sodium_mg,
      payload.notes,
      payload.source,
      timestamp,
    )
    .run();
  return get_nutrition_food(db, user_id, food_id, { include_archived: true });
}

export async function archive_nutrition_food(db, user_id, food_id, now = new Date()) {
  await get_nutrition_food(db, user_id, food_id, { include_archived: true });
  const timestamp = iso_now(now);
  await db
    .prepare(
      `UPDATE nutrition_foods
       SET archived_at = COALESCE(archived_at, ?3), updated_at = ?3
       WHERE user_id = ?1 AND id = ?2`,
    )
    .bind(user_id, Number(food_id), timestamp)
    .run();
  return get_nutrition_food(db, user_id, food_id, { include_archived: true });
}

function normalize_date_range(filters = {}) {
  if (filters.date) {
    const date = validate_nutrition_date(filters.date, "Date");
    return { start_date: date, end_date: date };
  }
  const start_date = validate_nutrition_date(filters.start_date || filters.start, "Start date");
  const end_date = validate_nutrition_date(filters.end_date || filters.end, "End date");
  if (start_date > end_date) {
    throw new Error("Start date must be before or equal to end date.");
  }
  return { start_date, end_date };
}

export async function list_nutrition_log_entries(db, user_id, filters = {}) {
  const { start_date, end_date } = normalize_date_range(filters);
  const result = await db
    .prepare(
      `SELECT ${LOG_COLUMNS}
       FROM nutrition_log_entries
       WHERE user_id = ?1 AND entry_date >= ?2 AND entry_date <= ?3
       ORDER BY entry_date ASC, entry_time ASC, meal_type ASC, created_at ASC, id ASC`,
    )
    .bind(user_id, start_date, end_date)
    .all();
  return (result.results || []).map(map_log_entry);
}

function insert_log_statement(db, user_id, payload, timestamp) {
  return db
    .prepare(
      `INSERT INTO nutrition_log_entries (
        user_id, food_id, entry_date, meal_type, food_name, serving_quantity, serving_unit,
        calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, notes, source,
        raw_input, created_at, updated_at, entry_time
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)`,
    )
    .bind(
      user_id,
      payload.food_id,
      payload.entry_date,
      payload.meal_type,
      payload.food_name,
      payload.serving_quantity,
      payload.serving_unit,
      payload.calories,
      payload.protein_g,
      payload.carbs_g,
      payload.fat_g,
      payload.fiber_g,
      payload.sugar_g,
      payload.sodium_mg,
      payload.notes,
      payload.source,
      payload.raw_input,
      timestamp,
      timestamp,
      payload.entry_time,
    );
}

export async function create_nutrition_log_entry(db, user_id, input, now = new Date()) {
  const existing_food = input?.food_id
    ? await get_nutrition_food(db, user_id, input.food_id, { include_archived: false })
    : null;
  const payload = normalize_log_entry_payload(input, { existing_food });
  const timestamp = iso_now(now);
  const result = await insert_log_statement(db, user_id, payload, timestamp).run();
  const entry = await get_nutrition_log_entry(db, user_id, result.meta.last_row_id);
  await sync_nutrition_change(db, user_id, "create", entry);
  return entry;
}

export async function update_nutrition_log_entry(db, user_id, entry_id, updates, now = new Date()) {
  const existing = await get_nutrition_log_entry(db, user_id, entry_id);
  const replacing_food = updates.food_id && Number(updates.food_id) !== existing.food_id;
  const existing_food = replacing_food ? await get_nutrition_food(db, user_id, updates.food_id) : null;
  // Keep the schedule and use the replacement food's own nutrients.
  const base = replacing_food
    ? { entry_date: existing.entry_date, entry_time: existing.entry_time, meal_type: existing.meal_type,
        notes: existing.notes, source: existing.source, raw_input: existing.raw_input }
    : existing;
  const payload = normalize_log_entry_payload({ ...base, ...updates }, { existing_food });
  const timestamp = iso_now(now);
  await db
    .prepare(
      `UPDATE nutrition_log_entries
       SET food_id = ?3,
           entry_date = ?4,
           meal_type = ?5,
           food_name = ?6,
           serving_quantity = ?7,
           serving_unit = ?8,
           calories = ?9,
           protein_g = ?10,
           carbs_g = ?11,
           fat_g = ?12,
           fiber_g = ?13,
           sugar_g = ?14,
           sodium_mg = ?15,
           notes = ?16,
           source = ?17,
           raw_input = ?18,
           updated_at = ?19,
           entry_time = ?20
       WHERE user_id = ?1 AND id = ?2`,
    )
    .bind(
      user_id,
      Number(entry_id),
      payload.food_id,
      payload.entry_date,
      payload.meal_type,
      payload.food_name,
      payload.serving_quantity,
      payload.serving_unit,
      payload.calories,
      payload.protein_g,
      payload.carbs_g,
      payload.fat_g,
      payload.fiber_g,
      payload.sugar_g,
      payload.sodium_mg,
      payload.notes,
      payload.source,
      payload.raw_input,
      timestamp,
      payload.entry_time,
    )
    .run();
  const entry = await get_nutrition_log_entry(db, user_id, entry_id);
  await sync_nutrition_change(db, user_id, "update", entry, existing.entry_date);
  return entry;
}

export async function delete_nutrition_log_entry(db, user_id, entry_id) {
  const entry = await get_nutrition_log_entry(db, user_id, entry_id);
  await db
    .prepare("DELETE FROM nutrition_log_entries WHERE user_id = ?1 AND id = ?2")
    .bind(user_id, Number(entry_id))
    .run();
  await sync_nutrition_change(db, user_id, "delete", entry);
  return { id: entry.id, deleted: true };
}

export function nutrition_totals_for_entries(entries = []) {
  return entries.reduce(
    (totals, entry) => {
      totals.calories += Number(entry.calories || 0);
      totals.protein_g += Number(entry.protein_g || 0);
      totals.carbs_g += Number(entry.carbs_g || 0);
      totals.fat_g += Number(entry.fat_g || 0);
      totals.fiber_g += Number(entry.fiber_g || 0);
      totals.sugar_g += Number(entry.sugar_g || 0);
      totals.sodium_mg += Number(entry.sodium_mg || 0);
      return totals;
    },
    {
      calories: 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      fiber_g: 0,
      sugar_g: 0,
      sodium_mg: 0,
    },
  );
}

export function nutrition_totals_by_date(entries = []) {
  const totals_by_date = {};
  for (const entry of entries) {
    if (!totals_by_date[entry.entry_date]) {
      totals_by_date[entry.entry_date] = nutrition_totals_for_entries([]);
    }
    const totals = totals_by_date[entry.entry_date];
    totals.calories += Number(entry.calories || 0);
    totals.protein_g += Number(entry.protein_g || 0);
    totals.carbs_g += Number(entry.carbs_g || 0);
    totals.fat_g += Number(entry.fat_g || 0);
    totals.fiber_g += Number(entry.fiber_g || 0);
    totals.sugar_g += Number(entry.sugar_g || 0);
    totals.sodium_mg += Number(entry.sodium_mg || 0);
  }
  return totals_by_date;
}

export async function list_nutrition_meal_plans(db, user_id, filters = {}) {
  const { start_date, end_date } = normalize_date_range(filters);
  const result = await db
    .prepare(
      `SELECT ${PLAN_COLUMNS}
       FROM nutrition_meal_plans
       WHERE user_id = ?1 AND plan_date >= ?2 AND plan_date <= ?3
       ORDER BY plan_date ASC, plan_time ASC, meal_type ASC, created_at ASC, id ASC`,
    )
    .bind(user_id, start_date, end_date)
    .all();
  const plans = (result.results || []).map(map_plan);
  for (const plan of plans) {
    plan.items = await list_nutrition_meal_plan_items(db, plan.id);
  }
  return plans;
}

async function normalize_meal_items(db, user_id, items) {
  if (!Array.isArray(items) || !items.length) throw new Error("Add at least one food to the meal.");
  const normalized = [];
  for (const [position, item] of items.entries()) {
    if (!item || typeof item !== "object") throw new Error("Invalid meal item.");
    // Previously saved meals may reference a food no longer shown in the library.
    const existing_food = item.food_id
      ? await get_nutrition_food(db, user_id, item.food_id, { include_archived: true })
      : null;
    normalized.push(normalize_plan_item_payload(item, { existing_food, position }));
  }
  return normalized;
}

function insert_items_statement(db, plan_id, items, timestamp) {
  // On creation the previous statement in this D1 batch inserted the plan.
  // Evaluate its row ID once, before inserting any children.
  return db.prepare(`
    INSERT INTO nutrition_meal_plan_items (
      plan_id, food_id, position, food_name, serving_quantity, serving_unit,
      calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, notes,
      created_at, updated_at
    )
    SELECT COALESCE(?1, (SELECT last_insert_rowid())),
      json_extract(value, '$.food_id'), json_extract(value, '$.position'),
      json_extract(value, '$.food_name'), json_extract(value, '$.serving_quantity'),
      json_extract(value, '$.serving_unit'), json_extract(value, '$.calories'),
      json_extract(value, '$.protein_g'), json_extract(value, '$.carbs_g'),
      json_extract(value, '$.fat_g'), json_extract(value, '$.fiber_g'),
      json_extract(value, '$.sugar_g'), json_extract(value, '$.sodium_mg'),
      json_extract(value, '$.notes'), ?3, ?3
    FROM json_each(?2)
  `).bind(plan_id, JSON.stringify(items), timestamp);
}

export async function create_nutrition_meal_plan(db, user_id, input, now = new Date()) {
  const payload = normalize_meal_plan_payload(input);
  const items = await normalize_meal_items(db, user_id, input.items);
  const timestamp = iso_now(now);
  const [result] = await db.batch([
    db.prepare(`
      INSERT INTO nutrition_meal_plans (
        user_id, plan_date, meal_type, title, notes, status, eaten_at, created_at, updated_at, plan_time
      ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7, ?8, ?9)
    `).bind(user_id, payload.plan_date, payload.meal_type, payload.title, payload.notes,
      payload.status, timestamp, timestamp, payload.plan_time),
    insert_items_statement(db, null, items, timestamp),
  ]);
  const plan = await get_nutrition_meal_plan(db, user_id, result.meta.last_row_id);
  await sync_nutrition_change(db, user_id, "create", plan);
  return plan;
}

export async function update_nutrition_meal_plan(db, user_id, plan_id, updates, now = new Date()) {
  const existing = await get_nutrition_meal_plan(db, user_id, plan_id);
  const payload = normalize_meal_plan_payload({ ...existing, ...updates });
  const timestamp = iso_now(now);
  const statements = [db.prepare(`
    UPDATE nutrition_meal_plans
    SET plan_date = ?3, meal_type = ?4, title = ?5, notes = ?6, status = ?7, updated_at = ?8, plan_time = ?9
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, existing.id, payload.plan_date, payload.meal_type, payload.title,
    payload.notes, payload.status, timestamp, payload.plan_time)];
  if (updates.items !== undefined) {
    const items = await normalize_meal_items(db, user_id, updates.items);
    statements.push(
      db.prepare("DELETE FROM nutrition_meal_plan_items WHERE plan_id = ?1").bind(existing.id),
      insert_items_statement(db, existing.id, items, timestamp),
    );
  }
  await db.batch(statements);
  const plan = await get_nutrition_meal_plan(db, user_id, plan_id);
  await sync_nutrition_change(db, user_id, "update", plan, existing.plan_date);
  return plan;
}

export async function delete_nutrition_meal_plan(db, user_id, plan_id) {
  const plan = await get_nutrition_meal_plan(db, user_id, plan_id);
  await db.batch([
    db.prepare("DELETE FROM nutrition_meal_plan_items WHERE plan_id = ?1").bind(plan.id),
    db.prepare("DELETE FROM nutrition_meal_plans WHERE user_id = ?1 AND id = ?2").bind(user_id, plan.id),
  ]);
  await sync_nutrition_change(db, user_id, "delete", plan);
  return { id: plan.id, deleted: true };
}

export async function mark_meal_plan_eaten(db, user_id, plan_id, now = new Date()) {
  const plan = await get_nutrition_meal_plan(db, user_id, plan_id);
  if (plan.status === "eaten") {
    return { plan, created_log_entries: [] };
  }
  const timestamp = iso_now(now);
  const insert_statements = plan.items.map((item) => insert_log_statement(db, user_id, {
    ...item,
    entry_date: plan.plan_date,
    entry_time: plan.plan_time,
    meal_type: plan.meal_type,
    source: "meal_plan",
    raw_input: `meal_plan:${plan.id}`,
  }, timestamp));
  const update_statement = db
    .prepare(
      `UPDATE nutrition_meal_plans
       SET status = 'eaten', eaten_at = ?3, updated_at = ?3
       WHERE user_id = ?1 AND id = ?2`,
    )
    .bind(user_id, Number(plan_id), timestamp);
  const results = await db.batch([...insert_statements, update_statement]);
  await sync_nutrition_change(db, user_id, "update", plan);
  const created_ids = results
    .slice(0, insert_statements.length)
    .map((result) => result?.meta?.last_row_id)
    .filter(Boolean);
  const created_log_entries = [];
  for (const id of created_ids) {
    created_log_entries.push(await get_nutrition_log_entry(db, user_id, id));
  }
  return {
    plan: await get_nutrition_meal_plan(db, user_id, plan_id),
    created_log_entries,
  };
}

function map_template({ items_json, ...template }) {
  return { ...template, items: JSON.parse(items_json) };
}

async function get_nutrition_meal_template(db, user_id, template_id) {
  const id = Number(template_id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Template ID must be a positive integer.");
  const row = await db.prepare(`
    SELECT id, title, meal_type, notes, items_json
    FROM nutrition_meal_templates WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, id).first();
  if (!row) throw new Error("Meal template not found.");
  return map_template(row);
}

export async function list_nutrition_meal_templates(db, user_id) {
  const result = await db.prepare(`
    SELECT id, title, meal_type, notes, items_json
    FROM nutrition_meal_templates WHERE user_id = ?1 ORDER BY title COLLATE NOCASE, id
  `).bind(user_id).all();
  return (result.results || []).map(map_template);
}

export async function create_nutrition_meal_template(db, user_id, input, now = new Date()) {
  const { title, meal_type, notes } = normalize_meal_fields(input);
  const items = await normalize_meal_items(db, user_id, input.items);
  const result = await db.prepare(`
    INSERT INTO nutrition_meal_templates (user_id, title, meal_type, notes, items_json, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
  `).bind(user_id, title, meal_type, notes, JSON.stringify(items), iso_now(now)).run();
  return { id: result.meta.last_row_id, title, meal_type, notes, items };
}

export async function update_nutrition_meal_template(db, user_id, template_id, updates, now = new Date()) {
  const existing = await get_nutrition_meal_template(db, user_id, template_id);
  const { title, meal_type, notes } = normalize_meal_fields({ ...existing, ...updates });
  const items = updates.items === undefined ? existing.items : await normalize_meal_items(db, user_id, updates.items);
  await db.prepare(`
    UPDATE nutrition_meal_templates
    SET title = ?3, meal_type = ?4, notes = ?5, items_json = ?6, updated_at = ?7
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, existing.id, title, meal_type, notes, JSON.stringify(items), iso_now(now)).run();
  return { id: existing.id, title, meal_type, notes, items };
}

export async function delete_nutrition_meal_template(db, user_id, template_id) {
  const template = await get_nutrition_meal_template(db, user_id, template_id);
  await db.prepare("DELETE FROM nutrition_meal_templates WHERE user_id = ?1 AND id = ?2")
    .bind(user_id, template.id).run();
  return { id: template.id, deleted: true };
}
