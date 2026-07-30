import { journal_api } from './api.js';
import {
  format_date_only,
  format_datetime,
  format_journal_relative_label,
  format_journal_schedule_label,
  format_hhmm_for_user,
  parse_time_input_to_hhmm,
} from './date_utils.js';
import { setup_modal } from './modal.js';

const SHOW_COMPLETED_STORAGE_KEY = 'lifebuddy_show_completed_journal_entries';
const DATE_ONLY_JOURNAL_SORT_TIME = '06:00';
const DEFAULT_JOURNAL_SNOOZE = Object.freeze({ mode: 'for', unit: 'days', amount: 1 });
const SNOOZE_LIMITS = Object.freeze({ hours: 8760, days: 365 });
let countdown_timer_id = null;
let journal_modal_controller = null;
let journal_snooze_modal_controller = null;

function read_show_completed_preference() {
  try {
    return globalThis.localStorage?.getItem(SHOW_COMPLETED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function write_show_completed_preference(value) {
  try {
    globalThis.localStorage?.setItem(SHOW_COMPLETED_STORAGE_KEY, value ? 'true' : 'false');
  } catch {
    // Storage can be unavailable in private browsing or strict browser modes.
  }
}

export function create_journal_store() {
  return {
    items: [],
    show_completed: read_show_completed_preference(),
    status_filter: 'all',
    search_text: '',
    is_loading: false,
    editing_id: null,
    notes_immutable: false,
    default_snooze: { ...DEFAULT_JOURNAL_SNOOZE },
    time_format: 'ampm',
    snooze_entry_id: null,
    open_detail_ids: new Set(),
  };
}

export function set_journal_settings(store, settings = {}) {
  store.notes_immutable = settings.journal?.notes_immutable === true;
  store.default_snooze = normalize_journal_snooze_settings(settings.journal?.default_snooze || {});
  store.time_format = settings.time_format === '24h' ? '24h' : 'ampm';
}

function is_completed_journal_entry(entry = {}) {
  return entry.kind === 'entry' && entry.entry_type === 'todo' && entry.status === 'done';
}

function normalized_filter_text(value) {
  return String(value || '').trim().toLowerCase();
}

function journal_entry_filter_text(entry = {}) {
  const tag_text = (entry.tags || []).map((tag) => tag.name).filter(Boolean).join(' ');
  return [
    entry.title,
    entry.body,
    entry.kind === 'note' ? 'note' : entry.entry_type === 'todo' ? 'to-do todo task' : 'event',
    entry.status,
    entry.entry_date,
    entry.end_date,
    entry.start_time,
    entry.end_time,
    entry.time_abstraction_name,
    tag_text,
  ].filter(Boolean).join(' ').toLowerCase();
}

function valid_hhmm(value) {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(value || ''));
}

export function journal_payload_from_form_data(form_data) {
  const title = String(form_data?.get?.('title') || '').trim();
  if (!title) return { payload: null, error: 'Title is required.' };

  const entry_date = String(form_data.get('entry_date') || '').trim();
  const end_date = String(form_data.get('end_date') || '').trim();
  const start_time_input = String(form_data.get('start_time') || '').trim();
  const end_time_input = String(form_data.get('end_time') || '').trim();
  const duration_input = String(form_data.get('duration_minutes') || '').trim();
  const start_time = start_time_input ? parse_time_input_to_hhmm(start_time_input) : '';
  const end_time = end_time_input ? parse_time_input_to_hhmm(end_time_input) : '';
  if (start_time_input && !start_time) return { payload: null, error: 'Start time must be a valid time.' };
  if (end_time_input && !end_time) return { payload: null, error: 'End time must be a valid time.' };

  const is_todo = form_data.get('entry_type_todo') === 'on';
  if (end_date && is_todo) return { payload: null, error: 'End date is only available for events.' };
  if (end_date && !entry_date) return { payload: null, error: 'Start date is required when an end date is set.' };
  if (end_date && end_date < entry_date) return { payload: null, error: 'End date must be on or after start date.' };
  if (end_date > entry_date && (start_time || end_time || duration_input)) {
    return { payload: null, error: 'Multi-day events cannot have a time or duration.' };
  }

  const duration = Number(duration_input || 0);
  const tags = String(form_data.get('tags') || '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  return {
    payload: {
      title,
      body: String(form_data.get('body') || '').trim() || null,
      kind: (is_todo || entry_date || end_date || start_time || end_time || duration > 0) ? 'entry' : 'note',
      entry_type: is_todo ? 'todo' : 'event',
      entry_date: entry_date || null,
      end_date: end_date || null,
      start_time: start_time || null,
      end_time: end_time || null,
      duration_minutes: duration > 0 ? duration : null,
      tags,
    },
    error: null,
  };
}

function local_occurrence_time(entry = {}) {
  if (valid_hhmm(entry.start_time)) return entry.start_time;
  if (entry.start_at) return null;
  if (entry.entry_date) return DATE_ONLY_JOURNAL_SORT_TIME;
  return null;
}

function local_occurrence_ms(entry = {}) {
  if (entry.start_at && !valid_hhmm(entry.start_time)) {
    const parsed = Date.parse(entry.start_at);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (!entry.entry_date) return null;
  const time = local_occurrence_time(entry);
  if (!time) return null;
  const [hour, minute] = time.split(':').map(Number);
  const [year, month, day] = String(entry.entry_date).split('-').map(Number);
  const occurrence = new Date(year, month - 1, day, hour, minute, 0, 0);
  const ms = occurrence.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function timestamp_ms(value) {
  const parsed = Date.parse(value || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function is_general_journal_todo(entry = {}) {
  return entry.kind === 'entry' && entry.entry_type === 'todo' && !entry.entry_date;
}

export function journal_entry_sort_key(entry = {}) {
  const occurrence_ms = local_occurrence_ms(entry);
  return {
    is_general_todo: is_general_journal_todo(entry),
    has_occurrence: occurrence_ms !== null,
    occurrence_ms: occurrence_ms ?? Number.NEGATIVE_INFINITY,
    updated_ms: timestamp_ms(entry.updated_at),
    created_ms: timestamp_ms(entry.created_at),
    id: String(entry.id || ''),
    title: String(entry.title || ''),
  };
}

export function compare_journal_entries_newest_first(left = {}, right = {}) {
  const a = journal_entry_sort_key(left);
  const b = journal_entry_sort_key(right);
  if (a.is_general_todo || b.is_general_todo) {
    if (a.is_general_todo !== b.is_general_todo) return a.is_general_todo ? -1 : 1;
    if (a.created_ms !== b.created_ms) return a.created_ms - b.created_ms;
    if (a.id !== b.id) return a.id.localeCompare(b.id);
    return a.title.localeCompare(b.title);
  }
  if (a.has_occurrence !== b.has_occurrence) return a.has_occurrence ? -1 : 1;
  if (a.occurrence_ms !== b.occurrence_ms) return b.occurrence_ms - a.occurrence_ms;
  if (a.updated_ms !== b.updated_ms) return b.updated_ms - a.updated_ms;
  if (a.created_ms !== b.created_ms) return b.created_ms - a.created_ms;
  if (a.id !== b.id) return a.id.localeCompare(b.id);
  return a.title.localeCompare(b.title);
}

export function sort_journal_entries(items = []) {
  return [...(items || [])].sort(compare_journal_entries_newest_first);
}

export function apply_journal_filters(items = [], filters = {}) {
  const status_filter = ['all', 'open', 'completed', 'snoozed'].includes(filters.status_filter) ? filters.status_filter : 'all';
  const search_text = normalized_filter_text(filters.search_text);
  const now = filters.now || new Date();

  return sort_journal_entries((items || []).filter((entry) => {
    const is_completed = is_completed_journal_entry(entry);
    const is_snoozed = is_active_journal_snooze(entry, now);
    if (status_filter === 'snoozed') {
      if (!is_snoozed) return false;
      if (!filters.show_completed && is_completed) return false;
    } else if (is_snoozed) {
      return false;
    }
    if (status_filter === 'completed' && !is_completed) return false;
    if (status_filter === 'open' && is_completed) return false;
    if (status_filter === 'all' && !filters.show_completed && is_completed) return false;
    if (search_text && !journal_entry_filter_text(entry).includes(search_text)) return false;
    return true;
  }));
}

export function visible_journal_items(store) {
  return apply_journal_filters(store.items, {
    show_completed: store.show_completed,
    status_filter: store.status_filter,
    search_text: store.search_text,
    now: store.display_now,
  });
}

export function journal_detail_id(entry_id) {
  return `journal-detail-${String(entry_id || '').replace(/[^A-Za-z0-9_-]/g, '-')}`;
}

export function is_journal_detail_open(store, entry_id) {
  return store.open_detail_ids instanceof Set && store.open_detail_ids.has(String(entry_id));
}

export function toggle_journal_detail(store, entry_id) {
  if (!(store.open_detail_ids instanceof Set)) store.open_detail_ids = new Set();
  const id = String(entry_id);
  if (store.open_detail_ids.has(id)) {
    store.open_detail_ids.delete(id);
    return false;
  }
  store.open_detail_ids.add(id);
  return true;
}

export function prune_journal_detail_ids(store, entries = []) {
  if (!(store.open_detail_ids instanceof Set)) store.open_detail_ids = new Set();
  const visible_ids = new Set(entries.map((entry) => String(entry.id)));
  for (const id of [...store.open_detail_ids]) {
    if (!visible_ids.has(id)) store.open_detail_ids.delete(id);
  }
}

function set_status(message) { document.getElementById('journal-status').textContent = message || ''; }
function set_form_message(message) { document.getElementById('journal-form-message').textContent = message || ''; }
function set_snooze_message(message) {
  const element = document.getElementById('journal-snooze-message');
  if (element) element.textContent = message || '';
}

export function normalize_journal_snooze_settings(input = {}, base = DEFAULT_JOURNAL_SNOOZE) {
  const mode = ['for', 'until'].includes(String(input.mode || '').toLowerCase())
    ? String(input.mode).toLowerCase()
    : base.mode;
  const unit = ['hours', 'days'].includes(String(input.unit || '').toLowerCase())
    ? String(input.unit).toLowerCase()
    : base.unit;
  const amount = Number(input.amount ?? base.amount);
  const max = SNOOZE_LIMITS[unit] || SNOOZE_LIMITS.days;
  return {
    mode,
    unit,
    amount: Number.isInteger(amount) && amount >= 1 && amount <= max ? amount : base.amount,
  };
}

export function is_active_journal_snooze(entry = {}, now = new Date()) {
  const parsed = Date.parse(entry.snoozed_until || entry.snooze?.snoozed_until || '');
  const current = now instanceof Date ? now : new Date(now);
  return Number.isFinite(parsed) && Number.isFinite(current.getTime()) && parsed > current.getTime();
}

function snooze_unit_label(unit, amount) {
  const label = unit === 'hours' ? 'hour' : 'day';
  return `${amount} ${label}${amount === 1 ? '' : 's'}`;
}

function entry_due_shape(entry = {}) {
  return {
    entry_type: entry.entry_type || 'event',
    due_at: entry.start_at || null,
    due_date: entry.entry_date || null,
    due_end_date: entry.end_date || null,
    due_time: entry.start_time || null,
    due_start_time: entry.start_time || null,
    due_duration_minutes: entry.duration_minutes || null,
    time_abstraction_name: entry.time_abstraction_name || null,
  };
}

function journal_entry_display_type(entry = {}) {
  if (entry.kind === 'note') return 'note';
  return entry.entry_type === 'todo' ? 'todo' : 'event';
}

function journal_card_type_label(entry = {}) {
  const type = journal_entry_display_type(entry);
  if (type === 'note') return 'Note';
  return type === 'todo' ? 'To-Do' : 'Event';
}

function has_explicit_time(entry = {}) {
  return valid_hhmm(entry.start_time) || Boolean(entry.start_at);
}

export function normalize_journal_entry_for_display(entry = {}, options = {}) {
  const due_shape = entry_due_shape(entry);
  const entry_type_class = journal_entry_display_type(entry);
  const sort_key = journal_entry_sort_key(entry);
  const has_date = Boolean(entry.entry_date || entry.calendar_date || entry.start_at);
  const has_time_abstraction = Boolean(entry.time_abstraction_name);

  return {
    raw_entry: entry,
    entry_type_label: journal_card_type_label(entry),
    entry_type_class,
    entry_type_icon: journal_card_type_label(entry).slice(0, 1),
    has_date,
    has_explicit_time: has_explicit_time(entry),
    has_time_abstraction,
    is_date_only: Boolean((entry.entry_date || entry.calendar_date) && !has_explicit_time(entry) && !has_time_abstraction),
    is_completed: is_completed_journal_entry(entry),
    left_schedule_label: format_journal_schedule_label(due_shape, options.time_format || 'ampm'),
    right_relative_label: format_journal_relative_label(due_shape, options.now),
    sort_timestamp: sort_key.occurrence_ms,
    created_timestamp: sort_key.created_ms,
    updated_timestamp: sort_key.updated_ms,
    countdown_shape: due_shape,
  };
}

function journal_entry_occurrence_date(entry = {}) {
  if (entry.start_at) {
    const parsed = new Date(entry.start_at);
    if (Number.isFinite(parsed.getTime())) return parsed;
  }
  if (!entry.entry_date) return null;
  const time = valid_hhmm(entry.start_time) ? entry.start_time : DATE_ONLY_JOURNAL_SORT_TIME;
  const [year, month, day] = String(entry.entry_date).split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const occurrence = new Date(year, month - 1, day, hour, minute, 0, 0);
  return Number.isFinite(occurrence.getTime()) ? occurrence : null;
}

function is_date_only_journal_entry(entry = {}) {
  return Boolean(entry.entry_date && !valid_hhmm(entry.start_time) && !entry.start_at && !entry.time_abstraction_name);
}

function format_snooze_until_label(entry = {}, iso_value) {
  if (!iso_value) return null;
  if (is_date_only_journal_entry(entry)) {
    const parsed = new Date(iso_value);
    if (Number.isFinite(parsed.getTime())) {
      const date = [
        parsed.getFullYear(),
        String(parsed.getMonth() + 1).padStart(2, '0'),
        String(parsed.getDate()).padStart(2, '0'),
      ].join('-');
      return format_date_only(date) || date;
    }
  }
  return format_datetime(iso_value);
}

function active_snooze_label(entry = {}) {
  return format_snooze_until_label(entry, entry.snoozed_until || entry.snooze?.snoozed_until)
    || entry.snoozed_until
    || entry.snooze?.snoozed_until
    || '';
}

export function calculate_journal_snooze_preview(entry = {}, settings = {}, now = new Date()) {
  const normalized = normalize_journal_snooze_settings(settings);
  const current = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(current.getTime())) return { ok: false, message: 'Current time is invalid.' };
  const offset_ms = normalized.amount * (normalized.unit === 'hours' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000);

  if (normalized.mode === 'for') {
    const snoozed_until = new Date(current.getTime() + offset_ms).toISOString();
    return {
      ok: true,
      snoozed_until,
      message: `Reappears ${format_datetime(snoozed_until) || snoozed_until}.`,
    };
  }

  const occurrence = journal_entry_occurrence_date(entry);
  if (!occurrence) return { ok: false, message: 'Until snooze requires a dated entry.' };
  const snoozed_until = new Date(occurrence.getTime() - offset_ms);
  if (snoozed_until.getTime() <= current.getTime()) {
    return {
      ok: false,
      message: `This entry is already within ${snooze_unit_label(normalized.unit, normalized.amount)}.`,
    };
  }
  const iso = snoozed_until.toISOString();
  return {
    ok: true,
    snoozed_until: iso,
    message: `Reappears ${format_snooze_until_label(entry, iso) || iso}.`,
  };
}

function apply_countdown_dataset(element, shape = {}) {
  if (shape.due_at) element.dataset.countdownDueAt = shape.due_at;
  element.dataset.countdownEntryType = shape.entry_type || 'event';
  if (shape.due_date) element.dataset.countdownDueDate = shape.due_date;
  if (shape.due_time) element.dataset.countdownDueTime = shape.due_time;
  if (shape.due_start_time) element.dataset.countdownDueStartTime = shape.due_start_time;
  if (shape.due_duration_minutes) element.dataset.countdownDueDurationMinutes = String(shape.due_duration_minutes);
  if (shape.time_abstraction_name) element.dataset.countdownTimeAbstractionName = shape.time_abstraction_name;
}

function update_countdown_elements(now = new Date()) {
  document.querySelectorAll('.journal-countdown').forEach((_element) => {
    const _label = format_journal_relative_label({
      due_at: _element.dataset.countdownDueAt || null,
      entry_type: _element.dataset.countdownEntryType || 'event',
      due_date: _element.dataset.countdownDueDate || null,
      due_time: _element.dataset.countdownDueTime || null,
      due_start_time: _element.dataset.countdownDueStartTime || null,
      due_duration_minutes: _element.dataset.countdownDueDurationMinutes || null,
      time_abstraction_name: _element.dataset.countdownTimeAbstractionName || null,
    }, now);
    if (_label) _element.textContent = _label;
  });
}

function start_countdown_updates() {
  if (countdown_timer_id) return () => {};
  update_countdown_elements();
  countdown_timer_id = window.setInterval(update_countdown_elements, 60000);
  return () => {
    if (!countdown_timer_id) return;
    window.clearInterval(countdown_timer_id);
    countdown_timer_id = null;
  };
}

function journal_meta_tags(entry) {
  const display = normalize_journal_entry_for_display(entry);
  const _tags = [];
  _tags.push(display.entry_type_label);
  if (display.left_schedule_label) _tags.push(display.left_schedule_label);
  return _tags;
}

function journal_tag_names(entry) {
  return (entry.tags || []).map((_tag) => _tag.name).filter(Boolean);
}

function render_tag_chips(entry, on_after_change) {
  const _wrap = document.createElement('div');
  _wrap.className = 'journal-tags';

  (entry.tags || []).forEach((_journal_tag) => {
    const _tag = document.createElement('span');
    _tag.className = 'journal-tag';
    _tag.textContent = _journal_tag.name;

    const _remove = document.createElement('button');
    _remove.type = 'button';
    _remove.className = 'journal-tag__remove';
    _remove.setAttribute('aria-label', `Remove ${_journal_tag.name} tag`);
    _remove.textContent = 'x';
    _remove.addEventListener('click', async (_event) => {
      _event.stopPropagation();
      const _next_tags = (entry.tags || [])
        .filter((_tag_item) => _tag_item.id !== _journal_tag.id)
        .map((_tag_item) => _tag_item.name);
      set_status('Removing tag...');
      try {
        await journal_api.update(entry.id, { tags: _next_tags });
        await on_after_change();
        set_status('Tag removed.');
      } catch (_error) { set_status(_error.message); }
    });

    _tag.appendChild(_remove);
    _wrap.appendChild(_tag);
  });

  const _add_link = document.createElement('button');
  _add_link.type = 'button';
  _add_link.className = 'journal-add-tag';
  _add_link.textContent = 'add tag';

  const _show_input = () => {
    const _input = document.createElement('input');
    _input.type = 'text';
    _input.className = 'journal-add-tag-input';
    _input.maxLength = 120;
    _input.placeholder = 'Tag';
    _add_link.replaceWith(_input);
    _input.focus();

    const _cancel = () => {
      if (_input.isConnected) _input.replaceWith(_add_link);
    };

    _input.addEventListener('keydown', async (_event) => {
      if (_event.key === 'Escape') {
        _event.preventDefault();
        _cancel();
        return;
      }

      if (_event.key !== 'Enter') return;
      _event.preventDefault();
      const _tag_name = _input.value.trim();
      if (!_tag_name) {
        _cancel();
        return;
      }

      set_status('Adding tag...');
      try {
        await journal_api.update(entry.id, { tags: [...journal_tag_names(entry), _tag_name] });
        await on_after_change();
        set_status('Tag added.');
      } catch (_error) { set_status(_error.message); }
    });

    _input.addEventListener('blur', _cancel);
  };

  _add_link.addEventListener('click', _show_input);
  _wrap.appendChild(_add_link);
  return _wrap;
}

function sync_journal_toolbar(store) {
  const search = document.getElementById('journal-search-input');
  if (search && search.value !== store.search_text) search.value = store.search_text || '';

  const show_completed = document.getElementById('show-completed-toggle');
  if (show_completed) show_completed.checked = store.show_completed;

  document.querySelectorAll('[data-journal-filter]').forEach((button) => {
    const is_active = button.dataset.journalFilter === (store.status_filter || 'all');
    button.classList.toggle('is-active', is_active);
    button.setAttribute('aria-pressed', is_active ? 'true' : 'false');
  });
}

function render_empty_state(store) {
  const _list = document.getElementById('journal-list');
  const _item = document.createElement('li');
  _item.className = 'journal-empty';
  const has_filters = Boolean(normalized_filter_text(store.search_text)) || store.status_filter !== 'all';
  _item.textContent = store.status_filter === 'snoozed'
    ? 'No snoozed Journal entries.'
    : has_filters
    ? 'No Journal items match these filters.'
    : store.show_completed
      ? 'No Journal items found. Add one above to get started.'
      : 'No open Journal entries. Add an entry or note above to get started.';
  _list.appendChild(_item);
}

function journal_form_elements() {
  const form = document.getElementById('journal-form');
  return {
    form,
    title: document.getElementById('journal-modal-title'),
    submit: form?.querySelector('button[type="submit"]') || null,
  };
}

function set_journal_form_mode(mode = 'create') {
  const { title, submit } = journal_form_elements();
  const editing = mode === 'edit';
  if (title) title.textContent = editing ? 'Edit Journal Item' : 'Add Journal Item';
  if (submit) submit.textContent = editing ? 'Update Journal Item' : 'Add Journal Item';
}

function reset_journal_form(store) {
  const { form } = journal_form_elements();
  store.editing_id = null;
  form?.reset();
  set_journal_form_mode('create');
}

function edit_journal_item(store, entry) {
  const { form } = journal_form_elements();
  if (!form || !entry) return;
  store.editing_id = entry.id;
  form.elements.title.value = entry.title || '';
  form.elements.body.value = entry.body || '';
  form.elements.entry_date.value = entry.kind === 'note' ? '' : entry.entry_date || '';
  if (form.elements.end_date) form.elements.end_date.value = entry.kind === 'note' ? '' : entry.end_date || '';
  form.elements.start_time.value = entry.kind === 'note' ? '' : format_hhmm_for_user(entry.start_time, store.time_format) || entry.start_time || '';
  form.elements.end_time.value = entry.kind === 'note' ? '' : format_hhmm_for_user(entry.end_time, store.time_format) || entry.end_time || '';
  form.elements.duration_minutes.value = entry.kind === 'note' ? '' : entry.duration_minutes || '';
  form.elements.entry_type_todo.checked = entry.kind === 'entry' && entry.entry_type === 'todo';
  form.elements.tags.value = (entry.tags || []).map((tag) => tag.name).join(', ');
  set_journal_form_mode('edit');
  set_form_message('');
  journal_modal_controller?.open();
}

function journal_card_excerpt(entry = {}) {
  const body = String(entry.body || '').trim();
  if (!body) return '';
  return body.length > 180 ? `${body.slice(0, 177).trim()}...` : body;
}

function replace_journal_entry(store, entry) {
  if (!entry?.id) return;
  const index = store.items.findIndex((item) => String(item.id) === String(entry.id));
  if (index >= 0) store.items[index] = entry;
  else store.items.push(entry);
  store.items = sort_journal_entries(store.items);
}

async function apply_journal_snooze(store, entry, payload, on_after_change) {
  set_status('Snoozing Journal entry...');
  const response = await journal_api.snooze(entry.id, payload);
  const updated = response?.entry || response?.data?.entry;
  if (updated) replace_journal_entry(store, updated);
  await on_after_change();
  set_status('Journal entry snoozed.');
}

async function clear_journal_snooze(store, entry, on_after_change) {
  set_status('Clearing snooze...');
  const response = await journal_api.unsnooze(entry.id);
  const updated = response?.entry || response?.data?.entry;
  if (updated) replace_journal_entry(store, updated);
  await on_after_change();
  set_status('Snooze cleared.');
}

function default_snooze_title(store) {
  const settings = normalize_journal_snooze_settings(store.default_snooze || {});
  return `Default: ${settings.mode} ${settings.amount} ${settings.unit}`;
}

function render_snooze_status(store, entry, on_after_change) {
  if (!is_active_journal_snooze(entry, store.display_now)) return null;
  const _status = document.createElement('div');
  _status.className = 'journal-snooze-status';

  const _text = document.createElement('span');
  _text.textContent = `Snoozed until ${active_snooze_label(entry)}.`;
  _status.appendChild(_text);

  const _clear = document.createElement('button');
  _clear.type = 'button';
  _clear.className = 'btn-subtle';
  _clear.textContent = 'Unsnooze';
  _clear.addEventListener('click', async () => {
    try {
      await clear_journal_snooze(store, entry, on_after_change);
    } catch (_error) {
      set_status(_error.message);
    }
  });
  _status.appendChild(_clear);
  return _status;
}

function render_snooze_split_button(store, entry, on_after_change) {
  const _wrap = document.createElement('div');
  _wrap.className = 'journal-snooze-split';

  const _main = document.createElement('button');
  _main.className = 'btn-subtle journal-snooze-split__main';
  _main.type = 'button';
  _main.textContent = 'Snooze';
  _main.title = default_snooze_title(store);
  _main.addEventListener('click', async () => {
    try {
      await apply_journal_snooze(store, entry, { use_default: true }, on_after_change);
    } catch (_error) {
      set_status(_error.message);
    }
  });

  const _custom = document.createElement('button');
  _custom.className = 'btn-subtle journal-snooze-split__custom';
  _custom.type = 'button';
  _custom.textContent = 'Custom';
  _custom.setAttribute('aria-label', 'Open custom snooze options');
  _custom.addEventListener('click', () => open_journal_snooze_modal(store, entry));

  _wrap.append(_main, _custom);
  return _wrap;
}

export function render_journal_card(store, entry, on_after_change) {
  const _li = document.createElement('li');
  const _display = normalize_journal_entry_for_display(entry, { now: store.display_now, time_format: store.time_format });
  const _is_todo = entry.kind === 'entry' && entry.entry_type === 'todo';
  const _is_completed = _display.is_completed;
  const _has_time_metadata = Boolean(_display.has_date || _display.has_explicit_time || _display.has_time_abstraction);
  const _is_detail_open = is_journal_detail_open(store, entry.id);
  const _detail_id = journal_detail_id(entry.id);
  _li.className = [
    'journal-item',
    'journal-card',
    `journal-card--${_display.entry_type_class}`,
    _is_completed ? 'journal-item--completed journal-card--completed' : '',
    _has_time_metadata ? 'journal-card--timed' : '',
    _is_detail_open ? 'journal-item--detail-open' : '',
  ].filter(Boolean).join(' ');

  const _top = document.createElement('div');
  _top.className = 'journal-item__top journal-card__top';

  const _summary = document.createElement('button');
  _summary.type = 'button';
  _summary.className = 'journal-item__summary journal-card__summary';
  _summary.setAttribute('aria-expanded', _is_detail_open ? 'true' : 'false');
  _summary.setAttribute('aria-controls', _detail_id);
  _summary.addEventListener('click', () => {
    toggle_journal_detail(store, entry.id);
    render_journal(store, on_after_change);
  });

  const _avatar = document.createElement('span');
  _avatar.className = 'journal-card__avatar';
  _avatar.setAttribute('aria-hidden', 'true');
  _avatar.textContent = _display.entry_type_icon;
  _summary.appendChild(_avatar);

  const _content = document.createElement('span');
  _content.className = 'journal-card__content';

  const _meta_line = document.createElement('span');
  _meta_line.className = 'journal-card__meta-line';
  const _kind = document.createElement('span');
  _kind.className = 'journal-card__kind';
  _kind.textContent = _display.entry_type_label;
  _meta_line.appendChild(_kind);

  if (_display.left_schedule_label) {
    const _date = document.createElement('span');
    _date.className = 'journal-card__date';
    _date.textContent = _display.left_schedule_label;
    _meta_line.appendChild(_date);
  }
  _content.appendChild(_meta_line);

  const _title_line = document.createElement('span');
  _title_line.className = 'journal-item__title-line journal-card__title-line';
  const _name = document.createElement('span');
  _name.className = 'journal-item__name journal-card__title';
  _name.textContent = entry.title;
  _title_line.appendChild(_name);

  if (_display.right_relative_label) {
    const _countdown = document.createElement('span');
    _countdown.className = 'journal-countdown';
    apply_countdown_dataset(_countdown, _display.countdown_shape);
    _countdown.textContent = _display.right_relative_label;
    _title_line.appendChild(_countdown);
  }
  _content.appendChild(_title_line);

  const _excerpt = journal_card_excerpt(entry);
  if (_excerpt) {
    const _excerpt_el = document.createElement('span');
    _excerpt_el.className = 'journal-card__excerpt';
    _excerpt_el.textContent = _excerpt;
    _content.appendChild(_excerpt_el);
  }

  if (is_active_journal_snooze(entry, store.display_now)) {
    const _snooze_pill = document.createElement('span');
    _snooze_pill.className = 'journal-snooze-pill';
    _snooze_pill.textContent = `Snoozed until ${active_snooze_label(entry)}`;
    _content.appendChild(_snooze_pill);
  }

  _summary.appendChild(_content);
  _top.appendChild(_summary);
  _li.appendChild(_top);

  const _details = document.createElement('div');
  _details.className = 'journal-item__details journal-card__details';
  _details.id = _detail_id;
  _details.hidden = !_is_detail_open;

  const _actions = document.createElement('div');
  _actions.className = 'journal-actions';

  _actions.appendChild(render_snooze_split_button(store, entry, on_after_change));

  if (_is_todo) {
    const _toggle = document.createElement('button');
    _toggle.className = 'btn-subtle';
    _toggle.type = 'button';
    _toggle.textContent = entry.status === 'done' ? 'Mark active' : 'Complete';
    _toggle.addEventListener('click', async () => {
      set_status('Updating Journal entry...');
      try {
        await journal_api.update(entry.id, { completed: entry.status !== 'done' });
        await on_after_change();
        set_status('Journal entry updated.');
      } catch (_error) { set_status(_error.message); }
    });
    _actions.appendChild(_toggle);
  }

  const _can_edit = !(entry.kind === 'note' && store.notes_immutable);
  if (_can_edit) {
    const _edit = document.createElement('button');
    _edit.className = 'btn-subtle';
    _edit.type = 'button';
    _edit.textContent = 'Edit';
    _edit.addEventListener('click', () => edit_journal_item(store, entry));
    _actions.appendChild(_edit);
  }

  const _delete = document.createElement('button');
  _delete.className = 'btn-subtle btn-danger';
  _delete.type = 'button';
  _delete.textContent = 'Delete';
  _delete.addEventListener('click', async () => {
    set_status('Deleting Journal item...');
    try {
      await journal_api.delete(entry.id);
      await on_after_change();
      set_status('Journal item deleted.');
    } catch (_error) { set_status(_error.message); }
  });

  _actions.append(_delete);
  _details.appendChild(_actions);

  const _snooze_status = render_snooze_status(store, entry, on_after_change);
  if (_snooze_status) _details.appendChild(_snooze_status);

  if (entry.body) {
    const _desc = document.createElement('p');
    _desc.textContent = entry.body;
    _details.appendChild(_desc);
  }

  _details.appendChild(render_tag_chips(entry, on_after_change));

  const _meta_wrap = document.createElement('div');
  _meta_wrap.className = 'journal-meta';
  journal_meta_tags(entry).forEach((_text) => {
    const _tag = document.createElement('span');
    _tag.className = 'tag';
    _tag.textContent = _text;
    _meta_wrap.appendChild(_tag);
  });
  if (_meta_wrap.children.length) _details.appendChild(_meta_wrap);

  _li.appendChild(_details);
  return _li;
}

export function render_journal(store, on_after_change) {
  const _list = document.getElementById('journal-list');
  _list.innerHTML = '';
  const _items = visible_journal_items(store);
  sync_journal_toolbar(store);
  prune_journal_detail_ids(store, _items);
  if (_items.length === 0) return render_empty_state(store);

  _items.forEach((entry) => {
    _list.appendChild(render_journal_card(store, entry, on_after_change));
  });
  update_countdown_elements();
}

export async function load_journal(store) {
  set_status('Loading Journal...');
  const _items = await journal_api.list();
  store.items = sort_journal_entries(_items);
  set_status('');
}

function current_snooze_modal_entry(store) {
  return (store.items || []).find((entry) => String(entry.id) === String(store.snooze_entry_id)) || null;
}

function snooze_form_elements() {
  const form = document.getElementById('journal-snooze-form');
  return {
    modal: document.getElementById('journal-snooze-modal'),
    form,
    close: document.getElementById('close-journal-snooze-modal'),
    cancel: document.getElementById('cancel-journal-snooze-modal'),
    amount: document.getElementById('journal-snooze-amount'),
    preview: document.getElementById('journal-snooze-preview'),
    message: document.getElementById('journal-snooze-message'),
    mode_inputs: form ? [...form.querySelectorAll('input[name="mode"]')] : [],
    unit_inputs: form ? [...form.querySelectorAll('input[name="unit"]')] : [],
  };
}

function snooze_payload_from_form(form) {
  const data = new FormData(form);
  return {
    mode: String(data.get('mode') || DEFAULT_JOURNAL_SNOOZE.mode),
    unit: String(data.get('unit') || DEFAULT_JOURNAL_SNOOZE.unit),
    amount: Number(data.get('amount') || DEFAULT_JOURNAL_SNOOZE.amount),
  };
}

function set_radio_value(inputs = [], value) {
  inputs.forEach((input) => {
    input.checked = input.value === value;
  });
}

function update_snooze_until_availability(store) {
  const entry = current_snooze_modal_entry(store);
  const { form, mode_inputs } = snooze_form_elements();
  const until_input = mode_inputs.find((input) => input.value === 'until');
  if (!until_input || !form) return;
  const has_occurrence = Boolean(journal_entry_occurrence_date(entry || {}));
  until_input.disabled = !has_occurrence;
  until_input.closest?.('label')?.classList.toggle('is-disabled', !has_occurrence);
  if (!has_occurrence && until_input.checked) {
    const for_input = mode_inputs.find((input) => input.value === 'for');
    if (for_input) for_input.checked = true;
  }
}

function update_snooze_preview(store) {
  const entry = current_snooze_modal_entry(store);
  const { form, amount, preview } = snooze_form_elements();
  if (!form || !preview || !entry) return;
  const payload = snooze_payload_from_form(form);
  const unit = ['hours', 'days'].includes(payload.unit) ? payload.unit : DEFAULT_JOURNAL_SNOOZE.unit;
  const max = SNOOZE_LIMITS[unit] || SNOOZE_LIMITS.days;
  if (amount) amount.max = String(max);
  if (!Number.isInteger(payload.amount) || payload.amount < 1 || payload.amount > max) {
    preview.textContent = `Enter a whole number from 1 to ${max}.`;
    preview.classList.add('journal-snooze-preview--error');
    return;
  }
  const result = calculate_journal_snooze_preview(entry, payload, store.display_now || new Date());
  preview.textContent = result.message || '';
  preview.classList.toggle('journal-snooze-preview--error', result.ok === false);
}

function initialize_snooze_modal_form(store, entry) {
  const { form, mode_inputs, unit_inputs, amount } = snooze_form_elements();
  if (!form) return;
  const defaults = normalize_journal_snooze_settings(store.default_snooze || {});
  store.snooze_entry_id = entry?.id || null;
  set_radio_value(mode_inputs, defaults.mode);
  set_radio_value(unit_inputs, defaults.unit);
  if (amount) amount.value = String(defaults.amount);
  set_snooze_message('');
  update_snooze_until_availability(store);
  update_snooze_preview(store);
}

function open_journal_snooze_modal(store, entry) {
  initialize_snooze_modal_form(store, entry);
  journal_snooze_modal_controller?.open();
}

export function wire_journal_controls(store, refresh_handler, render_handler = refresh_handler) {
  const _search_input = document.getElementById('journal-search-input');
  _search_input?.addEventListener('input', () => {
    store.search_text = _search_input.value || '';
    render_handler();
  });

  document.querySelectorAll('[data-journal-filter]').forEach((_button) => {
    _button.addEventListener('click', () => {
      const _next_filter = _button.dataset.journalFilter || 'all';
      store.status_filter = ['all', 'open', 'completed', 'snoozed'].includes(_next_filter) ? _next_filter : 'all';
      if (store.status_filter === 'completed' && !store.show_completed) {
        store.show_completed = true;
        write_show_completed_preference(true);
      }
      render_handler();
    });
  });

  const _show_completed_toggle = document.getElementById('show-completed-toggle');
  if (_show_completed_toggle) {
    _show_completed_toggle.checked = store.show_completed;
    _show_completed_toggle.addEventListener('change', () => {
      store.show_completed = _show_completed_toggle.checked;
      if (!store.show_completed && store.status_filter === 'completed') store.status_filter = 'all';
      write_show_completed_preference(store.show_completed);
      render_handler();
    });
  }

  const _form = document.getElementById('journal-form');
  const _modal = document.getElementById('task-modal');
  const _open_modal_button = document.getElementById('open-task-modal');
  const _close_modal_button = document.getElementById('close-task-modal');
  const _cancel_modal_button = document.getElementById('cancel-task-modal');
  const _name_input = _form?.querySelector('input[name="title"]');
  const _snooze_elements = snooze_form_elements();

  _open_modal_button?.addEventListener('click', () => {
    reset_journal_form(store);
    set_form_message('');
  });

  const _task_modal = setup_modal({
    modal: _modal,
    open_button: _open_modal_button,
    close_button: _close_modal_button,
    cancel_button: _cancel_modal_button,
    form: _form,
    focus_on_open: _name_input,
    return_focus_to: _open_modal_button,
    on_open: () => set_form_message(''),
    on_close: () => {
      reset_journal_form(store);
      set_form_message('');
    },
  });
  journal_modal_controller = _task_modal;
  journal_snooze_modal_controller = setup_modal({
    modal: _snooze_elements.modal,
    close_button: _snooze_elements.close,
    cancel_button: _snooze_elements.cancel,
    form: _snooze_elements.form,
    focus_on_open: _snooze_elements.amount,
    return_focus_to: null,
    on_open: () => {
      set_snooze_message('');
      update_snooze_preview(store);
    },
    on_close: () => {
      store.snooze_entry_id = null;
      _snooze_elements.form?.reset();
      set_snooze_message('');
    },
  });

  _snooze_elements.form?.addEventListener('input', () => {
    update_snooze_until_availability(store);
    update_snooze_preview(store);
  });
  _snooze_elements.form?.addEventListener('change', () => {
    update_snooze_until_availability(store);
    update_snooze_preview(store);
  });
  _snooze_elements.form?.addEventListener('submit', async (_event) => {
    _event.preventDefault();
    const entry = current_snooze_modal_entry(store);
    if (!entry) {
      set_snooze_message('Choose a Journal entry to snooze.');
      return;
    }
    const payload = snooze_payload_from_form(_snooze_elements.form);
    const preview = calculate_journal_snooze_preview(entry, payload, store.display_now || new Date());
    if (!preview.ok) {
      set_snooze_message(preview.message);
      return;
    }
    set_snooze_message('Snoozing Journal entry...');
    try {
      await apply_journal_snooze(store, entry, payload, refresh_handler);
      journal_snooze_modal_controller?.close();
    } catch (_error) {
      set_snooze_message(_error.message);
    }
  });

  const _stop_countdown_updates = start_countdown_updates();
  window.addEventListener('pagehide', _stop_countdown_updates, { once: true });

  _form.addEventListener('submit', async (_event) => {
    _event.preventDefault();
    const { payload: _payload, error: _payload_error } = journal_payload_from_form_data(new FormData(_form));
    if (_payload_error) return set_form_message(_payload_error);

    const _editing_id = store.editing_id;
    set_form_message(_editing_id ? 'Updating Journal item...' : 'Creating Journal item...');
    try {
      if (_editing_id) await journal_api.update(_editing_id, _payload);
      else await journal_api.create(_payload);
      _form.reset();
      await refresh_handler();
      _task_modal?.close();
      set_status(_editing_id ? 'Journal item updated.' : 'Journal item created.');
    } catch (_error) {
      set_form_message(_error.message);
    }
  });

  return _stop_countdown_updates;
}
