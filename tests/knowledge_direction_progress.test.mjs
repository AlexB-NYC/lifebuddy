import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { onRequestGet as list_cards } from '../functions/api/knowledge/flash-cards/index.js';
import { onRequestPost as snooze_card } from '../functions/api/knowledge/flash-cards/[id]/snooze.js';
import {
  get_knowledge_flash_card,
  get_knowledge_flash_card_category_counts,
  list_available_knowledge_flash_cards,
  list_knowledge_flash_cards_by_category,
  normalize_knowledge_flash_card_direction,
  snooze_knowledge_flash_card,
} from '../functions/_lib/knowledge_repository.mjs';

const migration_sql = readFileSync(new URL('../migrations/0039_flash_card_inverse_progress.sql', import.meta.url), 'utf8');
const conjugation_migration_sql = readFileSync(new URL('../migrations/0040_spanish_conjugations.sql', import.meta.url), 'utf8');
const original_schema = `
  CREATE TABLE knowledge_flash_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL DEFAULT 'default',
    subject TEXT NOT NULL COLLATE NOCASE,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    snooze_stage INTEGER NOT NULL DEFAULT 0 CHECK (snooze_stage BETWEEN 0 AND 3),
    snoozed_until TEXT,
    snoozed_forever INTEGER NOT NULL DEFAULT 0 CHECK (snoozed_forever IN (0, 1)),
    last_snooze_option TEXT
  );
  CREATE INDEX idx_knowledge_flash_cards_user_subject_available
    ON knowledge_flash_cards (user_id, subject, snoozed_forever, snoozed_until, id);
`;
const now = new Date('2026-09-09T12:00:00.000Z');

// Run repository SQL unchanged, with just the D1 result wrappers it expects.
function sqlite_d1(sqlite) {
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind(...values) {
          return {
            async first() { return statement.get(...values) || null; },
            async all() { return { results: statement.all(...values) }; },
            async run() { return statement.run(...values); },
          };
        },
      };
    },
  };
}

function create_database(context, migrate = true) {
  const sqlite = new DatabaseSync(':memory:');
  context.after(() => sqlite.close());
  sqlite.exec(original_schema);
  if (migrate) sqlite.exec(migration_sql + conjugation_migration_sql);
  return { sqlite, db: sqlite_d1(sqlite) };
}

function seed_card(sqlite, id, fields = {}) {
  const row = { id, user_id: 'alex', subject: 'spanish', front: 'palabra', back: 'word', ...fields };
  const columns = Object.keys(row);
  sqlite.prepare(`INSERT INTO knowledge_flash_cards (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
    .run(...Object.values(row));
}

function counts(overrides = {}) {
  return { learning: 0, familiar: 0, learned: 0, memorized: 0, review: 0, known: 0, ...overrides };
}

test('inverse migration preserves normal progress and agrees with the documented schema', async (context) => {
  const { sqlite, db } = create_database(context, false);
  seed_card(sqlite, 1, { snooze_stage: 3, snoozed_until: '2026-10-09T12:00:00.000Z', last_snooze_option: '1_month' });
  seed_card(sqlite, 2, { snooze_stage: 2, snoozed_forever: 1, last_snooze_option: 'forever' });
  const original_rows = sqlite.prepare('SELECT * FROM knowledge_flash_cards ORDER BY id').all();
  sqlite.exec(migration_sql);
  sqlite.exec(conjugation_migration_sql);
  const migrated_rows = sqlite.prepare('SELECT * FROM knowledge_flash_cards ORDER BY id').all();

  for (const [index, row] of migrated_rows.entries()) {
    for (const [column, value] of Object.entries(original_rows[index])) assert.equal(row[column], value);
    assert.equal(row.inverse_snooze_stage, 0);
    assert.equal(row.inverse_snoozed_until, null);
    assert.equal(row.inverse_snoozed_forever, 0);
    assert.equal(row.inverse_last_snooze_option, null);
  }
  assert.deepEqual(await get_knowledge_flash_card_category_counts(db, 'alex', 'spanish'), counts({ memorized: 1, known: 1 }));
  assert.deepEqual(await get_knowledge_flash_card_category_counts(db, 'alex', 'spanish', 'inverse'), counts({ learning: 2 }));
  assert.deepEqual((await list_available_knowledge_flash_cards(db, 'alex', 'spanish', now, 'inverse')).map((card) => card.id), [1, 2]);

  const documented_sql = readFileSync(new URL('../docs/database_schema.sql', import.meta.url), 'utf8');
  const knowledge_statements = documented_sql.match(/CREATE TABLE knowledge_flash_cards\s*\([^;]+;|CREATE INDEX [^\s]+\s+ON knowledge_flash_cards\s*\([^;]+;/g);
  assert.ok(knowledge_statements?.length >= 2);
  const documented = new DatabaseSync(':memory:');
  context.after(() => documented.close());
  documented.exec(knowledge_statements.join('\n'));
  assert.deepEqual(documented.prepare('PRAGMA table_info(knowledge_flash_cards)').all(), sqlite.prepare('PRAGMA table_info(knowledge_flash_cards)').all());
  const index_columns = (database) => database.prepare('PRAGMA index_list(knowledge_flash_cards)').all()
    .map(({ name }) => ({ name, columns: database.prepare(`PRAGMA index_info(${name})`).all().map(({ name: column }) => column) }))
    .sort((left, right) => left.name.localeCompare(right.name));
  assert.deepEqual(index_columns(documented), index_columns(sqlite));

  seed_card(sqlite, 3);
  assert.equal((await get_knowledge_flash_card(db, 'alex', 3, 'inverse')).next_snooze_option, '1_day');
});

for (const direction of ['normal', 'inverse']) {
  test(`${direction} category counts and review membership use only that direction's progress`, async (context) => {
    const { sqlite, db } = create_database(context);
    const other_direction = direction === 'normal' ? 'inverse' : 'normal';
    const categories = [
      ['learning', null], ['familiar', '1_day'], ['learned', '1_week'],
      ['memorized', '1_month'], ['review', '90_days'], ['known', 'forever'],
    ];
    for (const [index, [, option]] of categories.entries()) {
      seed_card(sqlite, index + 1);
      if (option) await snooze_knowledge_flash_card(db, 'alex', index + 1, option, now, direction);
    }
    seed_card(sqlite, 20, { user_id: 'someone-else' });
    seed_card(sqlite, 21, { subject: 'japanese' });
    assert.deepEqual(await get_knowledge_flash_card_category_counts(db, 'alex', 'SPANISH', direction), counts({ learning: 1, familiar: 1, learned: 1, memorized: 1, review: 1, known: 1 }));
    assert.deepEqual(await get_knowledge_flash_card_category_counts(db, 'alex', 'spanish', other_direction), counts({ learning: 6 }));
    for (const [index, [category]] of categories.entries()) {
      const cards = await list_knowledge_flash_cards_by_category(db, 'alex', 'SPANISH', category, direction);
      assert.deepEqual(cards.map((card) => card.id), [index + 1]);
    }
    assert.deepEqual((await list_available_knowledge_flash_cards(db, 'alex', 'spanish', now, direction)).map((card) => card.id), [1]);
    assert.deepEqual((await list_available_knowledge_flash_cards(db, 'alex', 'spanish', now, other_direction)).map((card) => card.id), [1, 2, 3, 4, 5, 6]);
  });
}

