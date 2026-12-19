import { nutrition_api } from './api.js';
import { format_hhmm_for_user, parse_time_input_to_hhmm } from './date_utils.js';
import { food_label, item_totals, macro_line, nutrition_now } from './nutrition_utils.js';

const nutrients = ['calories', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'sugar_g', 'sodium_mg'];

function portion_row(foods, item = {}) {
  const row = document.getElementById('nutrition-portion').content.firstElementChild.cloneNode(true);
  const fields = row.elements;
  const details = row.querySelector('details');
  const select = fields.food_id;
  select.add(new Option('Choose a food', ''));
  select.add(new Option('Enter manually', 'manual'));
  for (const food of foods) select.add(new Option(food_label(food), food.id));

  function fill(food, quantity = 1) {
    row.dataset.notes = food.food_name ? food.notes || '' : '';
    fields.food_name.value = food.food_name || food.name || '';
    fields.serving_unit.value = food.serving_unit || '';
    fields.serving_quantity.value = quantity;
    for (const key of nutrients) {
      // Stored snapshots contain totals. The editor always shows per-serving values.
      fields[key].value = food[key] == null ? '' : Number((food[key] / quantity).toPrecision(12));
    }
    details.open = select.value === 'manual';
    fields.food_name.required = details.open;
  }

  if (item.food_name) {
    if (item.food_id && !foods.some((food) => food.id === item.food_id)) {
      select.add(new Option(`${item.food_name} (archived)`, item.food_id));
    }
    select.value = item.food_id || 'manual';
    fill(item, item.serving_quantity);
  }
  select.onchange = () => {
    const food = foods.find((food) => food.id === Number(select.value));
    if (food) fill(food);
    else if (select.value && select.value !== 'manual') fill(item, item.serving_quantity);
    else fill({});
    if (select.value === 'manual') fields.food_name.focus();
  };
  row.addEventListener('invalid', (event) => {
    if (details.contains(event.target)) details.open = true;
  }, true);
  return row;
}

function read_portion(row) {
  const fields = row.elements;
  const serving_quantity = Number(fields.serving_quantity.value);
  const item = {
    food_id: Number(fields.food_id.value) || null,
    food_name: fields.food_name.value.trim(),
    notes: row.dataset.notes || null,
    serving_unit: fields.serving_unit.value.trim(),
    serving_quantity,
  };
  for (const key of nutrients) {
    const value = fields[key].value;
    const optional = ['fiber_g', 'sugar_g', 'sodium_mg'].includes(key);
    item[key] = optional && value === '' ? null : Number((Number(value) * serving_quantity).toPrecision(12));
  }
  return item;
}

function meal_name(items) {
  return items.map((item) => item.food_name).join(' + ').slice(0, 160);
}

