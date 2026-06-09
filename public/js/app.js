import { render_summary } from './dashboard.js';
import { create_todo_store, load_todos, render_todos, wire_todo_controls } from './todos.js';

const todo_store = create_todo_store();

function render_current() {
  render_summary(todo_store.items);
  render_todos(todo_store, refresh);
}

async function refresh() {
  try {
    await load_todos(todo_store);
    render_current();
  } catch (_error) {
    document.getElementById('todo-status').textContent = `Unable to load to-dos: ${_error.message}`;
  }
}

wire_todo_controls(todo_store, refresh, render_current);
refresh();
