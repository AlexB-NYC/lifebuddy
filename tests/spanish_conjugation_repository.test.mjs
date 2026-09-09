import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { onRequestGet as list_cards } from '../functions/api/knowledge/flash-cards/index.js';
import { onRequestPost as snooze_card } from '../functions/api/knowledge/flash-cards/[id]/snooze.js';
import { get_knowledge_flash_card, snooze_knowledge_flash_card } from '../functions/_lib/knowledge_repository.mjs';
import {
  list_spanish_conjugation_cards,
  snooze_spanish_conjugation_card,
} from '../functions/_lib/spanish_conjugation_repository.mjs';

const inverse_migration = readFileSync(new URL('../migrations/0039_flash_card_inverse_progress.sql', import.meta.url), 'utf8');
const conjugation_migration = readFileSync(new URL('../migrations/0040_spanish_conjugations.sql', import.meta.url), 'utf8');
const original_schema = `
  PRAGMA foreign_keys = ON;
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

// Execute production SQL on SQLite; adapt only the D1 result wrappers.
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

function create_database(context, migrate_conjugations = true) {
  const sqlite = new DatabaseSync(':memory:');
  context.after(() => sqlite.close());
  sqlite.exec(original_schema);
  sqlite.exec(inverse_migration);
  if (migrate_conjugations) sqlite.exec(conjugation_migration);
  return { sqlite, db: sqlite_d1(sqlite) };
}

function seed_card(sqlite, id, fields = {}) {
  const row = { id, user_id: 'alex', subject: 'spanish', front: 'hablar', back: 'to speak', ...fields };
  const columns = Object.keys(row);
  sqlite.prepare(`INSERT INTO knowledge_flash_cards (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
    .run(...Object.values(row));
}

function counts(overrides = {}) {
  return { learning: 0, familiar: 0, learned: 0, memorized: 0, review: 0, known: 0, ...overrides };
}

function child_id(parent_id, tense = 'present', person = 'yo') {
  return `conjugation:${parent_id}:${tense}:${person}`;
}

function read_children(db, direction = 'normal', category = null, at = now) {
  return list_spanish_conjugation_cards(db, 'alex', 'spanish', direction, category, at);
}

function progress_rows(sqlite) {
  return sqlite.prepare('SELECT * FROM knowledge_flash_card_conjugation_progress ORDER BY flash_card_id, tense, person, direction').all();
}

test('conjugation migration backfills each direction without changing existing progress or creating child rows', async (context) => {
  const { sqlite, db } = create_database(context, false);
  seed_card(sqlite, 1, { snooze_stage: 3, last_snooze_option: '1_month', snoozed_until: '2026-10-09T12:00:00.000Z' });
  seed_card(sqlite, 2, { front: 'tener', inverse_snoozed_forever: 1, inverse_last_snooze_option: 'forever' });
  seed_card(sqlite, 3, { front: 'vivir', last_snooze_option: '90_days' });
  seed_card(sqlite, 4, { front: 'comer', snooze_stage: 3, last_snooze_option: '1_day' });
  seed_card(sqlite, 5, { snooze_stage: 2, last_snooze_option: '1_week' });
  seed_card(sqlite, 6, { front: 'lugar', back: 'place', snoozed_forever: 1 });
  seed_card(sqlite, 7, { subject: 'japanese', snoozed_forever: 1 });
  seed_card(sqlite, 8, { front: 'zzzar', snoozed_forever: 1 });
  const before = sqlite.prepare('SELECT * FROM knowledge_flash_cards ORDER BY id').all();
  sqlite.exec(conjugation_migration);
  const after = sqlite.prepare('SELECT * FROM knowledge_flash_cards ORDER BY id').all();
  for (const [index, row] of after.entries()) {
    for (const [column, value] of Object.entries(before[index])) assert.equal(row[column], value);
    assert.equal(row.conjugations_unlocked, [1, 3, 4].includes(row.id) ? 1 : 0);
    assert.equal(row.inverse_conjugations_unlocked, row.id === 2 ? 1 : 0);
  }
  assert.equal((await read_children(db)).cards.length, 84);
  assert.equal((await read_children(db, 'inverse')).cards.length, 28);
  assert.deepEqual(progress_rows(sqlite), []);

  const documented_sql = readFileSync(new URL('../docs/database_schema.sql', import.meta.url), 'utf8');
  const documented = new DatabaseSync(':memory:');
  context.after(() => documented.close());
  for (const table_name of ['knowledge_flash_cards', 'knowledge_spanish_conjugation_overrides', 'knowledge_flash_card_conjugation_progress']) {
    const statement = documented_sql.match(new RegExp(`CREATE TABLE ${table_name}\\s*\\([^;]+;`));
    assert.ok(statement, `documented table ${table_name}`);
    documented.exec(statement[0]);
    assert.deepEqual(documented.prepare(`PRAGMA table_info(${table_name})`).all(), sqlite.prepare(`PRAGMA table_info(${table_name})`).all());
  }
});

