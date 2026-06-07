import assert from 'node:assert/strict';

function todo_from_binds(values) {
  return {
    id: values[0],
    user_id: values[1],
    title: values[2],
    notes: values[3],
    status: values[4],
    priority: values[5],
    due_date: values[6],
    due_time: values[7],
    timezone: values[8],
    source: values[9],
    raw_input: values[10],
    created_at: values[11],
    updated_at: values[12],
    completed_at: values[13],
    name: values[14],
    description: values[15],
    due_at: values[16],
    do_at: values[17],
    project: values[18],
    completed: values[19],
  };
}

function sort_todos(todos) {
  return [...todos].sort((a, b) => {
    const due_a = a.due_date || '9999-99-99';
    const due_b = b.due_date || '9999-99-99';
    if (due_a !== due_b) return due_a.localeCompare(due_b);
    return String(a.created_at).localeCompare(String(b.created_at));
  });
}

class FakeStatement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
    this.values = [];
  }

  bind(...values) {
    this.values = values;
    return this;
  }

  async run() {
    const normalized = this.sql.replace(/\s+/g, ' ').trim().toLowerCase();
    if (normalized.startsWith('insert into todos')) {
      this.db.todos.set(this.values[0], todo_from_binds(this.values));
      return { success: true };
    }
    if (normalized.startsWith('update todos')) {
      const current = this.db.todos.get(this.values[0]);
      assert.ok(current, 'todo should exist before update');
      this.db.todos.set(this.values[0], {
        ...current,
        title: this.values[1],
        notes: this.values[2],
        status: this.values[3],
        priority: this.values[4],
        due_date: this.values[5],
        due_time: this.values[6],
        timezone: this.values[7],
        source: this.values[8],
        raw_input: this.values[9],
        updated_at: this.values[10],
        completed_at: this.values[11],
        name: this.values[12],
        description: this.values[13],
        due_at: this.values[14],
        do_at: this.values[15],
        project: this.values[16],
        completed: this.values[17],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into user_identities')) {
      this.db.user_identities.set(`${this.values[2]}:${this.values[3]}`, {
        id: this.values[0],
        user_id: this.values[1],
        provider: this.values[2],
        external_user_id: this.values[3],
        display_name: this.values[4],
        created_at: this.values[5],
        updated_at: this.values[6],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert or ignore into processed_messages')) {
      const key = `${this.values[1]}:${this.values[2]}`;
      if (!this.db.processed_messages.has(key)) {
        this.db.processed_messages.set(key, {
          id: this.values[0],
          provider: this.values[1],
          external_message_id: this.values[2],
          processed_at: this.values[3],
        });
      }
      return { success: true };
    }
    throw new Error(`Unsupported run SQL: ${this.sql}`);
  }

  async first() {
    const normalized = this.sql.replace(/\s+/g, ' ').trim().toLowerCase();
    if (normalized.includes('from todos where id = ?1 and user_id = ?2')) {
      const todo = this.db.todos.get(this.values[0]);
      return todo?.user_id === this.values[1] ? todo : null;
    }
    if (normalized.includes('from todos where id = ?1')) {
      return this.db.todos.get(this.values[0]) || null;
    }
    if (normalized.includes('from processed_messages')) {
      return this.db.processed_messages.get(`${this.values[0]}:${this.values[1]}`) || null;
    }
    throw new Error(`Unsupported first SQL: ${this.sql}`);
  }

  async all() {
    const normalized = this.sql.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!normalized.includes('from todos')) throw new Error(`Unsupported all SQL: ${this.sql}`);

    let index = 0;
    let todos = [...this.db.todos.values()];
    if (normalized.includes('user_id = ?')) {
      const user_id = this.values[index++];
      todos = todos.filter((todo) => todo.user_id === user_id);
    }
    if (normalized.includes('status = ?')) {
      const status = this.values[index++];
      todos = todos.filter((todo) => todo.status === status);
    }
    if (normalized.includes('due_date = ?')) {
      const due_date = this.values[index++];
      todos = todos.filter((todo) => todo.due_date === due_date);
    }
    return { results: sort_todos(todos) };
  }
}

export class FakeD1 {
  constructor() {
    this.todos = new Map();
    this.user_identities = new Map();
    this.processed_messages = new Map();
    this.prepared_sql = [];
  }

  prepare(sql) {
    this.prepared_sql.push(sql);
    return new FakeStatement(this, sql);
  }
}
