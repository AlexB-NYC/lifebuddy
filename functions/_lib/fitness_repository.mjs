import { compare_date_strings } from './date_utils.mjs';
import { record_sync_change } from './sync_repository.mjs';
import { apply_default_reminders, recalculate_entity_reminders, cancel_entity_reminders } from './reminder_service.mjs';

const EXERCISE_FIELDS = `
  id, user_id, name, normalized_name, is_default,
  show_reps, show_duration, show_distance, show_sets, show_delta,
  default_reps, default_duration_seconds, default_distance_value,
  default_distance_unit, default_sets,
  default_reps_delta, default_duration_delta_seconds, default_distance_delta_value,
  created_at, updated_at
`;
const WORKOUT_FIELDS = 'id, user_id, name, notes, archived_at, created_at, updated_at';
const BLOCK_FIELDS = `
  id, workout_id, position, block_type, name, repeat_count, variation_mode,
  referenced_workout_id, notes, created_at, updated_at
`;
const SCHEDULE_FIELDS = `
  s.id, s.user_id, s.workout_id, s.scheduled_date, s.start_time, s.duration_minutes,
  s.notes, s.completed_at, s.created_at, s.updated_at,
  w.name AS workout_name, w.notes AS workout_notes, w.archived_at AS workout_archived_at,
  w.created_at AS workout_created_at, w.updated_at AS workout_updated_at
`;
const MAX_EXERCISE_NAME_LENGTH = 120;
const MAX_WORKOUT_NAME_LENGTH = 160;
const MAX_BLOCK_NAME_LENGTH = 160;
const MAX_NOTES_LENGTH = 1000;
const VALID_BLOCK_TYPES = new Set(['single', 'group', 'workout_ref']);
const VALID_GROUP_VARIATION_MODES = new Set(['repeat', 'rounds']);
const VALID_DISTANCE_UNITS = new Set(['mi', 'km', 'm']);
const MAX_WORKOUT_REFERENCE_DEPTH = 5;
const FITNESS_LIST_QUERY_BATCH_SIZE = 50;
const VALID_WORKOUT_DELETE_REFERENCE_ACTIONS = new Set(['delete_references', 'keep_standalone']);
const WORKOUT_DELETE_REFERENCE_ACTIONS = ['delete_references', 'keep_standalone', 'cancel'];
const GENERIC_EXERCISE_LIST_NAMES = new Set(['', 'exercise list', 'exercises']);
const EXERCISE_CONFIG_COLUMN_DEFINITIONS = [
  ['show_reps', 'INTEGER NOT NULL DEFAULT 0'],
  ['show_duration', 'INTEGER NOT NULL DEFAULT 0'],
  ['show_distance', 'INTEGER NOT NULL DEFAULT 0'],
  ['show_sets', 'INTEGER NOT NULL DEFAULT 0'],
  ['show_delta', 'INTEGER NOT NULL DEFAULT 0'],
  ['default_reps', 'INTEGER'],
  ['default_duration_seconds', 'INTEGER'],
  ['default_distance_value', 'REAL'],
  ['default_distance_unit', "TEXT NOT NULL DEFAULT 'km'"],
  ['default_sets', 'INTEGER NOT NULL DEFAULT 1'],
  ['default_reps_delta', 'INTEGER'],
  ['default_duration_delta_seconds', 'INTEGER'],
  ['default_distance_delta_value', 'REAL'],
];
const WORKOUT_ITEM_DELTA_COLUMN_DEFINITIONS = [
  ['reps_delta', 'INTEGER'],
  ['duration_delta_seconds', 'INTEGER'],
  ['distance_delta_value', 'REAL'],
];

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

function duplicate_column_error(error) {
  return /duplicate column name/i.test(String(error?.message || error || ''));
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

export function validate_exercise_name(value) {
  const name = clean_required_text(value, 'Exercise name', MAX_EXERCISE_NAME_LENGTH);
  if (!normalize_exercise_name(name)) throw new Error('Exercise name is required.');
  return name;
}

export function validate_workout_name(value) {
  return clean_required_text(value, 'Workout name', MAX_WORKOUT_NAME_LENGTH);
}

export function validate_positive_integer(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) throw new Error(`${label} must be a positive integer.`);
  return number;
}

export function validate_block_type(value) {
  const block_type = String(value || '').trim();
  if (!VALID_BLOCK_TYPES.has(block_type)) throw new Error('block_type must be single, group, or workout_ref.');
  return block_type;
}

export function validate_group_variation_mode(value = 'repeat') {
  const variation_mode = String(value || 'repeat').trim();
  if (!VALID_GROUP_VARIATION_MODES.has(variation_mode)) throw new Error('variation_mode must be repeat or rounds.');
  return variation_mode;
}

export function validate_repeat_count(value = 1) {
  return validate_positive_integer(value === undefined || value === null || value === '' ? 1 : value, 'repeat_count');
}

export function validate_round_number(value, repeat_count = null) {
  const round_number = validate_positive_integer(value, 'round_number');
  if (repeat_count !== null && round_number > repeat_count) {
    throw new Error('round_number must be within repeat_count.');
  }
  return round_number;
}

export function validate_positive_sets(value = 1) {
  return validate_positive_integer(value === undefined || value === null || value === '' ? 1 : value, 'sets');
}

export function validate_reps_target(value) {
  return validate_positive_integer(value, 'reps target');
}

export function validate_duration_target(value) {
  return validate_positive_integer(value, 'duration target');
}

function validate_optional_positive_integer(value, label) {
  if (value === undefined || value === null || value === '') return null;
  return validate_positive_integer(value, label);
}

export function validate_distance_target(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error('distance_value must be a positive number.');
  return number;
}

export function validate_distance_unit(value, has_distance) {
  const unit = String(value ?? '').trim();
  if (!has_distance) {
    if (unit) throw new Error('distance_unit must be empty when distance_value is not provided.');
    return null;
  }
  if (!unit) throw new Error('distance_unit is required when distance_value is provided.');
  if (!VALID_DISTANCE_UNITS.has(unit)) throw new Error('distance_unit must be mi, km, or m.');
  return unit;
}

function normalize_flag(value) {
  return value === true || value === 1 || value === '1' || value === 'on' ? 1 : 0;
}

function validate_default_positive_integer(value, label) {
  if (value === undefined || value === null || value === '') return null;
  return validate_positive_integer(value, label);
}

function validate_default_distance_value(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error('default_distance_value must be a positive number.');
  return number;
}

function validate_optional_integer_delta(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  if (!Number.isInteger(number)) throw new Error(`${label} must be an integer.`);
  return number;
}

