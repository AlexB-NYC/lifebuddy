import { is_due_soon } from './date_utils.js';

export function compute_summary(todo_items) {
  const _active = todo_items.filter((_todo) => !_todo.completed).length;
  const _completed = todo_items.filter((_todo) => !!_todo.completed).length;
  const _due_soon = todo_items.filter((_todo) => !_todo.completed && is_due_soon(_todo.due_at)).length;
  return { active: _active, completed: _completed, due_soon: _due_soon };
}

export function render_summary(todo_items) {
  const _summary = compute_summary(todo_items);
  document.getElementById('summary-active').textContent = String(_summary.active);
  document.getElementById('summary-completed').textContent = String(_summary.completed);
  document.getElementById('summary-due-soon').textContent = String(_summary.due_soon);
}
