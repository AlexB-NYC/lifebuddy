import { work_api } from './api.js';
import { setup_modal } from './modal.js';
import { format_hhmm_for_user, parse_time_input_to_hhmm } from './date_utils.js';

let work_time_format = 'ampm';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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

function weekday_for_date(date) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).getDay();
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

function set_status(message) {
  const status = document.getElementById('work-status');
  if (status) status.textContent = message || '';
}

function set_shift_message(message) {
  const status = document.getElementById('work-shift-form-message');
  if (status) status.textContent = message || '';
}

function set_default_ranges(store) {
  const today = today_string();
  const [year, month] = today.split('-');
  store.start_date = `${year}-${month}-01`;
  store.end_date = add_days(today, 60);
}

export function normalize_work_weekdays_input(value) {
  if (value === undefined || value === null || value === '') return [];
  let raw = value;
  if (typeof value === 'string') {
    try {
      raw = JSON.parse(value);
    } catch {
      raw = value.split(',');
    }
  }
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))]
    .sort((left, right) => left - right);
}

export function work_shift_label(shift = {}) {
  const shift_data = shift || {};
  const time = [format_hhmm_for_user(shift_data.start_time, work_time_format) || shift_data.start_time, format_hhmm_for_user(shift_data.end_time, work_time_format) || shift_data.end_time].filter(Boolean).join('-');
  const employer = shift_data.employer_name || shift_data.employer?.name || 'Work';
  const job_title = effective_shift_job_title(shift_data);
  return [time, [employer, job_title].filter(Boolean).join(' - ')].filter(Boolean).join(' ');
}

export function expand_work_template_for_ui(template, start_date, end_date, limit = 24) {
  const rows = [];
  const weekdays = new Set(normalize_work_weekdays_input(template.weekdays));
  if (!template.start_date || !weekdays.size) return rows;
  const skips = new Set(template.skips || []);
  const first = start_date > template.start_date ? start_date : template.start_date;
  const last = template.end_date && template.end_date < end_date ? template.end_date : end_date;
  if (first > last) return rows;
  for (let date = first; date <= last && rows.length < limit; date = add_days(date, 1)) {
    if (!weekdays.has(weekday_for_date(date))) continue;
    rows.push({ date, skipped: skips.has(date) });
  }
  return rows;
}

export function create_work_store() {
  const store = {
    employers: [],
    templates: [],
    occurrences: [],
    is_loading: false,
    initialized: false,
    start_date: null,
    end_date: null,
    editing_employer_id: null,
    editing_shift_id: null,
    shift_job_title_is_manual: false,
    show_archived_shifts: false,
  };
  set_default_ranges(store);
  return store;
}

export async function load_work_data(store) {
  if (!store.start_date || !store.end_date) set_default_ranges(store);
  store.is_loading = true;
  set_status('Loading work...');
  const [employers, shifts] = await Promise.all([
    work_api.employers.list(),
    work_api.shifts.list(store.start_date, store.end_date, { include_archived: store.show_archived_shifts }),
  ]);
  store.employers = employers || [];
  store.templates = shifts?.templates || [];
  store.occurrences = shifts?.occurrences || [];
  store.is_loading = false;
  store.initialized = true;
  set_status('');
}

function employer_name(store, employer_id) {
  return store.employers.find((employer) => employer.id === employer_id)?.name || 'Employer';
}

function employer_job_title(store, employer_id) {
  return store.employers.find((employer) => employer.id === employer_id)?.job_title || '';
}

export function effective_shift_job_title(template = {}) {
  const template_data = template || {};
  return template_data.effective_job_title
    || template_data.job_title
    || template_data.job_title_override
    || template_data.title
    || '';
}

export function has_shift_job_title_override(template = {}) {
  const template_data = template || {};
  return !!(template_data.job_title_override || template_data.title);
}

function render_employers(store) {
  const list = document.getElementById('work-employer-list');
  if (!list) return;
  if (!store.employers.length) {
    list.innerHTML = '<p class="finance-empty">No employers yet.</p>';
    return;
  }
  list.innerHTML = '';
  store.employers.forEach((employer) => {
    const item = document.createElement('article');
    item.className = 'work-employer finance-account';
    item.innerHTML = `
      <div>
        <strong>${escape_html(employer.name)}</strong>
        ${employer.job_title ? `<span>${escape_html(employer.job_title)}</span>` : ''}
        <span>${escape_html(employer.location || 'No location')}</span>
        ${employer.notes ? `<span>${escape_html(employer.notes)}</span>` : ''}
      </div>
      <div class="finance-account__actions">
        <button class="btn-subtle" type="button" data-work-edit-employer="${escape_html(employer.id)}">Edit</button>
        <button class="btn-subtle btn-danger" type="button" data-work-delete-employer="${escape_html(employer.id)}">Archive</button>
      </div>
    `;
    list.appendChild(item);
  });
}