test('Memorized unlocks persist independently after a parent is reviewed with a shorter snooze', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1);
  for (const expected_option of ['1_day', '1_week']) {
    const result = await snooze_knowledge_flash_card(db, 'alex', 1, 'next', now);
    assert.equal(result.applied_snooze.option, expected_option);
    assert.deepEqual(await read_children(db), { cards: [], category_counts: counts() });
  }
  const memorized = await snooze_knowledge_flash_card(db, 'alex', 1, 'next', now);
  assert.equal(memorized.applied_snooze.option, '1_month');
  assert.deepEqual((await read_children(db)).category_counts, counts({ learning: 28 }));
  assert.deepEqual(await read_children(db, 'inverse'), { cards: [], category_counts: counts() });
  await snooze_knowledge_flash_card(db, 'alex', 1, '1_day', now);
  const normal_before_inverse = await get_knowledge_flash_card(db, 'alex', 1);
  assert.equal(normal_before_inverse.last_snooze_option, '1_day');
  assert.equal((await read_children(db)).cards.length, 28);
  await snooze_knowledge_flash_card(db, 'alex', 1, 'forever', now, 'inverse');
  assert.deepEqual(await get_knowledge_flash_card(db, 'alex', 1), normal_before_inverse);
  assert.equal((await read_children(db, 'inverse')).cards.length, 28);
  assert.deepEqual(progress_rows(sqlite), []);
  const flags = sqlite.prepare('SELECT conjugations_unlocked, inverse_conjugations_unlocked FROM knowledge_flash_cards WHERE id = 1').get();
  assert.deepEqual({ ...flags }, { conjugations_unlocked: 1, inverse_conjugations_unlocked: 1 });
});

test('regular and irregular virtual cards include both pasts and both imperative forms without vocabulary duplication', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1, { conjugations_unlocked: 1, snoozed_forever: 1 });
  seed_card(sqlite, 2, { front: 'tener', back: 'to have', conjugations_unlocked: 1, snoozed_forever: 1 });
  const result = await read_children(db);
  assert.equal(result.cards.length, 56);
  assert.deepEqual(result.category_counts, counts({ learning: 56 }));
  const cards = new Map(result.cards.map((card) => [card.id, card]));
  assert.equal(cards.size, 56);
  for (const card of cards.values()) {
    assert.equal(card.kind, 'conjugation');
    assert.equal(card.last_snooze_option, null);
    assert.equal(card.next_snooze_option, '1_day');
    assert.equal(card.snoozed_forever, false);
    assert.equal(card.person === 'vosotros', false);
    assert.equal(card.tense.startsWith('imperative_') && card.person === 'yo', false);
    if (card.tense === 'preterite') assert.match(card.back, /preterite.*completed past/i);
    if (card.tense === 'imperfect') assert.match(card.back, /imperfect.*habitual or ongoing past/i);
  }
  for (const [id, expected_front] of [
    [child_id(1), 'yo hablo'],
    [child_id(1, 'preterite'), 'yo hablé'],
    [child_id(1, 'imperfect', 'nosotros'), 'nosotros hablábamos'],
    [child_id(1, 'future', 'ustedes'), 'ustedes hablarán'],
    [child_id(1, 'imperative_affirmative', 'tu'), 'tú habla'],
    [child_id(1, 'imperative_negative', 'tu'), 'tú no hables'],
    [child_id(2), 'yo tengo'],
    [child_id(2, 'preterite'), 'yo tuve'],
    [child_id(2, 'future', 'nosotros'), 'nosotros tendremos'],
    [child_id(2, 'imperative_affirmative', 'tu'), 'tú ten'],
    [child_id(2, 'imperative_negative', 'tu'), 'tú no tengas'],
  ]) assert.equal(cards.get(id)?.front.split('\n')[0], expected_front);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM knowledge_flash_cards').get().count, 2);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM knowledge_spanish_conjugation_overrides WHERE infinitive = 'hablar'").get().count, 0);
  assert.equal(sqlite.prepare("SELECT form FROM knowledge_spanish_conjugation_overrides WHERE infinitive = 'tener' AND tense = 'present' AND person = 'yo'").get().form, 'tengo');
  assert.deepEqual(progress_rows(sqlite), []);
});

