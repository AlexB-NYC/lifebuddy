import test from 'node:test';
import assert from 'node:assert/strict';
import { create_todo_store, visible_todo_items } from '../public/js/todos.js';

function with_local_storage(storage, callback) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });

  try {
    callback();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
}

test('todo store hides completed items by default', () => {
  with_local_storage({ getItem: () => null }, () => {
    const store = create_todo_store();
    assert.equal(store.show_completed, false);
  });
});

test('todo store reads persisted show-completed preference', () => {
  with_local_storage({ getItem: () => 'true' }, () => {
    const store = create_todo_store();
    assert.equal(store.show_completed, true);
  });
});

test('visible todo items include completed items only when enabled', () => {
  const items = [
    { id: 'active', completed: 0 },
    { id: 'done', completed: 1 },
  ];

  assert.deepEqual(visible_todo_items({ items, show_completed: false }).map((todo) => todo.id), ['active']);
  assert.deepEqual(visible_todo_items({ items, show_completed: true }).map((todo) => todo.id), ['active', 'done']);
});
