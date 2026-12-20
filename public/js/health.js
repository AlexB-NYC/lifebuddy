import { fitness_api } from './api.js';
import { setup_modal } from './modal.js';
import { wire_weight_tracker } from './weight.js';
import { format_hhmm_for_user, parse_time_input_to_hhmm } from './date_utils.js';
import {
  create_nutrition_store,
  load_nutrition_data,
  render_nutrition,
} from './nutrition.js';

let health_time_format = 'ampm';

const ADD_NEW_EXERCISE = '__add_new__';
const DEFAULT_SINGLE_SETS = 1;
const DEFAULT_GROUP_ROUNDS = 3;
const VALID_DISTANCE_UNITS = new Set(['mi', 'km', 'm']);
const DEFAULT_DISTANCE_UNIT = 'km';
const MAX_INCLUDED_WORKOUT_DEPTH = 5;
const GENERIC_EXERCISE_LIST_NAMES = new Set(['', 'exercise list', 'exercises']);
let block_sequence = 1;
let item_sequence = 1;

function pad2(value) {
  return String(value).padStart(2, '0');
}

function date_string(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function today_string() {
  return date_string(new Date());
}

function add_days(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return date_string(new Date(year, month - 1, day + days));
}

function escape_html(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safe_dom_id(prefix, value) {
  return `${prefix}-${String(value || 'item').replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

function clean_form_value(form, name) {
  return String(new FormData(form).get(name) || '').trim();
}

function next_block_id() {
  return `fitness-block-${block_sequence++}`;
}

function next_item_id() {
  return `fitness-item-${item_sequence++}`;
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
  const count = normalize_count(repeat_count, 1);
  return count > 1 ? `Exercises · ${count} ${plural(count, 'set')}` : 'Exercises';
}

export function parse_duration_input(value) {
  const raw = String(value ?? '').trim();
  if (!raw) throw new Error('Duration is required.');
  if (/^\d+$/.test(raw)) {
    const minutes = Number(raw);
    if (!Number.isInteger(minutes) || minutes <= 0) throw new Error('Duration must be positive.');
    return minutes * 60;
  }
  const seconds_match = raw.match(/^(\d+)\s*(?:s|sec|secs|second|seconds)$/i);
  if (seconds_match) {
    const seconds = Number(seconds_match[1]);
    if (!Number.isInteger(seconds) || seconds <= 0) throw new Error('Duration must be positive.');
    return seconds;
  }
  const minutes_match = raw.match(/^(\d+)\s*(?:m|min|mins|minute|minutes)$/i);
  if (minutes_match) {
    const minutes = Number(minutes_match[1]);
    if (!Number.isInteger(minutes) || minutes <= 0) throw new Error('Duration must be positive.');
    return minutes * 60;
  }
  const match = raw.match(/^(\d+):([0-5]\d)$/);
  if (!match) throw new Error('Duration must be whole minutes, seconds, or M:SS.');
  const seconds = (Number(match[1]) * 60) + Number(match[2]);
  if (seconds <= 0) throw new Error('Duration must be positive.');
  return seconds;
}

export function format_duration_seconds(seconds) {
  const total = Number(seconds);
  if (!Number.isInteger(total) || total <= 0) throw new Error('Duration seconds must be a positive integer.');
  return `${Math.floor(total / 60)}:${pad2(total % 60)}`;
}

function parse_zero_duration_input(value) {
  const raw = String(value ?? '').trim();
  if (/^0+(?::00)?$/.test(raw)) return 0;
  if (/^0+\s*(?:s|sec|secs|second|seconds|m|min|mins|minute|minutes)$/i.test(raw)) return 0;
  return parse_duration_input(raw);
}

export function parse_signed_duration_delta(value) {
  const raw = String(value ?? '').trim();
  if (!raw) throw new Error('Duration delta is required.');
  const match = raw.match(/^([+-])?\s*(.+)$/);
  const sign = match?.[1] === '-' ? -1 : 1;
  const body = match?.[2] || raw;
  return sign * parse_zero_duration_input(body);
}

export function format_signed_duration_delta(seconds) {
  const total = Number(seconds);
  if (!Number.isInteger(total)) throw new Error('Duration delta seconds must be an integer.');
  if (total === 0) return '0:00';
  const sign = total > 0 ? '+' : '-';
  return `${sign}${format_duration_seconds(Math.abs(total))}`;
}

function duration_text_input_attrs() {
  return 'type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false"';
}

function default_item({
  sets = 1,
  reps_text = '',
  duration_text = '',
  distance_value_text = '',
  distance_unit = DEFAULT_DISTANCE_UNIT,
  reps_delta_text = '',
  duration_delta_text = '',
  distance_delta_value_text = '',
} = {}) {
  return {
    item_id: next_item_id(),
    exercise_id: '',
    previous_exercise_id: '',
    reps_text,
    duration_text,
    distance_value_text,
    distance_unit,
    reps_delta_text,
    duration_delta_text,
    distance_delta_value_text,
    sets,
  };
}

function clone_item(item) {
  return {
    ...default_item({
      sets: item?.sets || 1,
      reps_text: item?.reps_text ?? (item?.reps ? String(item.reps) : ''),
      duration_text: item?.duration_text ?? (item?.duration_seconds ? format_duration_seconds(item.duration_seconds) : ''),
      distance_value_text: item?.distance_value_text ?? (item?.distance_value ? String(item.distance_value) : ''),
      distance_unit: item?.distance_unit || DEFAULT_DISTANCE_UNIT,
      reps_delta_text: item?.reps_delta_text ?? (item?.reps_delta || item?.reps_delta === 0 ? String(item.reps_delta) : ''),
      duration_delta_text: item?.duration_delta_text ?? (item?.duration_delta_seconds || item?.duration_delta_seconds === 0 ? format_signed_duration_delta(item.duration_delta_seconds) : ''),
      distance_delta_value_text: item?.distance_delta_value_text ?? (item?.distance_delta_value || item?.distance_delta_value === 0 ? String(item.distance_delta_value) : ''),
    }),
    exercise_id: item?.exercise_id || '',
    previous_exercise_id: item?.exercise_id || '',
  };
}

function default_single_block() {
  return {
    block_id: next_block_id(),
    block_type: 'single',
    name: '',
    variation_mode: 'repeat',
    repeat_count: 1,
    items: [default_item({ sets: DEFAULT_SINGLE_SETS })],
    rounds: [],
  };
}

function default_group_block() {
  return {
    block_id: next_block_id(),
    block_type: 'group',
    name: '',
    variation_mode: 'repeat',
    repeat_count: DEFAULT_GROUP_ROUNDS,
    items: [default_item()],
    rounds: [],
  };
}

export function default_workout_ref_block() {
  return {
    block_id: next_block_id(),
    block_type: 'workout_ref',
    name: '',
    variation_mode: 'repeat',
    repeat_count: 1,
    referenced_workout_id: '',
    items: [],
    rounds: [],
  };
}

function exercise_by_id(store, exercise_id) {
  return store.exercises.find((exercise) => String(exercise.id) === String(exercise_id)) || null;
}

function exercise_name(store, exercise_id) {
  const selected = exercise_by_id(store, exercise_id);
  return selected?.name || 'Exercise';
}

function exercise_options(store, selected_id = '') {
  const selected = String(selected_id || '');
  const options = ['<option value="">Choose exercise</option>'];
  store.exercises.forEach((exercise) => {
    options.push(`<option value="${escape_html(exercise.id)}" ${String(exercise.id) === selected ? 'selected' : ''}>${escape_html(exercise.name)}</option>`);
  });
  options.push(`<option value="${ADD_NEW_EXERCISE}">+ Add new exercise...</option>`);
  return options.join('');
}

function workout_by_id(store, workout_id) {
  return store.workouts.find((workout) => String(workout.id) === String(workout_id)) || null;
}

function workout_references_workout(workout, target_id, visited = new Set()) {
  const target = String(target_id || '');
  if (!workout || !target) return false;
  const workout_id = String(workout.id || '');
  if (workout_id && visited.has(workout_id)) return false;
  if (workout_id) visited.add(workout_id);
  for (const block of workout.blocks || []) {
    if (block.block_type !== 'workout_ref') continue;
    if (String(block.referenced_workout_id || '') === target) return true;
    if (block.included_workout && workout_references_workout(block.included_workout, target, new Set(visited))) return true;
  }
  return false;
}

function can_include_workout(store, workout) {
  const editing_id = String(store.editing_workout_id || '');
  if (!editing_id) return true;
  if (String(workout?.id || '') === editing_id) return false;
  return !workout_references_workout(workout, editing_id);
}

function workouts_available_for_include(store, selected_id = '') {
  const selected = String(selected_id || '');
  const editing_id = String(store.editing_workout_id || '');
  return store.workouts.filter((workout) => (
    can_include_workout(store, workout)
    || (String(workout.id || '') === selected && String(workout.id || '') !== editing_id)
  ));
}

function workout_options(store, selected_id = '') {
  const selected = String(selected_id || '');
  const options = ['<option value="">Choose workout</option>'];
  workouts_available_for_include(store, selected).forEach((workout) => {
    options.push(`<option value="${escape_html(workout.id)}" ${String(workout.id) === selected ? 'selected' : ''}>${escape_html(workout.name)}</option>`);
  });
  return options.join('');
}

export function exercise_target_fields(exercise) {
  if (!exercise) return [];
  const fields = [];
  if (exercise.show_reps) fields.push('reps');
  if (exercise.show_duration) fields.push('duration');
  if (exercise.show_distance) fields.push('distance');
  if (exercise.show_sets) fields.push('sets');
  return fields;
}

function is_blank(value) {
  return String(value ?? '').trim() === '';
}

function default_duration_text(exercise) {
  return exercise?.default_duration_seconds ? format_duration_seconds(Number(exercise.default_duration_seconds)) : '';
}

export function apply_exercise_defaults_to_item(item, exercise, { preserve_values = false } = {}) {
  if (!item || !exercise) return item;
  item.exercise_id = String(exercise.id);
  item.previous_exercise_id = String(exercise.id);

  if (exercise.show_reps) {
    if (!preserve_values || is_blank(item.reps_text)) item.reps_text = exercise.default_reps ? String(exercise.default_reps) : '';
  } else {
    item.reps_text = '';
  }
  if (exercise.show_delta && exercise.show_reps) {
    if (!preserve_values || is_blank(item.reps_delta_text)) {
      item.reps_delta_text = exercise.default_reps_delta || exercise.default_reps_delta === 0 ? String(exercise.default_reps_delta) : '';
    }
  } else {
    item.reps_delta_text = '';
  }

  if (exercise.show_duration) {
    if (!preserve_values || is_blank(item.duration_text)) item.duration_text = default_duration_text(exercise);
  } else {
    item.duration_text = '';
  }
  if (exercise.show_delta && exercise.show_duration) {
    if (!preserve_values || is_blank(item.duration_delta_text)) {
      item.duration_delta_text = exercise.default_duration_delta_seconds || exercise.default_duration_delta_seconds === 0
        ? format_signed_duration_delta(exercise.default_duration_delta_seconds)
        : '';
    }
  } else {
    item.duration_delta_text = '';
  }

  if (exercise.show_distance) {
    if (!preserve_values || is_blank(item.distance_value_text)) {
      item.distance_value_text = exercise.default_distance_value ? String(exercise.default_distance_value) : '';
    }
    if (!preserve_values || is_blank(item.distance_unit)) {
      item.distance_unit = exercise.default_distance_unit || DEFAULT_DISTANCE_UNIT;
    }
  } else {
    item.distance_value_text = '';
    item.distance_unit = exercise.default_distance_unit || DEFAULT_DISTANCE_UNIT;
  }
  if (exercise.show_delta && exercise.show_distance) {
    if (!preserve_values || is_blank(item.distance_delta_value_text)) {
      item.distance_delta_value_text = exercise.default_distance_delta_value || exercise.default_distance_delta_value === 0
        ? String(exercise.default_distance_delta_value)
        : '';
    }
  } else {
    item.distance_delta_value_text = '';
  }

  if (exercise.show_sets) {
    if (!preserve_values || is_blank(item.sets)) item.sets = exercise.default_sets || 1;
  } else {
    item.sets = 1;
  }
  return item;
}

function set_status(message) {
  const status = document.getElementById('health-status');
  if (status) status.textContent = message || '';
}

export function health_load_error_message(error) {
  const message = String(error?.message || error || 'Unable to load Health.');
  if (/d1_error|sqlite_error|no such column|database schema|schema/i.test(message)) {
    return `Unable to load Fitness. The database schema may need to be updated. Details: ${message}`;
  }
  return `Unable to load health: ${message}`;
}

function set_workout_message(message) {
  const status = document.getElementById('fitness-workout-message');
  if (status) status.textContent = message || '';
}

function set_schedule_message(message) {
  const status = document.getElementById('fitness-schedule-message');
  if (status) status.textContent = message || '';
}

export function create_health_store() {
  const start_date = today_string();
  return {
    exercises: [],
    workouts: [],
    scheduled: [],
    workout_blocks: [default_single_block()],
    schedule_start_date: start_date,
    schedule_end_date: add_days(start_date, 60),
    initialized: false,
    is_loading: false,
    active_tab: 'fitness',
    nutrition: create_nutrition_store(),
    exercise_modal: null,
    workout_delete_modal: null,
    editing_workout_id: null,
    editing_workout_name: null,
    editing_scheduled_workout_id: null,
    editing_scheduled_original_date: null,
  };
}

export async function load_health_data(store) {
  store.is_loading = true;
  set_status('Loading health...');
  if (!store.schedule_start_date || !store.schedule_end_date) {
    store.schedule_start_date = today_string();
    store.schedule_end_date = add_days(store.schedule_start_date, 60);
  }
  const [exercises, workouts, scheduled] = await Promise.all([
    fitness_api.list_fitness_exercises(),
    fitness_api.list_fitness_workouts(),
    fitness_api.list_scheduled_workouts(store.schedule_start_date, store.schedule_end_date),
    load_nutrition_data(store.nutrition),
  ]);
  store.exercises = exercises || [];
  store.workouts = workouts || [];
  store.scheduled = scheduled || [];
  if (!store.workout_blocks?.length) store.workout_blocks = [default_single_block()];
  store.initialized = true;
  store.is_loading = false;
  set_status('');
}

function normalize_count(value, fallback = 1) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

function ensure_rounds(block) {
  const repeat_count = normalize_count(block.repeat_count, DEFAULT_GROUP_ROUNDS);
  block.repeat_count = repeat_count;
  if (!Array.isArray(block.rounds)) block.rounds = [];
  if (!block.rounds.length) {
    const source_items = block.items?.length ? block.items : [default_item()];
    block.rounds = Array.from({ length: repeat_count }, (_, index) => ({
      round_number: index + 1,
      items: source_items.map(clone_item),
    }));
    return;
  }
  while (block.rounds.length < repeat_count) {
    const previous = block.rounds[block.rounds.length - 1] || { items: [default_item()] };
    block.rounds.push({
      round_number: block.rounds.length + 1,
      items: (previous.items?.length ? previous.items : [default_item()]).map(clone_item),
    });
  }
  if (block.rounds.length > repeat_count) block.rounds = block.rounds.slice(0, repeat_count);
  block.rounds.forEach((round, index) => {
    round.round_number = index + 1;
    if (!round.items?.length) round.items = [default_item()];
  });
}

function item_list_for_block(block, round_index = null) {
  if (block.block_type === 'group' && block.variation_mode === 'rounds') {
    ensure_rounds(block);
    return block.rounds[Number(round_index)]?.items || [];
  }
  return block.items || [];
}

function item_context_from_row(store, row) {
  const block_index = Number(row?.dataset.fitnessBlockIndex);
  const item_index = Number(row?.dataset.fitnessItemIndex);
  const round_index = row?.dataset.fitnessRoundIndex === undefined ? null : Number(row.dataset.fitnessRoundIndex);
  const block = store.workout_blocks[block_index];
  if (!block) return null;
  const items = item_list_for_block(block, Number.isInteger(round_index) ? round_index : null);
  const item = items[item_index];
  if (!item) return null;
  return { block, item, items, block_index, item_index, round_index };
}

function single_block_run_bounds(blocks = [], block_index = 0) {
  let start = block_index;
  let end = block_index + 1;
  while (start > 0 && blocks[start - 1]?.block_type === 'single') start -= 1;
  while (blocks[end]?.block_type === 'single') end += 1;
  return { start, end, length: end - start };
}

function item_sibling_count(store, context) {
  if (!context?.block) return 0;
  if (context.block.block_type === 'single') {
    return single_block_run_bounds(store.workout_blocks, context.block_index).length;
  }
  return context.items?.length || 0;
}

export function can_move_item_up(store, context) {
  if (!context?.block) return false;
  if (context.block.block_type === 'single') {
    const bounds = single_block_run_bounds(store.workout_blocks, context.block_index);
    return context.block_index > bounds.start;
  }
  return Number(context.item_index) > 0;
}

export function can_move_item_down(store, context) {
  if (!context?.block) return false;
  if (context.block.block_type === 'single') {
    const bounds = single_block_run_bounds(store.workout_blocks, context.block_index);
    return context.block_index < bounds.end - 1;
  }
  return Number(context.item_index) < (context.items?.length || 0) - 1;
}

function swap_array_items(items, left_index, right_index) {
  const next = items[left_index];
  items[left_index] = items[right_index];
  items[right_index] = next;
}

function move_single_block_within_run(store, block_index, direction) {
  const target_index = block_index + direction;
  const bounds = single_block_run_bounds(store.workout_blocks, block_index);
  if (target_index < bounds.start || target_index >= bounds.end) return false;
  swap_array_items(store.workout_blocks, block_index, target_index);
  normalize_exercise_list_runs(store);
  return true;
}

export function move_item_within_list(store, context, direction) {
  const step = direction < 0 ? -1 : 1;
  if (!context?.block) return false;
  if (context.block.block_type === 'single') {
    return move_single_block_within_run(store, context.block_index, step);
  }
  const target_index = context.item_index + step;
  if (!context.items || target_index < 0 || target_index >= context.items.length) return false;
  swap_array_items(context.items, context.item_index, target_index);
  return true;
}

function remove_single_block_from_run(store, block_index) {
  if (store.workout_blocks.length <= 1) return false;
  const bounds = single_block_run_bounds(store.workout_blocks, block_index);
  const list_sets = exercise_list_sets_for_run(store.workout_blocks, bounds.start, bounds.end);
  store.workout_blocks.splice(block_index, 1);
  if (store.workout_blocks[bounds.start]?.block_type === 'single') {
    store.workout_blocks[bounds.start].exercise_list_sets = list_sets;
  }
  normalize_exercise_list_runs(store);
  return true;
}

function remove_item_from_context(store, context) {
  if (!context?.block) return false;
  if (context.block.block_type === 'single') return remove_single_block_from_run(store, context.block_index);
  if ((context.items?.length || 0) <= 1) return false;
  context.items.splice(context.item_index, 1);
  return true;
}

function item_has_target_input(item, exercise = null) {
  if (!exercise) return false;
  return Boolean(
    (exercise.show_reps && String(item?.reps_text ?? item?.reps ?? '').trim())
    || (exercise.show_duration && String(item?.duration_text ?? item?.duration_seconds ?? '').trim())
    || (exercise.show_distance && String(item?.distance_value_text ?? item?.distance_value ?? '').trim())
  );
}

export function item_target_validation_message(item, exercise = null) {
  if (!exercise) return 'Choose or add an exercise.';
  return item_has_target_input(item, exercise) ? '' : 'Add reps, duration, or distance.';
}

function enabled_target_count(exercise) {
  return ['show_reps', 'show_duration', 'show_distance'].filter((field) => Boolean(exercise?.[field])).length;
}

function delta_label(exercise, label) {
  return enabled_target_count(exercise) > 1 ? `Δ ${label}` : 'Δ';
}

function render_target_fields(exercise, item) {
  if (!exercise) return '';
  const fields = [];
  if (exercise.show_reps) {
    fields.push(`
      <label>Reps
        <input data-fitness-item-field="reps_text" type="number" min="1" step="1" value="${escape_html(item.reps_text)}" placeholder="reps, e.g. 25">
      </label>
    `);
    if (exercise.show_delta) {
      fields.push(`
        <label>${delta_label(exercise, 'reps')}
          <input data-fitness-item-field="reps_delta_text" type="number" step="1" value="${escape_html(item.reps_delta_text)}" placeholder="-5">
        </label>
      `);
    }
  }
  if (exercise.show_duration) {
    fields.push(`
      <label>Duration
        <input data-fitness-item-field="duration_text" ${duration_text_input_attrs()} value="${escape_html(item.duration_text)}" placeholder="9:00, 9m, 90s">
      </label>
    `);
    if (exercise.show_delta) {
      fields.push(`
        <label>${delta_label(exercise, 'time')}
          <input data-fitness-item-field="duration_delta_text" ${duration_text_input_attrs()} value="${escape_html(item.duration_delta_text)}" placeholder="-3:00">
        </label>
      `);
    }
  }
  if (exercise.show_distance) {
    fields.push(`
      <label>Distance
        <input data-fitness-item-field="distance_value_text" type="number" min="0" step="any" value="${escape_html(item.distance_value_text)}" placeholder="distance, e.g. 8">
      </label>
      <label>Unit
        <select data-fitness-item-field="distance_unit">
          <option value="km" ${item.distance_unit === 'km' ? 'selected' : ''}>km</option>
          <option value="mi" ${item.distance_unit === 'mi' ? 'selected' : ''}>mi</option>
          <option value="m" ${item.distance_unit === 'm' ? 'selected' : ''}>m</option>
        </select>
      </label>
    `);
    if (exercise.show_delta) {
      fields.push(`
        <label>${delta_label(exercise, 'distance')}
          <input data-fitness-item-field="distance_delta_value_text" type="number" step="any" value="${escape_html(item.distance_delta_value_text)}" placeholder="0.5">
        </label>
      `);
    }
  }
  if (exercise.show_sets) {
    fields.push(`
      <label class="fitness-sets-field">Sets
        <input data-fitness-item-field="sets" type="number" min="1" step="1" value="${escape_html(item.sets || 1)}" required>
      </label>
    `);
  }
  return fields.join('');
}

function render_item_row(store, item, {
  block_index,
  item_index,
  round_index = null,
  compact = false,
} = {}) {
  const round_attr = round_index === null ? '' : ` data-fitness-round-index="${round_index}"`;
  const block = store.workout_blocks[block_index];
  const items = item_list_for_block(block, round_index);
  const context = { block, item, items, block_index, item_index, round_index };
  const selected_exercise = exercise_by_id(store, item.exercise_id);
  const validation_message = item_target_validation_message(item, selected_exercise);
  return `
    <article class="fitness-item-row ${compact ? 'fitness-builder-row' : ''}" data-fitness-block-index="${block_index}" data-fitness-item-index="${item_index}"${round_attr}>
      <div class="fitness-item-row__main">
        ${selected_exercise ? `<button class="btn-subtle fitness-config-button" type="button" data-fitness-action="configure-exercise" aria-label="Configure ${escape_html(selected_exercise.name)}" title="Configure exercise">✎</button>` : ''}
        <label>Exercise
          <select data-fitness-exercise-select required>
            ${exercise_options(store, item.exercise_id)}
          </select>
        </label>
        ${render_target_fields(selected_exercise, item)}
        ${item_row_action_buttons(store, context)}
      </div>
      <p class="fitness-item-row__error" ${validation_message ? '' : 'hidden'}>${escape_html(validation_message)}</p>
    </article>
  `;
}

export function item_row_action_buttons(store, context) {
  const sibling_count = item_sibling_count(store, context);
  const remove_disabled = context?.block?.block_type === 'single'
    ? store.workout_blocks.length <= 1
    : sibling_count <= 1;
  return `
    <div class="fitness-builder-row__actions">
      <button class="btn-subtle" type="button" data-fitness-action="move-item-up" aria-label="Move exercise up" title="Move exercise up" ${can_move_item_up(store, context) ? '' : 'disabled'}>↑</button>
      <button class="btn-subtle" type="button" data-fitness-action="move-item-down" aria-label="Move exercise down" title="Move exercise down" ${can_move_item_down(store, context) ? '' : 'disabled'}>↓</button>
      <button class="btn-subtle" type="button" data-fitness-action="remove-item" aria-label="Remove exercise" title="Remove" ${remove_disabled ? 'disabled' : ''}>Remove</button>
    </div>
  `;
}

export function section_action_buttons(store, block_index, labels = {}, options = {}) {
  const sections = builder_sections_from_blocks(store.workout_blocks);
  const section_index = section_index_for_block_index(sections, block_index);
  const up_label = labels.up || 'Move block up';
  const down_label = labels.down || 'Move block down';
  const remove_label = labels.remove || 'Remove block';
  const show_remove = options.show_remove !== false;
  return `
    <div class="fitness-builder-row__actions">
      <button class="btn-subtle" type="button" data-fitness-action="move-block-up" aria-label="${escape_html(up_label)}" title="${escape_html(up_label)}" ${can_move_section_up(sections, section_index) ? '' : 'disabled'}>↑</button>
      <button class="btn-subtle" type="button" data-fitness-action="move-block-down" aria-label="${escape_html(down_label)}" title="${escape_html(down_label)}" ${can_move_section_down(sections, section_index) ? '' : 'disabled'}>↓</button>
      ${show_remove ? `<button class="btn-subtle" type="button" data-fitness-action="remove-block" aria-label="${escape_html(remove_label)}" title="${escape_html(remove_label)}" ${sections.length <= 1 ? 'disabled' : ''}>×</button>` : ''}
    </div>
  `;
}

function render_single_block_row(store, block, block_index) {
  const item = block.items[0] || default_item({ sets: DEFAULT_SINGLE_SETS });
  block.items = [item];
  return render_item_row(store, item, {
    block_index,
    item_index: 0,
    compact: true,
  });
}

function exercise_list_sets_for_run(blocks, start_index, end_index) {
  for (let index = start_index; index < end_index; index += 1) {
    const value = blocks[index]?.exercise_list_sets;
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return 1;
}

function normalize_exercise_list_runs(store) {
  let index = 0;
  while (index < store.workout_blocks.length) {
    if (store.workout_blocks[index]?.block_type !== 'single') {
      index += 1;
      continue;
    }
    const start = index;
    while (store.workout_blocks[index]?.block_type === 'single') index += 1;
    const sets = exercise_list_sets_for_run(store.workout_blocks, start, index);
    store.workout_blocks[start].exercise_list_sets = sets;
    for (let cleanup = start + 1; cleanup < index; cleanup += 1) {
      delete store.workout_blocks[cleanup].exercise_list_sets;
    }
  }
}

export function builder_sections_from_blocks(blocks = []) {
  const sections = [];
  let index = 0;
  while (index < blocks.length) {
    const block = blocks[index];
    if (block?.block_type === 'single') {
      const start_index = index;
      while (blocks[index]?.block_type === 'single') index += 1;
      sections.push({
        type: 'single_run',
        start_index,
        end_index: index,
        blocks: blocks.slice(start_index, index),
      });
      continue;
    }
    sections.push({
      type: block?.block_type || 'unknown',
      start_index: index,
      end_index: index + 1,
      blocks: block ? [block] : [],
    });
    index += 1;
  }
  return sections;
}

export function section_index_for_block_index(sections = [], block_index = 0) {
  return sections.findIndex((section) => (
    block_index >= section.start_index && block_index < section.end_index
  ));
}

export function can_move_section_up(sections = [], section_index = -1) {
  return section_index > 0 && section_index < sections.length;
}

export function can_move_section_down(sections = [], section_index = -1) {
  return section_index >= 0 && section_index < sections.length - 1;
}

function exercise_list_group_from_single_run(blocks, section) {
  const items = blocks
    .slice(section.start_index, section.end_index)
    .map((block) => (block.items || [])[0])
    .filter(Boolean);
  return {
    ...default_group_block(),
    name: '',
    variation_mode: 'repeat',
    repeat_count: exercise_list_sets_for_run(blocks, section.start_index, section.end_index),
    items,
    rounds: [],
  };
}

function section_blocks_for_move(blocks, section) {
  if (section.type === 'single_run') return [exercise_list_group_from_single_run(blocks, section)];
  return blocks.slice(section.start_index, section.end_index);
}

export function move_builder_section(store, block_index, direction) {
  normalize_exercise_list_runs(store);
  const sections = builder_sections_from_blocks(store.workout_blocks);
  const section_index = section_index_for_block_index(sections, block_index);
  const step = direction < 0 ? -1 : 1;
  const target_index = section_index + step;
  if (section_index < 0 || target_index < 0 || target_index >= sections.length) return false;

  const current = sections[section_index];
  const target = sections[target_index];
  const current_blocks = section_blocks_for_move(store.workout_blocks, current);
  const target_blocks = section_blocks_for_move(store.workout_blocks, target);
  const replaced_count = (current.end_index - current.start_index) + (target.end_index - target.start_index);
  if (step < 0) {
    store.workout_blocks.splice(target.start_index, replaced_count, ...current_blocks, ...target_blocks);
  } else {
    store.workout_blocks.splice(current.start_index, replaced_count, ...target_blocks, ...current_blocks);
  }
  normalize_exercise_list_runs(store);
  return true;
}

function render_repeat_group(store, block, block_index) {
  if (!block.items?.length) block.items = [default_item()];
  return `
    <div class="fitness-block-fields">
      <div class="app-form__row">
        <label>Group name <input data-fitness-block-field="name" maxlength="160" value="${escape_html(block.name)}" placeholder="Heavy Bag Circuit"></label>
        <label>Rounds <input data-fitness-block-field="repeat_count" type="number" min="1" step="1" value="${escape_html(block.repeat_count || DEFAULT_GROUP_ROUNDS)}"></label>
      </div>
      <div class="fitness-item-list">
        ${block.items.map((item, item_index) => render_item_row(store, item, { block_index, item_index })).join('')}
      </div>
      <button class="btn-subtle" type="button" data-fitness-action="add-item" data-fitness-block-index="${block_index}">Add exercise row</button>
    </div>
  `;
}

function render_rounds_group(store, block, block_index) {
  ensure_rounds(block);
  return `
    <div class="fitness-block-fields">
      <div class="app-form__row">
        <label>Group name <input data-fitness-block-field="name" maxlength="160" value="${escape_html(block.name)}" placeholder="Jump Rope Ladder"></label>
        <label>Rounds <input data-fitness-block-field="repeat_count" type="number" min="1" step="1" value="${escape_html(block.repeat_count || DEFAULT_GROUP_ROUNDS)}"></label>
      </div>
      <div class="fitness-rounds">
        ${block.rounds.map((round, round_index) => `
          <section class="fitness-round" data-fitness-round-index="${round_index}">
            <div class="fitness-round__head"><strong>Round ${round.round_number}</strong></div>
            <div class="fitness-item-list">
              ${round.items.map((item, item_index) => render_item_row(store, item, { block_index, item_index, round_index })).join('')}
            </div>
            <button class="btn-subtle" type="button" data-fitness-action="add-item" data-fitness-block-index="${block_index}" data-fitness-round-index="${round_index}">Add exercise row</button>
          </section>
        `).join('')}
      </div>
    </div>
  `;
}

function render_group_block(store, block, block_index) {
  return `
    <div class="app-form__row">
      <label>Mode
        <select data-fitness-block-field="variation_mode">
          <option value="repeat" ${block.variation_mode === 'repeat' ? 'selected' : ''}>Repeat same sequence</option>
          <option value="rounds" ${block.variation_mode === 'rounds' ? 'selected' : ''}>Customize each round</option>
        </select>
      </label>
    </div>
    ${block.variation_mode === 'rounds' ? render_rounds_group(store, block, block_index) : render_repeat_group(store, block, block_index)}
  `;
}

function workout_ref_action_buttons(store, block_index) {
  return section_action_buttons(store, block_index, {
    up: 'Move included workout up',
    down: 'Move included workout down',
    remove: 'Remove included workout',
  });
}

export function render_unresolved_workout_ref_picker(store, block, block_index) {
  const available_workouts = workouts_available_for_include(store, block.referenced_workout_id);
  if (!available_workouts.length) {
    return `
      <div class="fitness-block-fields" data-fitness-block-index="${block_index}">
        <p class="fitness-empty-hint">Save another workout first, then you can include it here.</p>
      </div>
    `;
  }
  return `
    <div class="fitness-block-fields">
      <div class="fitness-builder-row fitness-builder-row--include" data-fitness-block-index="${block_index}">
        <div class="fitness-builder-row__main">
          <label>Choose workout
            <select data-fitness-block-field="referenced_workout_id" required>
              ${workout_options(store, block.referenced_workout_id)}
            </select>
          </label>
        </div>
      </div>
    </div>
  `;
}

export function render_selected_workout_ref_card(store, block, block_index) {
  const selected = workout_by_id(store, block.referenced_workout_id);
  const title = selected?.name || block.referenced_workout_name || 'Missing workout';
  const warning = selected
    ? ''
    : `<p class="finance-empty">${escape_html(block.reference_error || 'This included workout could not be found.')}</p>`;
  return `
    <div class="fitness-builder-section__head">
      <div class="fitness-builder-section__title">
        <strong>${escape_html(title)}</strong>
      </div>
      ${workout_ref_action_buttons(store, block_index)}
    </div>
    <div class="fitness-included-preview">
      ${selected ? workout_preview_html(selected, { empty_text: 'Selected workout has no blocks.', show_title: false }) : warning}
    </div>
  `;
}

function render_single_block_run(store, start_index) {
  let end_index = start_index;
  while (store.workout_blocks[end_index]?.block_type === 'single') end_index += 1;
  const list_sets = exercise_list_sets_for_run(store.workout_blocks, start_index, end_index);
  store.workout_blocks[start_index].exercise_list_sets = list_sets;
  const section = document.createElement('section');
  section.className = 'fitness-builder-section fitness-builder-section--singles';
  section.dataset.fitnessBlockIndex = String(start_index);
  section.innerHTML = `
    <div class="fitness-builder-section__head">
      <strong>Exercises</strong>
      <div class="fitness-builder-section__controls">
        <label class="fitness-builder-list-sets">Sets
          <input data-fitness-list-sets data-fitness-list-start-index="${start_index}" type="number" min="1" step="1" value="${escape_html(list_sets)}" aria-label="Exercise list sets">
        </label>
        ${section_action_buttons(store, start_index, {
          up: 'Move exercise section up',
          down: 'Move exercise section down',
        }, { show_remove: false })}
      </div>
    </div>
    <div class="fitness-builder-list">
      ${store.workout_blocks.slice(start_index, end_index)
        .map((block, offset) => render_single_block_row(store, block, start_index + offset))
        .join('')}
    </div>
  `;
  return { section, next_index: end_index };
}

function render_exercise_list_group_section(store, block, block_index) {
  if (!block.items?.length) block.items = [default_item()];
  const section = document.createElement('section');
  section.className = 'fitness-builder-section fitness-builder-section--singles';
  section.dataset.fitnessBlockIndex = String(block_index);
  section.innerHTML = `
    <div class="fitness-builder-section__head">
      <strong>Exercises</strong>
      <div class="fitness-builder-section__controls">
        <label class="fitness-builder-list-sets">Sets
          <input data-fitness-block-field="repeat_count" type="number" min="1" step="1" value="${escape_html(block.repeat_count || 1)}" aria-label="Exercise list sets">
        </label>
        ${section_action_buttons(store, block_index, {
          up: 'Move exercise section up',
          down: 'Move exercise section down',
          remove: 'Remove exercise section',
        })}
      </div>
    </div>
    <div class="fitness-builder-list">
      ${block.items.map((item, item_index) => render_item_row(store, item, { block_index, item_index })).join('')}
    </div>
    <button class="btn-subtle" type="button" data-fitness-action="add-item" data-fitness-block-index="${block_index}">Add exercise row</button>
  `;
  return section;
}

function group_section_title(block) {
  const name = block.name || 'Group';
  if (block.variation_mode === 'rounds') return `${name} · custom rounds`;
  const rounds = normalize_count(block.repeat_count, DEFAULT_GROUP_ROUNDS);
  return `${name} · ${rounds} ${plural(rounds, 'round')}`;
}

function render_group_section(store, block, block_index) {
  const section = document.createElement('article');
  section.className = 'fitness-builder-section fitness-builder-section--group';
  section.dataset.fitnessBlockIndex = String(block_index);
  section.innerHTML = `
    <div class="fitness-builder-section__head">
      <div class="fitness-builder-section__title">
        <span>Group</span>
        <strong>${escape_html(group_section_title(block))}</strong>
      </div>
      ${section_action_buttons(store, block_index)}
    </div>
    ${render_group_block(store, block, block_index)}
  `;
  return section;
}

function render_workout_ref_section(store, block, block_index) {
  const section = document.createElement('article');
  section.className = 'fitness-builder-section fitness-builder-section--include';
  section.dataset.fitnessBlockIndex = String(block_index);
  section.innerHTML = block.referenced_workout_id
    ? render_selected_workout_ref_card(store, block, block_index)
    : `
      <div class="fitness-builder-section__head">
        <div class="fitness-builder-section__title">
          <strong>Choose workout</strong>
        </div>
        ${workout_ref_action_buttons(store, block_index)}
      </div>
      ${render_unresolved_workout_ref_picker(store, block, block_index)}
    `;
  return section;
}

function render_workout_blocks(store) {
  const target = document.getElementById('fitness-block-list');
  if (!target) return;
  target.innerHTML = '';
  normalize_exercise_list_runs(store);
  if (!store.exercises.length) {
    const hint = document.createElement('p');
    hint.className = 'fitness-empty-hint';
    hint.textContent = 'No exercises yet. Choose + Add new exercise... in a row to create one, or include a saved workout.';
    target.appendChild(hint);
  }
  let index = 0;
  while (index < store.workout_blocks.length) {
    const block = store.workout_blocks[index];
    if (block.block_type === 'single') {
      const rendered = render_single_block_run(store, index);
      target.appendChild(rendered.section);
      index = rendered.next_index;
      continue;
    }
    if (is_simple_exercise_list_group(block)) {
      target.appendChild(render_exercise_list_group_section(store, block, index));
      index += 1;
      continue;
    }
    target.appendChild(block.block_type === 'workout_ref'
      ? render_workout_ref_section(store, block, index)
      : render_group_section(store, block, index));
    index += 1;
  }
}

function optional_positive_integer(value, label) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const number = Number(raw);
  if (!Number.isInteger(number) || number <= 0) throw new Error(`${label} must be a positive integer.`);
  return number;
}

function optional_duration_seconds(value) {
  const raw = String(value ?? '').trim();
  return raw ? parse_duration_input(raw) : null;
}

function optional_integer_delta(value, label) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const number = Number(raw);
  if (!Number.isInteger(number)) throw new Error(`${label} must be an integer.`);
  return number;
}

function optional_duration_delta_seconds(value) {
  const raw = String(value ?? '').trim();
  return raw ? parse_signed_duration_delta(raw) : null;
}

function optional_distance_value(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const number = Number(raw);
  if (!Number.isFinite(number) || number <= 0) throw new Error('Distance must be a positive number.');
  return number;
}

function optional_distance_delta_value(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const number = Number(raw);
  if (!Number.isFinite(number)) throw new Error('Distance delta must be a finite number.');
  return number;
}

function required_positive_integer(value, label, fallback = 1) {
  const raw = String(value ?? '').trim();
  if (!raw) return fallback;
  const number = Number(raw);
  if (!Number.isInteger(number) || number <= 0) throw new Error(`${label} must be a positive integer.`);
  return number;
}

function exercise_list_sets_value(value) {
  return required_positive_integer(value, 'Exercise list sets', 1);
}

function normalize_distance_unit(value) {
  const unit = String(value || DEFAULT_DISTANCE_UNIT).trim();
  if (!VALID_DISTANCE_UNITS.has(unit)) throw new Error('Distance unit must be mi, km, or m.');
  return unit;
}

function preview_item(store, item) {
  const selected_exercise = exercise_by_id(store, item.exercise_id);
  if (!selected_exercise) throw new Error('Each exercise item needs a selected exercise.');
  const reps = selected_exercise.show_reps ? optional_positive_integer(item.reps_text ?? item.reps, 'Reps') : null;
  const duration_seconds = selected_exercise.show_duration ? optional_duration_seconds(item.duration_text ?? item.duration_seconds) : null;
  const distance_value = selected_exercise.show_distance ? optional_distance_value(item.distance_value_text ?? item.distance_value) : null;
  const distance_unit = selected_exercise.show_distance && distance_value !== null
    ? normalize_distance_unit(item.distance_unit || DEFAULT_DISTANCE_UNIT)
    : null;
  if (reps === null && duration_seconds === null && distance_value === null) {
    throw new Error('Each exercise item needs reps, duration, or distance.');
  }
  const reps_delta = selected_exercise.show_delta && selected_exercise.show_reps
    ? optional_integer_delta(item.reps_delta_text ?? item.reps_delta, 'Reps delta')
    : null;
  const duration_delta_seconds = selected_exercise.show_delta && selected_exercise.show_duration
    ? optional_duration_delta_seconds(item.duration_delta_text ?? item.duration_delta_seconds)
    : null;
  const distance_delta_value = selected_exercise.show_delta && selected_exercise.show_distance
    ? optional_distance_delta_value(item.distance_delta_value_text ?? item.distance_delta_value)
    : null;
  if (reps_delta !== null && reps === null) throw new Error('Reps delta requires reps.');
  if (duration_delta_seconds !== null && duration_seconds === null) throw new Error('Duration delta requires duration.');
  if (distance_delta_value !== null && distance_value === null) throw new Error('Distance delta requires distance.');
  return {
    exercise_id: Number(item.exercise_id),
    exercise_name: item.exercise_name || selected_exercise.name || exercise_name(store, item.exercise_id),
    reps,
    duration_seconds,
    distance_value,
    distance_unit,
    reps_delta,
    duration_delta_seconds,
    distance_delta_value,
    sets: selected_exercise.show_sets ? required_positive_integer(item.sets, 'Sets', 1) : 1,
  };
}

function format_decimal(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Number.isInteger(number) ? String(number) : String(number).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

function format_signed_number_delta(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return '0';
  return `${number > 0 ? '+' : ''}${format_decimal(number)}`;
}

function format_distance_target(item) {
  if (item.distance_value === null || item.distance_value === undefined || item.distance_value === '') return null;
  const value = Number(item.distance_value);
  const unit = item.distance_unit || '';
  if (unit === 'mi') return `${format_decimal(value)} mi`;
  if (unit === 'km') return `${format_decimal(value)} km`;
  if (unit === 'm') return `${format_decimal(value)} m`;
  return `${format_decimal(value)} ${unit}`.trim();
}

function item_target_text(item, { reps_suffix = false } = {}) {
  const duration = item.duration_seconds !== null && item.duration_seconds !== undefined && item.duration_seconds !== ''
    ? format_duration_seconds(item.duration_seconds)
    : null;
  const distance = format_distance_target(item);
  const endurance_target = [duration, distance].filter(Boolean).join(' / ');
  if (item.reps !== null && item.reps !== undefined && item.reps !== '') {
    const reps = Number(item.reps);
    const reps_target = `${reps}${reps_suffix || endurance_target ? ` ${plural(reps, 'rep')}` : ''}`;
    return endurance_target ? `${reps_target} × ${endurance_target}` : reps_target;
  }
  return endurance_target;
}

function delta_fields(item) {
  const fields = [];
  if (item.reps !== null && item.reps !== undefined && item.reps !== '' && item.reps_delta !== null && item.reps_delta !== undefined && Number(item.reps_delta) !== 0) fields.push('reps');
  if (item.duration_seconds !== null && item.duration_seconds !== undefined && item.duration_seconds !== '' && item.duration_delta_seconds !== null && item.duration_delta_seconds !== undefined && Number(item.duration_delta_seconds) !== 0) fields.push('duration');
  if (item.distance_value !== null && item.distance_value !== undefined && item.distance_value !== '' && item.distance_delta_value !== null && item.distance_delta_value !== undefined && Number(item.distance_delta_value) !== 0) fields.push('distance');
  return fields;
}

function item_has_delta(item) {
  return delta_fields(item).length > 0;
}

function effective_item_at(item, index) {
  return {
    ...item,
    reps: item.reps === null || item.reps === undefined || item.reps === '' ? item.reps : Number(item.reps) + (index * Number(item.reps_delta || 0)),
    duration_seconds: item.duration_seconds === null || item.duration_seconds === undefined || item.duration_seconds === '' ? item.duration_seconds : Number(item.duration_seconds) + (index * Number(item.duration_delta_seconds || 0)),
    distance_value: item.distance_value === null || item.distance_value === undefined || item.distance_value === '' ? item.distance_value : Number(item.distance_value) + (index * Number(item.distance_delta_value || 0)),
  };
}

function compact_delta_text(item) {
  const fields = delta_fields(item);
  if (!fields.length) return '';
  const parts = fields.map((field) => {
    if (field === 'reps') return { label: 'reps', text: format_signed_number_delta(item.reps_delta) };
    if (field === 'duration') return { label: 'time', text: format_signed_duration_delta(item.duration_delta_seconds) };
    return { label: 'distance', text: `${format_signed_number_delta(item.distance_delta_value)} ${item.distance_unit || ''}`.trim() };
  });
  if (parts.length === 1) return `Δ ${parts[0].text}/set`;
  return `Δ ${parts.map((part) => `${part.label} ${part.text}/set`).join(', ')}`;
}

function item_target_text_with_delta(item, { reps_suffix = false, repeat_count = 1 } = {}) {
  const count = normalize_count(repeat_count, 1);
  if (!item_has_delta(item)) return item_target_text(item, { reps_suffix });
  if (count > 1 && count <= 6) {
    return Array.from({ length: count }, (_, index) => item_target_text(effective_item_at(item, index), { reps_suffix })).join(' → ');
  }
  return `${item_target_text(item, { reps_suffix })}, ${compact_delta_text(item)}`;
}

function validate_effective_delta_target(base_value, delta_value, repeat_count, label) {
  if (base_value === null || base_value === undefined || delta_value === null || delta_value === undefined || Number(delta_value) === 0) return;
  const count = normalize_count(repeat_count, 1);
  for (let index = 0; index < count; index += 1) {
    const effective = Number(base_value) + (index * Number(delta_value));
    if (!Number.isFinite(effective) || effective <= 0) throw new Error(`${label} delta makes an effective target non-positive.`);
  }
}

function validate_effective_item_delta_targets(item, repeat_count) {
  validate_effective_delta_target(item.reps, item.reps_delta, repeat_count, 'Reps');
  validate_effective_delta_target(item.duration_seconds, item.duration_delta_seconds, repeat_count, 'Duration');
  validate_effective_delta_target(item.distance_value, item.distance_delta_value, repeat_count, 'Distance');
}

function validate_workout_delta_targets(blocks = []) {
  for (const block of blocks || []) {
    if (block.block_type === 'single') {
      const item = (block.items || [])[0];
      if (item) validate_effective_item_delta_targets(item, normalize_count(item.sets, 1));
      continue;
    }
    if (block.block_type === 'group' && block.variation_mode === 'rounds') {
      for (const round of block.rounds || []) {
        for (const item of round.items || []) validate_effective_item_delta_targets(item, normalize_count(item.sets, 1));
      }
      continue;
    }
    if (block.block_type === 'group') {
      const repeat_count = normalize_count(block.repeat_count, 1);
      for (const item of block.items || []) validate_effective_item_delta_targets(item, repeat_count > 1 ? repeat_count : normalize_count(item.sets, 1));
    }
  }
}

export function format_workout_item_target(item, { show_sets = false, reps_suffix = false, repeat_count = 1 } = {}) {
  const exercise = item.exercise_name || item.name || 'Exercise';
  const delta_count = normalize_count(repeat_count, 1) > 1 ? normalize_count(repeat_count, 1) : normalize_count(item.sets, 1);
  const target = item_target_text_with_delta(item, { reps_suffix, repeat_count: delta_count });
  const sets = normalize_count(item.sets, 1);
  if (show_sets && sets > 1 && !item_has_delta(item)) return `${sets} ${plural(sets, 'set')} × ${target} ${exercise}`;
  return `${target} ${exercise}`;
}

export function format_single_block_summary(block, { repeat_count = 1 } = {}) {
  const item = (block?.items || [])[0];
  if (!item) return '';
  const sets = normalize_count(item.sets, 1);
  const delta_count = normalize_count(repeat_count, 1) > 1 ? normalize_count(repeat_count, 1) : sets;
  const target = item_target_text_with_delta(item, { reps_suffix: true, repeat_count: delta_count });
  const set_prefix = sets > 1 && !item_has_delta(item) ? `${sets} ${plural(sets, 'set')} × ` : '';
  return `${item.exercise_name || 'Exercise'} — ${set_prefix}${target}`;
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
  if (state.depth >= MAX_INCLUDED_WORKOUT_DEPTH) {
    lines.push('  Included workout preview is too deep.');
    return lines;
  }
  if (reference_id && state.visited.has(reference_id)) {
    lines.push('  Circular workout reference.');
    return lines;
  }
  const next_visited = new Set(state.visited);
  if (reference_id) next_visited.add(reference_id);
  for (const line of format_workout_summary_lines(block.included_workout, {
    depth: state.depth + 1,
    visited: next_visited,
  })) {
    lines.push(`  ${line}`);
  }
  return lines;
}

export function format_workout_summary_lines(workout, state = { depth: 0, visited: new Set() }) {
  const lines = [];
  const visited = new Set(state.visited || []);
  const workout_id = Number(workout?.id || 0);
  if (workout_id) visited.add(workout_id);
  const blocks = workout?.blocks || [];
  let index = 0;
  while (index < blocks.length) {
    const block = blocks[index];
    if (block.block_type === 'single') {
      const items = [];
      while (blocks[index]?.block_type === 'single') {
        const item = (blocks[index].items || [])[0];
        if (item) items.push(item);
        index += 1;
      }
      lines.push(...format_exercise_list_lines(items, 1));
      continue;
    }
    if (block.block_type === 'workout_ref') {
      lines.push(...format_workout_ref_summary_lines(block, {
        depth: state.depth || 0,
        visited,
      }));
      index += 1;
      continue;
    }
    if (is_simple_exercise_list_group(block)) {
      lines.push(...format_exercise_list_lines(block.items || [], block.repeat_count || 1));
      index += 1;
      continue;
    }
    if (block.variation_mode === 'rounds') {
      for (const round of block.rounds || []) {
        lines.push(`Round ${round.round_number}`);
        for (const item of round.items || []) {
          lines.push(format_workout_item_target(item, { show_sets: normalize_count(item.sets, 1) > 1 }));
        }
      }
      index += 1;
      continue;
    }
    lines.push(`${block.repeat_count || 1} ${plural(block.repeat_count || 1, 'round')} of ${block.name || 'Group'}`);
    for (const item of block.items || []) {
      lines.push(format_workout_item_target(item, {
        show_sets: normalize_count(item.sets, 1) > 1,
        repeat_count: block.repeat_count || 1,
      }));
    }
    index += 1;
  }
  return lines;
}

export function workout_from_store(store, form = document.getElementById('fitness-workout-form')) {
  const name = form ? clean_form_value(form, 'name') : '';
  const blocks = [];
  let index = 0;
  while (index < store.workout_blocks.length) {
    const block = store.workout_blocks[index];
    if (block.block_type === 'workout_ref') {
      const referenced_workout_id = Number(block.referenced_workout_id);
      if (!Number.isInteger(referenced_workout_id) || referenced_workout_id <= 0) {
        throw new Error('Choose a saved workout to include.');
      }
      const included = workout_by_id(store, referenced_workout_id);
      blocks.push({
        block_type: 'workout_ref',
        name: block.name || null,
        referenced_workout_id,
        referenced_workout_name: included?.name || null,
        included_workout: included || null,
      });
      index += 1;
      continue;
    }
    if (block.block_type === 'single') {
      const start = index;
      while (store.workout_blocks[index]?.block_type === 'single') index += 1;
      const repeat_count = exercise_list_sets_value(exercise_list_sets_for_run(store.workout_blocks, start, index));
      const items = store.workout_blocks.slice(start, index).map((single_block) => preview_item(store, single_block.items[0]));
      if (repeat_count > 1) {
        blocks.push({
          block_type: 'group',
          name: null,
          repeat_count,
          variation_mode: 'repeat',
          items,
        });
      } else {
        blocks.push(...items.map((item) => ({
          block_type: 'single',
          name: null,
          repeat_count: 1,
          variation_mode: 'repeat',
          items: [item],
        })));
      }
      continue;
    }
    if (is_simple_exercise_list_group(block)) {
      blocks.push({
        block_type: 'group',
        name: null,
        repeat_count: exercise_list_sets_value(block.repeat_count),
        variation_mode: 'repeat',
        items: block.items.map((item) => preview_item(store, item)),
      });
      index += 1;
      continue;
    }
    if (block.variation_mode === 'rounds') {
      ensure_rounds(block);
      blocks.push({
        block_type: 'group',
        name: block.name || null,
        repeat_count: normalize_count(block.repeat_count, DEFAULT_GROUP_ROUNDS),
        variation_mode: 'rounds',
        rounds: block.rounds.map((round) => ({
          round_number: round.round_number,
          items: round.items.map((item) => preview_item(store, item)),
        })),
      });
      index += 1;
      continue;
    }
    blocks.push({
      block_type: 'group',
      name: block.name || null,
      repeat_count: normalize_count(block.repeat_count, DEFAULT_GROUP_ROUNDS),
      variation_mode: 'repeat',
      items: block.items.map((item) => preview_item(store, item)),
    });
    index += 1;
  }
  validate_workout_delta_targets(blocks);
  return { name, blocks };
}

function preview_block_html(block, state = { depth: 0, visited: new Set() }) {
  if (block.block_type === 'single') {
    return `<li>${escape_html(format_single_block_summary(block))}</li>`;
  }
  if (block.block_type === 'workout_ref') {
    const name = block.referenced_workout_name || block.included_workout?.name || 'Missing workout';
    const reference_id = Number(block.referenced_workout_id || block.included_workout?.id || 0);
    let nested = '';
    if (block.reference_error) {
      nested = '';
    } else if (state.depth >= MAX_INCLUDED_WORKOUT_DEPTH) {
      nested = '<p class="finance-empty">Included workout preview is too deep.</p>';
    } else if (reference_id && state.visited.has(reference_id)) {
      nested = '<p class="finance-empty">Circular workout reference.</p>';
    } else if (block.included_workout) {
      const next_visited = new Set(state.visited);
      if (reference_id) next_visited.add(reference_id);
      nested = `<div class="fitness-preview__included">${workout_preview_html(block.included_workout, {
        empty_text: 'Included workout has no blocks.',
        depth: state.depth + 1,
        visited: next_visited,
        show_title: false,
      })}</div>`;
    }
    const warning = block.reference_error ? ` <span>${escape_html(block.reference_error)}</span>` : '';
    return `<li><strong>${escape_html(name)}</strong>${warning}${nested}</li>`;
  }
  if (block.variation_mode === 'rounds') {
    const heading = `${block.name || 'Group'} · custom rounds`;
    return `<li><strong>${escape_html(heading)}</strong>${(block.rounds || []).map((round) => `
      <div class="fitness-preview__round">
        <span>Round ${escape_html(round.round_number)}</span>
        <ul>${(round.items || []).map((item) => `<li>${escape_html(format_single_block_summary({ items: [item] }))}</li>`).join('')}</ul>
      </div>
    `).join('')}</li>`;
  }
  if (is_simple_exercise_list_group(block)) {
    return exercise_list_preview_html(block.items || [], block.repeat_count || 1);
  }
  const rounds = normalize_count(block.repeat_count, 1);
  return `<li><strong>${escape_html(`${block.name || 'Group'} · ${rounds} ${plural(rounds, 'round')}`)}</strong><ul>${(block.items || []).map((item) => `<li>${escape_html(format_single_block_summary({ items: [item] }, { repeat_count: rounds }))}</li>`).join('')}</ul></li>`;
}

function exercise_list_preview_html(items = [], repeat_count = 1) {
  return `<li><strong>${escape_html(exercise_list_heading(repeat_count))}</strong><ol class="fitness-preview-list">${(items || []).map((item) => `<li>${escape_html(format_single_block_summary({ items: [item] }, { repeat_count }))}</li>`).join('')}</ol></li>`;
}

export function workout_preview_html(workout, {
  empty_text = 'Add blocks to preview the workout.',
  depth = 0,
  visited = new Set(),
  show_title = true,
} = {}) {
  if (!workout?.blocks?.length) return `<p class="finance-empty">${escape_html(empty_text)}</p>`;
  const next_visited = new Set(visited);
  const workout_id = Number(workout?.id || 0);
  if (workout_id) next_visited.add(workout_id);
  return `
    <div class="fitness-preview ${show_title ? '' : 'fitness-preview--nested'}">
      ${show_title ? `<strong class="fitness-preview__title">${escape_html(workout.name || 'Workout preview')}</strong>` : ''}
      <ol class="fitness-preview__blocks">
        ${preview_blocks_html(workout.blocks, { depth, visited: next_visited })}
      </ol>
    </div>
  `;
}

function preview_blocks_html(blocks = [], state = { depth: 0, visited: new Set() }) {
  const parts = [];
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
      parts.push(exercise_list_preview_html(items, 1));
      continue;
    }
    parts.push(preview_block_html(block, state));
    index += 1;
  }
  return parts.join('');
}

export function scheduled_workout_preview_model(item = {}) {
  if (item.workout && typeof item.workout === 'object') return item.workout;
  return {
    id: item.workout_id || item.id || null,
    name: item.workout_name || item.name || 'Workout',
    blocks: item.blocks || [],
  };
}

export function scheduled_workout_meta(item = {}) {
  const time = [format_hhmm_for_user(item.start_time, health_time_format) || item.start_time, format_hhmm_for_user(item.end_time, health_time_format) || item.end_time].filter(Boolean).join('-');
  return [item.scheduled_date, time].filter(Boolean).join(' · ');
}

function scheduled_workout_details_html(item = {}) {
  if (item.workout_missing) {
    return '<p class="finance-empty">Workout template could not be found.</p>';
  }
  return workout_preview_html(scheduled_workout_preview_model(item), {
    show_title: false,
    empty_text: 'No workout blocks.',
  });
}

export function saved_workout_card_html(workout = {}) {
  const details_id = safe_dom_id('fitness-workout-details', workout.id);
  return `
    <div class="fitness-workout-card__head">
      <div class="fitness-workout-card__title">
        <strong>${escape_html(workout.name || 'Workout')}</strong>
        ${workout.notes ? `<span class="fitness-workout-card__meta">${escape_html(workout.notes)}</span>` : ''}
      </div>
      <div class="fitness-workout-card__actions">
        <button class="btn-subtle" type="button" data-fitness-action="toggle-workout-card" aria-expanded="false" aria-controls="${escape_html(details_id)}">Expand</button>
        <button class="btn-subtle" type="button" data-fitness-action="edit-workout" data-workout-id="${escape_html(workout.id)}">Edit</button>
        <button class="btn-subtle" type="button" data-fitness-action="delete-workout" data-workout-id="${escape_html(workout.id)}">Delete</button>
      </div>
    </div>
    <div id="${escape_html(details_id)}" class="fitness-workout-card__body" data-fitness-card-body hidden>
      ${workout_preview_html(workout, { show_title: false, empty_text: 'No workout blocks.' })}
    </div>
  `;
}

export function scheduled_workout_card_html(item = {}) {
  const details_id = safe_dom_id('fitness-scheduled-details', item.id);
  const title = item.workout_name || item.name || 'Workout';
  const duration = item.duration_minutes ? `${item.duration_minutes} min` : '';
  const meta = scheduled_workout_meta(item);
  return `
    <div class="fitness-workout-card__head fitness-scheduled-item__head">
      <div class="fitness-workout-card__title">
        <strong>${escape_html(title)}</strong>
        ${meta ? `<span class="fitness-scheduled-item__meta">${escape_html(meta)}</span>` : ''}
        ${item.notes ? `<span class="fitness-scheduled-item__meta">${escape_html(item.notes)}</span>` : ''}
      </div>
      <div class="fitness-workout-card__actions">
        ${duration ? `<span class="fitness-scheduled-item__duration">${escape_html(duration)}</span>` : ''}
        <button class="btn-subtle" type="button" data-fitness-action="edit-scheduled-workout" data-scheduled-workout-id="${escape_html(item.id)}">Edit</button>
        <button class="btn-subtle" type="button" data-fitness-action="toggle-workout-card" aria-expanded="false" aria-controls="${escape_html(details_id)}">Expand</button>
        <button class="btn-subtle" type="button" data-fitness-action="delete-scheduled-workout" data-scheduled-workout-id="${escape_html(item.id)}">Delete</button>
      </div>
    </div>
    <div id="${escape_html(details_id)}" class="fitness-workout-card__body fitness-scheduled-item__body" data-fitness-card-body hidden>
      ${scheduled_workout_details_html(item)}
    </div>
  `;
}

export function toggle_workout_card(button) {
  const card = button?.closest?.('[data-fitness-collapsible-card]');
  const body = card?.querySelector?.('[data-fitness-card-body]');
  if (!button || !card || !body) return false;
  const is_expanded = button.getAttribute('aria-expanded') === 'true';
  const next_expanded = !is_expanded;
  button.setAttribute('aria-expanded', next_expanded ? 'true' : 'false');
  button.textContent = next_expanded ? 'Collapse' : 'Expand';
  body.hidden = !next_expanded;
  card.classList.toggle('is-expanded', next_expanded);
  return true;
}

function render_saved_workouts(store) {
  const target = document.getElementById('fitness-workout-list');
  if (!target) return;
  if (!store.workouts.length) {
    target.innerHTML = '<p class="finance-empty">No workouts yet.</p>';
    return;
  }
  target.innerHTML = '';
  store.workouts.forEach((workout) => {
    const item = document.createElement('article');
    item.className = 'fitness-workout-item fitness-workout-card';
    item.dataset.fitnessCollapsibleCard = 'saved-workout';
    item.innerHTML = saved_workout_card_html(workout);
    target.appendChild(item);
  });
}

export function upsert_saved_workout(workouts = [], workout) {
  if (!workout) return workouts || [];
  const workout_id = String(workout.id || '');
  const existing = workouts || [];
  if (!workout_id) return [workout, ...existing];
  return [workout, ...existing.filter((item) => String(item.id || '') !== workout_id)];
}

function render_schedule_form(store) {
  const select = document.getElementById('fitness-schedule-workout');
  const date = document.getElementById('fitness-schedule-date');
  const time = document.getElementById('fitness-schedule-time');
  const duration = document.getElementById('fitness-schedule-duration');
  const submit = document.getElementById('fitness-schedule-submit');
  const cancel = document.getElementById('fitness-schedule-cancel-edit');
  if (select) {
    const current = select.value;
    select.innerHTML = '';
    if (!store.workouts.length) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'Create a workout first';
      select.appendChild(option);
    } else {
      store.workouts.forEach((workout) => {
        const option = document.createElement('option');
        option.value = workout.id;
        option.textContent = workout.name;
        select.appendChild(option);
      });
    }
    const option_values = [...select.options].map((option) => option.value);
    select.value = current && option_values.includes(current) ? current : select.options[0]?.value || '';
  }
  if (date && !date.value) date.value = today_string();
  if (time && !time.value) time.value = format_hhmm_for_user('07:00', health_time_format) || '07:00';
  if (duration && !duration.value) duration.value = '60';
  const editing = Boolean(store.editing_scheduled_workout_id);
  if (select) select.disabled = editing;
  if (duration) duration.readOnly = editing;
  if (submit) submit.textContent = editing ? 'Update schedule' : 'Save schedule';
  if (cancel) cancel.hidden = !editing;
}

function render_scheduled_workouts(store) {
  const target = document.getElementById('fitness-scheduled-list');
  if (!target) return;
  if (!store.scheduled.length) {
    target.innerHTML = '<p class="finance-empty">No scheduled workouts in the next 60 days.</p>';
    return;
  }
  target.innerHTML = '';
  store.scheduled.forEach((item) => {
    const row = document.createElement('article');
    row.className = 'fitness-scheduled-item fitness-workout-card';
    row.dataset.fitnessCollapsibleCard = 'scheduled-workout';
    row.innerHTML = scheduled_workout_card_html(item);
    target.appendChild(row);
  });
}

export function builder_blocks_from_workout(workout) {
  return (workout?.blocks || []).map((block) => {
    if (block.block_type === 'single') {
      return {
        ...default_single_block(),
        name: block.name || '',
        items: [clone_item((block.items || [])[0])],
      };
    }
    if (block.block_type === 'workout_ref') {
      return {
        ...default_workout_ref_block(),
        name: block.name || '',
        referenced_workout_id: block.referenced_workout_id || '',
        referenced_workout_name: block.referenced_workout_name || block.included_workout?.name || '',
        reference_error: block.reference_error || '',
      };
    }
    if (block.variation_mode === 'rounds') {
      return {
        ...default_group_block(),
        name: block.name || '',
        variation_mode: 'rounds',
        repeat_count: block.repeat_count || DEFAULT_GROUP_ROUNDS,
        items: [],
        rounds: (block.rounds || []).map((round) => ({
          round_number: round.round_number,
          items: (round.items || []).map(clone_item),
        })),
      };
    }
    return {
      ...default_group_block(),
      name: block.name || '',
      variation_mode: 'repeat',
      repeat_count: block.repeat_count || DEFAULT_GROUP_ROUNDS,
      items: (block.items || []).map(clone_item),
      rounds: [],
    };
  });
}

function reset_workout_builder(store, form) {
  store.editing_workout_id = null;
  store.editing_workout_name = null;
  form?.reset();
  store.workout_blocks = [default_single_block()];
}

function populate_workout_builder_for_edit(store, form, workout) {
  store.editing_workout_id = workout?.id || null;
  store.editing_workout_name = workout?.name || null;
  if (form) {
    form.elements.name.value = workout?.name || '';
    form.elements.notes.value = workout?.notes || '';
  }
  const blocks = builder_blocks_from_workout(workout);
  store.workout_blocks = blocks.length ? blocks : [default_single_block()];
}

function workouts_referencing_edit_target(store) {
  const target_id = String(store.editing_workout_id || '');
  if (!target_id) return [];
  return store.workouts
    .filter((workout) => String(workout.id || '') !== target_id)
    .map((workout) => ({
      workout,
      reference_count: (workout.blocks || []).filter((block) => (
        block.block_type === 'workout_ref'
        && String(block.referenced_workout_id || '') === target_id
      )).length,
    }))
    .filter((entry) => entry.reference_count > 0);
}

function render_builder_mode(store) {
  const editing = Boolean(store.editing_workout_id);
  const title = document.getElementById('fitness-create-title');
  const submit = document.getElementById('fitness-workout-submit');
  const cancel = document.getElementById('fitness-cancel-edit');
  const notice = document.getElementById('fitness-edit-notice');
  if (title) title.textContent = editing ? 'Edit Workout' : 'Workout Builder';
  if (submit) submit.textContent = editing ? 'Update workout' : 'Save workout';
  if (cancel) cancel.hidden = !editing;
  if (notice) {
    const references = workouts_referencing_edit_target(store);
    notice.hidden = !(editing && references.length);
    notice.textContent = references.length
      ? `This workout is included in ${references.length} other ${plural(references.length, 'workout')}. Updates will affect those workouts.`
      : '';
  }
}

function set_active_tab(store, tab) {
  store.active_tab = ['fitness', 'nutrition', 'weight'].includes(tab) ? tab : 'fitness';
  document.querySelectorAll('[data-health-tab]').forEach((button) => {
    const active = button.dataset.healthTab === store.active_tab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', active ? 'true' : 'false');
    button.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll('[data-health-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.healthPanel !== store.active_tab;
  });
}

export function set_health_settings(settings = {}) {
  health_time_format = settings.time_format === '24h' ? '24h' : 'ampm';
}

export function render_health(store) {
  set_active_tab(store, store.active_tab);
  render_builder_mode(store);
  render_workout_blocks(store);
  render_saved_workouts(store);
  render_schedule_form(store);
  render_scheduled_workouts(store);
  render_nutrition(store.nutrition);
}

function block_from_event(store, event) {
  const block_element = event.target.closest('[data-fitness-block-index]');
  const block_index = Number(block_element?.dataset.fitnessBlockIndex);
  const block = store.workout_blocks[block_index];
  return block ? { block, block_index } : null;
}

function all_workout_items(store) {
  const rows = [];
  for (const block of store.workout_blocks || []) {
    if (block.block_type === 'group' && block.variation_mode === 'rounds') {
      ensure_rounds(block);
      for (const round of block.rounds || []) rows.push(...(round.items || []));
    } else {
      rows.push(...(block.items || []));
    }
  }
  return rows;
}

function set_exercise_modal_message(message) {
  const target = document.getElementById('fitness-exercise-modal-message');
  if (target) target.textContent = message || '';
}

function set_default_section_visibility(form) {
  if (!form) return;
  const checked = {
    reps: form.elements.show_reps?.checked,
    duration: form.elements.show_duration?.checked,
    distance: form.elements.show_distance?.checked,
    sets: form.elements.show_sets?.checked,
    delta: form.elements.show_delta?.checked,
  };
  form.querySelector('[data-exercise-default="reps"]')?.toggleAttribute('hidden', !checked.reps);
  form.querySelector('[data-exercise-default="duration"]')?.toggleAttribute('hidden', !checked.duration);
  form.querySelector('[data-exercise-default="distance"]')?.toggleAttribute('hidden', !checked.distance);
  form.querySelector('[data-exercise-default="sets"]')?.toggleAttribute('hidden', !checked.sets);
  form.querySelector('[data-exercise-default="reps-delta"]')?.toggleAttribute('hidden', !(checked.delta && checked.reps));
  form.querySelector('[data-exercise-default="duration-delta"]')?.toggleAttribute('hidden', !(checked.delta && checked.duration));
  form.querySelector('[data-exercise-default="distance-delta"]')?.toggleAttribute('hidden', !(checked.delta && checked.distance));
  if (checked.distance && !form.elements.default_distance_unit.value) {
    form.elements.default_distance_unit.value = DEFAULT_DISTANCE_UNIT;
  }
  const save = form.querySelector('[type="submit"]');
  if (save) {
    const has_name = Boolean(String(form.elements.name?.value || '').trim());
    const has_target = Boolean(checked.reps || checked.duration || checked.distance);
    save.disabled = !(has_name && has_target);
  }
}

function populate_exercise_modal(form, exercise = null) {
  if (!form) return;
  form.reset();
  form.elements.name.value = exercise?.name || '';
  form.elements.show_reps.checked = Boolean(exercise?.show_reps);
  form.elements.show_duration.checked = Boolean(exercise?.show_duration);
  form.elements.show_distance.checked = Boolean(exercise?.show_distance);
  form.elements.show_sets.checked = Boolean(exercise?.show_sets);
  form.elements.show_delta.checked = Boolean(exercise?.show_delta);
  form.elements.default_reps.value = exercise?.default_reps ?? '';
  form.elements.default_duration_text.value = exercise?.default_duration_seconds ? format_duration_seconds(Number(exercise.default_duration_seconds)) : '';
  form.elements.default_distance_value.value = exercise?.default_distance_value ?? '';
  form.elements.default_distance_unit.value = exercise?.default_distance_unit || DEFAULT_DISTANCE_UNIT;
  form.elements.default_sets.value = exercise?.default_sets || 1;
  form.elements.default_reps_delta.value = exercise?.default_reps_delta ?? '';
  form.elements.default_duration_delta_text.value = exercise?.default_duration_delta_seconds || exercise?.default_duration_delta_seconds === 0
    ? format_signed_duration_delta(exercise.default_duration_delta_seconds)
    : '';
  form.elements.default_distance_delta_value.value = exercise?.default_distance_delta_value ?? '';
  set_default_section_visibility(form);
  set_exercise_modal_message('');
}

function open_exercise_modal(store, modal_controller, { mode, context = null, exercise = null } = {}) {
  const form = document.getElementById('fitness-exercise-form');
  const title = document.getElementById('fitness-exercise-modal-title');
  store.exercise_modal = {
    mode,
    exercise_id: exercise?.id || null,
    block_index: context?.block_index ?? null,
    item_index: context?.item_index ?? null,
    round_index: context?.round_index ?? null,
  };
  if (title) title.textContent = mode === 'edit' ? 'Configure exercise' : 'Add exercise';
  populate_exercise_modal(form, exercise);
  modal_controller?.open();
}

function exercise_modal_payload(form) {
  const show_reps = Boolean(form.elements.show_reps.checked);
  const show_duration = Boolean(form.elements.show_duration.checked);
  const show_distance = Boolean(form.elements.show_distance.checked);
  const show_sets = Boolean(form.elements.show_sets.checked);
  const show_delta = Boolean(form.elements.show_delta.checked);
  return {
    name: String(form.elements.name.value || '').trim(),
    show_reps,
    show_duration,
    show_distance,
    show_sets,
    show_delta,
    default_reps: show_reps ? String(form.elements.default_reps.value || '').trim() || null : null,
    default_duration_seconds: show_duration && String(form.elements.default_duration_text.value || '').trim()
      ? parse_duration_input(form.elements.default_duration_text.value)
      : null,
    default_distance_value: show_distance ? String(form.elements.default_distance_value.value || '').trim() || null : null,
    default_distance_unit: show_distance ? form.elements.default_distance_unit.value || DEFAULT_DISTANCE_UNIT : DEFAULT_DISTANCE_UNIT,
    default_sets: show_sets ? String(form.elements.default_sets.value || '').trim() || 1 : 1,
    default_reps_delta: show_delta && show_reps && String(form.elements.default_reps_delta.value || '').trim()
      ? optional_integer_delta(form.elements.default_reps_delta.value, 'Default reps delta')
      : null,
    default_duration_delta_seconds: show_delta && show_duration && String(form.elements.default_duration_delta_text.value || '').trim()
      ? parse_signed_duration_delta(form.elements.default_duration_delta_text.value)
      : null,
    default_distance_delta_value: show_delta && show_distance && String(form.elements.default_distance_delta_value.value || '').trim()
      ? optional_distance_delta_value(form.elements.default_distance_delta_value.value)
      : null,
  };
}

function modal_item_context(store) {
  const modal = store.exercise_modal;
  if (!modal || modal.block_index === null || modal.item_index === null) return null;
  const block = store.workout_blocks[modal.block_index];
  if (!block) return null;
  const items = item_list_for_block(block, modal.round_index === null ? null : Number(modal.round_index));
  const item = items[modal.item_index];
  if (!item) return null;
  return { block, item, items, block_index: modal.block_index, item_index: modal.item_index, round_index: modal.round_index };
}

async function save_exercise_modal(store, modal_controller, form) {
  const state = store.exercise_modal;
  if (!state) return;
  const payload = exercise_modal_payload(form);
  if (!payload.name) throw new Error('Exercise name is required.');
  if (!payload.show_reps && !payload.show_duration && !payload.show_distance) {
    throw new Error('Enable reps, duration, or distance.');
  }

  set_exercise_modal_message(state.mode === 'edit' ? 'Saving exercise...' : 'Adding exercise...');
  const saved = state.mode === 'edit'
    ? await fitness_api.update_fitness_exercise(state.exercise_id, payload)
    : await fitness_api.create_fitness_exercise(payload);
  store.exercises = await fitness_api.list_fitness_exercises();
  const exercise = exercise_by_id(store, saved.id) || saved;

  if (state.mode === 'edit') {
    for (const item of all_workout_items(store)) {
      if (String(item.exercise_id) === String(exercise.id)) apply_exercise_defaults_to_item(item, exercise, { preserve_values: true });
    }
  } else {
    const context = modal_item_context(store);
    if (context) apply_exercise_defaults_to_item(context.item, exercise, { preserve_values: false });
  }

  store.exercise_modal = null;
  modal_controller?.close({ reset_form: true });
  render_health(store);
  set_workout_message('Exercise saved.');
}

function set_workout_delete_modal_message(message) {
  const target = document.getElementById('fitness-delete-workout-message');
  if (target) target.textContent = message || '';
}

function clear_deleted_workout_refs(store, workout_id) {
  const deleted_id = String(workout_id || '');
  if (!deleted_id) return;
  for (const block of store.workout_blocks || []) {
    if (block.block_type === 'workout_ref' && String(block.referenced_workout_id || '') === deleted_id) {
      block.referenced_workout_id = '';
    }
  }
}

function open_workout_delete_modal(store, modal_controller, { workout, response }) {
  const referenced_by = response?.referenced_by || [];
  store.workout_delete_modal = {
    workout_id: workout?.id,
    workout_name: workout?.name || 'This workout',
    referenced_by,
  };
  const title = document.getElementById('fitness-delete-workout-title');
  if (title) title.textContent = 'Delete included workout';
  const body = document.getElementById('fitness-delete-workout-body');
  if (body) {
    const parent_list = referenced_by.length
      ? `<ul>${referenced_by.map((parent) => `<li>${escape_html(parent.name)}${Number(parent.reference_count || 0) > 1 ? ` (${escape_html(parent.reference_count)} includes)` : ''}</li>`).join('')}</ul>`
      : '<p>No active parent workouts were returned.</p>';
    body.innerHTML = `
      <p><strong>${escape_html(store.workout_delete_modal.workout_name)}</strong> is included in other workouts.</p>
      <p>Included in:</p>
      ${parent_list}
      <p>What should happen to those included-workout blocks?</p>
    `;
  }
  set_workout_delete_modal_message('');
  modal_controller?.open();
}

async function after_workout_deleted(store, refresh_health, result) {
  clear_deleted_workout_refs(store, result?.workout_id);
  if (String(store.editing_workout_id || '') === String(result?.workout_id || '')) {
    reset_workout_builder(store, document.getElementById('fitness-workout-form'));
  }
  await refresh_health({ refresh_calendar: true });
  set_workout_message('Workout deleted.');
}

async function delete_saved_workout(store, refresh_health, modal_controller, workout_id) {
  const workout = workout_by_id(store, workout_id);
  if (!workout) {
    set_workout_message('Workout not found.');
    return;
  }
  const confirmed = window.confirm('Delete this workout?\n\nIt will be removed from saved workouts and scheduling options.');
  if (!confirmed) return;
  set_workout_message('Deleting workout...');
  try {
    const result = await fitness_api.delete_fitness_workout(workout_id);
    await after_workout_deleted(store, refresh_health, result);
  } catch (error) {
    if (error.payload?.error === 'WORKOUT_REFERENCED') {
      set_workout_message('');
      open_workout_delete_modal(store, modal_controller, { workout, response: error.payload });
      return;
    }
    console.error(error);
    set_workout_message(error.message || 'Unable to delete workout.');
  }
}

function scheduled_workout_by_id(store, scheduled_workout_id) {
  return (store.scheduled || []).find((item) => String(item.id) === String(scheduled_workout_id)) || null;
}

function clear_schedule_edit_mode(store, form) {
  store.editing_scheduled_workout_id = null;
  store.editing_scheduled_original_date = null;
  form?.reset?.();
  const date = document.getElementById('fitness-schedule-date');
  const time = document.getElementById('fitness-schedule-time');
  const duration = document.getElementById('fitness-schedule-duration');
  if (date) date.value = today_string();
  if (time) time.value = format_hhmm_for_user('07:00', health_time_format) || '07:00';
  if (duration) duration.value = '60';
  render_schedule_form(store);
}

function populate_schedule_form_for_edit(store, form, scheduled) {
  if (!scheduled) return;
  store.editing_scheduled_workout_id = scheduled.id;
  store.editing_scheduled_original_date = scheduled.scheduled_date || null;
  const workout = form?.elements?.workout_id;
  const date = form?.elements?.scheduled_date;
  const time = form?.elements?.start_time;
  const duration = form?.elements?.duration_minutes;
  if (workout) workout.value = scheduled.workout_id || '';
  if (date) date.value = scheduled.scheduled_date || '';
  if (time) time.value = format_hhmm_for_user(scheduled.start_time, health_time_format) || scheduled.start_time || '';
  if (duration) duration.value = scheduled.duration_minutes || '';
  render_schedule_form(store);
}

async function delete_scheduled_workout_instance(store, refresh_health, scheduled_workout_id) {
  if (!scheduled_workout_id) {
    set_schedule_message('Scheduled workout not found.');
    return;
  }
  const confirmed = window.confirm('Delete this scheduled workout?\n\nThis removes it from your schedule but keeps the saved workout template.');
  if (!confirmed) return;
  set_schedule_message('Deleting scheduled workout...');
  try {
    await fitness_api.delete_scheduled_workout(scheduled_workout_id);
    await refresh_health({ refresh_calendar: true });
    set_schedule_message('Scheduled workout deleted.');
  } catch (error) {
    set_schedule_message(error.message);
  }
}

async function confirm_workout_delete_reference_action(store, refresh_health, modal_controller, reference_action) {
  const state = store.workout_delete_modal;
  if (!state?.workout_id) return;
  set_workout_delete_modal_message(reference_action === 'keep_standalone' ? 'Replacing references with standalone blocks...' : 'Deleting references...');
  try {
    const result = await fitness_api.delete_fitness_workout_with_action(state.workout_id, reference_action);
    store.workout_delete_modal = null;
    modal_controller?.close({ return_focus: false });
    await after_workout_deleted(store, refresh_health, result);
  } catch (error) {
    console.error(error);
    set_workout_delete_modal_message(error.message || 'Unable to delete workout.');
  }
}

function item_payload(item) {
  return {
    exercise_id: item.exercise_id,
    reps: item.reps,
    duration_seconds: item.duration_seconds,
    distance_value: item.distance_value,
    distance_unit: item.distance_unit,
    reps_delta: item.reps_delta,
    duration_delta_seconds: item.duration_delta_seconds,
    distance_delta_value: item.distance_delta_value,
    sets: item.sets,
  };
}

function workout_payload(form, store) {
  const workout = workout_from_store(store, form);
  return {
    name: clean_form_value(form, 'name'),
    notes: clean_form_value(form, 'notes') || null,
    blocks: workout.blocks.map((block) => {
      if (block.block_type === 'workout_ref') {
        return {
          block_type: 'workout_ref',
          name: block.name || null,
          referenced_workout_id: block.referenced_workout_id,
        };
      }
      if (block.block_type === 'single') {
        return {
          block_type: 'single',
          name: block.name || null,
          items: block.items.map(item_payload),
        };
      }
      if (block.variation_mode === 'rounds') {
        return {
          block_type: 'group',
          name: block.name || null,
          variation_mode: 'rounds',
          repeat_count: block.repeat_count,
          rounds: block.rounds.map((round) => ({
            round_number: round.round_number,
            items: round.items.map(item_payload),
          })),
        };
      }
      return {
        block_type: 'group',
        name: block.name || null,
        variation_mode: 'repeat',
        repeat_count: block.repeat_count,
        items: block.items.map(item_payload),
      };
    }),
  };
}

function schedule_payload(form) {
  return {
    workout_id: Number(clean_form_value(form, 'workout_id')),
    scheduled_date: clean_form_value(form, 'scheduled_date'),
    start_time: parse_time_input_to_hhmm(clean_form_value(form, 'start_time')) || clean_form_value(form, 'start_time'),
    duration_minutes: Number(clean_form_value(form, 'duration_minutes') || 60),
  };
}

function include_scheduled_date(store, scheduled_date) {
  if (!scheduled_date) return;
  if (!store.schedule_start_date || scheduled_date < store.schedule_start_date) store.schedule_start_date = scheduled_date;
  if (!store.schedule_end_date || scheduled_date > store.schedule_end_date) store.schedule_end_date = scheduled_date;
}

function update_item_from_input(store, event) {
  const row = event.target.closest('.fitness-item-row');
  if (!row) return false;
  const context = item_context_from_row(store, row);
  if (!context) return false;
  const field = event.target.dataset.fitnessItemField;
  if (field === 'reps_text') context.item.reps_text = event.target.value;
  if (field === 'duration_text') context.item.duration_text = event.target.value;
  if (field === 'distance_value_text') context.item.distance_value_text = event.target.value;
  if (field === 'reps_delta_text') context.item.reps_delta_text = event.target.value;
  if (field === 'duration_delta_text') context.item.duration_delta_text = event.target.value;
  if (field === 'distance_delta_value_text') context.item.distance_delta_value_text = event.target.value;
  if (field === 'distance_unit') context.item.distance_unit = event.target.value;
  if (field === 'sets') context.item.sets = event.target.value;
  update_item_row_validation(store, row, context.item);
  return true;
}

function update_item_row_validation(store, row, item) {
  const target = row?.querySelector('.fitness-item-row__error');
  if (!target) return;
  const exercise = exercise_by_id(store, item.exercise_id);
  const message = item_target_validation_message(item, exercise);
  target.textContent = message;
  target.hidden = !message;
}

function update_block_from_input(store, event) {
  if (event.target.matches('[data-fitness-list-sets]')) {
    const start_index = Number(event.target.dataset.fitnessListStartIndex);
    if (Number.isInteger(start_index) && store.workout_blocks[start_index]?.block_type === 'single') {
      store.workout_blocks[start_index].exercise_list_sets = event.target.value;
      return true;
    }
  }

  const field = event.target.dataset.fitnessBlockField;
  if (!field) return false;
  const context = block_from_event(store, event);
  if (!context) return false;
  if (field === 'name') context.block.name = event.target.value;
  if (field === 'repeat_count') context.block.repeat_count = event.target.value;
  if (field === 'referenced_workout_id') context.block.referenced_workout_id = event.target.value;
  return true;
}

export function wire_health_controls(store, refresh_health) {
  const health_view = document.getElementById('health-view');
  store.weight = wire_weight_tracker(document.getElementById('health-weight-panel'));
  const tabs = [...health_view.querySelectorAll('[data-health-tab]')];
  health_view.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(event.target);
    if (index < 0 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    next.focus();
    next.click();
  });
  const workout_form = document.getElementById('fitness-workout-form');
  const schedule_form = document.getElementById('fitness-schedule-form');
  const exercise_form = document.getElementById('fitness-exercise-form');
  const exercise_modal_controller = setup_modal({
    modal: document.getElementById('fitness-exercise-modal'),
    close_button: document.getElementById('close-fitness-exercise-modal'),
    cancel_button: document.getElementById('cancel-fitness-exercise-modal'),
    form: exercise_form,
    focus_on_open: () => document.getElementById('fitness-exercise-name'),
    reset_on_close: true,
    on_close: () => {
      store.exercise_modal = null;
      set_exercise_modal_message('');
    },
  });
  const workout_delete_modal_controller = setup_modal({
    modal: document.getElementById('fitness-delete-workout-modal'),
    close_button: document.getElementById('close-fitness-delete-workout-modal'),
    cancel_button: document.getElementById('cancel-fitness-delete-workout-modal'),
    on_close: () => {
      store.workout_delete_modal = null;
      set_workout_delete_modal_message('');
    },
  });
  if (!health_view) return;

  document.getElementById('fitness-delete-workout-modal')?.addEventListener('click', async (event) => {
    const action_button = event.target.closest('[data-fitness-delete-reference-action]');
    if (!action_button) return;
    await confirm_workout_delete_reference_action(
      store,
      refresh_health,
      workout_delete_modal_controller,
      action_button.dataset.fitnessDeleteReferenceAction,
    );
  });

  health_view.addEventListener('click', async (event) => {
    const tab = event.target.closest('[data-health-tab]')?.dataset.healthTab;
    const action = event.target.closest('[data-fitness-action]')?.dataset.fitnessAction;

    if (tab) {
      set_active_tab(store, tab);
      if (tab === 'weight') await store.weight.open();
      return;
    }

    if (event.target.closest('#fitness-add-single-block')) {
      const last_block = store.workout_blocks[store.workout_blocks.length - 1];
      if (is_simple_exercise_list_group(last_block)) {
        last_block.items.push(default_item());
      } else {
        store.workout_blocks.push(default_single_block());
      }
      render_health(store);
      return;
    }

    if (event.target.closest('#fitness-add-workout-ref-block')) {
      store.workout_blocks.push(default_workout_ref_block());
      render_health(store);
      return;
    }

    if (!action) return;

    if (action === 'toggle-workout-card') {
      toggle_workout_card(event.target.closest('[data-fitness-action="toggle-workout-card"]'));
      return;
    }

    if (action === 'edit-workout') {
      const workout_id = event.target.closest('[data-workout-id]')?.dataset.workoutId;
      const workout = workout_by_id(store, workout_id);
      if (!workout) {
        set_workout_message('Workout not found.');
        return;
      }
      populate_workout_builder_for_edit(store, workout_form, workout);
      render_health(store);
      set_workout_message('');
      workout_form?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      document.getElementById('fitness-workout-name')?.focus?.();
      return;
    }

    if (action === 'delete-workout') {
      const workout_id = event.target.closest('[data-workout-id]')?.dataset.workoutId;
      await delete_saved_workout(store, refresh_health, workout_delete_modal_controller, workout_id);
      return;
    }

    if (action === 'edit-scheduled-workout') {
      const scheduled_workout_id = event.target.closest('[data-scheduled-workout-id]')?.dataset.scheduledWorkoutId;
      const scheduled = scheduled_workout_by_id(store, scheduled_workout_id);
      if (!scheduled) {
        set_schedule_message('Scheduled workout not found.');
        return;
      }
      populate_schedule_form_for_edit(store, schedule_form, scheduled);
      set_schedule_message('');
      schedule_form?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      document.getElementById('fitness-schedule-date')?.focus?.();
      return;
    }

    if (action === 'delete-scheduled-workout') {
      const scheduled_workout_id = event.target.closest('[data-scheduled-workout-id]')?.dataset.scheduledWorkoutId;
      await delete_scheduled_workout_instance(store, refresh_health, scheduled_workout_id);
      return;
    }

    const block_context = block_from_event(store, event);
    if (action === 'remove-block' && block_context) {
      if (store.workout_blocks.length > 1) store.workout_blocks.splice(block_context.block_index, 1);
      render_health(store);
      return;
    }
    if (action === 'move-block-up' && block_context) {
      if (move_builder_section(store, block_context.block_index, -1)) render_health(store);
      return;
    }
    if (action === 'move-block-down' && block_context) {
      if (move_builder_section(store, block_context.block_index, 1)) render_health(store);
      return;
    }
    if (action === 'add-item' && block_context) {
      const round_index = event.target.closest('[data-fitness-round-index]')?.dataset.fitnessRoundIndex;
      const items = item_list_for_block(block_context.block, round_index === undefined ? null : Number(round_index));
      items.push(default_item());
      render_health(store);
      return;
    }
    if (action === 'move-item-up' || action === 'move-item-down') {
      const row = event.target.closest('.fitness-item-row');
      const context = item_context_from_row(store, row);
      const step = action === 'move-item-up' ? -1 : 1;
      if (move_item_within_list(store, context, step)) render_health(store);
      return;
    }
    if (action === 'remove-item') {
      const row = event.target.closest('.fitness-item-row');
      const context = item_context_from_row(store, row);
      if (remove_item_from_context(store, context)) render_health(store);
      return;
    }
    if (action === 'configure-exercise') {
      const row = event.target.closest('.fitness-item-row');
      const context = item_context_from_row(store, row);
      const exercise = context ? exercise_by_id(store, context.item.exercise_id) : null;
      if (context && exercise) {
        open_exercise_modal(store, exercise_modal_controller, { mode: 'edit', context, exercise });
      }
      return;
    }
  });

  health_view.addEventListener('change', (event) => {
    if (event.target.matches('[data-fitness-exercise-select]')) {
      const context = item_context_from_row(store, event.target.closest('.fitness-item-row'));
      if (!context) return;
      if (event.target.value === ADD_NEW_EXERCISE) {
        event.target.value = context.item.exercise_id || '';
        open_exercise_modal(store, exercise_modal_controller, { mode: 'new', context });
      } else {
        context.item.exercise_id = event.target.value;
        context.item.previous_exercise_id = event.target.value;
        const exercise = exercise_by_id(store, event.target.value);
        if (exercise) apply_exercise_defaults_to_item(context.item, exercise, { preserve_values: false });
        else {
          context.item.reps_text = '';
          context.item.duration_text = '';
          context.item.distance_value_text = '';
          context.item.reps_delta_text = '';
          context.item.duration_delta_text = '';
          context.item.distance_delta_value_text = '';
          context.item.distance_unit = DEFAULT_DISTANCE_UNIT;
          context.item.sets = 1;
        }
        render_health(store);
      }
      return;
    }

    const item_field = event.target.dataset.fitnessItemField;
    if (item_field === 'distance_unit') {
      const context = item_context_from_row(store, event.target.closest('.fitness-item-row'));
      if (!context) return;
      context.item.distance_unit = event.target.value;
      return;
    }

    const block_field = event.target.dataset.fitnessBlockField;
    const block_context = block_from_event(store, event);
    if (block_field === 'variation_mode' && block_context) {
      block_context.block.variation_mode = event.target.value === 'rounds' ? 'rounds' : 'repeat';
      if (block_context.block.variation_mode === 'rounds') {
        ensure_rounds(block_context.block);
      } else if (block_context.block.rounds?.[0]?.items?.length) {
        block_context.block.items = block_context.block.rounds[0].items.map(clone_item);
      }
      render_health(store);
      return;
    }
    if (block_field === 'repeat_count' && block_context) {
      block_context.block.repeat_count = event.target.value;
      if (block_context.block.variation_mode === 'rounds') ensure_rounds(block_context.block);
      render_health(store);
      return;
    }
    if (block_field === 'referenced_workout_id' && block_context) {
      block_context.block.referenced_workout_id = event.target.value;
      render_health(store);
    }
  });

  health_view.addEventListener('input', (event) => {
    if (update_item_from_input(store, event)) return;
    if (update_block_from_input(store, event)) return;
  });

  exercise_form?.addEventListener('input', () => set_default_section_visibility(exercise_form));
  exercise_form?.addEventListener('change', () => set_default_section_visibility(exercise_form));
  exercise_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await save_exercise_modal(store, exercise_modal_controller, exercise_form);
    } catch (error) {
      set_exercise_modal_message(error.message);
    }
  });

  document.getElementById('fitness-cancel-edit')?.addEventListener('click', () => {
    reset_workout_builder(store, workout_form);
    render_health(store);
    set_workout_message('');
  });

  workout_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const editing = Boolean(store.editing_workout_id);
    set_workout_message(editing ? 'Updating workout...' : 'Saving workout...');
    try {
      const payload = workout_payload(workout_form, store);
      const saved_workout = editing
        ? await fitness_api.update_fitness_workout(store.editing_workout_id, payload)
        : await fitness_api.create_fitness_workout(payload);
      if (editing) {
        populate_workout_builder_for_edit(store, workout_form, saved_workout);
      } else {
        reset_workout_builder(store, workout_form);
      }
      store.workouts = upsert_saved_workout(store.workouts, saved_workout);
      await refresh_health({ refresh_calendar: false });
      if (editing) {
        const refreshed = workout_by_id(store, saved_workout.id) || saved_workout;
        populate_workout_builder_for_edit(store, workout_form, refreshed);
        render_health(store);
      } else if (saved_workout?.id && !store.workouts.some((workout) => String(workout.id) === String(saved_workout.id))) {
        store.workouts = upsert_saved_workout(store.workouts, saved_workout);
        render_health(store);
      }
      set_workout_message(editing ? 'Workout updated.' : 'Workout saved.');
    } catch (error) {
      console.error(error);
      set_workout_message(error.message);
    }
  });

  document.getElementById('fitness-schedule-cancel-edit')?.addEventListener('click', () => {
    clear_schedule_edit_mode(store, schedule_form);
    set_schedule_message('');
  });

  schedule_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const editing_scheduled_workout_id = store.editing_scheduled_workout_id;
    set_schedule_message(editing_scheduled_workout_id ? 'Updating scheduled workout...' : 'Scheduling workout...');
    try {
      const payload = schedule_payload(schedule_form);
      if (editing_scheduled_workout_id) {
        const original_date = store.editing_scheduled_original_date;
        await fitness_api.update_scheduled_workout(editing_scheduled_workout_id, {
          scheduled_date: payload.scheduled_date,
          start_time: payload.start_time,
        });
        include_scheduled_date(store, original_date);
        include_scheduled_date(store, payload.scheduled_date);
        clear_schedule_edit_mode(store, schedule_form);
        await refresh_health({ refresh_calendar: true });
        set_schedule_message('Scheduled workout updated.');
      } else {
        await fitness_api.schedule_workout(payload);
        include_scheduled_date(store, payload.scheduled_date);
        await refresh_health({ refresh_calendar: true });
        set_schedule_message('Workout scheduled.');
      }
    } catch (error) {
      set_schedule_message(error.message);
    }
  });
}