test('child progress is sparse and independent of its parent, other forms, and the opposite direction', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1, { conjugations_unlocked: 1, inverse_conjugations_unlocked: 1, snooze_stage: 3, last_snooze_option: '1_month' });
  const parent_before = sqlite.prepare('SELECT * FROM knowledge_flash_cards WHERE id = 1').get();
  const normal_first = await snooze_spanish_conjugation_card(db, 'alex', child_id(1), 'next', now);
  assert.equal(normal_first.card.next_snooze_option, '1_week');
  assert.equal(normal_first.applied_snooze.option, '1_day');
  await snooze_spanish_conjugation_card(db, 'alex', child_id(1), 'next', now, 'inverse');
  const inverse_second = await snooze_spanish_conjugation_card(db, 'alex', child_id(1), 'next', now, 'inverse');
  assert.equal(inverse_second.applied_snooze.option, '1_week');
  assert.equal(inverse_second.card.next_snooze_option, '1_month');
  assert.equal(inverse_second.card.front, normal_first.card.front);
  assert.equal(inverse_second.card.back, normal_first.card.back);
  assert.equal(progress_rows(sqlite).length, 2);
  assert.deepEqual(sqlite.prepare('SELECT * FROM knowledge_flash_cards WHERE id = 1').get(), parent_before);
  const normal = await read_children(db);
  const inverse = await read_children(db, 'inverse');
  assert.deepEqual(normal.category_counts, counts({ learning: 27, familiar: 1 }));
  assert.deepEqual(inverse.category_counts, counts({ learning: 27, learned: 1 }));
  for (const result of [normal, inverse]) {
    assert.equal(result.cards.length, 27);
    assert.equal(result.cards.some((card) => card.id === child_id(1)), false);
    assert.equal(result.cards.find((card) => card.id === child_id(1, 'present', 'tu')).next_snooze_option, '1_day');
    assert.equal(result.cards.find((card) => card.id === child_id(1, 'future')).last_snooze_option, null);
  }
});

test('conjugation counts and category review preserve snoozed, expired, and Known progress', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1, { conjugations_unlocked: 1 });
  const categories = [
    ['familiar', '1_day'], ['learned', '1_week'], ['memorized', '1_month'],
    ['review', '90_days'], ['known', 'forever'],
  ];
  const persons = ['yo', 'tu', 'usted', 'nosotros', 'ustedes'];
  for (const [index, [, option]] of categories.entries()) {
    await snooze_spanish_conjugation_card(db, 'alex', child_id(1, 'present', persons[index]), option, now);
  }
  const expected_counts = counts({ learning: 23, familiar: 1, learned: 1, memorized: 1, review: 1, known: 1 });
  const available = await read_children(db);
  assert.equal(available.cards.length, 23);
  assert.deepEqual(available.category_counts, expected_counts);
  for (const [index, [category]] of categories.entries()) {
    const result = await read_children(db, 'normal', category);
    assert.deepEqual(result.cards.map((card) => card.id), [child_id(1, 'present', persons[index])]);
    assert.deepEqual(result.category_counts, expected_counts);
  }
  const one_day_later = await read_children(db, 'normal', null, new Date('2026-09-10T12:00:00.000Z'));
  assert.equal(one_day_later.cards.length, 24);
  assert.deepEqual(one_day_later.category_counts, expected_counts);
  const after_all_timed_snoozes = await read_children(db, 'normal', null, new Date('2027-01-01T12:00:00.000Z'));
  assert.equal(after_all_timed_snoozes.cards.length, 27);
  assert.deepEqual(after_all_timed_snoozes.category_counts, expected_counts);
  assert.equal(progress_rows(sqlite).length, 5);
});

