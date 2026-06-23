import { nutrition_api } from './api.js';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack', 'other'];

function today_string() {
  const now = new Date();
  const tz_offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - tz_offset).toISOString().slice(0, 10);
}

function add_days(date_string, delta) {
  const date = new Date(`${date_string}T00:00:00`);
  date.setDate(date.getDate() + delta);
  return date.toISOString().slice(0, 10);
}

function escape_html(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function clean_form_value(value) {
  const text = String(value ?? '').trim();
  return text ? text : null;
}

function numeric_value(value, fallback = 0) {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  const number = Number(text);
  return Number.isFinite(number) ? number : fallback;
}

export function meal_type_label(meal_type) {
  return String(meal_type || 'other').replace(/^\w/, (letter) => letter.toUpperCase());
}

export function format_nutrition_number(value, digits = 1) {
  const number = Number(value || 0);
  if (Math.abs(number - Math.round(number)) < 0.05) {
    return String(Math.round(number));
  }
  return number.toFixed(digits);
}

export function nutrition_totals_summary(totals = {}) {
  return {
    calories: Number(totals.calories || 0),
    protein_g: Number(totals.protein_g || 0),
    carbs_g: Number(totals.carbs_g || 0),
    fat_g: Number(totals.fat_g || 0),
  };
}

function format_serving(item) {
  const quantity = format_nutrition_number(item.serving_quantity || 1);
  const unit = item.serving_unit ? ` ${item.serving_unit}` : '';
  return `${quantity}${unit}`;
}

function format_macro_line(item) {
  return `${format_nutrition_number(item.calories)} cal · P ${format_nutrition_number(item.protein_g)}g · C ${format_nutrition_number(item.carbs_g)}g · F ${format_nutrition_number(item.fat_g)}g`;
}

function food_option_label(food) {
  const brand = food.brand ? ` · ${food.brand}` : '';
  const serving = food.serving_amount ? ` (${format_nutrition_number(food.serving_amount)} ${food.serving_unit || 'serving'})` : '';
  return `${food.name}${brand}${serving}`;
}

function plan_item_totals(items = []) {
  return items.reduce((totals, item) => {
    totals.calories += Number(item.calories || 0);
    totals.protein_g += Number(item.protein_g || 0);
    totals.carbs_g += Number(item.carbs_g || 0);
    totals.fat_g += Number(item.fat_g || 0);
    return totals;
  }, { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
}

export function create_nutrition_store() {
  return {
    selected_date: today_string(),
    foods: [],
    log_entries: [],
    totals: nutrition_totals_summary(),
    meal_plans: [],
    food_query: '',
    is_loading: false,
    error: '',
    is_wired: false,
  };
}

export async function load_nutrition_data(store) {
  const [foods, logs_payload, plans] = await Promise.all([
    nutrition_api.foods.list({ q: store.food_query }),
    nutrition_api.logs.list({ date: store.selected_date }),
    nutrition_api.plans.list({ date: store.selected_date }),
  ]);
  store.foods = Array.isArray(foods) ? foods : [];
  store.log_entries = Array.isArray(logs_payload?.entries) ? logs_payload.entries : [];
  store.totals = nutrition_totals_summary(logs_payload?.totals);
  store.meal_plans = Array.isArray(plans) ? plans : [];
  store.error = '';
}

function render_totals(store) {
  const totals = nutrition_totals_summary(store.totals);
  return `
    <div class="nutrition-total">
      <span>Calories</span>
      <strong>${format_nutrition_number(totals.calories)}</strong>
    </div>
    <div class="nutrition-total">
      <span>Protein</span>
      <strong>${format_nutrition_number(totals.protein_g)}g</strong>
    </div>
    <div class="nutrition-total">
      <span>Carbs</span>
      <strong>${format_nutrition_number(totals.carbs_g)}g</strong>
    </div>
    <div class="nutrition-total">
      <span>Fat</span>
      <strong>${format_nutrition_number(totals.fat_g)}g</strong>
    </div>
  `;
}

function render_food_options(store) {
  return [
    '<option value="">Manual entry</option>',
    ...store.foods.map((food) => `<option value="${escape_html(food.id)}">${escape_html(food_option_label(food))}</option>`),
  ].join('');
}

function render_log_entries(store) {
  if (!store.log_entries.length) {
    return '<p class="finance-empty">No nutrition entries logged for this date.</p>';
  }
  return MEAL_TYPES.map((meal_type) => {
    const entries = store.log_entries.filter((entry) => entry.meal_type === meal_type);
    if (!entries.length) return '';
    return `
      <div class="nutrition-meal-group">
        <h5>${meal_type_label(meal_type)}</h5>
        ${entries.map((entry) => `
          <article class="nutrition-item">
            <div>
              <strong>${escape_html(entry.food_name)}</strong>
              <span>${escape_html(format_serving(entry))}</span>
              <small>${escape_html(format_macro_line(entry))}</small>
              ${entry.notes ? `<p>${escape_html(entry.notes)}</p>` : ''}
            </div>
            <button class="button button-danger" type="button" data-nutrition-delete-log="${escape_html(entry.id)}">Delete</button>
          </article>
        `).join('')}
      </div>
    `;
  }).join('');
}

function render_food_library(store) {
  if (!store.foods.length) {
    return '<p class="finance-empty">No saved foods yet.</p>';
  }
  return store.foods.map((food) => `
    <article class="nutrition-item nutrition-food-item">
      <div>
        <strong>${escape_html(food.name)}</strong>
        <span>${escape_html(food.brand || 'Food library')}</span>
        <small>${escape_html(format_macro_line(food))}</small>
      </div>
      <button class="button button-danger" type="button" data-nutrition-archive-food="${escape_html(food.id)}">Archive</button>
    </article>
  `).join('');
}

function render_meal_plans(store) {
  if (!store.meal_plans.length) {
    return '<p class="finance-empty">No planned meals for this date.</p>';
  }
  return store.meal_plans.map((plan) => {
    const totals = plan_item_totals(plan.items || []);
    const status_class = plan.status === 'eaten' ? 'is-eaten' : plan.status === 'skipped' ? 'is-skipped' : '';
    return `
      <article class="nutrition-plan ${status_class}">
        <div class="nutrition-plan__main">
          <div>
            <strong>${escape_html(plan.title)}</strong>
            <span>${escape_html(meal_type_label(plan.meal_type))} · ${escape_html(plan.status)} · ${(plan.items || []).length} item${(plan.items || []).length === 1 ? '' : 's'}</span>
            <small>${escape_html(format_macro_line(totals))}</small>
            ${plan.notes ? `<p>${escape_html(plan.notes)}</p>` : ''}
          </div>
          <div class="nutrition-plan__actions">
            <button class="button button-primary" type="button" data-nutrition-eat-plan="${escape_html(plan.id)}" ${plan.status === 'eaten' ? 'disabled' : ''}>Mark eaten</button>
            <button class="button button-secondary" type="button" data-nutrition-skip-plan="${escape_html(plan.id)}" ${plan.status === 'eaten' ? 'disabled' : ''}>Skip</button>
            <button class="button button-danger" type="button" data-nutrition-delete-plan="${escape_html(plan.id)}">Delete</button>
          </div>
        </div>
        ${(plan.items || []).length ? `
          <ul class="nutrition-plan__items">
            ${(plan.items || []).map((item) => `<li>${escape_html(item.food_name)} · ${escape_html(format_serving(item))} · ${escape_html(format_macro_line(item))}</li>`).join('')}
          </ul>
        ` : ''}
      </article>
    `;
  }).join('');
}

export function render_nutrition(store) {
  const date_input = document.getElementById('nutrition-date');
  if (!date_input) return;
  date_input.value = store.selected_date;

  const status = document.getElementById('nutrition-status');
  if (status) {
    status.textContent = store.error || (store.is_loading ? 'Loading nutrition data...' : '');
    status.classList.toggle('is-error', Boolean(store.error));
  }

  const totals = document.getElementById('nutrition-totals');
  if (totals) totals.innerHTML = render_totals(store);

  const food_options = render_food_options(store);
  const log_food_select = document.getElementById('nutrition-log-food-select');
  if (log_food_select) log_food_select.innerHTML = food_options;
  const plan_food_select = document.getElementById('nutrition-plan-item-food-select');
  if (plan_food_select) plan_food_select.innerHTML = food_options;

  const search = document.getElementById('nutrition-food-search');
  if (search && document.activeElement !== search) search.value = store.food_query;

  const log_list = document.getElementById('nutrition-log-list');
  if (log_list) log_list.innerHTML = render_log_entries(store);

  const food_list = document.getElementById('nutrition-food-list');
  if (food_list) food_list.innerHTML = render_food_library(store);

  const plan_list = document.getElementById('nutrition-plan-list');
  if (plan_list) plan_list.innerHTML = render_meal_plans(store);
}

function find_food(store, id) {
  return store.foods.find((food) => String(food.id) === String(id));
}

function fill_food_fields(prefix, food, quantity = 1) {
  const set = (id, value) => {
    const element = document.getElementById(`${prefix}-${id}`);
    if (element) element.value = value ?? '';
  };
  set(prefix.includes('plan') ? 'item-name' : 'food-name', food?.name || '');
  set(prefix.includes('plan') ? 'item-unit' : 'serving-unit', food?.serving_unit || '');
  set(prefix.includes('plan') ? 'item-calories' : 'calories', food ? format_nutrition_number(Number(food.calories || 0) * quantity) : 0);
  set(prefix.includes('plan') ? 'item-protein' : 'protein', food ? format_nutrition_number(Number(food.protein_g || 0) * quantity) : 0);
  set(prefix.includes('plan') ? 'item-carbs' : 'carbs', food ? format_nutrition_number(Number(food.carbs_g || 0) * quantity) : 0);
  set(prefix.includes('plan') ? 'item-fat' : 'fat', food ? format_nutrition_number(Number(food.fat_g || 0) * quantity) : 0);
}

function payload_from_log_form(store) {
  const food_select = document.getElementById('nutrition-log-food-select');
  const quantity = numeric_value(document.getElementById('nutrition-log-serving-quantity')?.value, 1);
  return {
    entry_date: store.selected_date,
    meal_type: document.getElementById('nutrition-log-meal-type')?.value || 'other',
    food_id: food_select?.value || undefined,
    food_name: clean_form_value(document.getElementById('nutrition-log-food-name')?.value),
    serving_quantity: quantity,
    serving_unit: clean_form_value(document.getElementById('nutrition-log-serving-unit')?.value),
    calories: numeric_value(document.getElementById('nutrition-log-calories')?.value),
    protein_g: numeric_value(document.getElementById('nutrition-log-protein')?.value),
    carbs_g: numeric_value(document.getElementById('nutrition-log-carbs')?.value),
    fat_g: numeric_value(document.getElementById('nutrition-log-fat')?.value),
    fiber_g: clean_form_value(document.getElementById('nutrition-log-fiber')?.value),
    sugar_g: clean_form_value(document.getElementById('nutrition-log-sugar')?.value),
    sodium_mg: clean_form_value(document.getElementById('nutrition-log-sodium')?.value),
    notes: clean_form_value(document.getElementById('nutrition-log-notes')?.value),
  };
}

function payload_from_food_form() {
  return {
    name: clean_form_value(document.getElementById('nutrition-food-name')?.value),
    brand: clean_form_value(document.getElementById('nutrition-food-brand')?.value),
    serving_amount: clean_form_value(document.getElementById('nutrition-food-serving-amount')?.value),
    serving_unit: clean_form_value(document.getElementById('nutrition-food-serving-unit')?.value),
    calories: numeric_value(document.getElementById('nutrition-food-calories')?.value),
    protein_g: numeric_value(document.getElementById('nutrition-food-protein')?.value),
    carbs_g: numeric_value(document.getElementById('nutrition-food-carbs')?.value),
    fat_g: numeric_value(document.getElementById('nutrition-food-fat')?.value),
    notes: clean_form_value(document.getElementById('nutrition-food-notes')?.value),
  };
}

function payload_from_plan_form(store) {
  const food_select = document.getElementById('nutrition-plan-item-food-select');
  return {
    plan_date: store.selected_date,
    meal_type: document.getElementById('nutrition-plan-meal-type')?.value || 'other',
    title: clean_form_value(document.getElementById('nutrition-plan-title')?.value),
    notes: clean_form_value(document.getElementById('nutrition-plan-notes')?.value),
    items: [{
      food_id: food_select?.value || undefined,
      food_name: clean_form_value(document.getElementById('nutrition-plan-item-name')?.value),
      serving_quantity: numeric_value(document.getElementById('nutrition-plan-item-quantity')?.value, 1),
      serving_unit: clean_form_value(document.getElementById('nutrition-plan-item-unit')?.value),
      calories: numeric_value(document.getElementById('nutrition-plan-item-calories')?.value),
      protein_g: numeric_value(document.getElementById('nutrition-plan-item-protein')?.value),
      carbs_g: numeric_value(document.getElementById('nutrition-plan-item-carbs')?.value),
      fat_g: numeric_value(document.getElementById('nutrition-plan-item-fat')?.value),
    }],
  };
}

async function run_nutrition_action(store, refresh, action) {
  store.error = '';
  store.is_loading = true;
  render_nutrition(store);
  try {
    await action();
    await refresh();
  } catch (error) {
    store.error = error.message || 'Nutrition action failed.';
    store.is_loading = false;
    render_nutrition(store);
  }
}

export function wire_nutrition_controls(store, refresh) {
  if (store.is_wired) return;
  store.is_wired = true;

  document.getElementById('nutrition-date-prev')?.addEventListener('click', () => {
    store.selected_date = add_days(store.selected_date, -1);
    run_nutrition_action(store, refresh, async () => {});
  });
  document.getElementById('nutrition-date-next')?.addEventListener('click', () => {
    store.selected_date = add_days(store.selected_date, 1);
    run_nutrition_action(store, refresh, async () => {});
  });
  document.getElementById('nutrition-date-today')?.addEventListener('click', () => {
    store.selected_date = today_string();
    run_nutrition_action(store, refresh, async () => {});
  });
  document.getElementById('nutrition-refresh')?.addEventListener('click', () => {
    run_nutrition_action(store, refresh, async () => {});
  });
  document.getElementById('nutrition-date')?.addEventListener('change', (event) => {
    if (event.target.value) {
      store.selected_date = event.target.value;
      run_nutrition_action(store, refresh, async () => {});
    }
  });

  document.getElementById('nutrition-food-search')?.addEventListener('input', (event) => {
    store.food_query = event.target.value;
    run_nutrition_action(store, refresh, async () => {});
  });

  document.getElementById('nutrition-log-food-select')?.addEventListener('change', (event) => {
    const food = find_food(store, event.target.value);
    fill_food_fields('nutrition-log', food, numeric_value(document.getElementById('nutrition-log-serving-quantity')?.value, 1));
  });
  document.getElementById('nutrition-log-serving-quantity')?.addEventListener('input', (event) => {
    const food = find_food(store, document.getElementById('nutrition-log-food-select')?.value);
    if (food) fill_food_fields('nutrition-log', food, numeric_value(event.target.value, 1));
  });

  document.getElementById('nutrition-plan-item-food-select')?.addEventListener('change', (event) => {
    const food = find_food(store, event.target.value);
    fill_food_fields('nutrition-plan', food, numeric_value(document.getElementById('nutrition-plan-item-quantity')?.value, 1));
  });
  document.getElementById('nutrition-plan-item-quantity')?.addEventListener('input', (event) => {
    const food = find_food(store, document.getElementById('nutrition-plan-item-food-select')?.value);
    if (food) fill_food_fields('nutrition-plan', food, numeric_value(event.target.value, 1));
  });

  document.getElementById('nutrition-log-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    run_nutrition_action(store, refresh, async () => {
      await nutrition_api.logs.create(payload_from_log_form(store));
      event.target.reset();
    });
  });

  document.getElementById('nutrition-food-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    run_nutrition_action(store, refresh, async () => {
      await nutrition_api.foods.create(payload_from_food_form());
      event.target.reset();
    });
  });

  document.getElementById('nutrition-plan-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    run_nutrition_action(store, refresh, async () => {
      await nutrition_api.plans.create(payload_from_plan_form(store));
      event.target.reset();
    });
  });

  document.getElementById('health-nutrition-panel')?.addEventListener('click', (event) => {
    const log_id = event.target.closest('[data-nutrition-delete-log]')?.dataset.nutritionDeleteLog;
    const food_id = event.target.closest('[data-nutrition-archive-food]')?.dataset.nutritionArchiveFood;
    const eat_plan_id = event.target.closest('[data-nutrition-eat-plan]')?.dataset.nutritionEatPlan;
    const skip_plan_id = event.target.closest('[data-nutrition-skip-plan]')?.dataset.nutritionSkipPlan;
    const delete_plan_id = event.target.closest('[data-nutrition-delete-plan]')?.dataset.nutritionDeletePlan;
    if (log_id) {
      run_nutrition_action(store, refresh, () => nutrition_api.logs.delete(log_id));
    } else if (food_id) {
      run_nutrition_action(store, refresh, () => nutrition_api.foods.delete(food_id));
    } else if (eat_plan_id) {
      run_nutrition_action(store, refresh, () => nutrition_api.plans.eat(eat_plan_id));
    } else if (skip_plan_id) {
      run_nutrition_action(store, refresh, () => nutrition_api.plans.update(skip_plan_id, { status: 'skipped' }));
    } else if (delete_plan_id) {
      run_nutrition_action(store, refresh, () => nutrition_api.plans.delete(delete_plan_id));
    }
  });
}
