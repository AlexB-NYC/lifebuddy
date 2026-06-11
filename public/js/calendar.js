import { calendar_api } from './api.js';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DEFAULT_CALENDAR_LOCATION = 'Home';

function pad2(value) {
  return String(value).padStart(2, '0');
}

function month_key(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function add_months(month, offset) {
  return new Date(month.getFullYear(), month.getMonth() + offset, 1);
}

function date_string(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function first_day_of_month(month) {
  return date_string(new Date(month.getFullYear(), month.getMonth(), 1));
}

function last_day_of_month(month) {
  return date_string(new Date(month.getFullYear(), month.getMonth() + 1, 0));
}

function clean_location(location) {
  return String(location || '').trim();
}

function hash_string(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

export function location_color(location) {
  const clean = clean_location(location);
  if (!clean) {
    return {
      background: 'rgba(202, 216, 237, .05)',
      border: 'rgba(202, 216, 237, .14)',
      accent: 'rgba(156, 174, 200, .9)',
      is_neutral: true,
    };
  }

  const hue = hash_string(clean.toLowerCase()) % 360;
  return {
    background: `hsl(${hue} 42% 18% / .72)`,
    border: `hsl(${hue} 55% 45% / .55)`,
    accent: `hsl(${hue} 80% 74%)`,
    is_neutral: false,
  };
}

export function calendar_range_for_months(first_month, last_month) {
  return {
    start: first_day_of_month(first_month),
    end: last_day_of_month(last_month),
  };
}

export function display_location_for_day(day) {
  return clean_location(day?.location) || DEFAULT_CALENDAR_LOCATION;
}

export function get_scroll_container() {
  if (typeof document === 'undefined') return null;
  return document.querySelector('.main') || document.documentElement;
}

export function should_extend_scroll_bottom({ scroll_top, client_height, scroll_height }) {
  return scroll_top + client_height > scroll_height - client_height;
}

export function should_extend_scroll_top({ scroll_top, client_height }) {
  return scroll_top < client_height * 0.5;
}

function entries_by_kind(day, kind) {
  return (day?.entries || []).filter((entry) => entry.kind === kind);
}

export function day_detail_sections(day = {}) {
  return [
    { id: 'location', title: 'Location', items: [display_location_for_day(day)], empty: false },
    { id: 'activities', title: 'Activities', items: entries_by_kind(day, 'activity'), empty_text: 'No activities yet' },
    { id: 'travel', title: 'Travel / Transport', items: entries_by_kind(day, 'transport'), empty_text: 'No travel yet' },
    { id: 'stay', title: 'Stay / Lodging', items: day.lodging ? [day.lodging] : entries_by_kind(day, 'lodging'), empty_text: 'No stay yet' },
    { id: 'todos', title: 'Todos', items: day.todos || [], empty_text: 'No todos for this day' },
    { id: 'notes', title: 'Notes', items: day.notes ? [day.notes] : [], empty_text: 'No notes yet' },
    { id: 'finance', title: 'Finance / Budget', items: [], empty_text: 'Not active yet', future: true },
    { id: 'bookings', title: 'Bookings / Confirmations', items: [], empty_text: 'Not active yet', future: true },
  ];
}

function transport_label(entry) {
  const mode = String(entry.mode || entry.kind || 'transport').toLowerCase();
  if (mode === 'flight') return 'Flight';
  if (mode === 'train') return 'Train';
  if (mode === 'bus') return 'Bus';
  if (mode === 'ferry') return 'Ferry';
  if (mode === 'car') return 'Drive';
  return 'Transport';
}

function entry_snippet(entry) {
  if (entry.kind === 'transport') {
    const route = [entry.origin, entry.destination].filter(Boolean).join(' -> ');
    const time = [entry.start_time, entry.end_time].filter(Boolean).join('-');
    return [transport_label(entry), time, route || entry.title].filter(Boolean).join(' ');
  }
  if (entry.kind === 'lodging') return `Stay: ${entry.title}`;
  return entry.start_time ? `${entry.start_time} ${entry.title}` : entry.title;
}

function todo_snippet(todo) {
  const marker = todo.completed ? '[x]' : '[ ]';
  return `${marker} ${todo.title || todo.name || 'Todo'}`;
}

function month_title(month) {
  return `${MONTH_NAMES[month.getMonth()]} ${month.getFullYear()}`;
}

function set_status(message) {
  const status = document.getElementById('calendar-status');
  if (status) status.textContent = message || '';
}

export function create_calendar_store() {
  const today = new Date();
  const current = new Date(today.getFullYear(), today.getMonth(), 1);
  return {
    first_month: add_months(current, -1),
    last_month: add_months(current, 1),
    day_data_by_date: new Map(),
    loaded_months: new Set(),
    is_loading: false,
    initialized: false,
    selected_day: null,
  };
}

function create_day_cell(day, month) {
  const cell_date = new Date(month.getFullYear(), month.getMonth(), day);
  const iso = date_string(cell_date);
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.className = 'calendar-day';
  cell.dataset.date = iso;
  cell.setAttribute('aria-label', `Open calendar details for ${iso}`);
  if (iso === date_string(new Date())) cell.classList.add('calendar-day--today');
  cell.innerHTML = `<span class="calendar-day__number">${day}</span><div class="calendar-day__body"></div>`;
  return cell;
}

function has_day_content(day) {
  return !!(day?.location || day?.lodging || day?.notes || day?.entries?.length || day?.todos?.length);
}

function render_month(month) {
  const block = document.createElement('section');
  block.className = 'calendar-month';
  block.dataset.month = month_key(month);

  const title = document.createElement('h4');
  title.className = 'calendar-month__title';
  title.textContent = month_title(month);
  block.appendChild(title);

  const grid = document.createElement('div');
  grid.className = 'calendar-grid';
  WEEKDAY_LABELS.forEach((label) => {
    const weekday = document.createElement('div');
    weekday.className = 'calendar-weekday';
    weekday.textContent = label;
    grid.appendChild(weekday);
  });

  const first_weekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  for (let index = 0; index < first_weekday; index += 1) {
    const empty = document.createElement('div');
    empty.className = 'calendar-day calendar-day--empty';
    grid.appendChild(empty);
  }

  const last_day = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let day = 1; day <= last_day; day += 1) grid.appendChild(create_day_cell(day, month));

  block.appendChild(grid);
  return block;
}

function apply_day_data(container, store) {
  container.querySelectorAll('.calendar-day[data-date]').forEach((cell) => {
    const data = store.day_data_by_date.get(cell.dataset.date);
    const body = cell.querySelector('.calendar-day__body');
    body.innerHTML = '';
    const colors = location_color(data?.location);
    cell.style.setProperty('--calendar-day-bg', colors.background);
    cell.style.setProperty('--calendar-day-border', colors.border);
    cell.style.setProperty('--calendar-day-accent', colors.accent);
    cell.classList.toggle('calendar-day--has-location', !!data?.location);
    cell.classList.toggle('calendar-day--has-data', !!data);

    if (!data) return;

    if (data.location) {
      const location = document.createElement('span');
      location.className = 'calendar-day__location';
      location.textContent = data.location;
      body.appendChild(location);
    }

    const snippets = [];
    (data.entries || []).slice(0, 3).forEach((entry) => snippets.push({ text: entry_snippet(entry), className: `calendar-line calendar-line--${entry.kind}` }));
    (data.todos || []).slice(0, 3).forEach((todo) => snippets.push({
      text: todo_snippet(todo),
      className: `calendar-line calendar-line--todo ${todo.completed ? 'calendar-line--completed' : ''}`,
    }));

    const visible_snippets = snippets.slice(0, 5);
    visible_snippets.forEach((snippet) => {
      const line = document.createElement('span');
      line.className = snippet.className;
      line.textContent = snippet.text;
      body.appendChild(line);
    });

    const hidden_count = (data.entries || []).length + (data.todos || []).length - visible_snippets.length;
    if (hidden_count > 0) {
      const more = document.createElement('span');
      more.className = 'calendar-line calendar-line--more';
      more.textContent = `+${hidden_count} more`;
      body.appendChild(more);
    }
  });
}

async function fetch_month_range(store, first_month, last_month) {
  const months = [];
  let cursor = new Date(first_month);
  while (cursor <= last_month) {
    const key = month_key(cursor);
    if (!store.loaded_months.has(key)) months.push(new Date(cursor));
    cursor = add_months(cursor, 1);
  }
  if (!months.length) return;

  const range = calendar_range_for_months(months[0], months[months.length - 1]);
  const payload = await calendar_api.list_range(range.start, range.end);
  (payload.days || []).forEach((day) => store.day_data_by_date.set(day.date, day));
  months.forEach((month) => store.loaded_months.add(month_key(month)));
}

function store_refreshed_day(store, day) {
  if (has_day_content(day)) store.day_data_by_date.set(day.date, day);
  else store.day_data_by_date.delete(day.date);
  store.selected_day = day;
}

function render_months(container, store) {
  container.innerHTML = '';
  let cursor = new Date(store.first_month);
  while (cursor <= store.last_month) {
    container.appendChild(render_month(cursor));
    cursor = add_months(cursor, 1);
  }
  apply_day_data(container, store);
}

function scroll_to_container_position(scroll_container, top) {
  if (!scroll_container) return;
  if (typeof scroll_container.scrollTo === 'function') {
    scroll_container.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    return;
  }
  scroll_container.scrollTop = Math.max(0, top);
}

function update_current_month(container, scroll_container = get_scroll_container()) {
  const display = document.getElementById('calendar-current-month');
  if (!display || !container || container.hidden) return;

  const scroll_container_top = scroll_container?.getBoundingClientRect?.().top || 0;
  const header_offset = scroll_container_top + 90;
  let current = '';
  let best_top = -Infinity;
  container.querySelectorAll('.calendar-month').forEach((month) => {
    const top = month.getBoundingClientRect().top;
    if (top <= header_offset && top > best_top) {
      best_top = top;
      current = month.querySelector('.calendar-month__title')?.textContent || '';
    }
  });
  if (!current) current = container.querySelector('.calendar-month__title')?.textContent || '';
  display.textContent = current;
}

function scroll_to_today(container, scroll_container = get_scroll_container()) {
  const today = container.querySelector('.calendar-day--today');
  if (!today || !scroll_container) return;
  const scroll_container_top = scroll_container.getBoundingClientRect?.().top || 0;
  const top = scroll_container.scrollTop + today.getBoundingClientRect().top - scroll_container_top - 150;
  scroll_to_container_position(scroll_container, top);
  update_current_month(container, scroll_container);
}

async function append_months(container, store, count = 2) {
  if (store.is_loading) return;
  store.is_loading = true;
  set_status('Loading more months...');
  const old_last = store.last_month;
  store.last_month = add_months(store.last_month, count);
  try {
    await fetch_month_range(store, add_months(old_last, 1), store.last_month);
    for (let index = 1; index <= count; index += 1) container.appendChild(render_month(add_months(old_last, index)));
    apply_day_data(container, store);
    set_status('');
  } catch (error) {
    set_status(error.message);
  } finally {
    store.is_loading = false;
  }
}

async function prepend_months(container, store, count = 2, scroll_container = get_scroll_container()) {
  if (store.is_loading) return;
  store.is_loading = true;
  set_status('Loading earlier months...');
  const anchor = container.firstElementChild;
  const anchor_top = anchor?.getBoundingClientRect().top || 0;
  const old_first = store.first_month;
  store.first_month = add_months(store.first_month, -count);
  try {
    await fetch_month_range(store, store.first_month, add_months(old_first, -1));
    for (let index = count; index >= 1; index -= 1) {
      container.insertBefore(render_month(add_months(old_first, -index)), container.firstChild);
    }
    apply_day_data(container, store);
    if (anchor && scroll_container) {
      const next_top = anchor.getBoundingClientRect().top;
      scroll_container.scrollTop += next_top - anchor_top;
    }
    set_status('');
  } catch (error) {
    set_status(error.message);
  } finally {
    store.is_loading = false;
  }
}

function should_extend_bottom(scroll_container = get_scroll_container()) {
  if (!scroll_container) return false;
  return should_extend_scroll_bottom({
    scroll_top: scroll_container.scrollTop,
    client_height: scroll_container.clientHeight,
    scroll_height: scroll_container.scrollHeight,
  });
}

function should_extend_top(scroll_container = get_scroll_container()) {
  if (!scroll_container) return false;
  return should_extend_scroll_top({
    scroll_top: scroll_container.scrollTop,
    client_height: scroll_container.clientHeight,
  });
}

function section_shell(id, title, action_label = null) {
  const section = document.createElement('section');
  section.className = 'calendar-detail-section';
  section.dataset.section = id;

  const header = document.createElement('div');
  header.className = 'calendar-detail-section__head';
  const heading = document.createElement('h4');
  heading.textContent = title;
  header.appendChild(heading);
  if (action_label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-detail-action';
    button.dataset.calendarAction = id;
    button.textContent = action_label;
    header.appendChild(button);
  }
  section.appendChild(header);

  const body = document.createElement('div');
  body.className = 'calendar-detail-section__body';
  section.appendChild(body);
  return { section, body };
}

function add_empty(body, text) {
  const empty = document.createElement('p');
  empty.className = 'calendar-detail-empty';
  empty.textContent = text;
  body.appendChild(empty);
}

function add_lines(body, items, formatter) {
  if (!items.length) return;
  const list = document.createElement('ul');
  list.className = 'calendar-detail-list';
  items.forEach((item) => {
    const line = document.createElement('li');
    line.textContent = formatter(item);
    list.appendChild(line);
  });
  body.appendChild(list);
}

function render_day_detail_body(day) {
  const fragment = document.createDocumentFragment();
  const title = document.getElementById('calendar-day-modal-title');
  if (title) title.textContent = day.date;

  const location = section_shell('location', 'Location', 'Set location');
  const location_text = document.createElement('p');
  location_text.className = day.location ? 'calendar-detail-location' : 'calendar-detail-location calendar-detail-location--default';
  location_text.textContent = display_location_for_day(day);
  location.body.appendChild(location_text);
  if (!day.location) {
    const note = document.createElement('p');
    note.className = 'calendar-detail-hint';
    note.textContent = 'Default location until a location is saved.';
    location.body.appendChild(note);
  }
  fragment.appendChild(location.section);

  const activities = section_shell('activity', 'Activities', 'Add activity');
  add_lines(activities.body, entries_by_kind(day, 'activity'), entry_snippet);
  if (!entries_by_kind(day, 'activity').length) add_empty(activities.body, 'No activities yet');
  fragment.appendChild(activities.section);

  const travel = section_shell('transport', 'Travel / Transport', 'Add travel');
  add_lines(travel.body, entries_by_kind(day, 'transport'), entry_snippet);
  if (!entries_by_kind(day, 'transport').length) add_empty(travel.body, 'No travel yet');
  fragment.appendChild(travel.section);

  const stay = section_shell('lodging', 'Stay / Lodging', 'Add stay');
  const stays = day.lodging ? [day.lodging] : entries_by_kind(day, 'lodging');
  add_lines(stay.body, stays, (item) => item.title || [item.name, item.type].filter(Boolean).join(' - '));
  if (!stays.length) add_empty(stay.body, 'No stay yet');
  fragment.appendChild(stay.section);

  const todos = section_shell('todos', 'Todos');
  add_lines(todos.body, day.todos || [], todo_snippet);
  if (!day.todos?.length) add_empty(todos.body, 'No todos for this day');
  fragment.appendChild(todos.section);

  const notes = section_shell('note', 'Notes', 'Add note');
  if (day.notes) {
    const note = document.createElement('p');
    note.className = 'calendar-detail-note';
    note.textContent = day.notes;
    notes.body.appendChild(note);
  } else {
    add_empty(notes.body, 'No notes yet');
  }
  fragment.appendChild(notes.section);

  ['Finance / Budget', 'Bookings / Confirmations'].forEach((future_title) => {
    const future = section_shell('future', future_title);
    future.section.classList.add('calendar-detail-section--future');
    add_empty(future.body, 'Not active yet');
    fragment.appendChild(future.section);
  });

  return fragment;
}

function close_day_modal() {
  const modal = document.getElementById('calendar-day-modal');
  if (!modal) return;
  modal.hidden = true;
  document.body.classList.remove('has-open-modal');
}

function open_day_modal_with_day(day) {
  const modal = document.getElementById('calendar-day-modal');
  const body = document.getElementById('calendar-day-modal-body');
  if (!modal || !body) return;
  body.innerHTML = '';
  body.appendChild(render_day_detail_body(day));
  modal.hidden = false;
  document.body.classList.add('has-open-modal');
  modal.querySelector('.modal-close')?.focus();
}

async function open_day_modal(store, date) {
  set_status('Loading day...');
  const day = await calendar_api.get_day(date);
  store_refreshed_day(store, day);
  open_day_modal_with_day(day);
  set_status('');
}

function action_form(action, day) {
  const form = document.createElement('form');
  form.className = 'calendar-inline-form';
  form.dataset.calendarForm = action;
  form.innerHTML = {
    location: `
      <label>Location <input name="location" maxlength="120" placeholder="Home"></label>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Save</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
    activity: `
      <label>Title <input name="title" required maxlength="160" placeholder="Activity"></label>
      <div class="todo-form__row"><label>Start <input name="start_time" placeholder="09:00"></label><label>End <input name="end_time" placeholder="10:30"></label></div>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Add activity</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
    transport: `
      <label>Mode <input name="mode" maxlength="80" placeholder="flight, train, bus"></label>
      <div class="todo-form__row"><label>Origin <input name="origin" maxlength="120"></label><label>Destination <input name="destination" maxlength="120"></label></div>
      <div class="todo-form__row"><label>Departure <input name="start_time" placeholder="09:00"></label><label>Arrival <input name="end_time" placeholder="11:30"></label></div>
      <label>Title <input name="title" maxlength="160" placeholder="Optional"></label>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Add travel</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
    lodging: `
      <label>Stay name <input name="title" required maxlength="160" placeholder="Hotel or lodging"></label>
      <label>Type <input name="lodging_type" maxlength="80" placeholder="hotel, apartment, guest room"></label>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Add stay</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
    note: `
      <label>Note <textarea name="notes" required rows="3" maxlength="1000" placeholder="Add a note"></textarea></label>
      <div class="calendar-inline-form__actions"><button class="btn-primary" type="submit">Add note</button><button class="btn-subtle" type="button" data-calendar-cancel>Cancel</button></div>
    `,
  }[action];
  return form;
}

function form_value(form, name) {
  return String(new FormData(form).get(name) || '').trim();
}

async function submit_day_form(store, form) {
  const action = form.dataset.calendarForm;
  const day = store.selected_day;
  if (!day) return;
  let updated;

  if (action === 'location') {
    updated = await calendar_api.update_day(day.date, { location: form_value(form, 'location') });
  } else if (action === 'note') {
    const next_note = [day.notes, form_value(form, 'notes')].filter(Boolean).join('\n');
    updated = await calendar_api.update_day(day.date, { notes: next_note });
  } else if (action === 'activity') {
    updated = await calendar_api.create_entry({
      date: day.date,
      kind: 'activity',
      title: form_value(form, 'title'),
      start_time: form_value(form, 'start_time') || null,
      end_time: form_value(form, 'end_time') || null,
    });
  } else if (action === 'transport') {
    updated = await calendar_api.create_entry({
      date: day.date,
      kind: 'transport',
      title: form_value(form, 'title') || null,
      mode: form_value(form, 'mode') || null,
      origin: form_value(form, 'origin') || null,
      destination: form_value(form, 'destination') || null,
      start_time: form_value(form, 'start_time') || null,
      end_time: form_value(form, 'end_time') || null,
    });
  } else if (action === 'lodging') {
    updated = await calendar_api.create_entry({
      date: day.date,
      kind: 'lodging',
      title: form_value(form, 'title'),
      lodging_type: form_value(form, 'lodging_type') || null,
    });
  }

  if (!updated) return;
  const container = document.getElementById('calendar-container');
  store_refreshed_day(store, updated);
  if (container) apply_day_data(container, store);
  open_day_modal_with_day(updated);
}

function wire_day_modal(store) {
  const modal = document.getElementById('calendar-day-modal');
  const close = document.getElementById('close-calendar-day-modal');
  const body = document.getElementById('calendar-day-modal-body');
  close?.addEventListener('click', close_day_modal);
  modal?.addEventListener('click', (event) => {
    if (event.target === modal) close_day_modal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modal && !modal.hidden) close_day_modal();
  });
  body?.addEventListener('click', (event) => {
    const action = event.target.closest('[data-calendar-action]')?.dataset.calendarAction;
    if (action) {
      const section = event.target.closest('.calendar-detail-section');
      section.querySelector('.calendar-inline-form')?.remove();
      const form = action_form(action, store.selected_day || {});
      section.appendChild(form);
      form.querySelector('input, textarea')?.focus();
      return;
    }
    if (event.target.closest('[data-calendar-cancel]')) {
      event.target.closest('.calendar-inline-form')?.remove();
    }
  });
  body?.addEventListener('submit', async (event) => {
    const form = event.target.closest('.calendar-inline-form');
    if (!form) return;
    event.preventDefault();
    set_status('Saving calendar day...');
    try {
      await submit_day_form(store, form);
      set_status('');
    } catch (error) {
      set_status(error.message);
    }
  });
}

export async function initialize_calendar_view(store = create_calendar_store()) {
  const container = document.getElementById('calendar-container');
  if (!container || store.initialized) return store;
  const scroll_container = get_scroll_container();

  set_status('Loading calendar...');
  render_months(container, store);
  await fetch_month_range(store, store.first_month, store.last_month);
  apply_day_data(container, store);
  set_status('');
  store.initialized = true;
  window.setTimeout(() => scroll_to_today(container, scroll_container), 0);
  wire_day_modal(store);
  container.addEventListener('click', (event) => {
    const day = event.target.closest('.calendar-day[data-date]');
    if (!day) return;
    open_day_modal(store, day.dataset.date).catch((error) => set_status(error.message));
  });

  scroll_container?.addEventListener('scroll', () => {
    if (document.getElementById('calendar-view')?.hidden) return;
    update_current_month(container, scroll_container);
    if (should_extend_top(scroll_container)) prepend_months(container, store, 2, scroll_container);
    if (should_extend_bottom(scroll_container)) append_months(container, store);
  }, { passive: true });

  return store;
}

export function refresh_calendar_view(store) {
  const container = document.getElementById('calendar-container');
  if (!container || !store?.initialized) return;
  apply_day_data(container, store);
  update_current_month(container);
}

export async function reload_calendar_data(store) {
  const container = document.getElementById('calendar-container');
  if (!container || !store?.initialized) return;
  store.loaded_months.clear();
  store.day_data_by_date.clear();
  set_status('Refreshing calendar...');
  await fetch_month_range(store, store.first_month, store.last_month);
  apply_day_data(container, store);
  update_current_month(container);
  set_status('');
}