function render_employer_select(store) {
  const select = document.getElementById('work-shift-employer');
  if (!select) return;
  const current = select.value;
  select.innerHTML = '';
  store.employers.forEach((employer) => {
    const option = document.createElement('option');
    option.value = employer.id;
    option.textContent = employer.name;
    select.appendChild(option);
  });
  select.value = current || select.options[0]?.value || '';
}

function weekday_text(template) {
  return normalize_work_weekdays_input(template.weekdays).map((day) => WEEKDAY_LABELS[day]).join(', ');
}

function render_shifts(store) {
  const list = document.getElementById('work-shift-list');
  if (!list) return;
  if (!store.templates.length) {
    list.innerHTML = '<p class="finance-empty">No work shift schedules yet.</p>';
    return;
  }
  const window_end = [store.end_date, add_days(store.start_date, 365)].sort().at(-1);
  list.innerHTML = '';
  store.templates.forEach((template) => {
    const occurrences = expand_work_template_for_ui(template, store.start_date, window_end);
    const job_title = effective_shift_job_title(template);
    const is_archived = Number(template.is_archived || 0) === 1;
    const override_note = has_shift_job_title_override(template) ? '<span class="work-shift__meta">override</span>' : '';
    const archived_badge = is_archived ? '<span class="work-shift__badge">Archived</span>' : '';
    const item = document.createElement('details');
    item.className = 'work-shift finance-recurring-item';
    item.innerHTML = `
      <summary>
        <span><strong>${escape_html(employer_name(store, template.employer_id))}</strong> ${escape_html(job_title)} ${override_note} ${archived_badge}</span>
        <span>${escape_html(format_hhmm_for_user(template.start_time, work_time_format) || template.start_time)}-${escape_html(format_hhmm_for_user(template.end_time, work_time_format) || template.end_time)} ${escape_html(weekday_text(template))}</span>
      </summary>
      <div class="work-occurrences finance-occurrences"></div>
      <div class="work-shift__actions">
        <button class="btn-subtle" type="button" data-work-edit-shift="${escape_html(template.id)}">Edit shift</button>
        ${is_archived ? '' : `<button class="btn-subtle btn-danger" type="button" data-work-delete-shift="${escape_html(template.id)}">Archive shift</button>`}
      </div>
    `;
    const occurrence_box = item.querySelector('.work-occurrences');
    if (!occurrences.length) {
      occurrence_box.innerHTML = '<p class="finance-empty">No scheduled shifts in this window.</p>';
    } else {
      occurrences.forEach((occurrence) => {
        const label = document.createElement('label');
        label.className = 'finance-occurrence app-toggle';
        label.innerHTML = `
          <input type="checkbox" ${occurrence.skipped ? '' : 'checked'} ${is_archived ? 'disabled' : `data-work-skip="${escape_html(template.id)}" data-occurrence-date="${escape_html(occurrence.date)}"`}>
          <span>${escape_html(occurrence.date)}</span>
        `;
        occurrence_box.appendChild(label);
      });
    }
    list.appendChild(item);
  });
}

function render_weekday_picker() {
  const target = document.getElementById('work-weekdays');
  if (!target || target.childElementCount) return;
  WEEKDAY_LABELS.forEach((label, index) => {
    const item = document.createElement('label');
    item.className = 'work-weekday';
    item.innerHTML = `<input type="checkbox" name="weekdays" value="${index}"><span>${label}</span>`;
    target.appendChild(item);
  });
}

function sync_weekday_picker_state() {
  document.querySelectorAll('.work-weekday').forEach((label) => {
    const input = label.querySelector('input');
    label.classList.toggle('is-selected', !!input?.checked);
  });
}

export function set_work_settings(settings = {}) {
  work_time_format = settings.time_format === '24h' ? '24h' : 'ampm';
}

export function render_work(store) {
  const start = document.getElementById('work-range-start');
  const end = document.getElementById('work-range-end');
  if (start && !start.value) start.value = store.start_date;
  if (end && !end.value) end.value = store.end_date;
  const show_archived = document.getElementById('work-show-archived-shifts');
  if (show_archived) show_archived.checked = !!store.show_archived_shifts;
  render_employers(store);
  render_employer_select(store);
  render_shifts(store);
  render_weekday_picker();
  sync_weekday_picker_state();
}

function selected_weekdays(form) {
  return [...form.querySelectorAll('[name="weekdays"]:checked')].map((input) => Number(input.value));
}

function set_form_value(form, name, value) {
  const field = form?.elements?.[name];
  if (field) field.value = value ?? '';
}