export function open_nutrition_editor(store, { kind, date, record, template, food }, on_saved) {
  const dialog = document.getElementById('nutrition-editor');
  const form = dialog.querySelector('form');
  const fields = form.elements;
  const item_list = form.querySelector('[data-items]');
  const add = form.querySelector('[data-add]');
  const skip = form.querySelector('[data-skip]');
  const remove = form.querySelector('[data-delete]');
  const error = form.querySelector('[role="alert"]');
  const is_log = kind === 'log';
  const is_template = kind === 'template';
  const api = is_log ? nutrition_api.logs : is_template ? nutrition_api.templates : nutrition_api.plans;
  const now = nutrition_now(store.timezone);
  const skipped = record?.status === 'skipped';
  const new_action = is_log ? 'Log food' : is_template ? 'Save template' : 'Plan meal';
  const edit_title = is_log ? 'Edit food log' : is_template ? 'Edit meal template' : 'Edit this meal';

  form.reset();
  error.textContent = '';
  dialog.querySelector('h3').textContent = record ? edit_title : new_action;
  form.querySelector('[type="submit"]').textContent = record ? 'Save changes' : new_action;
  form.querySelector('[data-title]').hidden = is_log;
  fields.title.required = is_template;
  fields.title.placeholder = is_template ? 'Meal name' : 'Use food names';
  form.querySelector('[data-schedule]').hidden = is_template;
  fields.date.disabled = fields.time.disabled = is_template;
  fields.date.value = date || now.date;
  fields.time.value = format_hhmm_for_user(record?.entry_time || record?.plan_time || now.time, store.time_format);
  form.querySelector('[data-template]').hidden = kind !== 'plan' || !!record || !store.templates.length;
  fields.template.replaceChildren(new Option('Choose foods individually', ''));
  for (const meal of store.templates) fields.template.add(new Option(meal.title, meal.id));
  fields.template.value = template?.id || '';
  const hint = form.querySelector('[data-hint]');
  hint.textContent = '';
  if (is_template && record) hint.textContent = 'Existing plans keep their original foods.';
  if (kind === 'plan' && record) hint.textContent = 'Changes affect only this meal.';
  add.hidden = is_log;
  remove.hidden = !record;
  skip.hidden = !record || kind !== 'plan';
  skip.textContent = skipped ? 'Restore meal' : 'Skip meal';

  function portions() {
    return Array.from(item_list.children, read_portion);
  }

  function update_totals() {
    form.querySelector('output').textContent = macro_line(item_totals(portions()));
    for (const row of item_list.children) row.querySelector('[data-remove]').hidden = item_list.childElementCount === 1;
  }

  function add_portion(item) {
    const row = portion_row(store.foods, item);
    item_list.append(row);
    row.querySelector('[data-remove]').onclick = () => {
      row.remove();
      update_totals();
    };
    return row;
  }

  function populate(meal = {}) {
    fields.title.value = meal.title || '';
    fields.notes.value = meal.notes || '';
    fields.meal_type.value = meal.meal_type || 'other';
    item_list.replaceChildren();
    if (is_log && record) add_portion(record);
    else if (food) add_portion({ ...food, food_name: food.name, food_id: food.id, serving_quantity: 1 });
    else if (meal.items?.length) meal.items.forEach(add_portion);
    else add_portion();
    update_totals();
  }

  populate(record || template);
  fields.template.onchange = () => {
    const selected = store.templates.find((meal) => meal.id === Number(fields.template.value));
    populate(selected);
  };
  add.onclick = () => {
    add_portion().elements.food_id.focus();
    update_totals();
  };
  item_list.oninput = item_list.onchange = update_totals;

  function payload() {
    const time = parse_time_input_to_hhmm(fields.time.value);
    if (!is_template && !time) throw new Error('Enter a time like 3 PM or 15:00.');
    const items = portions();
    if (items.some((item) => !item.food_name)) throw new Error('Enter a name for each food.');
    const common = { meal_type: fields.meal_type.value, notes: fields.notes.value.trim() };
    if (is_log) return { ...items[0], ...common, entry_date: fields.date.value, entry_time: time };
    let title = fields.title.value.trim();
    if (!is_template && (!title || (record && title === meal_name(record.items)))) title = meal_name(items);
    const meal = { ...common, title, items };
    return is_template ? meal : { ...meal, plan_date: fields.date.value, plan_time: time };
  }

  async function save(action) {
    if (form.inert) return;
    error.textContent = '';
    form.inert = true;
    try {
      const result = await action();
      dialog.close();
      on_saved(is_template ? [] : [date, result.plan_date || result.entry_date].filter(Boolean));
    } catch (err) {
      error.textContent = err.message;
      error.scrollIntoView({ block: 'nearest' });
    } finally {
      form.inert = false;
    }
  }

  form.onsubmit = (event) => {
    event.preventDefault();
    save(() => record ? api.update(record.id, payload()) : api.create(payload()));
  };
  skip.onclick = () => save(() => api.update(record.id, { status: skipped ? 'planned' : 'skipped' }));
  remove.onclick = () => {
    if (window.confirm(is_template ? 'Delete this template? Scheduled meals will stay on the calendar.' : 'Delete this entry?')) {
      save(() => api.delete(record.id));
    }
  };
  dialog.oncancel = (event) => { if (form.inert) event.preventDefault(); };
  for (const button of dialog.querySelectorAll('[data-close]')) button.onclick = () => { if (!form.inert) dialog.close(); };
  dialog.showModal();
  dialog.scrollTop = 0;
  (is_log ? item_list.firstElementChild.elements.food_id : is_template ? fields.title : fields.time).focus();
}
