import { create_calendar_store, initialize_calendar_view, reload_calendar_data, refresh_calendar_view } from './calendar.js';
import { create_todo_store, load_todos, render_todos, wire_todo_controls } from './todos.js';

const todo_store = create_todo_store();
const calendar_store = create_calendar_store();

function render_current() {
  render_todos(todo_store, refresh);
  refresh_calendar_view(calendar_store);
}

async function refresh() {
  try {
    await load_todos(todo_store);
    render_current();
    if (calendar_store.initialized) await reload_calendar_data(calendar_store);
  } catch (_error) {
    document.getElementById('todo-status').textContent = `Unable to load to-dos: ${_error.message}`;
  }
}

async function show_view(view_id) {
  document.body.classList.toggle('is-calendar-view', view_id === 'calendar-view');
  document.querySelectorAll('.app-view').forEach((view) => {
    view.hidden = view.id !== view_id;
  });
  document.querySelectorAll('[data-view-target]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.viewTarget === view_id);
  });

  if (view_id === 'calendar-view') {
    await initialize_calendar_view(calendar_store);
    refresh_calendar_view(calendar_store);
  }
}

document.querySelectorAll('[data-view-target]').forEach((button) => {
  button.addEventListener('click', () => {
    show_view(button.dataset.viewTarget);
  });
});

wire_todo_controls(todo_store, refresh, render_current);
refresh();
