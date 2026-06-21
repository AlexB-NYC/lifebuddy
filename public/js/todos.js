import { todo_api } from './api.js';
import { format_datetime, format_todo_due_label, format_todo_time_remaining, to_iso_or_null } from './date_utils.js';
import { setup_modal } from './modal.js';

const SHOW_COMPLETED_STORAGE_KEY = 'lifebuddy_show_completed';
let countdown_timer_id = null;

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

export function create_todo_store() {
  return { items: [], show_completed: read_show_completed_preference(), is_loading: false };
}

export function visible_todo_items(store) {
  if (store.show_completed) return store.items;
  return store.items.filter((_todo) => _todo.entry_type === 'event' || !_todo.completed);
}

function set_status(message) { document.getElementById('todo-status').textContent = message || ''; }
function set_form_message(message) { document.getElementById('todo-form-message').textContent = message || ''; }

function countdown_todo_from_element(element) {
  return {
    due_at: element.dataset.countdownDueAt || null,
    due_date: element.dataset.countdownDueDate || null,
    due_start_time: element.dataset.countdownDueStartTime || null,
    due_duration_minutes: element.dataset.countdownDueDurationMinutes || null,
    entry_type: element.dataset.countdownEntryType || null,
  };
}

function update_countdown_elements(now = new Date()) {
  document.querySelectorAll('.todo-countdown').forEach((_element) => {
    const _label = format_todo_time_remaining(countdown_todo_from_element(_element), now);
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

function todo_meta_tags(todo_item) {
  const _tags = [todo_item.entry_type === 'event' ? 'Event' : 'To-Do'];
  if (todo_item.project) _tags.push(`Project: ${todo_item.project}`);
  const _do_label = format_datetime(todo_item.do_at);
  const _due_label = format_todo_due_label(todo_item);
  if (_do_label) _tags.push(`Do: ${_do_label}`);
  if (_due_label) _tags.push(`Due: ${_due_label}`);
  return _tags;
}

function todo_tag_names(todo_item) {
  return (todo_item.tags || []).map((_tag) => _tag.name).filter(Boolean);
}

function render_tag_chips(todo_item, on_after_change) {
  const _wrap = document.createElement('div');
  _wrap.className = 'todo-tags';

  (todo_item.tags || []).forEach((_todo_tag) => {
    const _tag = document.createElement('span');
    _tag.className = 'todo-tag';
    _tag.textContent = _todo_tag.name;

    const _remove = document.createElement('button');
    _remove.type = 'button';
    _remove.className = 'todo-tag__remove';
    _remove.setAttribute('aria-label', `Remove ${_todo_tag.name} tag`);
    _remove.textContent = 'x';
    _remove.addEventListener('click', async (_event) => {
      _event.stopPropagation();
      const _next_tags = (todo_item.tags || [])
        .filter((_tag_item) => _tag_item.id !== _todo_tag.id)
        .map((_tag_item) => _tag_item.name);
      set_status('Removing tag...');
      try {
        await todo_api.update(todo_item.id, { tags: _next_tags });
        await on_after_change();
        set_status('Tag removed.');
      } catch (_error) { set_status(_error.message); }
    });

    _tag.appendChild(_remove);
    _wrap.appendChild(_tag);
  });

  const _add_link = document.createElement('button');
  _add_link.type = 'button';
  _add_link.className = 'todo-add-tag';
  _add_link.textContent = 'add tag';

  const _show_input = () => {
    const _input = document.createElement('input');
    _input.type = 'text';
    _input.className = 'todo-add-tag-input';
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
        await todo_api.update(todo_item.id, { tags: [...todo_tag_names(todo_item), _tag_name] });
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

function render_empty_state(show_completed) {
  const _list = document.getElementById('todo-list');
  const _item = document.createElement('li');
  _item.className = 'todo-item';
  _item.textContent = show_completed ? 'No entries found. Add one above to get started.' : 'No active To-Dos or events. Add one above to get started.';
  _list.appendChild(_item);
}

export function render_todos(store, on_after_change) {
  const _list = document.getElementById('todo-list');
  _list.innerHTML = '';
  const _items = visible_todo_items(store);
  if (_items.length === 0) return render_empty_state(store.show_completed);

  _items.forEach((todo_item) => {
    const _li = document.createElement('li');
    _li.className = `todo-item ${todo_item.completed ? 'todo-item--completed' : ''}`;

    const _top = document.createElement('div'); _top.className = 'todo-item__top';
    const _title_line = document.createElement('div'); _title_line.className = 'todo-item__title-line';
    const _name = document.createElement('h4'); _name.className = 'todo-item__name'; _name.textContent = todo_item.name;
    _title_line.appendChild(_name);

    const _countdown_label = format_todo_time_remaining(todo_item);
    if (_countdown_label) {
      const _countdown = document.createElement('span');
      _countdown.className = 'todo-countdown';
      if (todo_item.due_at) _countdown.dataset.countdownDueAt = todo_item.due_at;
      if (todo_item.due_date) _countdown.dataset.countdownDueDate = todo_item.due_date;
      if (todo_item.due_start_time) _countdown.dataset.countdownDueStartTime = todo_item.due_start_time;
      if (todo_item.due_duration_minutes) _countdown.dataset.countdownDueDurationMinutes = String(todo_item.due_duration_minutes);
      if (todo_item.entry_type) _countdown.dataset.countdownEntryType = todo_item.entry_type;
      _countdown.textContent = _countdown_label;
      _title_line.appendChild(_countdown);
    }

    const _actions = document.createElement('div'); _actions.className = 'todo-actions';
    const _type_toggle = document.createElement('label');
    _type_toggle.className = 'todo-toggle todo-type-toggle';
    const _type_checkbox = document.createElement('input');
    _type_checkbox.type = 'checkbox';
    _type_checkbox.checked = todo_item.entry_type !== 'event';
    _type_checkbox.setAttribute('aria-label', `Mark ${todo_item.name || todo_item.title} as To-Do`);
    _type_checkbox.addEventListener('change', async () => {
      set_status('Updating entry type...');
      try {
        await todo_api.update(todo_item.id, { entry_type: _type_checkbox.checked ? 'todo' : 'event' });
        await on_after_change();
        set_status('Entry type updated.');
      } catch (_error) { set_status(_error.message); }
    });
    _type_toggle.append(_type_checkbox, document.createTextNode('To-Do'));
    _actions.appendChild(_type_toggle);

    if (todo_item.entry_type !== 'event') {
      const _toggle = document.createElement('button'); _toggle.className = 'btn-subtle'; _toggle.textContent = todo_item.completed ? 'Mark active' : 'Complete';
      _toggle.addEventListener('click', async () => {
        set_status('Updating task...');
        try {
          await todo_api.update(todo_item.id, { completed: todo_item.completed ? 0 : 1 });
          await on_after_change();
          set_status('Task updated.');
        } catch (_error) { set_status(_error.message); }
      });
      _actions.appendChild(_toggle);
    }

    const _delete = document.createElement('button'); _delete.className = 'btn-subtle btn-danger'; _delete.textContent = 'Delete';
    _delete.addEventListener('click', async () => {
      set_status('Deleting task...');
      try {
        await todo_api.delete(todo_item.id);
        await on_after_change();
        set_status('Task deleted.');
      } catch (_error) { set_status(_error.message); }
    });

    _actions.appendChild(_delete);
    _top.append(_title_line, _actions);
    _li.appendChild(_top);

    if (todo_item.description) {
      const _desc = document.createElement('p');
      _desc.textContent = todo_item.description;
      _li.appendChild(_desc);
    }

    _li.appendChild(render_tag_chips(todo_item, on_after_change));

    const _meta_wrap = document.createElement('div'); _meta_wrap.className = 'todo-meta';
    todo_meta_tags(todo_item).forEach((_text) => {
      const _tag = document.createElement('span'); _tag.className = 'tag'; _tag.textContent = _text; _meta_wrap.appendChild(_tag);
    });
    if (_meta_wrap.children.length) _li.appendChild(_meta_wrap);

    _list.appendChild(_li);
  });
  update_countdown_elements();
}

export async function load_todos(store) {
  set_status('Loading to-dos...');
  const _items = await todo_api.list();
  store.items = _items;
  set_status('');
}

export function wire_todo_controls(store, refresh_handler, render_handler = refresh_handler) {
  const _show_completed_toggle = document.getElementById('show-completed-toggle');
  if (_show_completed_toggle) {
    _show_completed_toggle.checked = store.show_completed;
    _show_completed_toggle.addEventListener('change', () => {
      store.show_completed = _show_completed_toggle.checked;
      write_show_completed_preference(store.show_completed);
      render_handler();
    });
  }

  const _form = document.getElementById('todo-form');
  const _modal = document.getElementById('task-modal');
  const _open_modal_button = document.getElementById('open-task-modal');
  const _close_modal_button = document.getElementById('close-task-modal');
  const _cancel_modal_button = document.getElementById('cancel-task-modal');
  const _name_input = _form?.querySelector('input[name="name"]');

  const _task_modal = setup_modal({
    modal: _modal,
    open_button: _open_modal_button,
    close_button: _close_modal_button,
    cancel_button: _cancel_modal_button,
    form: _form,
    focus_on_open: _name_input,
    return_focus_to: _open_modal_button,
    on_open: () => set_form_message(''),
    on_close: () => set_form_message(''),
  });
  const _stop_countdown_updates = start_countdown_updates();
  window.addEventListener('pagehide', _stop_countdown_updates, { once: true });

  _form.addEventListener('submit', async (_event) => {
    _event.preventDefault();
    const _form_data = new FormData(_form);
    const _name = String(_form_data.get('name') || '').trim();
    if (!_name) return set_form_message('Name is required.');

    const _payload = {
      name: _name,
      description: String(_form_data.get('description') || '').trim() || null,
      entry_type: _form_data.get('entry_type_todo') === 'on' ? 'todo' : 'event',
      do_at: to_iso_or_null(String(_form_data.get('do_at') || '')),
      due_at: to_iso_or_null(String(_form_data.get('due_at') || '')),
      project: String(_form_data.get('project') || '').trim() || null,
    };

    set_form_message('Creating entry...');
    try {
      await todo_api.create(_payload);
      _form.reset();
      await refresh_handler();
      _task_modal?.close();
      set_status('Entry created.');
    } catch (_error) {
      set_form_message(_error.message);
    }
  });

  return _stop_countdown_updates;
}