function set_weekday_selection(form, weekdays = []) {
  const selected = new Set(normalize_work_weekdays_input(weekdays));
  form?.querySelectorAll('[name="weekdays"]').forEach((input) => {
    input.checked = selected.has(Number(input.value));
  });
  sync_weekday_picker_state();
}

function employer_by_id(store, employer_id) {
  return store.employers.find((employer) => employer.id === employer_id) || null;
}

function shift_by_id(store, shift_id) {
  return store.templates.find((template) => template.id === shift_id) || null;
}

function set_employer_form_mode(store, employer = null) {
  const form = document.getElementById('work-employer-form');
  if (!form) return;
  const title = document.getElementById('work-employer-form-title');
  const submit = document.getElementById('work-employer-submit');
  const cancel = document.getElementById('work-employer-cancel');
  store.editing_employer_id = employer?.id || null;
  if (title) title.textContent = employer ? 'Edit Employer' : 'Add Employer';
  if (submit) submit.textContent = employer ? 'Save Employer' : 'Add Employer';
  if (cancel) cancel.hidden = !employer;
  form.dataset.mode = employer ? 'edit' : 'add';
  form.reset();
  if (!employer) return;
  set_form_value(form, 'name', employer.name);
  set_form_value(form, 'job_title', employer.job_title);
  set_form_value(form, 'location', employer.location);
  set_form_value(form, 'notes', employer.notes);
  form.querySelector('[name="name"]')?.focus();
}

function set_shift_job_title_from_employer(store, { force = false } = {}) {
  const form = document.getElementById('work-shift-form');
  const field = form?.elements?.job_title;
  if (!field) return;
  if (!force && store.shift_job_title_is_manual) return;
  field.value = employer_job_title(store, form.elements.employer_id?.value) || '';
}

function prepare_shift_form() {
  const form = document.getElementById('work-shift-form');
  if (!form) return;
  const start_date = form.querySelector('[name="start_date"]');
  const start_time = form.querySelector('[name="start_time"]');
  const end_time = form.querySelector('[name="end_time"]');
  if (start_date && !start_date.value) start_date.value = today_string();
  if (start_time && !start_time.value) start_time.value = format_hhmm_for_user('08:00', work_time_format) || '08:00';
  if (end_time && !end_time.value) end_time.value = format_hhmm_for_user('16:00', work_time_format) || '16:00';
}

function set_shift_form_mode(store, template = null) {
  const form = document.getElementById('work-shift-form');
  if (!form) return;
  render_weekday_picker();
  const title = document.getElementById('work-shift-modal-title');
  const submit = document.getElementById('work-shift-submit');
  store.editing_shift_id = template?.id || null;
  if (title) title.textContent = template ? 'Edit Shift' : 'Add Shift';
  if (submit) submit.textContent = template ? 'Save Changes' : 'Save Shift';
  form.dataset.mode = template ? 'edit' : 'add';
  form.reset();
  store.shift_job_title_is_manual = has_shift_job_title_override(template);
  if (!template) {
    set_weekday_selection(form, []);
    prepare_shift_form();
    set_shift_job_title_from_employer(store, { force: true });
    return;
  }
  set_form_value(form, 'employer_id', template.employer_id);
  set_form_value(form, 'job_title', effective_shift_job_title(template));
  set_form_value(form, 'start_date', template.start_date);
  set_form_value(form, 'end_date', template.end_date);
  set_form_value(form, 'start_time', format_hhmm_for_user(template.start_time, work_time_format) || template.start_time);
  set_form_value(form, 'end_time', format_hhmm_for_user(template.end_time, work_time_format) || template.end_time);
  set_form_value(form, 'notes', template.notes);
  set_weekday_selection(form, template.weekdays);
}

function work_shift_payload(form, store) {
  const employer_id = clean_form_value(form, 'employer_id');
  const job_title = clean_form_value(form, 'job_title');
  const default_job_title = employer_job_title(store, employer_id);
  return {
    employer_id,
    job_title_override: job_title && job_title !== default_job_title ? job_title : null,
    start_date: clean_form_value(form, 'start_date'),
    end_date: clean_form_value(form, 'end_date') || null,
    start_time: parse_time_input_to_hhmm(clean_form_value(form, 'start_time')) || clean_form_value(form, 'start_time'),
    end_time: parse_time_input_to_hhmm(clean_form_value(form, 'end_time')) || clean_form_value(form, 'end_time'),
    weekdays: selected_weekdays(form),
    notes: clean_form_value(form, 'notes') || null,
  };
}

