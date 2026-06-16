import { fitness_api } from './api.js';

const ADD_NEW_EXERCISE = '__add_new__';
const DEFAULT_SETS = 3;
const DEFAULT_REPS = 10;
let row_sequence = 1;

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

function default_row() {
  return {
    row_id: `fitness-row-${row_sequence++}`,
    exercise_id: '',
    previous_exercise_id: '',
    sets: DEFAULT_SETS,
    reps: DEFAULT_REPS,
    is_adding_exercise: false,
    new_exercise_name: '',
  };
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
    workout_rows: [default_row()],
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
  store.initialized = true;
  store.is_loading = false;
  set_status('');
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

function render_workout_rows(store) {
  const target = document.getElementById('fitness-exercise-rows');
  if (!target) return;
  target.innerHTML = '';
  store.workout_rows.forEach((row, index) => {
    const item = document.createElement('article');
    item.className = 'fitness-exercise-row';
    item.dataset.rowId = row.row_id;
    item.innerHTML = `
      <div class="fitness-exercise-row__fields">
        <label>Exercise
          <select data-fitness-exercise-select="${index}" required>
            ${exercise_options(store, row.exercise_id)}
          </select>
        </label>
        <label>Sets <input data-fitness-row-field="sets" type="number" min="1" step="1" value="${escape_html(row.sets)}" required></label>
        <label>Reps <input data-fitness-row-field="reps" type="number" min="1" step="1" value="${escape_html(row.reps)}" required></label>
        <button class="btn-subtle" type="button" data-fitness-remove-row="${index}" ${store.workout_rows.length === 1 ? 'disabled' : ''}>Remove</button>
      </div>
      <div class="fitness-new-exercise" ${row.is_adding_exercise ? '' : 'hidden'}>
        <input data-fitness-new-exercise-name="${index}" maxlength="120" placeholder="New exercise name" value="${escape_html(row.new_exercise_name)}">
        <button class="btn-subtle" type="button" data-fitness-save-exercise="${index}">Save exercise</button>
        <button class="btn-subtle" type="button" data-fitness-cancel-exercise="${index}">Cancel</button>
      </div>
    `;
    target.appendChild(item);
  });
}

function workout_row_text(row) {
  return `${row.exercise_name || 'Exercise'} - ${row.sets} sets x ${row.reps} reps`;
}

function render_saved_workouts(store) {
  const target = document.getElementById('fitness-workout-list');
  if (!target) return;
  if (!store.workouts.length) {
    target.innerHTML = '<p class="finance-empty">No workout templates yet.</p>';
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
      <ul class="fitness-workout-exercises">
        ${(workout.exercises || []).map((row) => `<li>${escape_html(workout_row_text(row))}</li>`).join('')}
      </ul>
    `;
    target.appendChild(item);
  });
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
  render_workout_rows(store);
  render_saved_workouts(store);
  render_schedule_form(store);
  render_scheduled_workouts(store);
}

function row_by_index(store, index) {
  return store.workout_rows[Number(index)] || null;
}

async function create_row_exercise(store, row, index) {
  const name = String(row.new_exercise_name || '').trim();
  if (!name) {
    set_workout_message('Exercise name is required.');
    return;
  }
  set_workout_message('Saving exercise...');
  const exercise = await fitness_api.create_fitness_exercise({ name });
  store.exercises = await fitness_api.list_fitness_exercises();
  const updated_row = row_by_index(store, index);
  if (updated_row) {
    updated_row.exercise_id = String(exercise.id);
    updated_row.previous_exercise_id = String(exercise.id);
    updated_row.is_adding_exercise = false;
    updated_row.new_exercise_name = '';
  }
  render_health(store);
  set_workout_message('Exercise saved.');
}

function workout_payload(form, store) {
  return {
    name: clean_form_value(form, 'name'),
    notes: clean_form_value(form, 'notes') || null,
    exercises: store.workout_rows.map((row) => ({
      exercise_id: Number(row.exercise_id),
      sets: Number(row.sets),
      reps: Number(row.reps),
    })),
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

export function wire_health_controls(store, refresh_health) {
  const health_view = document.getElementById('health-view');
  const workout_form = document.getElementById('fitness-workout-form');
  const schedule_form = document.getElementById('fitness-schedule-form');
  if (!health_view) return;

  health_view.addEventListener('click', async (event) => {
    const tab = event.target.closest('[data-health-tab]')?.dataset.healthTab;
    const remove_index = event.target.closest('[data-fitness-remove-row]')?.dataset.fitnessRemoveRow;
    const save_exercise_index = event.target.closest('[data-fitness-save-exercise]')?.dataset.fitnessSaveExercise;
    const cancel_exercise_index = event.target.closest('[data-fitness-cancel-exercise]')?.dataset.fitnessCancelExercise;

    if (tab) {
      set_active_tab(store, tab);
      return;
    }
    if (event.target.closest('#fitness-add-exercise-row')) {
      store.workout_rows.push(default_row());
      render_workout_rows(store);
      return;
    }
    if (remove_index !== undefined) {
      if (store.workout_rows.length > 1) store.workout_rows.splice(Number(remove_index), 1);
      render_workout_rows(store);
      return;
    }
    if (cancel_exercise_index !== undefined) {
      const row = row_by_index(store, cancel_exercise_index);
      if (row) {
        row.is_adding_exercise = false;
        row.new_exercise_name = '';
        row.exercise_id = row.previous_exercise_id || store.exercises[0]?.id || '';
      }
      render_workout_rows(store);
      return;
    }
    if (save_exercise_index !== undefined) {
      try {
        const row = row_by_index(store, save_exercise_index);
        if (row) await create_row_exercise(store, row, save_exercise_index);
      } catch (error) {
        set_workout_message(error.message);
      }
    }
  });

  health_view.addEventListener('change', (event) => {
    const select_index = event.target.closest('[data-fitness-exercise-select]')?.dataset.fitnessExerciseSelect;
    if (select_index !== undefined) {
      const row = row_by_index(store, select_index);
      if (!row) return;
      if (event.target.value === ADD_NEW_EXERCISE) {
        row.previous_exercise_id = row.exercise_id;
        row.exercise_id = '';
        row.is_adding_exercise = true;
      } else {
        row.exercise_id = event.target.value;
        row.previous_exercise_id = event.target.value;
        row.is_adding_exercise = false;
      }
      render_workout_rows(store);
    }
  });

  health_view.addEventListener('input', (event) => {
    const row_element = event.target.closest('.fitness-exercise-row');
    if (!row_element) return;
    const row = store.workout_rows.find((candidate) => candidate.row_id === row_element.dataset.rowId);
    if (!row) return;
    const field = event.target.dataset.fitnessRowField;
    if (field === 'sets' || field === 'reps') row[field] = event.target.value;
    const new_exercise_index = event.target.dataset.fitnessNewExerciseName;
    if (new_exercise_index !== undefined) row.new_exercise_name = event.target.value;
  });

  workout_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_workout_message('Saving workout...');
    try {
      await fitness_api.create_fitness_workout(workout_payload(workout_form, store));
      workout_form.reset();
      store.workout_rows = [default_row()];
      await refresh_health({ refresh_calendar: false });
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
