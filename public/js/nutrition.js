import { nutrition_api } from './api.js';
import { format_hhmm_for_user } from './date_utils.js';
import { open_nutrition_editor } from './nutrition_editor.js';
import { food_label, format_nutrition_number, item_totals, macro_line, nutrition_day, nutrition_now } from './nutrition_utils.js';

export { format_nutrition_number, nutrition_totals_summary } from './nutrition_utils.js';

function add_days(date_string, delta) {
  const date = new Date(date_string);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function escape_html(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

export function meal_type_label(meal_type) {
  return String(meal_type || 'other').replace(/^\w/, (letter) => letter.toUpperCase());
}

export function create_nutrition_store() {
  return {
    selected_date: null,
    request_id: 0,
    library_loaded: false,
    foods: [],
    templates: [],
    log_entries: [],
    meal_plans: [],
    error: '',
    time_format: 'ampm',
    timezone: undefined,
  };
}

async function load_library(store) {
  const [foods, templates] = await Promise.all([nutrition_api.foods.list(), nutrition_api.templates.list()]);
  store.foods = foods;
  store.templates = templates;
  store.library_loaded = true;
}

export async function load_nutrition_data(store, date = store.selected_date || nutrition_now(store.timezone).date, reload_library = true) {
  const request = ++store.request_id;
  try {
    const [logs, plans] = await Promise.all([
      nutrition_api.logs.list({ date }),
      nutrition_api.plans.list({ date }),
      (reload_library || !store.library_loaded) && load_library(store),
    ]);
    if (request !== store.request_id) return;
    store.selected_date = date;
    store.log_entries = logs.entries;
    store.meal_plans = plans;
    store.error = '';
  } catch (error) {
    if (request === store.request_id) store.error = error.message;
  }
}

function render_totals({ consumed, projected, has_upcoming }, future) {
  const labels = { calories: 'Calories', protein_g: 'Protein', carbs_g: 'Carbs', fat_g: 'Fat' };
  return Object.entries(labels).map(([key, label]) => {
    const unit = key === 'calories' ? '' : 'g';
    const amount = (totals) => format_nutrition_number(totals[key]) + unit;
    return `<div class="nutrition-total">
      <span>${label}</span>
      <strong>${amount(future ? projected : consumed)}</strong>
      ${future ? '<small>Planned</small>' : has_upcoming ? `<small>${amount(projected)} for the day</small>` : ''}
    </div>`;
  }).join('');
}

function render_meal(meal, time_format) {
  const { kind, id, title, items, status } = meal;
  const time = format_hhmm_for_user(meal.time, time_format) || 'No time';
  const subtitle = meal.meal_type === 'other' ? [] : [meal_type_label(meal.meal_type)];
  if (kind !== 'template') subtitle.push(meal_type_label(status));
  const foods = items.map((item) => `${item.serving_quantity} × ${item.food_name}`).join(' · ');
  return `<article class="nutrition-item ${status === 'skipped' ? 'is-skipped' : ''}" data-kind="${kind}" data-id="${id}">
    ${kind === 'template' ? '' : `<strong class="nutrition-time">${time}</strong>`}
    <div class="nutrition-description">
      <strong>${escape_html(title)}</strong>
      ${subtitle.length ? `<span>${escape_html(subtitle.join(' · '))}</span>` : ''}
      <span>${escape_html(foods)}</span>
      <small>${macro_line(item_totals(items))}</small>
      ${meal.notes ? `<p>${escape_html(meal.notes)}</p>` : ''}
    </div>
    <div class="nutrition-actions">
      ${kind === 'template' ? '<button class="button button-secondary" type="button" data-plan>Plan</button>' : ''}
      <button class="button button-ghost" type="button" data-edit>Edit</button>
      ${kind === 'plan' ? `<button class="button button-ghost" type="button" data-toggle>${status === 'skipped' ? 'Restore' : 'Skip'}</button>` : ''}
    </div>
  </article>`;
}

function render_foods(store) {
  const query = document.getElementById('nutrition-food-search').value.trim().toLowerCase();
  const foods = store.foods.filter((food) => food_label(food).toLowerCase().includes(query)
    || food.normalized_name?.includes(query) || food.normalized_brand?.includes(query));
  document.getElementById('nutrition-food-list').innerHTML = foods.map((food) => `
    <article class="nutrition-item" data-kind="food" data-id="${food.id}">
      <div class="nutrition-description">
        <strong>${escape_html(food_label(food))}</strong>
        <small>${macro_line(food)}</small>
      </div>
      <div class="nutrition-actions">
        <button class="button button-secondary" type="button" data-log>Log now</button>
        <button class="button button-ghost" type="button" data-archive>Archive</button>
      </div>
    </article>`).join('') || `<p class="finance-empty">${query ? 'No matching foods.' : 'No saved foods yet.'}</p>`;
}

function render_day(store) {
  clearTimeout(store.next_meal);
  const now = nutrition_now(store.timezone);
  const day = nutrition_day(store.meal_plans, store.log_entries, now);
  const future = store.selected_date > now.date;
  document.getElementById('nutrition-totals').innerHTML = render_totals(day, future);
  document.getElementById('nutrition-timeline').innerHTML = day.meals.map((meal) => render_meal(meal, store.time_format)).join('')
    || '<p class="finance-empty">No meals planned or logged for this day.</p>';

  // Update open totals at the next meal without polling or writing duplicate logs.
  if (!day.has_upcoming) return;
  const next = !future && day.meals.find((meal) => meal.status !== 'skipped' && meal.time > now.time);
  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const delay = (minutes(next?.time || '24:00') - minutes(now.time)) * 60000 - Date.now() % 60000;
  store.next_meal = setTimeout(() => render_day(store), delay + 50);
}

export function render_nutrition(store) {
  const date_input = document.getElementById('nutrition-date');
  if (!date_input) return;
  date_input.value = store.selected_date || nutrition_now(store.timezone).date;
  const status = document.getElementById('nutrition-status');
  status.textContent = store.error;
  status.classList.toggle('is-error', !!store.error);
  render_day(store);
  render_foods(store);
  document.getElementById('nutrition-templates').innerHTML = store.templates
    .map((meal) => render_meal({ ...meal, kind: 'template' }, store.time_format)).join('')
    || '<p class="finance-empty">Save foods together as a template to plan them again.</p>';
}

export async function refresh_nutrition(store, date) {
  document.getElementById('nutrition-status').textContent = 'Loading meals…';
  await load_nutrition_data(store, date, !date);
  render_nutrition(store);
}

export function wire_nutrition_controls(store, refresh_calendar) {
  const panel = document.getElementById('health-nutrition-panel');
  const today = () => nutrition_now(store.timezone).date;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && store.selected_date) render_day(store);
  });
  const selected = () => store.selected_date || today();
  const show_error = (error) => {
    store.error = error.message;
    render_nutrition(store);
  };

  async function after_save(dates) {
    const tasks = [];
    if (dates.length) tasks.push(refresh_calendar(dates));
    if (store.selected_date || !panel.hidden) tasks.push(refresh_nutrition(store, dates.at(-1)));
    try {
      await Promise.all(tasks);
    } catch (error) {
      window.alert(`Saved, but could not refresh the calendar. ${error.message}`);
    }
  }

  let opening = false;
  async function edit({ kind, id, date, template, food, record }) {
    if (opening || document.getElementById('nutrition-editor').open) return;
    opening = true;
    try {
      // Calendar rows are intentionally small. Fetch details only when opened.
      if (id && !record) {
        const rows = kind === 'plan' ? await nutrition_api.plans.list({ date }) : (await nutrition_api.logs.list({ date })).entries;
        record = rows.find((item) => item.id === id);
        if (!record) throw new Error('This entry has changed. Refresh the calendar and try again.');
      }
      if (!store.library_loaded) await load_library(store);
      open_nutrition_editor(store, { kind, date, record, template, food }, after_save);
    } catch (error) {
      window.alert(error.message);
    } finally {
      opening = false;
    }
  }

  document.getElementById('nutrition-refresh').onclick = () => refresh_nutrition(store);
  document.getElementById('nutrition-date-prev').onclick = () => refresh_nutrition(store, add_days(selected(), -1));
  document.getElementById('nutrition-date-next').onclick = () => refresh_nutrition(store, add_days(selected(), 1));
  document.getElementById('nutrition-date-today').onclick = () => refresh_nutrition(store, today());
  document.getElementById('nutrition-date').onchange = (event) => refresh_nutrition(store, event.target.value || selected());
  document.getElementById('nutrition-food-search').oninput = () => render_foods(store);
  document.getElementById('nutrition-food-form').onsubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    if (form.inert) return;
    form.inert = true;
    try {
      await nutrition_api.foods.create(Object.fromEntries(new FormData(form)));
      form.reset();
      document.getElementById('nutrition-add-food').open = false;
      document.getElementById('nutrition-food-search').value = '';
      await refresh_nutrition(store);
    } catch (error) {
      show_error(error);
    } finally {
      form.inert = false;
    }
  };

  panel.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const kind = button.dataset.new;
    if (kind) return edit({ kind, date: kind === 'plan' ? selected() : undefined });
    const row = button.closest('[data-kind]');
    if (!row) return;
    const records = { plan: store.meal_plans, log: store.log_entries, template: store.templates, food: store.foods };
    const record = records[row.dataset.kind].find((item) => item.id === Number(row.dataset.id));
    if (!record) return;
    if (button.hasAttribute('data-plan')) return edit({ kind: 'plan', date: selected(), template: record });
    if (button.hasAttribute('data-log')) return edit({ kind: 'log', food: record });
    if (button.hasAttribute('data-edit')) return edit({ kind: row.dataset.kind, date: selected(), record });
    button.disabled = true;
    try {
      if (button.hasAttribute('data-toggle')) {
        await nutrition_api.plans.update(record.id, { status: record.status === 'skipped' ? 'planned' : 'skipped' });
        await after_save([record.plan_date]);
      } else if (button.hasAttribute('data-archive') && window.confirm(`Archive ${record.name}? Existing meals will keep this food.`)) {
        await nutrition_api.foods.delete(record.id);
        await refresh_nutrition(store);
      }
    } catch (error) {
      show_error(error);
    } finally {
      button.disabled = false;
    }
  });
  return edit;
}
