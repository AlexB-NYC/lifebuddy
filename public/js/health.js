import { fitness_api } from './api.js';

const ADD_NEW_EXERCISE = '__add_new__';
const DEFAULT_SINGLE_SETS = 1;
const DEFAULT_GROUP_ROUNDS = 3;
const VALID_DISTANCE_UNITS = new Set(['mi', 'km', 'm']);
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

function default_item({
  sets = 1,
  reps_text = '10',
  duration_text = '',
  distance_value_text = '',
  distance_unit = 'mi',
} = {}) {
  return {
    item_id: next_item_id(),
    exercise_id: '',
    previous_exercise_id: '',
    reps_text,
    duration_text,
    distance_value_text,
    distance_unit,
    sets,
    is_adding_exercise: false,
    new_exercise_name: '',
  };
}

function clone_item(item) {
  return {
    ...default_item({
      sets: item?.sets || 1,
      reps_text: item?.reps_text ?? (item?.reps ? String(item.reps) : ''),
      duration_text: item?.duration_text ?? (item?.duration_seconds ? format_duration_seconds(item.duration_seconds) : ''),
      distance_value_text: item?.distance_value_text ?? (item?.distance_value ? String(item.distance_value) : ''),
      distance_unit: item?.distance_unit || 'mi',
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
    items: [default_item({ sets: 1, reps_text: '', duration_text: '5:00' })],
    rounds: [],
  };
}

function exercise_name(store, exercise_id) {
  const selected = store.exercises.find((exercise) => String(exercise.id) === String(exercise_id));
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

function set_status(message) {
  const status = document.getElementById('health-status');
  if (status) status.textContent = message || '';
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

function render_new_exercise_controls(item) {
  return `
    <div class="fitness-new-exercise" ${item.is_adding_exercise ? '' : 'hidden'}>
      <input data-fitness-new-exercise-name maxlength="120" placeholder="New exercise name" value="${escape_html(item.new_exercise_name)}">
      <button class="btn-subtle" type="button" data-fitness-action="save-exercise">Save exercise</button>
      <button class="btn-subtle" type="button" data-fitness-action="cancel-exercise">Cancel</button>
    </div>
  `;
}

function item_has_target_input(item) {
  return Boolean(
    String(item?.reps_text ?? item?.reps ?? '').trim()
    || String(item?.duration_text ?? item?.duration_seconds ?? '').trim()
    || String(item?.distance_value_text ?? item?.distance_value ?? '').trim()
  );
}

export function item_target_validation_message(item) {
  return item_has_target_input(item) ? '' : 'Add reps, duration, or distance.';
}

function render_item_row(store, item, { block_index, item_index, round_index = null, single = false } = {}) {
  const round_attr = round_index === null ? '' : ` data-fitness-round-index="${round_index}"`;
  const validation_message = item_target_validation_message(item);
  return `
    <article class="fitness-item-row" data-fitness-block-index="${block_index}" data-fitness-item-index="${item_index}"${round_attr}>
      <div class="fitness-item-row__main">
        <label>Exercise
          <select data-fitness-exercise-select required>
            ${exercise_options(store, item.exercise_id)}
          </select>
        </label>
        <label>Reps
          <input data-fitness-item-field="reps_text" type="number" min="1" step="1" value="${escape_html(item.reps_text)}" placeholder="reps, e.g. 25">
        </label>
        <label>Duration
          <input data-fitness-item-field="duration_text" inputmode="numeric" value="${escape_html(item.duration_text)}" placeholder="time, e.g. 5:00">
        </label>
        <label>Distance
          <input data-fitness-item-field="distance_value_text" type="number" min="0" step="any" value="${escape_html(item.distance_value_text)}" placeholder="distance, e.g. 3">
        </label>
        <label>Unit
          <select data-fitness-item-field="distance_unit">
            <option value="mi" ${item.distance_unit === 'mi' ? 'selected' : ''}>mi</option>
            <option value="km" ${item.distance_unit === 'km' ? 'selected' : ''}>km</option>
            <option value="m" ${item.distance_unit === 'm' ? 'selected' : ''}>m</option>
          </select>
        </label>
        <label class="fitness-sets-field">Sets
          <input data-fitness-item-field="sets" type="number" min="1" step="1" value="${escape_html(item.sets || 1)}" required>
        </label>
        ${single ? '' : `<button class="btn-subtle" type="button" data-fitness-action="remove-item" ${item_list_for_block(store.workout_blocks[block_index], round_index).length === 1 ? 'disabled' : ''}>Remove</button>`}
      </div>
      <p class="fitness-item-row__error" ${validation_message ? '' : 'hidden'}>${escape_html(validation_message)}</p>
      ${render_new_exercise_controls(item)}
    </article>
  `;
}

function render_single_block(store, block, block_index) {
  const item = block.items[0] || default_item({ sets: DEFAULT_SINGLE_SETS });
  block.items = [item];
  return `
    <div class="fitness-block-fields">
      ${render_item_row(store, item, { block_index, item_index: 0, single: true })}
    </div>
  `;
}

function render_repeat_group(store, block, block_index) {
  if (!block.items?.length) block.items = [default_item()];
  return `
    <div class="fitness-block-fields">
      <div class="todo-form__row">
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
      <div class="todo-form__row">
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
    <div class="todo-form__row">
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

function render_workout_blocks(store) {
  const target = document.getElementById('fitness-block-list');
  if (!target) return;
  target.innerHTML = '';
  store.workout_blocks.forEach((block, index) => {
    const item = document.createElement('article');
    item.className = 'fitness-block';
    item.dataset.fitnessBlockIndex = String(index);
    const type_label = block.block_type === 'single' ? 'Single Exercise' : 'Group';
    item.innerHTML = `
      <div class="fitness-block__head">
        <div class="fitness-block__title">
          <span>Block ${index + 1}</span>
          <strong>${type_label}</strong>
        </div>
        <div class="fitness-block__actions">
          <button class="btn-subtle" type="button" data-fitness-action="move-block-up" ${index === 0 ? 'disabled' : ''}>Up</button>
          <button class="btn-subtle" type="button" data-fitness-action="move-block-down" ${index === store.workout_blocks.length - 1 ? 'disabled' : ''}>Down</button>
          <button class="btn-subtle" type="button" data-fitness-action="remove-block" ${store.workout_blocks.length === 1 ? 'disabled' : ''}>Remove</button>
        </div>
      </div>
      ${block.block_type === 'single' ? render_single_block(store, block, index) : render_group_block(store, block, index)}
    `;
    target.appendChild(item);
  });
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

function optional_distance_value(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const number = Number(raw);
  if (!Number.isFinite(number) || number <= 0) throw new Error('Distance must be a positive number.');
  return number;
}

function required_positive_integer(value, label, fallback = 1) {
  const raw = String(value ?? '').trim();
  if (!raw) return fallback;
  const number = Number(raw);
  if (!Number.isInteger(number) || number <= 0) throw new Error(`${label} must be a positive integer.`);
  return number;
}

function normalize_distance_unit(value) {
  const unit = String(value || 'mi').trim();
  if (!VALID_DISTANCE_UNITS.has(unit)) throw new Error('Distance unit must be mi, km, or m.');
  return unit;
}

function preview_item(store, item) {
  const reps = optional_positive_integer(item.reps_text ?? item.reps, 'Reps');
  const duration_seconds = optional_duration_seconds(item.duration_text ?? item.duration_seconds);
  const distance_value = optional_distance_value(item.distance_value_text ?? item.distance_value);
  const distance_unit = distance_value === null ? null : normalize_distance_unit(item.distance_unit);
  if (reps === null && duration_seconds === null && distance_value === null) {
    throw new Error('Each exercise item needs reps, duration, or distance.');
  }
  return {
    exercise_id: Number(item.exercise_id),
    exercise_name: item.exercise_name || exercise_name(store, item.exercise_id),
    reps,
    duration_seconds,
    distance_value,
    distance_unit,
    sets: required_positive_integer(item.sets, 'Sets', 1),
  };
}

function format_decimal(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Number.isInteger(number) ? String(number) : String(number).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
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
  const distance = format_distance_target(item);
  const duration = item.duration_seconds !== null && item.duration_seconds !== undefined && item.duration_seconds !== ''
    ? format_duration_seconds(item.duration_seconds)
    : null;
  const endurance_target = [distance, duration].filter(Boolean).join(' / ');
  if (item.reps !== null && item.reps !== undefined && item.reps !== '') {
    const reps = Number(item.reps);
    const reps_target = `${reps}${reps_suffix || endurance_target ? ` ${plural(reps, 'rep')}` : ''}`;
    return endurance_target ? `${reps_target} × ${endurance_target}` : reps_target;
  }
  return endurance_target;
}

export function format_workout_item_target(item, { show_sets = false, reps_suffix = false } = {}) {
  const exercise = item.exercise_name || item.name || 'Exercise';
  const target = item_target_text(item, { reps_suffix });
  const sets = normalize_count(item.sets, 1);
  if (show_sets && sets > 1) return `${sets} ${plural(sets, 'set')} × ${target} ${exercise}`;
  return `${target} ${exercise}`;
}

export function format_single_block_summary(block) {
  const item = (block?.items || [])[0];
  if (!item) return '';
  const sets = normalize_count(item.sets, 1);
  const target = item_target_text(item, { reps_suffix: true });
  const set_prefix = sets > 1 ? `${sets} ${plural(sets, 'set')} × ` : '';
  return `${item.exercise_name || 'Exercise'} — ${set_prefix}${target}`;
}

export function format_workout_summary_lines(workout) {
  const lines = [];
  for (const block of workout?.blocks || []) {
    if (block.block_type === 'single') {
      const line = format_single_block_summary(block);
      if (line) lines.push(line);
      continue;
    }
    if (block.variation_mode === 'rounds') {
      for (const round of block.rounds || []) {
        lines.push(`Round ${round.round_number}`);
        for (const item of round.items || []) {
          lines.push(format_workout_item_target(item, { show_sets: normalize_count(item.sets, 1) > 1 }));
        }
      }
      continue;
    }
    lines.push(`${block.repeat_count || 1} ${plural(block.repeat_count || 1, 'round')} of ${block.name || 'Group'}`);
    for (const item of block.items || []) {
      lines.push(format_workout_item_target(item, { show_sets: normalize_count(item.sets, 1) > 1 }));
    }
  }
  return lines;
}

function workout_from_store(store, form = document.getElementById('fitness-workout-form')) {
  const name = form ? clean_form_value(form, 'name') : '';
  const blocks = store.workout_blocks.map((block) => {
    if (block.block_type === 'single') {
      return {
        block_type: 'single',
        name: block.name || null,
        repeat_count: 1,
        variation_mode: 'repeat',
        items: [preview_item(store, block.items[0])],
      };
    }
    if (block.variation_mode === 'rounds') {
      ensure_rounds(block);
      return {
        block_type: 'group',
        name: block.name || null,
        repeat_count: normalize_count(block.repeat_count, DEFAULT_GROUP_ROUNDS),
        variation_mode: 'rounds',
        rounds: block.rounds.map((round) => ({
          round_number: round.round_number,
          items: round.items.map((item) => preview_item(store, item)),
        })),
      };
    }
    return {
      block_type: 'group',
      name: block.name || null,
      repeat_count: normalize_count(block.repeat_count, DEFAULT_GROUP_ROUNDS),
      variation_mode: 'repeat',
      items: block.items.map((item) => preview_item(store, item)),
    };
  });
  return { name, blocks };
}

function preview_block_html(block) {
  if (block.block_type === 'single') {
    return `<li>${escape_html(format_single_block_summary(block))}</li>`;
  }
  if (block.variation_mode === 'rounds') {
    return `<li><strong>${escape_html(block.name || 'Group')}</strong>${(block.rounds || []).map((round) => `
      <div class="fitness-preview__round">
        <span>Round ${escape_html(round.round_number)}</span>
        <ul>${(round.items || []).map((item) => `<li>${escape_html(format_workout_item_target(item, { show_sets: normalize_count(item.sets, 1) > 1 }))}</li>`).join('')}</ul>
      </div>
    `).join('')}</li>`;
  }
  return `<li><strong>${escape_html(`${block.repeat_count || 1} ${plural(block.repeat_count || 1, 'round')} of ${block.name || 'Group'}`)}</strong><ul>${(block.items || []).map((item) => `<li>${escape_html(format_workout_item_target(item, { show_sets: normalize_count(item.sets, 1) > 1 }))}</li>`).join('')}</ul></li>`;
}

function workout_preview_html(workout, { empty_text = 'Add blocks to preview the workout.' } = {}) {
  if (!workout?.blocks?.length) return `<p class="finance-empty">${escape_html(empty_text)}</p>`;
  return `
    <div class="fitness-preview">
      <strong class="fitness-preview__title">${escape_html(workout.name || 'Workout preview')}</strong>
      <ol class="fitness-preview__blocks">
        ${workout.blocks.map(preview_block_html).join('')}
      </ol>
    </div>
  `;
}

function render_live_preview(store) {
  const target = document.getElementById('fitness-live-preview');
  if (!target) return;
  try {
    target.innerHTML = workout_preview_html(workout_from_store(store));
  } catch (error) {
    target.innerHTML = `<p class="finance-empty">${escape_html(error.message)}</p>`;
  }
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
    item.className = 'fitness-workout-item';
    item.innerHTML = `
      <div class="fitness-workout-item__head">
        <strong>${escape_html(workout.name)}</strong>
        ${workout.notes ? `<span>${escape_html(workout.notes)}</span>` : ''}
      </div>
      ${workout_preview_html(workout)}
    `;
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
    select.value = current || select.options[0]?.value || '';
  }
  if (date && !date.value) date.value = today_string();
  if (time && !time.value) time.value = '07:00';
  if (duration && !duration.value) duration.value = '60';
}

function scheduled_label(item) {
  const time = [item.start_time, item.end_time].filter(Boolean).join('-');
  return [item.scheduled_date, time, item.workout_name || item.name || 'Workout'].filter(Boolean).join(' ');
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
    row.className = 'fitness-scheduled-item';
    row.innerHTML = `
      <div>
        <strong>${escape_html(item.workout_name || item.name || 'Workout')}</strong>
        <span>${escape_html(scheduled_label(item))}</span>
        ${item.summary ? `<span>${escape_html(item.summary)}</span>` : ''}
      </div>
      <span class="fitness-scheduled-item__duration">${escape_html(item.duration_minutes)} min</span>
    `;
    target.appendChild(row);
  });
}

function set_active_tab(store, tab) {
  store.active_tab = tab === 'nutrition' ? 'nutrition' : 'fitness';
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

export function render_health(store) {
  set_active_tab(store, store.active_tab);
  render_workout_blocks(store);
  render_live_preview(store);
  render_saved_workouts(store);
  render_schedule_form(store);
  render_scheduled_workouts(store);
}

function block_from_event(store, event) {
  const block_element = event.target.closest('[data-fitness-block-index]');
  const block_index = Number(block_element?.dataset.fitnessBlockIndex);
  const block = store.workout_blocks[block_index];
  return block ? { block, block_index } : null;
}

function move_block(store, from, to) {
  if (to < 0 || to >= store.workout_blocks.length) return;
  const [block] = store.workout_blocks.splice(from, 1);
  store.workout_blocks.splice(to, 0, block);
}

async function create_row_exercise(store, row) {
  const context = item_context_from_row(store, row);
  if (!context) return;
  const name = String(context.item.new_exercise_name || '').trim();
  if (!name) {
    set_workout_message('Exercise name is required.');
    return;
  }
  set_workout_message('Saving exercise...');
  const exercise = await fitness_api.create_fitness_exercise({ name });
  store.exercises = await fitness_api.list_fitness_exercises();
  context.item.exercise_id = String(exercise.id);
  context.item.previous_exercise_id = String(exercise.id);
  context.item.is_adding_exercise = false;
  context.item.new_exercise_name = '';
  render_health(store);
  set_workout_message('Exercise saved.');
}

function item_payload(item) {
  return {
    exercise_id: item.exercise_id,
    reps: item.reps,
    duration_seconds: item.duration_seconds,
    distance_value: item.distance_value,
    distance_unit: item.distance_unit,
    sets: item.sets,
  };
}

function workout_payload(form, store) {
  const workout = workout_from_store(store, form);
  return {
    name: clean_form_value(form, 'name'),
    notes: clean_form_value(form, 'notes') || null,
    blocks: workout.blocks.map((block) => {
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
    start_time: clean_form_value(form, 'start_time'),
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
  if (field === 'distance_unit') context.item.distance_unit = event.target.value;
  if (field === 'sets') context.item.sets = event.target.value;
  if (event.target.dataset.fitnessNewExerciseName !== undefined) context.item.new_exercise_name = event.target.value;
  update_item_row_validation(row, context.item);
  render_live_preview(store);
  return true;
}

function update_item_row_validation(row, item) {
  const target = row?.querySelector('.fitness-item-row__error');
  if (!target) return;
  const message = item_target_validation_message(item);
  target.textContent = message;
  target.hidden = !message;
}

function update_block_from_input(store, event) {
  const field = event.target.dataset.fitnessBlockField;
  if (!field) return false;
  const context = block_from_event(store, event);
  if (!context) return false;
  if (field === 'name') context.block.name = event.target.value;
  if (field === 'repeat_count') context.block.repeat_count = event.target.value;
  render_live_preview(store);
  return true;
}

export function wire_health_controls(store, refresh_health) {
  const health_view = document.getElementById('health-view');
  const workout_form = document.getElementById('fitness-workout-form');
  const schedule_form = document.getElementById('fitness-schedule-form');
  if (!health_view) return;

  health_view.addEventListener('click', async (event) => {
    const tab = event.target.closest('[data-health-tab]')?.dataset.healthTab;
    const action = event.target.closest('[data-fitness-action]')?.dataset.fitnessAction;

    if (tab) {
      set_active_tab(store, tab);
      return;
    }

    if (event.target.closest('#fitness-add-single-block')) {
      store.workout_blocks.push(default_single_block());
      render_health(store);
      return;
    }

    if (event.target.closest('#fitness-add-group-block')) {
      store.workout_blocks.push(default_group_block());
      render_health(store);
      return;
    }

    if (!action) return;

    const block_context = block_from_event(store, event);
    if (action === 'remove-block' && block_context) {
      if (store.workout_blocks.length > 1) store.workout_blocks.splice(block_context.block_index, 1);
      render_health(store);
      return;
    }
    if (action === 'move-block-up' && block_context) {
      move_block(store, block_context.block_index, block_context.block_index - 1);
      render_health(store);
      return;
    }
    if (action === 'move-block-down' && block_context) {
      move_block(store, block_context.block_index, block_context.block_index + 1);
      render_health(store);
      return;
    }
    if (action === 'add-item' && block_context) {
      const round_index = event.target.closest('[data-fitness-round-index]')?.dataset.fitnessRoundIndex;
      const items = item_list_for_block(block_context.block, round_index === undefined ? null : Number(round_index));
      items.push(default_item());
      render_health(store);
      return;
    }
    if (action === 'remove-item') {
      const row = event.target.closest('.fitness-item-row');
      const context = item_context_from_row(store, row);
      if (context?.items.length > 1) context.items.splice(context.item_index, 1);
      render_health(store);
      return;
    }
    if (action === 'cancel-exercise') {
      const row = event.target.closest('.fitness-item-row');
      const context = item_context_from_row(store, row);
      if (context) {
        context.item.is_adding_exercise = false;
        context.item.new_exercise_name = '';
        context.item.exercise_id = context.item.previous_exercise_id || '';
      }
      render_health(store);
      return;
    }
    if (action === 'save-exercise') {
      try {
        await create_row_exercise(store, event.target.closest('.fitness-item-row'));
      } catch (error) {
        set_workout_message(error.message);
      }
    }
  });

  health_view.addEventListener('change', (event) => {
    if (event.target.matches('[data-fitness-exercise-select]')) {
      const context = item_context_from_row(store, event.target.closest('.fitness-item-row'));
      if (!context) return;
      if (event.target.value === ADD_NEW_EXERCISE) {
        context.item.previous_exercise_id = context.item.exercise_id;
        context.item.exercise_id = '';
        context.item.is_adding_exercise = true;
      } else {
        context.item.exercise_id = event.target.value;
        context.item.previous_exercise_id = event.target.value;
        context.item.is_adding_exercise = false;
      }
      render_health(store);
      return;
    }

    const item_field = event.target.dataset.fitnessItemField;
    if (item_field === 'distance_unit') {
      const context = item_context_from_row(store, event.target.closest('.fitness-item-row'));
      if (!context) return;
      context.item.distance_unit = event.target.value;
      render_live_preview(store);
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
    }
  });

  health_view.addEventListener('input', (event) => {
    if (update_item_from_input(store, event)) return;
    if (update_block_from_input(store, event)) return;
    if (event.target.closest('#fitness-workout-form')) render_live_preview(store);
  });

  workout_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_workout_message('Saving workout...');
    try {
      const created_workout = await fitness_api.create_fitness_workout(workout_payload(workout_form, store));
      workout_form.reset();
      store.workout_blocks = [default_single_block()];
      store.workouts = upsert_saved_workout(store.workouts, created_workout);
      render_health(store);
      await refresh_health({ refresh_calendar: false });
      if (created_workout?.id && !store.workouts.some((workout) => String(workout.id) === String(created_workout.id))) {
        store.workouts = upsert_saved_workout(store.workouts, created_workout);
        render_health(store);
      }
      set_workout_message('Workout saved.');
    } catch (error) {
      set_workout_message(error.message);
    }
  });

  schedule_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_schedule_message('Scheduling workout...');
    try {
      const payload = schedule_payload(schedule_form);
      await fitness_api.schedule_workout(payload);
      include_scheduled_date(store, payload.scheduled_date);
      await refresh_health({ refresh_calendar: true });
      set_schedule_message('Workout scheduled.');
    } catch (error) {
      set_schedule_message(error.message);
    }
  });
}