test('default progression, snooze expiry, and Forever are independent in both directions', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1, { snooze_stage: 3, snoozed_until: '2026-10-09T12:00:00.000Z', last_snooze_option: '1_month' });
  const normal_before = await get_knowledge_flash_card(db, 'alex', 1);
  const inverse_initial = await get_knowledge_flash_card(db, 'alex', 1, 'inverse');
  assert.equal(inverse_initial.next_snooze_option, '1_day');
  assert.equal(inverse_initial.front, normal_before.front);
  assert.equal(inverse_initial.back, normal_before.back);
  const first = await snooze_knowledge_flash_card(db, 'alex', 1, 'next', now, 'inverse');
  assert.equal(first.applied_snooze.option, '1_day');
  assert.equal(first.card.snooze_stage, 1);
  assert.equal(first.card.next_snooze_option, '1_week');
  const second = await snooze_knowledge_flash_card(db, 'alex', 1, 'next', new Date('2026-09-10T12:00:00.000Z'), 'inverse');
  assert.equal(second.applied_snooze.option, '1_week');
  assert.equal(second.card.snooze_stage, 2);
  assert.equal(second.card.next_snooze_option, '1_month');
  assert.deepEqual(await get_knowledge_flash_card(db, 'alex', 1), normal_before);

  const normal_next = await snooze_knowledge_flash_card(db, 'alex', 1, 'next', now);
  assert.equal(normal_next.applied_snooze.option, '90_days');
  assert.deepEqual(await get_knowledge_flash_card(db, 'alex', 1, 'inverse'), second.card);
  const later = new Date('2026-09-18T12:00:00.000Z');
  assert.deepEqual((await list_available_knowledge_flash_cards(db, 'alex', 'spanish', later, 'inverse')).map((card) => card.id), [1]);
  assert.deepEqual(await list_available_knowledge_flash_cards(db, 'alex', 'spanish', later), []);
  assert.deepEqual(await get_knowledge_flash_card_category_counts(db, 'alex', 'spanish', 'inverse'), counts({ learned: 1 }));
  await snooze_knowledge_flash_card(db, 'alex', 1, 'forever', later);
  assert.deepEqual(await get_knowledge_flash_card(db, 'alex', 1, 'inverse'), second.card);
  assert.deepEqual((await list_available_knowledge_flash_cards(db, 'alex', 'spanish', later, 'inverse')).map((card) => card.id), [1]);

  seed_card(sqlite, 2);
  const second_normal = await get_knowledge_flash_card(db, 'alex', 2);
  const inverse_forever = await snooze_knowledge_flash_card(db, 'alex', 2, 'forever', later, 'inverse');
  assert.equal(inverse_forever.card.snoozed_forever, true);
  assert.equal(inverse_forever.card.snoozed_until, null);
  assert.equal(inverse_forever.card.last_snooze_option, 'forever');
  assert.deepEqual(await get_knowledge_flash_card(db, 'alex', 2), second_normal);
  assert.deepEqual((await list_available_knowledge_flash_cards(db, 'alex', 'spanish', later)).map((card) => card.id), [2]);
  assert.deepEqual((await list_available_knowledge_flash_cards(db, 'alex', 'spanish', later, 'inverse')).map((card) => card.id), [1]);
});

