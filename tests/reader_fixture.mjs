import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

// Isolated SQLite plus an in-memory object store. Neither adapter has network access.
export function reader_fixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../docs/database_schema.sql', import.meta.url), 'utf8'));
  function prepare(sql) {
    const indices = [];
    const positional_sql = sql.replace(/\?(\d+)/g, (_, index) => {
      indices.push(Number(index) - 1);
      return '?';
    });
    const stmt = () => sqlite.prepare(positional_sql);
    function bound(params) {
      const values = indices.length ? indices.map((index) => params[index]) : params;
      return {
        all: async () => ({ results: stmt().all(...values) }),
        first: async (field) => {
          const row = stmt().get(...values);
          return field ? row?.[field] ?? null : row ?? null;
        },
        run: () => ({ meta: stmt().run(...values) }),
      };
    }
    return { ...bound([]), bind: (...params) => bound(params) };
  }
  const db = {
    prepare,
    withSession: () => ({ prepare }),
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const result = [];
        for (const statement of statements) result.push(statement.run());
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const objects = new Map();
  const env = {
    DB: db, READER_PREVIEW: '1', DEFAULT_USER_ID: 'default', APP_TIMEZONE: 'America/New_York',
    FILE_BUCKET: { get: async (key) => objects.get(key) ?? null },
  };
  return { db, sqlite, env, objects, close: () => sqlite.close() };
}

export function seed_organizer(sqlite, user_id) {
  const date = '2026-12-07';
  const audit_fields = { created_at: date, updated_at: date };
  const id = (label) => user_id + '-' + label;
  function insert(table, record) {
    const columns = Object.keys(record);
    sqlite.prepare(`INSERT INTO ${table} (${columns.join(', ')})
      VALUES (${columns.map(() => '?').join(',')})`).run(...Object.values(record));
  }
  insert('calendar_days', { ...audit_fields, user_id, id: id('day'), date: '2026-12-06', location: id('city'), notes: id('day notes') });
  insert('calendar_entries', { ...audit_fields, user_id, id: id('flight'), date, title: id('trip'), kind: 'transport',
    details_json: JSON.stringify({ token: 'internal-only', travel: { origin_airport_code: 'JFK', layovers: [{ airport_label: 'Seattle', token: 'internal-only' }] } }) });
  insert('journal_entries', { ...audit_fields, user_id, id: id('todo'), title: id('todo'), entry_type: 'todo', entry_date: date, body: id('memo') });
  insert('entry_snoozes', { user_id, entity_type: 'journal_entry', entity_id: id('todo'), snoozed_until: '2026-12-10' });
  insert('tags', { ...audit_fields, user_id, id: id('tag'), slug: id('tag'), name: id('fitness') });
  insert('taggings', { user_id, tag_id: id('tag'), entity_id: id('todo'), entity_type: 'journal_entry', created_at: date });
  insert('telegram_reminders', { ...audit_fields, user_id, id: id('reminder'), entity_type: 'journal_entry', entity_id: id('todo'),
    lead_minutes: 15, scheduled_at: date, delivery_state: 'failed', last_error: 'internal-only' });
  insert('work_employers', { ...audit_fields, user_id, id: id('job'), name: id('job'), notes: id('employer notes') });
  insert('work_shift_templates', { ...audit_fields, user_id, id: id('shift'), employer_id: id('job'),
    start_date: '2026-12-01', start_time: '08:00', end_time: '16:00', weekdays_json: '[0,1]', notes: id('shift notes') });
  insert('work_shift_skips', { ...audit_fields, user_id, id: id('skip'), shift_template_id: id('shift'), occurrence_date: '2026-12-06' });
  insert('work_shift_occurrence_overrides', { ...audit_fields, user_id, id: id('override'), shift_template_id: id('shift'),
    employer_name: id('job'), occurrence_date: date, effective_date: date, start_time: '10:00', end_time: '17:00', notes: id('edited shift') });
  insert('user_settings', { ...audit_fields, user_id, setting_key: 'calendar.location_colors',
    setting_value: JSON.stringify([{ location: id('city'), color: '#FFFFFF' }]) });
  insert('user_settings', { ...audit_fields, user_id, setting_key: 'token', setting_value: 'internal-only' });
  insert('calendar_time_abstractions', { ...audit_fields, user_id, id: id('time'), name: id('sunrise'),
    aliases: '[]', start_time: '06:00', duration_minutes: 30 });
  insert('finance_accounts', { ...audit_fields, user_id, id: id('bank'), name: id('bank'), account_type: 'asset',
    is_bank_account: 1, is_default_bank_account: 1, initial_balance_cents: 10000 });
  insert('finance_accounts', { ...audit_fields, user_id, id: id('expense'), name: id('expense'), account_type: 'expense' });
  insert('finance_recurring_templates', { ...audit_fields, user_id, id: id('series'), description: id('rent'), start_date: '2026-12-05',
    frequency: 'daily', bank_account_id: id('bank'), offset_account_id: id('expense'), amount_cents: 1000, entry_kind: 'expense' });
  insert('finance_recurring_skips', { id: id('finance-skip'), recurring_template_id: id('series'), occurrence_date: '2026-12-05', created_at: date });
  insert('finance_journal_entries', { ...audit_fields, user_id, id: id('posting'), entry_date: date, description: id('posted rent'),
    recurring_template_id: id('series'), occurrence_date: date, raw_input: 'internal-only' });
  insert('finance_journal_lines', { id: id('line'), entry_id: id('posting'), account_id: id('bank'), credit_cents: 500, debit_cents: 0,
    memo: id('line memo'), created_at: date });
  insert('finance_journal_lines', { id: id('offset-line'), entry_id: id('posting'), account_id: id('expense'), credit_cents: 0,
    debit_cents: 500, created_at: date });
  insert('finance_recurring_occurrence_overrides', { ...audit_fields, user_id, id: id('finance-override'), recurring_entry_id: id('series'),
    journal_entry_id: id('posting'), occurrence_date: date });
  insert('finance_entry_edit_history', { user_id, id: id('history'), target_type: 'journal_entry', journal_entry_id: id('posting'),
    edited_at: date, note: id('history note'), before_snapshot_json: '{"amount_cents":1000,"secret":"internal-only"}',
    after_snapshot_json: '{"amount_cents":500}', changed_fields_json: '["amount_cents","internal-only"]' });
}