function validate_optional_number_delta(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${label} must be a finite number.`);
  return number;
}

function validate_default_distance_unit(value = 'km') {
  const unit = String(value || 'km').trim();
  if (!VALID_DISTANCE_UNITS.has(unit)) throw new Error('default_distance_unit must be km, mi, or m.');
  return unit;
}

export function normalize_exercise_config(input = {}) {
  const show_reps = normalize_flag(input.show_reps);
  const show_duration = normalize_flag(input.show_duration);
  const show_distance = normalize_flag(input.show_distance);
  const show_sets = normalize_flag(input.show_sets);
  const show_delta = normalize_flag(input.show_delta);
  if (!show_reps && !show_duration && !show_distance) {
    throw new Error('Exercise must enable reps, duration, or distance.');
  }

  const default_reps = validate_default_positive_integer(input.default_reps, 'default_reps');
  const default_duration_seconds = validate_default_positive_integer(input.default_duration_seconds, 'default_duration_seconds');
  const default_distance_value = validate_default_distance_value(input.default_distance_value);
  const default_distance_unit = validate_default_distance_unit(input.default_distance_unit);
  const default_sets = validate_positive_sets(input.default_sets);
  const default_reps_delta = validate_optional_integer_delta(input.default_reps_delta, 'default_reps_delta');
  const default_duration_delta_seconds = validate_optional_integer_delta(input.default_duration_delta_seconds, 'default_duration_delta_seconds');
  const default_distance_delta_value = validate_optional_number_delta(input.default_distance_delta_value, 'default_distance_delta_value');

  if (default_reps !== null && !show_reps) throw new Error('default_reps requires show_reps.');
  if (default_duration_seconds !== null && !show_duration) throw new Error('default_duration_seconds requires show_duration.');
  if (default_distance_value !== null && !show_distance) throw new Error('default_distance_value requires show_distance.');
  if (default_reps_delta !== null && !show_delta) throw new Error('default_reps_delta requires show_delta.');
  if (default_duration_delta_seconds !== null && !show_delta) throw new Error('default_duration_delta_seconds requires show_delta.');
  if (default_distance_delta_value !== null && !show_delta) throw new Error('default_distance_delta_value requires show_delta.');
  if (default_reps_delta !== null && !show_reps) throw new Error('default_reps_delta requires show_reps.');
  if (default_duration_delta_seconds !== null && !show_duration) throw new Error('default_duration_delta_seconds requires show_duration.');
  if (default_distance_delta_value !== null && !show_distance) throw new Error('default_distance_delta_value requires show_distance.');

  return {
    show_reps,
    show_duration,
    show_distance,
    show_sets,
    show_delta,
    default_reps,
    default_duration_seconds,
    default_distance_value,
    default_distance_unit,
    default_sets: show_sets ? default_sets : 1,
    default_reps_delta: show_delta && show_reps ? default_reps_delta : null,
    default_duration_delta_seconds: show_delta && show_duration ? default_duration_delta_seconds : null,
    default_distance_delta_value: show_delta && show_distance ? default_distance_delta_value : null,
  };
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

export function format_duration_seconds(seconds) {
  const total = validate_duration_target(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function plural(value, singular, plural_value = `${singular}s`) {
  return Number(value) === 1 ? singular : plural_value;
}

function generic_exercise_list_name(value) {
  return GENERIC_EXERCISE_LIST_NAMES.has(String(value || '').trim().toLowerCase());
}

function is_simple_exercise_list_group(block) {
  return block?.block_type === 'group'
    && block.variation_mode === 'repeat'
    && generic_exercise_list_name(block.name)
    && Array.isArray(block.items);
}

function exercise_list_heading(repeat_count = 1) {
  const count = Number(repeat_count || 1);
  return count > 1 ? `Exercises · ${count} ${plural(count, 'set')}` : 'Exercises';
}

function optional_number(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function format_decimal(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Number.isInteger(number) ? String(number) : String(number).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

function format_distance_target(item) {
  const value = optional_number(item?.distance_value);
  if (value === null) return null;
  const unit = item.distance_unit || '';
  if (unit === 'mi') return `${format_decimal(value)} mi`;
  if (unit === 'km') return `${format_decimal(value)} km`;
  if (unit === 'm') return `${format_decimal(value)} m`;
  return `${format_decimal(value)} ${unit}`.trim();
}

function format_signed_number(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return '0';
  return `${number > 0 ? '+' : ''}${format_decimal(number)}`;
}

export function format_signed_duration_delta(seconds) {
  const total = Number(seconds);
  if (!Number.isInteger(total)) throw new Error('duration_delta_seconds must be an integer.');
  if (total === 0) return '0:00';
  const sign = total > 0 ? '+' : '-';
  return `${sign}${format_duration_seconds(Math.abs(total))}`;
}

function item_target_text(item, { reps_suffix = false } = {}) {
  const duration = optional_number(item?.duration_seconds) !== null
    ? format_duration_seconds(item.duration_seconds)
    : null;
  const distance = format_distance_target(item);
  const endurance_target = [duration, distance].filter(Boolean).join(' / ');
  if (optional_number(item?.reps) !== null) {
    const reps = Number(item.reps);
    const reps_target = `${reps}${reps_suffix || endurance_target ? ` ${plural(reps, 'rep')}` : ''}`;
    return endurance_target ? `${reps_target} × ${endurance_target}` : reps_target;
  }
  return endurance_target;
}

function delta_fields(item) {
  const fields = [];
  if (optional_number(item?.reps) !== null && optional_number(item?.reps_delta) !== null && Number(item.reps_delta) !== 0) fields.push('reps');
  if (optional_number(item?.duration_seconds) !== null && optional_number(item?.duration_delta_seconds) !== null && Number(item.duration_delta_seconds) !== 0) fields.push('duration');
  if (optional_number(item?.distance_value) !== null && optional_number(item?.distance_delta_value) !== null && Number(item.distance_delta_value) !== 0) fields.push('distance');
  return fields;
}

function item_has_delta(item) {
  return delta_fields(item).length > 0;
}

function effective_item_at(item, index) {
  return {
    ...item,
    reps: optional_number(item?.reps) === null ? item?.reps : Number(item.reps) + (index * Number(item.reps_delta || 0)),
    duration_seconds: optional_number(item?.duration_seconds) === null ? item?.duration_seconds : Number(item.duration_seconds) + (index * Number(item.duration_delta_seconds || 0)),
    distance_value: optional_number(item?.distance_value) === null ? item?.distance_value : Number(item.distance_value) + (index * Number(item.distance_delta_value || 0)),
  };
}

function compact_delta_text(item) {
  const fields = delta_fields(item);
  if (!fields.length) return '';
  const parts = fields.map((field) => {
    if (field === 'reps') return { label: 'reps', text: format_signed_number(item.reps_delta) };
    if (field === 'duration') return { label: 'time', text: format_signed_duration_delta(item.duration_delta_seconds) };
    return { label: 'distance', text: `${format_signed_number(item.distance_delta_value)} ${item.distance_unit || ''}`.trim() };
  });
  if (parts.length === 1) return `Δ ${parts[0].text}/set`;
  return `Δ ${parts.map((part) => `${part.label} ${part.text}/set`).join(', ')}`;
}

function item_target_text_with_delta(item, { reps_suffix = false, repeat_count = 1 } = {}) {
  const count = Number(repeat_count || 1);
  if (!item_has_delta(item)) return item_target_text(item, { reps_suffix });
  if (count > 1 && count <= 6) {
    return Array.from({ length: count }, (_, index) => item_target_text(effective_item_at(item, index), { reps_suffix })).join(' → ');
  }
  return `${item_target_text(item, { reps_suffix })}, ${compact_delta_text(item)}`;
}

export function format_workout_item_target(item, { show_sets = false, reps_suffix = false, repeat_count = 1 } = {}) {
  if (!item) return '';
  const exercise_name = item.exercise_name || item.name || 'Exercise';
  const delta_count = Number(repeat_count || 1) > 1 ? Number(repeat_count || 1) : Number(item.sets || 1);
  const target = item_target_text_with_delta(item, { reps_suffix, repeat_count: delta_count });
  const sets = Number(item.sets || 1);
  if (show_sets && sets > 1 && !item_has_delta(item)) return `${sets} ${plural(sets, 'set')} × ${target} ${exercise_name}`;
  return `${target} ${exercise_name}`;
}

export function format_single_block_summary(block, { repeat_count = 1 } = {}) {
  const item = (block?.items || [])[0];
  if (!item) return '';
  const exercise_name = item.exercise_name || item.name || block?.name || 'Exercise';
  const sets = Number(item.sets || 1);
  const delta_count = Number(repeat_count || 1) > 1 ? Number(repeat_count || 1) : sets;
  const target = item_target_text_with_delta(item, { reps_suffix: true, repeat_count: delta_count });
  const set_prefix = sets > 1 && !item_has_delta(item) ? `${sets} ${plural(sets, 'set')} × ` : '';
  return `${exercise_name} — ${set_prefix}${target}`;
}

function format_exercise_list_lines(items = [], repeat_count = 1) {
  return [
    exercise_list_heading(repeat_count),
    ...(items || []).map((item) => format_single_block_summary({ items: [item] }, { repeat_count })).filter(Boolean),
  ];
}

function format_workout_ref_summary_lines(block, state) {
  const name = block.referenced_workout_name || block.included_workout?.name || 'Missing workout';
  const lines = [name];
  const reference_id = Number(block.referenced_workout_id || block.included_workout?.id || 0);
  if (block.reference_error) {
    lines[0] = `${lines[0]} (${block.reference_error})`;
    return lines;
  }
  if (!block.included_workout) return lines;
  if (state.depth >= MAX_WORKOUT_REFERENCE_DEPTH) {
    lines.push('  Included workout preview is too deep.');
    return lines;
  }
  if (reference_id && state.visited.has(reference_id)) {
    lines.push('  Circular workout reference.');
    return lines;
  }
  const next_visited = new Set(state.visited);
  if (reference_id) next_visited.add(reference_id);
  for (const nested of format_workout_summary_lines(block.included_workout, {
    depth: state.depth + 1,
    visited: next_visited,
  })) {
    lines.push(`  ${nested}`);
  }
  return lines;
}

export function format_workout_block_summary_lines(block, state = { depth: 0, visited: new Set() }) {
  if (!block) return [];
  if (block.block_type === 'single') return [format_single_block_summary(block)].filter(Boolean);
  if (block.block_type === 'workout_ref') return format_workout_ref_summary_lines(block, state);
  if (is_simple_exercise_list_group(block)) return format_exercise_list_lines(block.items || [], block.repeat_count || 1);
  const name = block.name || 'Group';
  if (block.variation_mode === 'rounds') {
    const lines = [];
    for (const round of block.rounds || []) {
      lines.push(`Round ${round.round_number}`);
      for (const item of round.items || []) {
        lines.push(format_workout_item_target(item, { show_sets: Number(item.sets || 1) > 1 }));
      }
    }
    return lines;
  }
  const lines = [`${block.repeat_count} ${plural(block.repeat_count, 'round')} of ${name}`];
  for (const item of block.items || []) {
    lines.push(format_workout_item_target(item, {
      show_sets: Number(item.sets || 1) > 1,
      repeat_count: block.repeat_count || 1,
    }));
  }
  return lines;
}

export function format_workout_summary_lines(workout, state = { depth: 0, visited: new Set() }) {
  const visited = new Set(state.visited || []);
  const workout_id = Number(workout?.id || 0);
  if (workout_id) visited.add(workout_id);
  const lines = [];
  const blocks = workout?.blocks || [];
  let index = 0;
  while (index < blocks.length) {
    const block = blocks[index];
    if (block?.block_type === 'single') {
      const items = [];
      while (blocks[index]?.block_type === 'single') {
        const item = (blocks[index].items || [])[0];
        if (item) items.push(item);
        index += 1;
      }
      lines.push(...format_exercise_list_lines(items, 1));
      continue;
    }
    lines.push(...format_workout_block_summary_lines(block, {
      depth: state.depth || 0,
      visited,
    }));
    index += 1;
  }
  return lines.filter(Boolean);
}

export function format_workout_summary(workout) {
  return format_workout_summary_lines(workout).join('; ');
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
    show_reps: Boolean(Number(row.show_reps || 0)),
    show_duration: Boolean(Number(row.show_duration || 0)),
    show_distance: Boolean(Number(row.show_distance || 0)),
    show_sets: Boolean(Number(row.show_sets || 0)),
    show_delta: Boolean(Number(row.show_delta || 0)),
    default_reps: row.default_reps === null || row.default_reps === undefined ? null : Number(row.default_reps),
    default_duration_seconds: row.default_duration_seconds === null || row.default_duration_seconds === undefined ? null : Number(row.default_duration_seconds),
    default_distance_value: row.default_distance_value === null || row.default_distance_value === undefined ? null : Number(row.default_distance_value),
    default_distance_unit: row.default_distance_unit || 'km',
    default_sets: Number(row.default_sets || 1),
    default_reps_delta: row.default_reps_delta === null || row.default_reps_delta === undefined ? null : Number(row.default_reps_delta),
    default_duration_delta_seconds: row.default_duration_delta_seconds === null || row.default_duration_delta_seconds === undefined ? null : Number(row.default_duration_delta_seconds),
    default_distance_delta_value: row.default_distance_delta_value === null || row.default_distance_delta_value === undefined ? null : Number(row.default_distance_delta_value),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function normalize_workout_item(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    block_id: Number(row.block_id),
    workout_id: Number(row.workout_id),
    round_number: Number(row.round_number),
    position: Number(row.position),
    exercise_id: Number(row.exercise_id),
    exercise_name: row.exercise_name || row.name || null,
    reps: row.reps === null || row.reps === undefined ? null : Number(row.reps),
    duration_seconds: row.duration_seconds === null || row.duration_seconds === undefined ? null : Number(row.duration_seconds),
    distance_value: row.distance_value === null || row.distance_value === undefined ? null : Number(row.distance_value),
    distance_unit: row.distance_unit || null,
    reps_delta: row.reps_delta === null || row.reps_delta === undefined ? null : Number(row.reps_delta),
    duration_delta_seconds: row.duration_delta_seconds === null || row.duration_delta_seconds === undefined ? null : Number(row.duration_delta_seconds),
    distance_delta_value: row.distance_delta_value === null || row.distance_delta_value === undefined ? null : Number(row.distance_delta_value),
    sets: Number(row.sets || 1),
    notes: row.notes || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function normalize_workout_block(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    workout_id: Number(row.workout_id),
    position: Number(row.position),
    block_type: row.block_type,
    name: row.name || null,
    repeat_count: Number(row.repeat_count || 1),
    variation_mode: row.variation_mode || 'repeat',
    referenced_workout_id: row.referenced_workout_id === null || row.referenced_workout_id === undefined ? null : Number(row.referenced_workout_id),
    referenced_workout_name: row.referenced_workout_name || null,
    included_workout: null,
    reference_error: row.reference_error || null,
    notes: row.notes || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    items: [],
    rounds: [],
  };
}

function finalize_block(block, items = []) {
  if (block.block_type === 'workout_ref') {
    block.items = [];
    block.rounds = [];
    block.summary_lines = format_workout_block_summary_lines(block);
    return block;
  }
  const sorted_items = [...items].sort((left, right) => (
    Number(left.round_number) - Number(right.round_number)
    || Number(left.position) - Number(right.position)
    || Number(left.id) - Number(right.id)
  ));
  if (block.block_type === 'group' && block.variation_mode === 'rounds') {
    const by_round = new Map();
    for (let round_number = 1; round_number <= block.repeat_count; round_number += 1) by_round.set(round_number, []);
    for (const item of sorted_items) {
      if (!by_round.has(item.round_number)) by_round.set(item.round_number, []);
      by_round.get(item.round_number).push(item);
    }
    block.rounds = [...by_round.entries()]
      .sort((left, right) => left[0] - right[0])
      .map(([round_number, round_items]) => ({ round_number, items: round_items }));
    block.items = [];
  } else {
    block.items = sorted_items.filter((item) => item.round_number === 1);
    block.rounds = [];
  }
  block.summary_lines = format_workout_block_summary_lines(block);
  return block;
}

function normalize_workout(row, blocks = []) {
  if (!row) return null;
  const workout = {
    id: Number(row.id),
    user_id: row.user_id || 'default',
    name: row.name,
    notes: row.notes || null,
    archived_at: row.archived_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    blocks,
  };
  workout.summary_lines = format_workout_summary_lines(workout);
  workout.summary = format_workout_summary(workout);
  return workout;
}

function calendar_sync_scope(...dates) {
  const unique_dates = [...new Set(dates.flat().filter(Boolean))].sort();
  return {
    modules: ['calendar'],
    dates: unique_dates,
    dirty_from: unique_dates[0] || null,
  };
}

function health_sync_scope() {
  return { modules: ['health'], dates: [] };
}

export async function ensure_fitness_exercise_config_schema(db) {
  const result = await db.prepare('PRAGMA table_info(fitness_exercises)').all();
  const columns = new Set((result.results || []).map((row) => String(row.name || '').toLowerCase()).filter(Boolean));
  for (const [column, definition] of EXERCISE_CONFIG_COLUMN_DEFINITIONS) {
    if (columns.has(column)) continue;
    try {
      await db.prepare(`ALTER TABLE fitness_exercises ADD COLUMN ${column} ${definition}`).run();
      columns.add(column);
    } catch (error) {
      if (!duplicate_column_error(error)) throw error;
      columns.add(column);
    }
  }
}

export async function ensure_fitness_workout_item_delta_schema(db) {
  const result = await db.prepare('PRAGMA table_info(fitness_workout_block_items)').all();
  const columns = new Set((result.results || []).map((row) => String(row.name || '').toLowerCase()).filter(Boolean));
  for (const [column, definition] of WORKOUT_ITEM_DELTA_COLUMN_DEFINITIONS) {
    if (columns.has(column)) continue;
    try {
      await db.prepare(`ALTER TABLE fitness_workout_block_items ADD COLUMN ${column} ${definition}`).run();
      columns.add(column);
    } catch (error) {
      if (!duplicate_column_error(error)) throw error;
      columns.add(column);
    }
  }
}

export async function list_fitness_exercises(db, user_id) {
  await ensure_fitness_exercise_config_schema(db);
  const result = await db.prepare(`
    SELECT ${EXERCISE_FIELDS}
    FROM fitness_exercises
    WHERE user_id = ?1 AND COALESCE(is_default, 0) = 0
    ORDER BY lower(name) ASC, name ASC
  `).bind(user_id).all();

  return (result.results || []).map(normalize_exercise).filter(Boolean);
}

export async function get_fitness_exercise(db, user_id, exercise_id) {
  await ensure_fitness_exercise_config_schema(db);
  return normalize_exercise(await db.prepare(`
    SELECT ${EXERCISE_FIELDS}
    FROM fitness_exercises
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, Number(exercise_id)).first());
}

