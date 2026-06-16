import { compare_date_strings } from './date_utils.mjs';
import { record_sync_change } from './sync_repository.mjs';

const EXERCISE_FIELDS = 'id, user_id, name, normalized_name, is_default, created_at, updated_at';
const WORKOUT_FIELDS = 'id, user_id, name, notes, archived_at, created_at, updated_at';
const SCHEDULE_FIELDS = `
  s.id, s.user_id, s.workout_id, s.scheduled_date, s.start_time, s.duration_minutes,
  s.notes, s.completed_at, s.created_at, s.updated_at, w.name AS workout_name
`;
const MAX_EXERCISE_NAME_LENGTH = 120;
const MAX_WORKOUT_NAME_LENGTH = 160;
const MAX_NOTES_LENGTH = 1000;

function now_iso(now = new Date()) {
  return now.toISOString();
}

function clean_text(value) {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ');
  return text || null;
}

function clean_required_text(value, label, max_length) {
  const text = clean_text(value);
  if (!text) throw new Error(`${label} is required.`);
  if (text.length > max_length) throw new Error(`${label} must be ${max_length} characters or fewer.`);
  return text;
}

function clean_optional_text(value, label, max_length = MAX_NOTES_LENGTH) {
  const text = clean_text(value);
  if (text && text.length > max_length) throw new Error(`${label} must be ${max_length} characters or fewer.`);
  return text;
}

export function normalize_exercise_name(value) {
  return String(value ?? '')
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function validate_positive_integer(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) throw new Error(`${label} must be a positive integer.`);
  return number;
}

export function validate_fitness_date(value, label = 'scheduled_date') {
  const text = String(value || '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new Error(`${label} must be YYYY-MM-DD.`);
  const [, raw_year, raw_month, raw_day] = match;
  const year = Number(raw_year);
  const month = Number(raw_month);
  const day = Number(raw_day);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new Error(`${label} must be a valid calendar date.`);
  }
  return text;
}

export function validate_fitness_time(value, label = 'start_time') {
  const text = String(value || '');
  const match = text.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) throw new Error(`${label} must be HH:MM.`);
  return text;
}

export function validate_duration_minutes(value = 60) {
  const duration = value === undefined || value === null || value === ''
    ? 60
    : validate_positive_integer(value, 'duration_minutes');
  if (duration >= 1440) throw new Error('duration_minutes must be less than one day.');
  return duration;
}

function minute_of_day(time) {
  const [hour, minute] = String(time).split(':').map(Number);
  return (hour * 60) + minute;
}

