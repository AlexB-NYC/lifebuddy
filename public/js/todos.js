import { todo_api } from './api.js';
import { format_datetime, to_iso_or_null } from './date_utils.js';

const SHOW_COMPLETED_STORAGE_KEY = 'lifebuddy_show_completed';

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
  return store.items.filter((_todo) => !_todo.completed);
}

function set_status(message) { document.getElementById('todo-status').textContent = message || ''; }
function set_form_message(message) { document.getElementById('todo-form-message').textContent = message || ''; }

function todo_meta_tags(todo_item) {
  const _tags = [];
  if (todo_item.project) _tags.push(`Project: ${todo_item.project}`);
  const _do_label = format_datetime(todo_item.do_at);
  const _due_label = format_datetime(todo_item.due_at);
  if (_do_label) _tags.push(`Do: ${_do_label}`);
  if (_due_label) _tags.push(`Due: ${_due_label}`);
  return _tags;
}

function todo_tag_names(todo_item) {
  return (todo_item.tags || []).map((_tag) => _tag.name).filter(Boolean);
}

function render_tag_chips(todo_item) {
  const _names = todo_tag_names(todo_item);
  if (!_names.length) return null;

  const _wrap = document.createElement('div');
  _wrap.className = 'todo-tags';
  _names.forEach((_name) => {
    const _tag = document.createElement('span');
    _tag.className = 'todo-tag';
    _tag.textContent = _name;
    _wrap.appendChild(_tag);
  });
  return _wrap;
}

function render_empty_state(show_completed) {
  const _list = document.getElementById('todo-list');
  const _item = document.createElement('li');
  _item.className = 'todo-item';
  _item.textContent = show_completed ? 'No to-dos found. Add one above to get started.' : 'No active to-dos. Add one above to get started.';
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
    const _name = document.createElement('h4'); _name.className = 'todo-item__name'; _name.textContent = todo_item.name;

    const _actions = document.createElement('div'); _actions.className = 'todo-actions';
    const _toggle = document.createElement('button'); _toggle.className = 'btn-subtle'; _toggle.textContent = todo_item.completed ? 'Mark active' : 'Complete';
    _toggle.addEventListener('click', async () => {
      set_status('Updating task...');
      try {
        await todo_api.update(todo_item.id, { completed: todo_item.completed ? 0 : 1 });
        await on_after_change();
        set_status('Task updated.');
      } catch (_error) { set_status(_error.message); }
    });

    const _delete = document.createElement('button'); _delete.className = 'btn-subtle btn-danger'; _delete.textContent = 'Delete';
    _delete.addEventListener('click', async () => {
      set_status('Deleting task...');
      try {
        await todo_api.delete(todo_item.id);
        await on_after_change();
        set_status('Task deleted.');
      } catch (_error) { set_status(_error.message); }
    });

    _actions.append(_toggle, _delete);
    _top.append(_name, _actions);
    _li.appendChild(_top);

    if (todo_item.description) {
      const _desc = document.createElement('p');
      _desc.textContent = todo_item.description;
      _li.appendChild(_desc);
    }

    const _tag_chips = render_tag_chips(todo_item);
    if (_tag_chips) _li.appendChild(_tag_chips);

    const _meta_wrap = document.createElement('div'); _meta_wrap.className = 'todo-meta';
    todo_meta_tags(todo_item).forEach((_text) => {
      const _tag = document.createElement('span'); _tag.className = 'tag'; _tag.textContent = _text; _meta_wrap.appendChild(_tag);
    });
    if (_meta_wrap.children.length) _li.appendChild(_meta_wrap);

    const _tag_editor = document.createElement('div'); _tag_editor.className = 'todo-tag-editor';
    const _tag_label = document.createElement('label'); _tag_label.textContent = 'Tags';
    const _tag_input = document.createElement('input');
    _tag_input.type = 'text';
    _tag_input.maxLength = 240;
    _tag_input.placeholder = 'Tags, comma separated';
    _tag_input.value = todo_tag_names(todo_item).join(', ');
    _tag_label.appendChild(_tag_input);
    const _save_tags = document.createElement('button');
    _save_tags.type = 'button';
    _save_tags.className = 'btn-subtle';
    _save_tags.textContent = 'Save tags';
    _save_tags.addEventListener('click', async () => {
      set_status('Updating tags...');
      try {
        await todo_api.update(todo_item.id, { tags: _tag_input.value });
        await on_after_change();
        set_status('Tags updated.');
      } catch (_error) { set_status(_error.message); }
    });
    _tag_editor.append(_tag_label, _save_tags);
    _li.appendChild(_tag_editor);

    _list.appendChild(_li);
  });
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
  _form.addEventListener('submit', async (_event) => {
    _event.preventDefault();
    const _form_data = new FormData(_form);
    const _name = String(_form_data.get('name') || '').trim();
    if (!_name) return set_form_message('Name is required.');

    const _payload = {
      name: _name,
      description: String(_form_data.get('description') || '').trim() || null,
      do_at: to_iso_or_null(String(_form_data.get('do_at') || '')),
      due_at: to_iso_or_null(String(_form_data.get('due_at') || '')),
      project: String(_form_data.get('project') || '').trim() || null,
      tags: String(_form_data.get('tags') || '').trim() || null,
    };

    set_form_message('Creating to-do...');
    try {
      await todo_api.create(_payload);
      _form.reset();
      set_form_message('To-do created.');
      await refresh_handler();
    } catch (_error) {
      set_form_message(_error.message);
    }
  });
}