export async function get_fitness_exercise_by_name(db, user_id, name) {
  const normalized_name = normalize_exercise_name(name);
  if (!normalized_name) return null;
  await ensure_fitness_exercise_config_schema(db);
  return normalize_exercise(await db.prepare(`
    SELECT ${EXERCISE_FIELDS}
    FROM fitness_exercises
    WHERE user_id = ?1 AND normalized_name = ?2
  `).bind(user_id, normalized_name).first());
}

export async function create_fitness_exercise(db, user_id, input, now = new Date()) {
  const name = validate_exercise_name(input?.name);
  const normalized_name = normalize_exercise_name(name);
  const current = await get_fitness_exercise_by_name(db, user_id, name);
  if (current && !current.is_default) return current;
  const config = normalize_exercise_config(input);

  const timestamp = now_iso(now);
  if (current?.is_default) {
    await db.prepare(`
      UPDATE fitness_exercises
      SET is_default = 0,
          show_reps = ?1,
          show_duration = ?2,
          show_distance = ?3,
          show_sets = ?4,
          show_delta = ?5,
          default_reps = ?6,
          default_duration_seconds = ?7,
          default_distance_value = ?8,
          default_distance_unit = ?9,
          default_sets = ?10,
          default_reps_delta = ?11,
          default_duration_delta_seconds = ?12,
          default_distance_delta_value = ?13,
          updated_at = ?14
      WHERE user_id = ?15 AND id = ?16
    `).bind(
      config.show_reps,
      config.show_duration,
      config.show_distance,
      config.show_sets,
      config.show_delta,
      config.default_reps,
      config.default_duration_seconds,
      config.default_distance_value,
      config.default_distance_unit,
      config.default_sets,
      config.default_reps_delta,
      config.default_duration_delta_seconds,
      config.default_distance_delta_value,
      timestamp,
      user_id,
      current.id,
    ).run();
    const exercise = await get_fitness_exercise(db, user_id, current.id);
    await record_sync_change(db, {
      user_id,
      entity_type: 'fitness_exercise',
      entity_id: exercise.id,
      operation: 'update',
      record_json: exercise,
      scope_json: health_sync_scope(),
      source: 'api',
    });
    return exercise;
  }

  try {
    const result = await db.prepare(`
      INSERT INTO fitness_exercises (
        user_id, name, normalized_name, is_default,
        show_reps, show_duration, show_distance, show_sets, show_delta,
        default_reps, default_duration_seconds, default_distance_value,
        default_distance_unit, default_sets,
        default_reps_delta, default_duration_delta_seconds, default_distance_delta_value,
        created_at, updated_at
      )
      VALUES (?1, ?2, ?3, 0, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
    `).bind(
      user_id,
      name,
      normalized_name,
      config.show_reps,
      config.show_duration,
      config.show_distance,
      config.show_sets,
      config.show_delta,
      config.default_reps,
      config.default_duration_seconds,
      config.default_distance_value,
      config.default_distance_unit,
      config.default_sets,
      config.default_reps_delta,
      config.default_duration_delta_seconds,
      config.default_distance_delta_value,
      timestamp,
      timestamp,
    ).run();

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

export async function update_fitness_exercise(db, user_id, exercise_id, input, now = new Date()) {
  const current = await get_fitness_exercise(db, user_id, exercise_id);
  if (!current) throw new Error('Exercise not found.');
  if (current.is_default) throw new Error('Default exercises cannot be updated.');

  const name = validate_exercise_name(input?.name ?? current.name);
  const normalized_name = normalize_exercise_name(name);
  const duplicate = await get_fitness_exercise_by_name(db, user_id, name);
  if (duplicate && duplicate.id !== current.id) throw new Error('Exercise name already exists.');
  const config = normalize_exercise_config(input);
  const timestamp = now_iso(now);

  await db.prepare(`
    UPDATE fitness_exercises
    SET name = ?1,
        normalized_name = ?2,
        show_reps = ?3,
        show_duration = ?4,
        show_distance = ?5,
        show_sets = ?6,
        show_delta = ?7,
        default_reps = ?8,
        default_duration_seconds = ?9,
        default_distance_value = ?10,
        default_distance_unit = ?11,
        default_sets = ?12,
        default_reps_delta = ?13,
        default_duration_delta_seconds = ?14,
        default_distance_delta_value = ?15,
        updated_at = ?16
    WHERE user_id = ?17 AND id = ?18
  `).bind(
    name,
    normalized_name,
    config.show_reps,
    config.show_duration,
    config.show_distance,
    config.show_sets,
    config.show_delta,
    config.default_reps,
    config.default_duration_seconds,
    config.default_distance_value,
    config.default_distance_unit,
    config.default_sets,
    config.default_reps_delta,
    config.default_duration_delta_seconds,
    config.default_distance_delta_value,
    timestamp,
    user_id,
    Number(exercise_id),
  ).run();

  const exercise = await get_fitness_exercise(db, user_id, exercise_id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'fitness_exercise',
    entity_id: exercise.id,
    operation: 'update',
    record_json: exercise,
    scope_json: health_sync_scope(),
    source: 'api',
  });
  return exercise;
}

async function get_fitness_workout_row_including_archived(db, user_id, workout_id) {
  return db.prepare(`
    SELECT ${WORKOUT_FIELDS}
    FROM fitness_workouts
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, Number(workout_id)).first();
}

async function get_fitness_workout_row(db, user_id, workout_id) {
  const row = await get_fitness_workout_row_including_archived(db, user_id, workout_id);
  return row?.archived_at ? null : row;
}

export function get_referenced_workout_ids(blocks = []) {
  return [...new Set((blocks || [])
    .filter((block) => block?.block_type === 'workout_ref')
    .map((block) => Number(block.referenced_workout_id))
    .filter((id) => Number.isInteger(id) && id > 0))];
}

export async function list_workout_reference_edges(db, user_id) {
  const result = await db.prepare(`
    SELECT b.workout_id, b.referenced_workout_id
    FROM fitness_workout_blocks b
    JOIN fitness_workouts w ON w.id = b.workout_id
    WHERE w.user_id = ?1
      AND w.archived_at IS NULL
      AND b.block_type = 'workout_ref'
      AND b.referenced_workout_id IS NOT NULL
  `).bind(user_id).all();
  return (result.results || [])
    .map((row) => ({
      workout_id: Number(row.workout_id),
      referenced_workout_id: Number(row.referenced_workout_id),
    }))
    .filter((edge) => Number.isInteger(edge.workout_id) && edge.workout_id > 0
      && Number.isInteger(edge.referenced_workout_id) && edge.referenced_workout_id > 0);
}

export async function list_active_workout_references(db, user_id, workout_id) {
  const target_id = validate_positive_integer(workout_id, 'workout_id');
  const result = await db.prepare(`
    SELECT w.id, w.name, COUNT(b.id) AS reference_count
    FROM fitness_workout_blocks b
    JOIN fitness_workouts w ON w.id = b.workout_id
    WHERE w.user_id = ?1
      AND w.archived_at IS NULL
      AND b.block_type = 'workout_ref'
      AND b.referenced_workout_id = ?2
    GROUP BY w.id, w.name
    ORDER BY lower(w.name) ASC, w.id ASC
  `).bind(user_id, target_id).all();
  return (result.results || []).map((row) => ({
    id: Number(row.id),
    name: row.name,
    reference_count: Number(row.reference_count || 0),
  })).filter((row) => row.id > 0 && row.reference_count > 0);
}

export async function get_workout_delete_blockers(db, user_id, workout_id) {
  return {
    referenced_by: await list_active_workout_references(db, user_id, workout_id),
  };
}

export async function would_create_workout_cycle(db, user_id, {
  workout_id = null,
  referenced_workout_ids = [],
} = {}) {
  const parent_id = Number(workout_id);
  if (!Number.isInteger(parent_id) || parent_id <= 0) return false;
  const next_refs = get_referenced_workout_ids(
    referenced_workout_ids.map((referenced_workout_id) => ({ block_type: 'workout_ref', referenced_workout_id })),
  );
  if (next_refs.includes(parent_id)) return true;

  const edges = await list_workout_reference_edges(db, user_id);
  const graph = new Map();
  for (const edge of edges) {
    if (edge.workout_id === parent_id) continue;
    if (!graph.has(edge.workout_id)) graph.set(edge.workout_id, new Set());
    graph.get(edge.workout_id).add(edge.referenced_workout_id);
  }
  graph.set(parent_id, new Set(next_refs));

  const stack = next_refs.map((id) => ({ id, depth: 0 }));
  const seen = new Set();
  while (stack.length) {
    const current = stack.pop();
    if (current.id === parent_id) return true;
    if (seen.has(current.id) || current.depth > MAX_WORKOUT_REFERENCE_DEPTH * 4) continue;
    seen.add(current.id);
    for (const next of graph.get(current.id) || []) stack.push({ id: next, depth: current.depth + 1 });
  }
  return false;
}

export async function assert_workout_reference_allowed(db, user_id, {
  parent_workout_id = null,
  referenced_workout_id,
  referenced_workout_ids = null,
} = {}) {
  const reference_id = validate_positive_integer(referenced_workout_id, 'referenced_workout_id');
  const referenced = await get_fitness_workout_row(db, user_id, reference_id);
  if (!referenced) throw new Error('Referenced workout not found.');

  const parent_id = parent_workout_id === null || parent_workout_id === undefined || parent_workout_id === ''
    ? null
    : validate_positive_integer(parent_workout_id, 'workout_id');
  if (parent_id && parent_id === reference_id) throw new Error('Workout cannot include itself.');
  if (parent_id) {
    const refs = referenced_workout_ids || [reference_id];
    if (await would_create_workout_cycle(db, user_id, { workout_id: parent_id, referenced_workout_ids: refs })) {
      throw new Error('Workout reference would create a cycle.');
    }
  }
  return normalize_workout(referenced, []);
}

function validate_effective_delta_target(base_value, delta_value, repeat_count, label) {
  if (base_value === null || base_value === undefined || delta_value === null || delta_value === undefined || Number(delta_value) === 0) return;
  const count = Number(repeat_count || 1);
  for (let index = 0; index < count; index += 1) {
    const effective = Number(base_value) + (index * Number(delta_value));
    if (!Number.isFinite(effective) || effective <= 0) {
      throw new Error(`${label} delta makes an effective target non-positive.`);
    }
  }
}

function validate_effective_item_delta_targets(item, repeat_count) {
  validate_effective_delta_target(item.reps, item.reps_delta, repeat_count, 'reps');
  validate_effective_delta_target(item.duration_seconds, item.duration_delta_seconds, repeat_count, 'duration');
  validate_effective_delta_target(item.distance_value, item.distance_delta_value, repeat_count, 'distance');
}

async function normalize_workout_item_input(db, user_id, row, { round_number, position, delta_repeat_count = null }) {
  const exercise_id = validate_positive_integer(row?.exercise_id, 'exercise_id');
  const exercise = await get_fitness_exercise(db, user_id, exercise_id);
  if (!exercise) throw new Error('Every item must reference an existing exercise.');
  const reps = exercise.show_reps ? validate_optional_positive_integer(row?.reps, 'reps') : null;
  const duration_seconds = exercise.show_duration ? validate_optional_positive_integer(row?.duration_seconds, 'duration_seconds') : null;
  const distance_value = exercise.show_distance ? validate_distance_target(row?.distance_value) : null;
  const distance_unit = exercise.show_distance ? validate_distance_unit(row?.distance_unit, distance_value !== null) : null;
  if (reps === null && duration_seconds === null && distance_value === null) {
    throw new Error('Every item must include reps, duration_seconds, or distance_value.');
  }
  const reps_delta = exercise.show_delta && exercise.show_reps ? validate_optional_integer_delta(row?.reps_delta, 'reps_delta') : null;
  const duration_delta_seconds = exercise.show_delta && exercise.show_duration
    ? validate_optional_integer_delta(row?.duration_delta_seconds, 'duration_delta_seconds')
    : null;
  const distance_delta_value = exercise.show_delta && exercise.show_distance
    ? validate_optional_number_delta(row?.distance_delta_value, 'distance_delta_value')
    : null;
  if (reps_delta !== null && reps === null) throw new Error('reps_delta requires reps.');
  if (duration_delta_seconds !== null && duration_seconds === null) throw new Error('duration_delta_seconds requires duration_seconds.');
  if (distance_delta_value !== null && distance_value === null) throw new Error('distance_delta_value requires distance_value.');
  const sets = exercise.show_sets ? validate_positive_sets(row?.sets) : 1;
  const effective_repeat_count = Number(delta_repeat_count || 0) > 1 ? Number(delta_repeat_count) : sets;
  const item = {
    round_number,
    position,
    exercise_id,
    exercise_name: exercise.name,
    reps,
    duration_seconds,
    distance_value,
    distance_unit,
    reps_delta,
    duration_delta_seconds,
    distance_delta_value,
    sets,
    notes: clean_optional_text(row?.notes, 'Exercise item notes'),
  };
  validate_effective_item_delta_targets(item, effective_repeat_count);

  return item;
}

async function normalize_item_sequence(db, user_id, items, { round_number, delta_repeat_count = null }) {
  if (!Array.isArray(items) || !items.length) throw new Error('Each block sequence must include at least one item.');
  const normalized = [];
  for (const [index, row] of items.entries()) {
    normalized.push(await normalize_workout_item_input(db, user_id, row, {
      round_number,
      position: index + 1,
      delta_repeat_count,
    }));
  }
  return normalized;
}

export async function validate_workout_ref_block(db, user_id, raw_block, { position, parent_workout_id = null, all_reference_ids = [] } = {}) {
  const name = clean_optional_text(raw_block?.name, 'Block name', MAX_BLOCK_NAME_LENGTH);
  const notes = clean_optional_text(raw_block?.notes, 'Block notes');
  const referenced_workout_id = validate_positive_integer(raw_block?.referenced_workout_id, 'referenced_workout_id');
  if (Array.isArray(raw_block?.items) && raw_block.items.length) {
    throw new Error('workout_ref blocks must not contain items.');
  }
  if (Array.isArray(raw_block?.rounds) && raw_block.rounds.length) {
    throw new Error('workout_ref blocks must not contain rounds.');
  }
  if (raw_block?.items && !Array.isArray(raw_block.items)) throw new Error('workout_ref blocks must not contain items.');
  if (raw_block?.rounds && !Array.isArray(raw_block.rounds)) throw new Error('workout_ref blocks must not contain rounds.');
  const referenced = await assert_workout_reference_allowed(db, user_id, {
    parent_workout_id,
    referenced_workout_id,
    referenced_workout_ids: all_reference_ids,
  });
  return {
    position,
    block_type: 'workout_ref',
    name,
    repeat_count: 1,
    variation_mode: 'repeat',
    referenced_workout_id,
    referenced_workout_name: referenced.name,
    notes,
    items: [],
    rounds: [],
  };
}

export async function validate_block_arrays(db, user_id, blocks, { workout_id = null } = {}) {
  if (!Array.isArray(blocks) || blocks.length === 0) throw new Error('Workout must include at least one block.');

  const normalized_blocks = [];
  const all_reference_ids = get_referenced_workout_ids(blocks);
  for (const [index, raw_block] of blocks.entries()) {
    const block_type = validate_block_type(raw_block?.block_type);
    const name = clean_optional_text(raw_block?.name, 'Block name', MAX_BLOCK_NAME_LENGTH);
    const notes = clean_optional_text(raw_block?.notes, 'Block notes');
    const position = index + 1;

    if (block_type === 'workout_ref') {
      normalized_blocks.push(await validate_workout_ref_block(db, user_id, raw_block, {
        position,
        parent_workout_id: workout_id,
        all_reference_ids,
      }));
      continue;
    }

    if (block_type === 'single') {
      const items = Array.isArray(raw_block?.items) ? raw_block.items : [];
      if (items.length !== 1) throw new Error('A single block must contain exactly one item.');
      const normalized_items = await normalize_item_sequence(db, user_id, items, { round_number: 1 });
      normalized_blocks.push({
        position,
        block_type,
        name,
        repeat_count: 1,
        variation_mode: 'repeat',
        referenced_workout_id: null,
        notes,
        items: normalized_items,
        rounds: [],
      });
      continue;
    }

    const variation_mode = validate_group_variation_mode(raw_block?.variation_mode || 'repeat');
    const repeat_count = validate_repeat_count(raw_block?.repeat_count || 1);
    if (variation_mode === 'repeat') {
      const items = Array.isArray(raw_block?.items) ? raw_block.items : [];
      if (items.some((item) => item?.round_number !== undefined && Number(item.round_number) !== 1)) {
        throw new Error('Repeat groups only accept items for round 1.');
      }
      const normalized_items = await normalize_item_sequence(db, user_id, items, {
        round_number: 1,
        delta_repeat_count: repeat_count,
      });
      normalized_blocks.push({
        position,
        block_type,
        name,
        repeat_count,
        variation_mode,
        referenced_workout_id: null,
        notes,
        items: normalized_items,
        rounds: [],
      });
      continue;
    }

    const rounds = Array.isArray(raw_block?.rounds) ? raw_block.rounds : [];
    const by_round = new Map();
    for (const [round_index, round] of rounds.entries()) {
      const round_number = validate_round_number(round?.round_number ?? round_index + 1, repeat_count);
      if (by_round.has(round_number)) throw new Error('Varied group rounds must not repeat round_number.');
      const items = await normalize_item_sequence(db, user_id, round?.items, { round_number });
      by_round.set(round_number, { round_number, items });
    }
    for (let round_number = 1; round_number <= repeat_count; round_number += 1) {
      if (!by_round.has(round_number)) throw new Error(`Varied group must include round ${round_number}.`);
    }
    const normalized_rounds = [...by_round.values()].sort((left, right) => left.round_number - right.round_number);
    normalized_blocks.push({
      position,
      block_type,
      name,
      repeat_count,
      variation_mode,
      referenced_workout_id: null,
      notes,
      items: [],
      rounds: normalized_rounds,
    });
  }

  return normalized_blocks;
}

export const validate_block_array = validate_block_arrays;

async function resolve_workout_ref_block(db, user_id, block, { depth = 0, visited = new Set() } = {}) {
  if (block.block_type !== 'workout_ref') return block;
  block.items = [];
  block.rounds = [];
  if (!block.referenced_workout_id) {
    block.reference_error = 'Missing referenced workout.';
    block.summary_lines = format_workout_block_summary_lines(block, { depth, visited });
    return block;
  }
  if (depth >= MAX_WORKOUT_REFERENCE_DEPTH) {
    block.reference_error = 'Included workout preview is too deep.';
    block.summary_lines = format_workout_block_summary_lines(block, { depth, visited });
    return block;
  }
  if (visited.has(block.referenced_workout_id)) {
    block.reference_error = 'Circular workout reference.';
    block.summary_lines = format_workout_block_summary_lines(block, { depth, visited });
    return block;
  }

  const included = await get_fitness_workout(db, user_id, block.referenced_workout_id, {
    depth: depth + 1,
    visited: new Set([...visited, block.referenced_workout_id]),
  });
  if (!included) {
    block.reference_error = 'Referenced workout unavailable.';
    block.summary_lines = format_workout_block_summary_lines(block, { depth, visited });
    return block;
  }
  block.referenced_workout_name = included.name;
  block.included_workout = included;
  block.summary_lines = format_workout_block_summary_lines(block, { depth, visited });
  return block;
}

async function resolve_workout_blocks(db, user_id, blocks, { depth = 0, visited = new Set() } = {}) {
  const resolved = [];
  for (const block of blocks || []) {
    const block_visited = new Set(visited);
    if (block.workout_id) block_visited.add(Number(block.workout_id));
    resolved.push(await resolve_workout_ref_block(db, user_id, block, {
      depth,
      visited: block_visited,
    }));
  }
  return resolved;
}

async function workout_blocks_for_workouts(db, workout_ids, { user_id = null, depth = 0, visited = new Set() } = {}) {
  await ensure_fitness_workout_item_delta_schema(db);
  const ids = [...new Set((workout_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  if (!ids.length) return new Map();
  const blocks = [];
  const items_by_block = new Map();
  for (let offset = 0; offset < ids.length; offset += FITNESS_LIST_QUERY_BATCH_SIZE) {
    const batch = ids.slice(offset, offset + FITNESS_LIST_QUERY_BATCH_SIZE);
    const placeholders = batch.map((_, index) => `?${index + 1}`).join(', ');

    const block_result = await db.prepare(`
      SELECT ${BLOCK_FIELDS}
      FROM fitness_workout_blocks
      WHERE workout_id IN (${placeholders})
      ORDER BY workout_id ASC, position ASC, id ASC
    `).bind(...batch).all();
    blocks.push(...(block_result.results || []).map(normalize_workout_block).filter(Boolean));

    const item_result = await db.prepare(`
      SELECT i.id, i.block_id, b.workout_id, i.round_number, i.position, i.exercise_id,
             i.reps, i.duration_seconds, i.distance_value, i.distance_unit,
             i.reps_delta, i.duration_delta_seconds, i.distance_delta_value,
             i.sets, i.notes, i.created_at, i.updated_at,
             e.name AS exercise_name
      FROM fitness_workout_block_items i
      JOIN fitness_workout_blocks b ON b.id = i.block_id
      JOIN fitness_exercises e ON e.id = i.exercise_id
      WHERE b.workout_id IN (${placeholders})
      ORDER BY b.workout_id ASC, b.position ASC, i.round_number ASC, i.position ASC, i.id ASC
    `).bind(...batch).all();

    for (const item of (item_result.results || []).map(normalize_workout_item).filter(Boolean)) {
      if (!items_by_block.has(item.block_id)) items_by_block.set(item.block_id, []);
      items_by_block.get(item.block_id).push(item);
    }
  }

  const by_workout = new Map(ids.map((id) => [id, []]));
  for (const block of blocks) {
    if (!by_workout.has(block.workout_id)) by_workout.set(block.workout_id, []);
    by_workout.get(block.workout_id).push(finalize_block(block, items_by_block.get(block.id) || []));
  }
  if (user_id) {
    for (const [workout_id, workout_blocks] of by_workout.entries()) {
      by_workout.set(workout_id, await resolve_workout_blocks(db, user_id, workout_blocks, {
        depth,
        visited: new Set([...visited, Number(workout_id)]),
      }));
    }
  }
  return by_workout;
}

export async function get_fitness_workout(db, user_id, workout_id, options = {}) {
  const row = await get_fitness_workout_row(db, user_id, workout_id);
  if (!row) return null;
  const rows = await workout_blocks_for_workouts(db, [row.id], {
    user_id,
    depth: options.depth || 0,
    visited: options.visited || new Set(),
  });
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
  const rows = await workout_blocks_for_workouts(db, workouts.map((workout) => workout.id), { user_id });
  return workouts.map((workout) => normalize_workout(workout, rows.get(workout.id) || []));
}

function items_for_block(block) {
  if (block.variation_mode === 'rounds') {
    return (block.rounds || []).flatMap((round) => round.items || []);
  }
  return block.items || [];
}

export async function create_fitness_workout(db, user_id, input, now = new Date()) {
  const name = validate_workout_name(input?.name);
  const notes = clean_optional_text(input?.notes, 'Workout notes');
  const blocks = await validate_block_arrays(db, user_id, input?.blocks);
  const timestamp = now_iso(now);
  const result = await db.prepare(`
    INSERT INTO fitness_workouts (user_id, name, notes, archived_at, created_at, updated_at)
    VALUES (?1, ?2, ?3, NULL, ?4, ?5)
  `).bind(user_id, name, notes, timestamp, timestamp).run();
  const workout_id = last_row_id(result);

  for (const block of blocks) await insert_workout_block_template(db, workout_id, block.position, block, timestamp);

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

export async function replace_workout_blocks(db, workout_id, blocks, timestamp = now_iso()) {
  const current_blocks = await raw_workout_blocks(db, workout_id);
  for (const block of current_blocks) await delete_block(db, block.id);
  for (const block of blocks) await insert_workout_block_template(db, workout_id, block.position, block, timestamp);
}

export async function update_fitness_workout(db, user_id, workout_id, input, now = new Date()) {
  const id = validate_positive_integer(workout_id, 'workout_id');
  const current = await get_fitness_workout_row_including_archived(db, user_id, id);
  if (!current) throw new Error('Workout not found.');
  if (current.archived_at) throw new Error('Cannot update a deleted workout.');

  const name = validate_workout_name(input?.name);
  const notes = clean_optional_text(input?.notes, 'Workout notes');
  const blocks = await validate_block_arrays(db, user_id, input?.blocks, { workout_id: id });
  const timestamp = now_iso(now);

  await replace_workout_blocks(db, id, blocks, timestamp);
  await db.prepare(`
    UPDATE fitness_workouts
    SET name = ?1,
        notes = ?2,
        updated_at = ?3
    WHERE user_id = ?4 AND id = ?5 AND archived_at IS NULL
  `).bind(name, notes, timestamp, user_id, id).run();

  const workout = await get_fitness_workout(db, user_id, id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'fitness_workout',
    entity_id: workout.id,
    operation: 'update',
    record_json: workout,
    scope_json: health_sync_scope(),
    source: 'api',
  });
  return workout;
}

async function list_active_reference_blocks(db, user_id, workout_id) {
  const target_id = validate_positive_integer(workout_id, 'workout_id');
  const result = await db.prepare(`
    SELECT b.id, b.workout_id, b.position, w.name AS workout_name
    FROM fitness_workout_blocks b
    JOIN fitness_workouts w ON w.id = b.workout_id
    WHERE w.user_id = ?1
      AND w.archived_at IS NULL
      AND b.block_type = 'workout_ref'
      AND b.referenced_workout_id = ?2
    ORDER BY w.id ASC, b.position ASC, b.id ASC
  `).bind(user_id, target_id).all();
  return (result.results || []).map((row) => ({
    id: Number(row.id),
    workout_id: Number(row.workout_id),
    position: Number(row.position),
    workout_name: row.workout_name,
  })).filter((row) => row.id > 0 && row.workout_id > 0);
}

async function raw_workout_blocks(db, workout_id) {
  const rows = await workout_blocks_for_workouts(db, [workout_id], { user_id: null });
  return rows.get(Number(workout_id)) || [];
}

async function delete_block(db, block_id) {
  await db.prepare('DELETE FROM fitness_workout_block_items WHERE block_id = ?1').bind(Number(block_id)).run();
  await db.prepare('DELETE FROM fitness_workout_blocks WHERE id = ?1').bind(Number(block_id)).run();
}

async function touch_workout(db, user_id, workout_id, timestamp) {
  await db.prepare(`
    UPDATE fitness_workouts
    SET updated_at = ?1
    WHERE user_id = ?2 AND id = ?3
  `).bind(timestamp, user_id, Number(workout_id)).run();
}

export async function renumber_workout_blocks(db, workout_id, timestamp = now_iso()) {
  const blocks = await raw_workout_blocks(db, workout_id);
  for (const [index, block] of blocks.entries()) {
    const position = index + 1;
    if (Number(block.position) !== position) {
      await db.prepare(`
        UPDATE fitness_workout_blocks
        SET position = ?1, updated_at = ?2
        WHERE id = ?3
      `).bind(position, timestamp, block.id).run();
    }
  }
  return blocks.length;
}

function grouped_reference_blocks(reference_blocks) {
  const by_parent = new Map();
  for (const block of reference_blocks || []) {
    if (!by_parent.has(block.workout_id)) {
      by_parent.set(block.workout_id, {
        workout_id: block.workout_id,
        workout_name: block.workout_name,
        blocks: [],
      });
    }
    by_parent.get(block.workout_id).blocks.push(block);
  }
  return [...by_parent.values()];
}

export async function remove_workout_reference_blocks(db, user_id, workout_id, timestamp = now_iso()) {
  const references = await list_active_reference_blocks(db, user_id, workout_id);
  const updated = [];
  for (const group of grouped_reference_blocks(references)) {
    for (const block of group.blocks) await delete_block(db, block.id);
    await renumber_workout_blocks(db, group.workout_id, timestamp);
    await touch_workout(db, user_id, group.workout_id, timestamp);
    updated.push({
      id: group.workout_id,
      name: group.workout_name,
      removed_references: group.blocks.length,
      inserted_blocks: 0,
    });
  }
  return updated;
}

function clone_item_template(item) {
  return {
    round_number: Number(item.round_number || 1),
    position: Number(item.position || 1),
    exercise_id: Number(item.exercise_id),
    reps: item.reps === null || item.reps === undefined ? null : Number(item.reps),
    duration_seconds: item.duration_seconds === null || item.duration_seconds === undefined ? null : Number(item.duration_seconds),
    distance_value: item.distance_value === null || item.distance_value === undefined ? null : Number(item.distance_value),
    distance_unit: item.distance_unit || null,
    reps_delta: item.reps_delta === null || item.reps_delta === undefined ? null : Number(item.reps_delta),
    duration_delta_seconds: item.duration_delta_seconds === null || item.duration_delta_seconds === undefined ? null : Number(item.duration_delta_seconds),
    distance_delta_value: item.distance_delta_value === null || item.distance_delta_value === undefined ? null : Number(item.distance_delta_value),
    sets: Number(item.sets || 1),
    notes: item.notes || null,
  };
}

function clone_direct_block_template(block) {
  const template = {
    block_type: block.block_type,
    name: block.name || null,
    repeat_count: Number(block.repeat_count || 1),
    variation_mode: block.variation_mode || 'repeat',
    referenced_workout_id: null,
    notes: block.notes || null,
    items: [],
    rounds: [],
  };
  if (block.block_type === 'group' && block.variation_mode === 'rounds') {
    template.rounds = (block.rounds || []).map((round) => ({
      round_number: Number(round.round_number || 1),
      items: (round.items || []).map(clone_item_template),
    }));
  } else {
    template.items = (block.items || []).map(clone_item_template);
  }
  return template;
}

function clone_standalone_templates(templates = []) {
  return templates.map((template) => ({
    ...template,
    items: (template.items || []).map((item) => ({ ...item })),
    rounds: (template.rounds || []).map((round) => ({
      round_number: round.round_number,
      items: (round.items || []).map((item) => ({ ...item })),
    })),
  }));
}

export async function resolve_workout_to_standalone_block_templates(db, user_id, workout_id, {
  depth = 0,
  visited = new Set(),
} = {}) {
  const id = validate_positive_integer(workout_id, 'workout_id');
  if (depth > MAX_WORKOUT_REFERENCE_DEPTH) {
    throw new Error('Included workout expansion is too deep.');
  }
  if (visited.has(id)) {
    throw new Error('Included workout expansion contains a cycle.');
  }
  const row = await get_fitness_workout_row(db, user_id, id);
  if (!row) throw new Error('Included workout is unavailable.');

  const next_visited = new Set(visited);
  next_visited.add(id);
  const templates = [];
  const blocks = await raw_workout_blocks(db, id);
  for (const block of blocks) {
    if (block.block_type === 'workout_ref') {
      if (!block.referenced_workout_id) throw new Error('Included workout reference is missing.');
      templates.push(...await resolve_workout_to_standalone_block_templates(db, user_id, block.referenced_workout_id, {
        depth: depth + 1,
        visited: next_visited,
      }));
    } else {
      templates.push(clone_direct_block_template(block));
    }
  }
  return templates;
}

async function insert_workout_block_template(db, workout_id, position, template, timestamp) {
  await ensure_fitness_workout_item_delta_schema(db);
  const result = await db.prepare(`
    INSERT INTO fitness_workout_blocks (
      workout_id, position, block_type, name, repeat_count, variation_mode,
      referenced_workout_id, notes, created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
  `).bind(
    Number(workout_id),
    Number(position),
    template.block_type,
    template.name || null,
    Number(template.repeat_count || 1),
    template.variation_mode || 'repeat',
    template.referenced_workout_id || null,
    template.notes || null,
    timestamp,
    timestamp,
  ).run();
  const block_id = last_row_id(result);
  for (const item of items_for_block(template)) {
    await db.prepare(`
      INSERT INTO fitness_workout_block_items (
        block_id, round_number, position, exercise_id, reps, duration_seconds,
        distance_value, distance_unit, reps_delta, duration_delta_seconds,
        distance_delta_value, sets, notes, created_at, updated_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
    `).bind(
      block_id,
      item.round_number,
      item.position,
      item.exercise_id,
      item.reps,
      item.duration_seconds,
      item.distance_value,
      item.distance_unit,
      item.reps_delta,
      item.duration_delta_seconds,
      item.distance_delta_value,
      item.sets,
      item.notes,
      timestamp,
      timestamp,
    ).run();
  }
  return block_id;
}

export async function replace_workout_references_with_standalone_blocks(db, user_id, workout_id, timestamp = now_iso()) {
  const references = await list_active_reference_blocks(db, user_id, workout_id);
  if (!references.length) return [];
  const templates = await resolve_workout_to_standalone_block_templates(db, user_id, workout_id);
  const updated = [];
  for (const group of grouped_reference_blocks(references)) {
    const blocks = await raw_workout_blocks(db, group.workout_id);
    const replacement_ids = new Set(group.blocks.map((block) => Number(block.id)));
    const sequence = [];
    let removed_references = 0;
    let inserted_blocks = 0;
    for (const block of blocks) {
      if (replacement_ids.has(Number(block.id))) {
        removed_references += 1;
        const clones = clone_standalone_templates(templates);
        inserted_blocks += clones.length;
        sequence.push(...clones.map((template) => ({ type: 'new', template })));
      } else {
        sequence.push({ type: 'existing', block });
      }
    }

    for (const block of group.blocks) await delete_block(db, block.id);
    for (const [index, entry] of sequence.entries()) {
      const position = index + 1;
      if (entry.type === 'existing') {
        await db.prepare(`
          UPDATE fitness_workout_blocks
          SET position = ?1, updated_at = ?2
          WHERE id = ?3
        `).bind(position, timestamp, entry.block.id).run();
      } else {
        await insert_workout_block_template(db, group.workout_id, position, entry.template, timestamp);
      }
    }
    await touch_workout(db, user_id, group.workout_id, timestamp);
    updated.push({
      id: group.workout_id,
      name: group.workout_name,
      removed_references,
      inserted_blocks,
    });
  }
  return updated;
}

export async function get_fitness_workout_by_id_including_archived(db, user_id, workout_id, options = {}) {
  const row = await get_fitness_workout_row_including_archived(db, user_id, workout_id);
  if (!row) return null;
  const rows = await workout_blocks_for_workouts(db, [row.id], {
    user_id,
    depth: options.depth || 0,
    visited: options.visited || new Set(),
  });
  return normalize_workout(row, rows.get(Number(row.id)) || []);
}

export async function archive_workout(db, user_id, workout_id, timestamp = now_iso()) {
  const id = validate_positive_integer(workout_id, 'workout_id');
  const current = await get_fitness_workout_row_including_archived(db, user_id, id);
  if (!current) throw new Error('Workout not found.');
  if (current.archived_at) throw new Error('Workout already deleted.');
  await db.prepare(`
    UPDATE fitness_workouts
    SET archived_at = ?1,
        updated_at = ?1
    WHERE user_id = ?2 AND id = ?3 AND archived_at IS NULL
  `).bind(timestamp, user_id, id).run();
  return timestamp;
}

function workout_referenced_error(referenced_by) {
  const error = new Error('This workout is included in other workouts.');
  error.code = 'WORKOUT_REFERENCED';
  error.status = 409;
  error.referenced_by = referenced_by;
  error.actions = WORKOUT_DELETE_REFERENCE_ACTIONS;
  return error;
}

export async function delete_fitness_workout(db, user_id, workout_id, {
  reference_action = null,
  now = new Date(),
} = {}) {
  const id = validate_positive_integer(workout_id, 'workout_id');
  const current = await get_fitness_workout_row_including_archived(db, user_id, id);
  if (!current) throw new Error('Workout not found.');
  if (current.archived_at) throw new Error('Workout already deleted.');

  const referenced_by = await list_active_workout_references(db, user_id, id);
  const action = reference_action === undefined || reference_action === '' ? null : reference_action;
  if (!action && referenced_by.length) throw workout_referenced_error(referenced_by);
  if (action && !VALID_WORKOUT_DELETE_REFERENCE_ACTIONS.has(action)) throw new Error('reference_action must be delete_references or keep_standalone.');

  const timestamp = now_iso(now);
  let updated_workouts = [];
  if (action === 'delete_references') {
    updated_workouts = await remove_workout_reference_blocks(db, user_id, id, timestamp);
  } else if (action === 'keep_standalone') {
    updated_workouts = await replace_workout_references_with_standalone_blocks(db, user_id, id, timestamp);
  }

  const archived_at = await archive_workout(db, user_id, id, timestamp);
  const archived = await get_fitness_workout_by_id_including_archived(db, user_id, id);
  await record_sync_change(db, {
    user_id,
    entity_type: 'fitness_workout',
    entity_id: id,
    operation: 'update',
    record_json: archived,
    scope_json: health_sync_scope(),
    source: 'api',
  });

  for (const workout of updated_workouts) {
    const parent = await get_fitness_workout(db, user_id, workout.id);
    await record_sync_change(db, {
      user_id,
      entity_type: 'fitness_workout',
      entity_id: workout.id,
      operation: 'update',
      record_json: parent || workout,
      scope_json: health_sync_scope(),
      source: 'api',
    });
  }

  return {
    ok: true,
    workout_id: id,
    archived_at,
    reference_action: action,
    updated_workouts,
  };
}

function normalize_scheduled_workout(row, blocks = []) {
  if (!row) return null;
  const duration_minutes = Number(row.duration_minutes || 60);
  let end_time = null;
  try {
    end_time = scheduled_workout_end_time(row.start_time, duration_minutes);
  } catch {
    end_time = null;
  }
  const workout = normalize_workout({
    id: row.workout_id,
    user_id: row.user_id,
    name: row.workout_name || row.name || 'Workout',
    notes: row.workout_notes || null,
    archived_at: row.workout_archived_at || null,
    created_at: row.workout_created_at || row.created_at,
    updated_at: row.workout_updated_at || row.updated_at,
  }, blocks);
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
    blocks,
    workout,
    workout_missing: !row.workout_name,
    summary_lines: workout.summary_lines,
    summary: workout.summary,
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
    blocks: workout.blocks || [],
    summary_lines: workout.summary_lines || [],
    summary: workout.summary || '',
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
    LEFT JOIN fitness_workouts w ON w.id = s.workout_id AND w.user_id = s.user_id
    WHERE s.user_id = ?1
      AND s.scheduled_date >= ?2
      AND s.scheduled_date <= ?3
    ORDER BY s.scheduled_date ASC, s.start_time ASC, s.id ASC
  `).bind(user_id, start, end).all();

  const rows = result.results || [];
  const block_rows = await workout_blocks_for_workouts(db, rows.map((row) => row.workout_id), { user_id });
  return rows.map((row) => normalize_scheduled_workout(row, block_rows.get(Number(row.workout_id)) || []))
    .filter(Boolean);
}

export async function list_scheduled_workouts_for_calendar(db, options) {
  const scheduled = await list_scheduled_workouts(db, options);
  return format_scheduled_workouts_for_calendar_day_data(scheduled);
}

export async function get_scheduled_workout(db, user_id, scheduled_workout_id) {
  const row = await db.prepare(`
    SELECT ${SCHEDULE_FIELDS}
    FROM fitness_scheduled_workouts s
    LEFT JOIN fitness_workouts w ON w.id = s.workout_id AND w.user_id = s.user_id
    WHERE s.user_id = ?1 AND s.id = ?2
  `).bind(user_id, Number(scheduled_workout_id)).first();
  if (!row) return null;
  const block_rows = await workout_blocks_for_workouts(db, [row.workout_id], { user_id });
  return normalize_scheduled_workout(row, block_rows.get(Number(row.workout_id)) || []);
}

export async function schedule_fitness_workout(db, user_id, input, now = new Date(), options = {}) {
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

  await apply_default_reminders(db, options.env || {}, user_id, 'fitness_scheduled_workout', created.id, { reminders: input.reminders, now, entity: created });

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

export async function update_scheduled_workout(db, user_id, scheduled_workout_id, input = {}, now = new Date(), options = {}) {
  const current = await get_scheduled_workout(db, user_id, scheduled_workout_id);
  if (!current) throw new Error('Scheduled workout not found.');

  const has_scheduled_date = Object.prototype.hasOwnProperty.call(input || {}, 'scheduled_date');
  const has_start_time = Object.prototype.hasOwnProperty.call(input || {}, 'start_time');
  const scheduled_date = has_scheduled_date
    ? validate_fitness_date(input.scheduled_date, 'scheduled_date')
    : current.scheduled_date;
  const start_time = has_start_time
    ? validate_fitness_time(input.start_time, 'start_time')
    : current.start_time;
  scheduled_workout_end_time(start_time, current.duration_minutes);

  if (scheduled_date === current.scheduled_date && start_time === current.start_time) return current;

  const timestamp = now_iso(now);
  await db.prepare(`
    UPDATE fitness_scheduled_workouts
    SET scheduled_date = ?1,
        start_time = ?2,
        updated_at = ?3
    WHERE user_id = ?4 AND id = ?5
  `).bind(
    scheduled_date,
    start_time,
    timestamp,
    user_id,
    Number(scheduled_workout_id),
  ).run();

  const updated = await get_scheduled_workout(db, user_id, scheduled_workout_id);
  if (!updated) throw new Error('Unable to load scheduled workout.');
  await recalculate_entity_reminders(db, options.env || {}, user_id, 'fitness_scheduled_workout', updated.id, now);

  await record_sync_change(db, {
    user_id,
    entity_type: 'fitness_scheduled_workout',
    entity_id: updated.id,
    operation: 'update',
    record_json: updated,
    scope_json: calendar_sync_scope(current.scheduled_date, updated.scheduled_date),
    source: 'api',
  });
  return updated;
}

export async function delete_scheduled_workout(db, user_id, scheduled_workout_id, now = new Date()) {
  const id = validate_positive_integer(scheduled_workout_id, 'scheduled_workout_id');
  const current = await get_scheduled_workout(db, user_id, id);
  if (!current) throw new Error('Scheduled workout not found.');

  await db.prepare(`
    DELETE FROM fitness_scheduled_workouts
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, id).run();

  await cancel_entity_reminders(db, user_id, 'fitness_scheduled_workout', id, now);

  await record_sync_change(db, {
    user_id,
    entity_type: 'fitness_scheduled_workout',
    entity_id: id,
    operation: 'delete',
    record_json: current,
    scope_json: calendar_sync_scope(current.scheduled_date),
    source: 'api',
  });

  return {
    ok: true,
    id,
    scheduled_date: current.scheduled_date,
  };
}