test('direction validation and user isolation apply to every progress query and mutation', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1);
  seed_card(sqlite, 2, { user_id: 'someone-else' });
  const before = sqlite.prepare('SELECT * FROM knowledge_flash_cards ORDER BY id').all();
  for (const value of [undefined, null, '']) assert.equal(normalize_knowledge_flash_card_direction(value), 'normal');
  for (const direction of ['normal', 'inverse']) {
    assert.equal(normalize_knowledge_flash_card_direction(direction), direction);
    await assert.rejects(() => get_knowledge_flash_card(db, 'alex', 2, direction), /not found/i);
    await assert.rejects(() => snooze_knowledge_flash_card(db, 'alex', 2, 'forever', now, direction), /not found/i);
    assert.deepEqual(await get_knowledge_flash_card_category_counts(db, 'nobody', 'spanish', direction), counts());
  }
  const invalid_direction = 'reverse';
  assert.throws(() => normalize_knowledge_flash_card_direction(invalid_direction), /direction/i);
  for (const operation of [
    () => get_knowledge_flash_card(db, 'alex', 1, invalid_direction),
    () => list_available_knowledge_flash_cards(db, 'alex', 'spanish', now, invalid_direction),
    () => list_knowledge_flash_cards_by_category(db, 'alex', 'spanish', 'learning', invalid_direction),
    () => get_knowledge_flash_card_category_counts(db, 'alex', 'spanish', invalid_direction),
    () => snooze_knowledge_flash_card(db, 'alex', 1, 'forever', now, invalid_direction),
  ]) await assert.rejects(operation, /direction/i);
  assert.deepEqual(sqlite.prepare('SELECT * FROM knowledge_flash_cards ORDER BY id').all(), before);
});

test('list and snooze endpoints propagate inverse direction and reject invalid directions', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1, { snooze_stage: 3, snoozed_forever: 1, last_snooze_option: 'forever' });
  seed_card(sqlite, 2, { user_id: 'someone-else' });
  const api_context = (request) => ({ request, env: { DB: db }, params: { id: '1' }, data: { current_user: { id: 'alex' } } });
  const list = (query = '') => list_cards(api_context(new Request(`https://example.com/api/knowledge/flash-cards?subject=spanish${query}`)));
  const snooze = (direction) => snooze_card(api_context(new Request('https://example.com/api/knowledge/flash-cards/1/snooze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ option: 'next', direction }),
  })));

  const initial_response = await list('&direction=inverse');
  assert.equal(initial_response.status, 200);
  const initial = (await initial_response.json()).data;
  assert.equal(initial.direction, 'inverse');
  assert.deepEqual(initial.cards.map((card) => card.id), [1]);
  assert.deepEqual(initial.category_counts, counts({ learning: 1 }));
  assert.equal(initial.cards[0].next_snooze_option, '1_day');

  const snooze_response = await snooze('inverse');
  assert.equal(snooze_response.status, 200);
  const snoozed = (await snooze_response.json()).data;
  assert.equal(snoozed.applied_snooze.option, '1_day');
  assert.equal(snoozed.card.next_snooze_option, '1_week');
  const inverse_ready = (await (await list('&direction=inverse')).json()).data;
  assert.deepEqual(inverse_ready.cards, []);
  assert.deepEqual(inverse_ready.category_counts, counts({ familiar: 1 }));
  const familiar = (await (await list('&direction=inverse&category=familiar')).json()).data;
  assert.deepEqual(familiar.cards.map((card) => card.id), [1]);
  assert.deepEqual(familiar.category_counts, counts({ familiar: 1 }));
  const normal = (await (await list()).json()).data;
  assert.equal(normal.direction, 'normal');
  assert.deepEqual(normal.cards, []);
  assert.deepEqual(normal.category_counts, counts({ known: 1 }));
  assert.equal((await get_knowledge_flash_card(db, 'alex', 1)).snoozed_forever, true);

  const before_invalid = sqlite.prepare('SELECT * FROM knowledge_flash_cards ORDER BY id').all();
  for (const response of [await list('&direction=reverse'), await snooze('reverse')]) {
    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.success, false);
    assert.match(payload.error, /direction/i);
  }
  assert.deepEqual(sqlite.prepare('SELECT * FROM knowledge_flash_cards ORDER BY id').all(), before_invalid);
});
