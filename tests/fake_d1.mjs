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
    if (normalized.startsWith('insert into calendar_days')) {
      const key = `${this.values[1]}:${this.values[2]}`;
      const current = [...this.db.calendar_days.values()].find((day) => `${day.user_id}:${day.date}` === key);
      const id = current?.id || this.values[0];
      this.db.calendar_days.set(id, {
        id,
        user_id: this.values[1],
        date: this.values[2],
        location: this.values[3],
        lodging_name: this.values[4],
        lodging_type: this.values[5],
        notes: this.values[6],
        created_at: current?.created_at || this.values[7],
        updated_at: this.values[8],
      });
      return { success: true };
    }
    if (normalized.startsWith('insert into calendar_entries')) {
      this.db.calendar_entries.set(this.values[0], {
        id: this.values[0],
        user_id: this.values[1],
        date: this.values[2],
        kind: this.values[3],
        title: this.values[4],
        start_time: this.values[5],
        end_time: this.values[6],
        origin: this.values[7],
        destination: this.values[8],
        mode: this.values[9],
        sort_order: this.values[10],
        details_json: this.values[11],
        created_at: this.values[12],
        updated_at: this.values[13],
      });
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
    if (normalized.startsWith('insert or ignore into tags')) {
      const key = `${this.values[1]}:${this.values[3]}`;
      if (!this.db.tags.has(key)) {
        this.db.tags.set(key, {
          id: this.values[0],
          user_id: this.values[1],
          name: this.values[2],
          slug: this.values[3],
          created_at: this.values[4],
          updated_at: this.values[5],
        });
      }
      return { success: true };
    }
    if (normalized.startsWith('delete from taggings')) {
      for (const [key, tagging] of this.db.taggings.entries()) {
        if (
          tagging.user_id === this.values[0]
          && tagging.entity_type === this.values[1]
          && tagging.entity_id === this.values[2]
        ) {
          this.db.taggings.delete(key);
        }
      }
      return { success: true };
    }
    if (normalized.startsWith('insert or ignore into taggings')) {
      const key = `${this.values[0]}:${this.values[2]}:${this.values[3]}:${this.values[1]}`;
      if (!this.db.taggings.has(key)) {
        this.db.taggings.set(key, {
          user_id: this.values[0],
          tag_id: this.values[1],
          entity_type: this.values[2],
          entity_id: this.values[3],
          created_at: this.values[4],
        });
      }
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
    if (normalized.startsWith('insert into pending_messages')) {
      const key = `${this.values[2]}:${this.values[3]}:${this.values[4]}`;
      const current = this.db.pending_messages.get(key);
      this.db.pending_messages.set(key, {
        id: current?.id || this.values[0],
        user_id: this.values[1],
        provider: this.values[2],
        external_user_id: this.values[3],
        kind: this.values[4],
        payload: this.values[5],
        created_at: current?.created_at || this.values[6],
        updated_at: this.values[7],
      });
      return { success: true };
    }
    if (normalized.startsWith('delete from pending_messages')) {
      this.db.pending_messages.delete(`${this.values[0]}:${this.values[1]}:${this.values[2]}`);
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
    if (normalized.includes('from pending_messages')) {
      return this.db.pending_messages.get(`${this.values[0]}:${this.values[1]}:${this.values[2]}`) || null;
    }
    if (normalized.includes('from tags') && normalized.includes('where user_id = ?1 and slug = ?2')) {
      return this.db.tags.get(`${this.values[0]}:${this.values[1]}`) || null;
    }
    if (normalized.includes('from calendar_days') && normalized.includes('order by date desc limit 1')) {
      const [user_id, date] = this.values;
      const rows = [...this.db.calendar_days.values()]
        .filter((day) => day.user_id === user_id && day.date <= date && String(day.location || '').trim())
        .sort((left, right) => right.date.localeCompare(left.date));
      return rows[0] || null;
    }
    throw new Error(`Unsupported first SQL: ${this.sql}`);
  }

  async all() {
    const normalized = this.sql.replace(/\s+/g, ' ').trim().toLowerCase();
    if (normalized.includes('from calendar_days')) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.calendar_days.values()]
        .filter((day) => day.user_id === user_id && day.date >= start_date && day.date <= end_date)
        .sort((left, right) => left.date.localeCompare(right.date));
      return { results: rows };
    }

    if (normalized.includes('from calendar_entries')) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.calendar_entries.values()]
        .filter((entry) => entry.user_id === user_id && entry.date >= start_date && entry.date <= end_date)
        .sort((left, right) => (
          left.date.localeCompare(right.date)
          || Number(left.sort_order || 0) - Number(right.sort_order || 0)
          || String(left.start_time || '').localeCompare(String(right.start_time || ''))
        ));
      return { results: rows };
    }

    if (normalized.includes('from taggings') && normalized.includes('join tags')) {
      const user_id = this.values[0];
      const entity_type = this.values[1];
      const entity_ids = new Set(this.values.slice(2));
      const rows = [];

      for (const tagging of this.db.taggings.values()) {
        if (tagging.user_id !== user_id || tagging.entity_type !== entity_type || !entity_ids.has(tagging.entity_id)) continue;
        const tag = [...this.db.tags.values()].find((_tag) => _tag.user_id === user_id && _tag.id === tagging.tag_id);
        if (!tag) continue;
        rows.push({
          entity_id: tagging.entity_id,
          id: tag.id,
          name: tag.name,
          slug: tag.slug,
        });
      }

      rows.sort((left, right) => left.name.toLowerCase().localeCompare(right.name.toLowerCase()) || left.name.localeCompare(right.name));
      return { results: rows };
    }

    if (normalized.includes('from tags')) {
      const user_id = this.values[0];
      const rows = [...this.db.tags.values()]
        .filter((tag) => tag.user_id === user_id)
        .map((tag) => ({ id: tag.id, name: tag.name, slug: tag.slug }))
        .sort((left, right) => left.name.toLowerCase().localeCompare(right.name.toLowerCase()) || left.name.localeCompare(right.name));
      return { results: rows };
    }

    if (!normalized.includes('from todos')) throw new Error(`Unsupported all SQL: ${this.sql}`);

    if (normalized.includes("status != 'cancelled'")) {
      const [user_id, start_date, end_date] = this.values;
      const rows = [...this.db.todos.values()]
        .filter((todo) => todo.user_id === user_id && todo.status !== 'cancelled')
        .filter((todo) => {
          const dates = [todo.due_date, todo.due_at && String(todo.due_at).slice(0, 10), todo.do_at && String(todo.do_at).slice(0, 10)].filter(Boolean);
          return dates.some((date) => date >= start_date && date <= end_date);
        });
      return { results: sort_todos(rows) };
    }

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
    this.calendar_days = new Map();
    this.calendar_entries = new Map();
    this.tags = new Map();
    this.taggings = new Map();
    this.user_identities = new Map();
    this.processed_messages = new Map();
    this.pending_messages = new Map();
    this.prepared_sql = [];
  }

  prepare(sql) {
    this.prepared_sql.push(sql);
    return new FakeStatement(this, sql);
  }
}