test('locked directions, tenants, non-Spanish cards, nouns, and nonexistent conjugations cannot gain progress', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1, { conjugations_unlocked: 1 });
  seed_card(sqlite, 2, { user_id: 'someone-else', conjugations_unlocked: 1 });
  seed_card(sqlite, 3, { subject: 'japanese', conjugations_unlocked: 1 });
  seed_card(sqlite, 4, { front: 'lugar', conjugations_unlocked: 1 });
  seed_card(sqlite, 5);
  seed_card(sqlite, 6, { front: 'zzzar', conjugations_unlocked: 1 });
  seed_card(sqlite, 7, { front: 'soler', conjugations_unlocked: 1 });
  seed_card(sqlite, 8, { front: 'haber', conjugations_unlocked: 1 });
  assert.equal((await read_children(db)).cards.length, 58);
  for (const [user_id, subject, direction] of [['nobody', 'spanish', 'normal'], ['alex', 'japanese', 'normal'], ['alex', 'spanish', 'inverse']]) {
    assert.deepEqual(await list_spanish_conjugation_cards(db, user_id, subject, direction, null, now), { cards: [], category_counts: counts() });
  }
  for (const id of [
    ...[2, 3, 4, 5, 6, 999].map((parent_id) => child_id(parent_id)),
    child_id(1, 'imperative_affirmative', 'yo'),
    child_id(7, 'future'),
    child_id(8, 'imperative_negative', 'tu'),
  ]) await assert.rejects(() => snooze_spanish_conjugation_card(db, 'alex', id, 'next', now), /not found/i);
  for (const id of ['1', 'conjugation:01:present:yo', 'conjugation:1:conditional:yo', 'conjugation:1:present:vosotros', 'conjugation:9007199254740992:present:yo', 'conjugation:1:present:yo:extra']) {
    await assert.rejects(() => snooze_spanish_conjugation_card(db, 'alex', id, 'next', now), /invalid/i);
  }
  await assert.rejects(() => snooze_spanish_conjugation_card(db, 'alex', child_id(1), 'next', now, 'inverse'), /not found/i);
  await assert.rejects(() => snooze_spanish_conjugation_card(db, 'alex', child_id(1), 'next', now, 'reverse'), /direction/i);
  await assert.rejects(() => snooze_spanish_conjugation_card(db, 'alex', child_id(1), 'unknown', now), /option/i);
  await assert.rejects(() => read_children(db, 'normal', 'unknown'), /category/i);
  assert.deepEqual(progress_rows(sqlite), []);
  for (const [index, fields] of [
    { front: 'lugar', back: 'place' }, { subject: 'japanese' }, { front: 'zzzar' },
  ].entries()) {
    const parent_id = 9 + index;
    seed_card(sqlite, parent_id, fields);
    for (const direction of ['normal', 'inverse']) {
      await snooze_knowledge_flash_card(db, 'alex', parent_id, 'forever', now, direction);
    }
    const parent = sqlite.prepare('SELECT conjugations_unlocked, inverse_conjugations_unlocked FROM knowledge_flash_cards WHERE id = ?').get(parent_id);
    assert.deepEqual({ ...parent }, { conjugations_unlocked: 0, inverse_conjugations_unlocked: 0 });
  }
});

test('knowledge endpoints combine parent and child counts and accept encoded child URLs with separate inverse progress', async (context) => {
  const { sqlite, db } = create_database(context);
  seed_card(sqlite, 1, { conjugations_unlocked: 1, snoozed_forever: 1, last_snooze_option: 'forever' });
  seed_card(sqlite, 2, { front: 'lugar', back: 'place' });
  const api_context = (request, id = '1') => ({ request, env: { DB: db }, params: { id }, data: { current_user: { id: 'alex' } } });
  const list = async (query = '') => {
    const response = await list_cards(api_context(new Request(`https://example.com/api/knowledge/flash-cards?subject=spanish${query}`)));
    assert.equal(response.status, 200);
    return (await response.json()).data;
  };
  const snooze = (id, direction = 'normal', option = 'next') => snooze_card(api_context(new Request(
    `https://example.com/api/knowledge/flash-cards/${encodeURIComponent(id)}/snooze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ option, direction }),
    },
  ), encodeURIComponent(id)));

  const initial = await list();
  assert.equal(initial.cards.length, 29);
  assert.deepEqual(initial.category_counts, counts({ learning: 29, known: 1 }));
  const inverse_initial = await list('&direction=inverse');
  assert.deepEqual(inverse_initial.cards.map((card) => card.id), [1, 2]);
  assert.deepEqual(inverse_initial.category_counts, counts({ learning: 2 }));
  const normal_parent = await get_knowledge_flash_card(db, 'alex', 1);
  const response = await snooze(child_id(1));
  assert.equal(response.status, 200);
  const saved = (await response.json()).data;
  assert.equal(saved.card.id, child_id(1));
  assert.equal(saved.applied_snooze.option, '1_day');
  assert.deepEqual(await get_knowledge_flash_card(db, 'alex', 1), normal_parent);
  const normal_ready = await list();
  assert.equal(normal_ready.cards.length, 28);
  assert.deepEqual(normal_ready.category_counts, counts({ learning: 28, familiar: 1, known: 1 }));
  assert.deepEqual((await list('&category=familiar')).cards.map((card) => card.id), [child_id(1)]);
  assert.equal((await snooze(child_id(1), 'inverse')).status, 404);

  assert.equal((await snooze('1', 'inverse', 'forever')).status, 200);
  const inverse_unlocked = await list('&direction=inverse');
  assert.equal(inverse_unlocked.cards.length, 29);
  assert.deepEqual(inverse_unlocked.category_counts, counts({ learning: 29, known: 1 }));
  assert.equal((await snooze(child_id(1), 'inverse', 'forever')).status, 200);
  const inverse_known = await list('&direction=inverse&category=known');
  assert.deepEqual(new Set(inverse_known.cards.map((card) => card.id)), new Set([1, child_id(1)]));
  assert.deepEqual(inverse_known.category_counts, counts({ learning: 28, known: 2 }));
  assert.deepEqual((await list()).category_counts, normal_ready.category_counts);
  assert.equal((await snooze(child_id(1), 'reverse')).status, 400);
  assert.equal(progress_rows(sqlite).length, 2);
});