function format_time_from_minutes(total_minutes) {
  const hour = Math.floor(total_minutes / 60);
  const minute = total_minutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function scheduled_workout_end_time(start_time, duration_minutes) {
  const start = minute_of_day(validate_fitness_time(start_time));
  const duration = validate_duration_minutes(duration_minutes);
  const end = start + duration;
  if (end >= 1440) throw new Error('Scheduled workouts must end before midnight.');
  return format_time_from_minutes(end);
}

function last_row_id(result) {
  return Number(
    result?.meta?.last_row_id
    || result?.meta?.last_rowid
    || result?.last_row_id
    || result?.lastRowId
    || 0,
  );
}

function normalize_exercise(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: row.user_id || 'default',
    name: row.name,
    normalized_name: row.normalized_name,
    is_default: Number(row.is_default || 0) ? 1 : 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function normalize_workout(row, exercises = []) {
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: row.user_id || 'default',
    name: row.name,
    notes: row.notes || null,
    archived_at: row.archived_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    exercises,
  };
}

function normalize_workout_exercise(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    workout_id: Number(row.workout_id),
    exercise_id: Number(row.exercise_id),
    exercise_name: row.exercise_name || row.name || null,
    position: Number(row.position),
    sets: Number(row.sets),
    reps: Number(row.reps),
    notes: row.notes || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function calendar_sync_scope(date) {
  return {
    modules: ['calendar'],
    dates: date ? [date] : [],
    dirty_from: date || null,
  };
}

function health_sync_scope() {
  return { modules: ['health'], dates: [] };
}

export async function list_fitness_exercises(db, user_id) {
  const result = await db.prepare(`
    SELECT ${EXERCISE_FIELDS}
    FROM fitness_exercises
    WHERE user_id = ?1
    ORDER BY is_default DESC, lower(name) ASC, name ASC
  `).bind(user_id).all();

  return (result.results || []).map(normalize_exercise).filter(Boolean);
}

export async function get_fitness_exercise(db, user_id, exercise_id) {
  return normalize_exercise(await db.prepare(`
    SELECT ${EXERCISE_FIELDS}
    FROM fitness_exercises
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, Number(exercise_id)).first());
}

export async function get_fitness_exercise_by_name(db, user_id, name) {
  const normalized_name = normalize_exercise_name(name);
  if (!normalized_name) return null;
  return normalize_exercise(await db.prepare(`
    SELECT ${EXERCISE_FIELDS}
    FROM fitness_exercises
    WHERE user_id = ?1 AND normalized_name = ?2
  `).bind(user_id, normalized_name).first());
}

export async function create_fitness_exercise(db, user_id, input, now = new Date()) {
  const name = clean_required_text(input?.name, 'Exercise name', MAX_EXERCISE_NAME_LENGTH);
  const normalized_name = normalize_exercise_name(name);
  if (!normalized_name) throw new Error('Exercise name is required.');
  const current = await get_fitness_exercise_by_name(db, user_id, name);
  if (current) return current;

  const timestamp = now_iso(now);
  try {
    const result = await db.prepare(`
      INSERT INTO fitness_exercises (user_id, name, normalized_name, is_default, created_at, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    `).bind(user_id, name, normalized_name, input?.is_default ? 1 : 0, timestamp, timestamp).run();

    const created = await get_fitness_exercise(db, user_id, last_row_id(result));
    const exercise = created || await get_fitness_exercise_by_name(db, user_id, name);
    await record_sync_change(db, {
      user_id,
      entity_type: 'fitness_exercise',
      entity_id: exercise.id,
      operation: 'create',
      record_json: exercise,
      scope_json: health_sync_scope(),
      source: 'api',
    });
    return exercise;
  } catch (error) {
    const duplicate = await get_fitness_exercise_by_name(db, user_id, name);
    if (duplicate) return duplicate;
    throw error;
  }
}

async function workout_exercise_rows(db, workout_ids) {
  const ids = [...new Set((workout_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  if (!ids.length) return new Map();
  const placeholders = ids.map((_, index) => `?${index + 1}`).join(', ');
  const result = await db.prepare(`
    SELECT wx.id, wx.workout_id, wx.exercise_id, wx.position, wx.sets, wx.reps, wx.notes,
           wx.created_at, wx.updated_at, e.name AS exercise_name
    FROM fitness_workout_exercises wx
    JOIN fitness_exercises e ON e.id = wx.exercise_id
    WHERE wx.workout_id IN (${placeholders})
    ORDER BY wx.workout_id ASC, wx.position ASC, wx.id ASC
  `).bind(...ids).all();

  const by_workout = new Map(ids.map((id) => [id, []]));
  for (const row of result.results || []) {
    const exercise = normalize_workout_exercise(row);
    if (!by_workout.has(exercise.workout_id)) by_workout.set(exercise.workout_id, []);
    by_workout.get(exercise.workout_id).push(exercise);
  }
  return by_workout;
}

export async function get_fitness_workout(db, user_id, workout_id) {
  const row = await db.prepare(`
    SELECT ${WORKOUT_FIELDS}
    FROM fitness_workouts
    WHERE user_id = ?1 AND id = ?2 AND archived_at IS NULL
  `).bind(user_id, Number(workout_id)).first();
  if (!row) return null;
  const rows = await workout_exercise_rows(db, [row.id]);
  return normalize_workout(row, rows.get(Number(row.id)) || []);
}

export async function list_fitness_workouts(db, user_id) {
  const result = await db.prepare(`
    SELECT ${WORKOUT_FIELDS}
    FROM fitness_workouts
    WHERE user_id = ?1 AND archived_at IS NULL
    ORDER BY lower(name) ASC, created_at ASC
  `).bind(user_id).all();

  const workouts = (result.results || []).map((row) => normalize_workout(row)).filter(Boolean);
  const rows = await workout_exercise_rows(db, workouts.map((workout) => workout.id));
  return workouts.map((workout) => ({
    ...workout,
    exercises: rows.get(workout.id) || [],
  }));
}

async function normalize_workout_rows(db, user_id, rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Workout must include at least one exercise.');
  const normalized = [];
  for (const [index, row] of rows.entries()) {
    const exercise_id = validate_positive_integer(row?.exercise_id, 'exercise_id');
    const exercise = await get_fitness_exercise(db, user_id, exercise_id);
    if (!exercise) throw new Error('Each exercise row must reference an existing exercise.');
    normalized.push({
      exercise_id,
      position: index + 1,
      sets: validate_positive_integer(row?.sets, 'sets'),
      reps: validate_positive_integer(row?.reps, 'reps'),
      notes: clean_optional_text(row?.notes, 'Exercise notes'),
    });
  }
  return normalized;
}

export async function create_fitness_workout(db, user_id, input, now = new Date()) {
  const name = clean_required_text(input?.name, 'Workout name', MAX_WORKOUT_NAME_LENGTH);
  const notes = clean_optional_text(input?.notes, 'Workout notes');
  const rows = await normalize_workout_rows(db, user_id, input?.exercises);
  const timestamp = now_iso(now);
  const result = await db.prepare(`
    INSERT INTO fitness_workouts (user_id, name, notes, archived_at, created_at, updated_at)
    VALUES (?1, ?2, ?3, NULL, ?4, ?5)
  `).bind(user_id, name, notes, timestamp, timestamp).run();
  const workout_id = last_row_id(result);

  for (const row of rows) {
    await db.prepare(`
      INSERT INTO fitness_workout_exercises (
        workout_id, exercise_id, position, sets, reps, notes, created_at, updated_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
    `).bind(
      workout_id,
      row.exercise_id,
      row.position,
      row.sets,
      row.reps,
      row.notes,
      timestamp,
      timestamp,
    ).run();
  }

  const workout = await get_fitness_workout(db, user_id, workout_id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'fitness_workout',
    entity_id: workout.id,
    operation: 'create',
    record_json: workout,
    scope_json: health_sync_scope(),
    source: 'api',
  });
  return workout;
}

function normalize_scheduled_workout(row, exercises = []) {
  if (!row) return null;
  const duration_minutes = Number(row.duration_minutes || 60);
  let end_time = null;
  try {
    end_time = scheduled_workout_end_time(row.start_time, duration_minutes);
  } catch {
    end_time = null;
  }
  return {
    id: Number(row.id),
    user_id: row.user_id || 'default',
    workout_id: Number(row.workout_id),
    workout_name: row.workout_name || row.name || 'Workout',
    scheduled_date: row.scheduled_date,
    start_time: row.start_time,
    end_time,
    duration_minutes,
    notes: row.notes || null,
    completed_at: row.completed_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    exercises,
  };
}

export function format_scheduled_workout_for_calendar_day_data(workout) {
  if (!workout) return null;
  const name = workout.workout_name || workout.name || 'Workout';
  return {
    id: workout.id,
    type: 'workout',
    kind: 'workout',
    title: `Workout: ${name}`,
    name,
    workout_id: workout.workout_id,
    scheduled_date: workout.scheduled_date,
    date: workout.scheduled_date,
    start_time: workout.start_time,
    end_time: workout.end_time,
    duration_minutes: workout.duration_minutes,
    notes: workout.notes || null,
    completed_at: workout.completed_at || null,
    exercises: workout.exercises || [],
  };
}

export function format_scheduled_workouts_for_calendar_day_data(workouts = []) {
  return (workouts || []).map(format_scheduled_workout_for_calendar_day_data).filter(Boolean);
}

export async function list_scheduled_workouts(db, { user_id, start_date, end_date }) {
  const start = validate_fitness_date(start_date, 'start_date');
  const end = validate_fitness_date(end_date, 'end_date');
  if (compare_date_strings(start, end) > 0) throw new Error('end_date must be on or after start_date.');

  const result = await db.prepare(`
    SELECT ${SCHEDULE_FIELDS}
    FROM fitness_scheduled_workouts s
    JOIN fitness_workouts w ON w.id = s.workout_id AND w.user_id = s.user_id
    WHERE s.user_id = ?1
      AND s.scheduled_date >= ?2
      AND s.scheduled_date <= ?3
    ORDER BY s.scheduled_date ASC, s.start_time ASC, s.id ASC
  `).bind(user_id, start, end).all();

  const rows = result.results || [];
  const exercise_rows = await workout_exercise_rows(db, rows.map((row) => row.workout_id));
  return rows.map((row) => normalize_scheduled_workout(row, exercise_rows.get(Number(row.workout_id)) || []))
    .filter(Boolean);
}

export async function list_scheduled_workouts_for_calendar(db, options) {
  const scheduled = await list_scheduled_workouts(db, options);
  return format_scheduled_workouts_for_calendar_day_data(scheduled);
}

export async function schedule_fitness_workout(db, user_id, input, now = new Date()) {
  const workout_id = validate_positive_integer(input?.workout_id, 'workout_id');
  const workout = await get_fitness_workout(db, user_id, workout_id);
  if (!workout) throw new Error('Scheduled workout must reference an existing workout.');
  const scheduled_date = validate_fitness_date(input?.scheduled_date, 'scheduled_date');
  const start_time = validate_fitness_time(input?.start_time, 'start_time');
  const duration_minutes = validate_duration_minutes(input?.duration_minutes);
  scheduled_workout_end_time(start_time, duration_minutes);
  const notes = clean_optional_text(input?.notes, 'Scheduled workout notes');
  const timestamp = now_iso(now);

  const result = await db.prepare(`
    INSERT INTO fitness_scheduled_workouts (
      user_id, workout_id, scheduled_date, start_time, duration_minutes, notes, completed_at,
      created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7, ?8)
  `).bind(
    user_id,
    workout_id,
    scheduled_date,
    start_time,
    duration_minutes,
    notes,
    timestamp,
    timestamp,
  ).run();

  const scheduled_for_day = await list_scheduled_workouts(db, {
    user_id,
    start_date: scheduled_date,
    end_date: scheduled_date,
  });
  const inserted_id = last_row_id(result);
  const created = scheduled_for_day.find((item) => item.id === inserted_id)
    || [...scheduled_for_day].reverse().find((item) => (
      item.workout_id === workout_id
      && item.scheduled_date === scheduled_date
      && item.start_time === start_time
      && item.duration_minutes === duration_minutes
      && (item.notes || null) === notes
    ));
  if (!created) throw new Error('Unable to load scheduled workout.');

  await record_sync_change(db, {
    user_id,
    entity_type: 'fitness_scheduled_workout',
    entity_id: created.id,
    operation: 'create',
    record_json: created,
    scope_json: calendar_sync_scope(scheduled_date),
    source: 'api',
  });
  return created;
}