export function wire_work_controls(store, refresh) {
  const employer_form = document.getElementById('work-employer-form');
  const shift_form = document.getElementById('work-shift-form');
  const shift_modal = document.getElementById('work-shift-modal');
  const open_shift_modal_button = document.getElementById('open-work-shift-modal');
  const close_shift_modal_button = document.getElementById('close-work-shift-modal');
  const cancel_shift_modal_button = document.getElementById('cancel-work-shift-modal');
  const refresh_button = document.getElementById('work-refresh');
  const range_start = document.getElementById('work-range-start');
  const range_end = document.getElementById('work-range-end');
  const show_archived_shifts = document.getElementById('work-show-archived-shifts');
  const shift_modal_controller = setup_modal({
    modal: shift_modal,
    close_button: close_shift_modal_button,
    cancel_button: cancel_shift_modal_button,
    form: shift_form,
    focus_on_open: document.getElementById('work-shift-employer'),
    return_focus_to: open_shift_modal_button,
    on_open: () => {
      set_shift_message('');
      if (!store.editing_shift_id) set_shift_form_mode(store, null);
    },
    on_close: () => {
      set_shift_message('');
      set_shift_form_mode(store, null);
    },
  });

  render_weekday_picker();
  sync_weekday_picker_state();
  set_employer_form_mode(store, null);

  open_shift_modal_button?.addEventListener('click', () => {
    set_shift_form_mode(store, null);
    shift_modal_controller?.open();
  });

  show_archived_shifts?.addEventListener('change', async () => {
    store.show_archived_shifts = !!show_archived_shifts.checked;
    await refresh();
  });

  refresh_button?.addEventListener('click', async () => {
    store.start_date = range_start?.value || store.start_date;
    store.end_date = range_end?.value || store.end_date;
    await refresh();
  });

  employer_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_status('Saving employer...');
    try {
      const payload = {
        name: clean_form_value(employer_form, 'name'),
        job_title: clean_form_value(employer_form, 'job_title') || null,
        location: clean_form_value(employer_form, 'location') || null,
        notes: clean_form_value(employer_form, 'notes') || null,
      };
      const was_edit = !!store.editing_employer_id;
      if (store.editing_employer_id) await work_api.employers.update(store.editing_employer_id, payload);
      else await work_api.employers.create(payload);
      set_employer_form_mode(store, null);
      await refresh();
      set_status(was_edit ? 'Employer updated.' : 'Employer saved.');
    } catch (error) {
      set_status(error.message);
    }
  });

  document.getElementById('work-employer-cancel')?.addEventListener('click', () => {
    set_employer_form_mode(store, null);
    set_status('');
  });

  shift_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    set_shift_message('Saving work shift...');
    try {
      const payload = work_shift_payload(shift_form, store);
      const was_edit = !!store.editing_shift_id;
      if (store.editing_shift_id) await work_api.shifts.update(store.editing_shift_id, payload);
      else await work_api.shifts.create(payload);
      shift_modal_controller?.close();
      await refresh();
      set_status(was_edit ? 'Work shift updated.' : 'Work shift saved.');
    } catch (error) {
      set_shift_message(error.message);
    }
  });

  document.addEventListener('click', async (event) => {
    const edit_employer_id = event.target.closest('[data-work-edit-employer]')?.dataset.workEditEmployer;
    const edit_shift_id = event.target.closest('[data-work-edit-shift]')?.dataset.workEditShift;
    const delete_employer_id = event.target.closest('[data-work-delete-employer]')?.dataset.workDeleteEmployer;
    const delete_shift_id = event.target.closest('[data-work-delete-shift]')?.dataset.workDeleteShift;
    if (edit_employer_id) {
      const employer = employer_by_id(store, edit_employer_id);
      if (employer) set_employer_form_mode(store, employer);
      return;
    }
    if (edit_shift_id) {
      const template = shift_by_id(store, edit_shift_id);
      if (template) {
        set_shift_form_mode(store, template);
        shift_modal_controller?.open();
      }
      return;
    }
    if (!delete_employer_id && !delete_shift_id) return;
    try {
      if (delete_employer_id) await work_api.employers.delete(delete_employer_id);
      if (delete_shift_id) await work_api.shifts.delete(delete_shift_id);
      await refresh();
    } catch (error) {
      set_status(error.message);
    }
  });

  document.addEventListener('change', async (event) => {
    if (event.target.closest('#work-weekdays')) {
      sync_weekday_picker_state();
      return;
    }
    const checkbox = event.target.closest('[data-work-skip]');
    if (event.target.closest('#work-shift-employer')) {
      set_shift_job_title_from_employer(store);
      return;
    }
    if (!checkbox) return;
    try {
      await work_api.shifts.set_skip(
        checkbox.dataset.workSkip,
        checkbox.dataset.occurrenceDate,
        !checkbox.checked,
      );
      await refresh();
    } catch (error) {
      set_status(error.message);
    }
  });

  shift_form?.elements?.job_title?.addEventListener('input', () => {
    store.shift_job_title_is_manual = true;
  });
}
