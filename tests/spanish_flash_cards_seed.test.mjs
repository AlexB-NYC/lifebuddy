import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const schema_sql = await readFile(
  new URL('../migrations/0033_knowledge_flash_cards.sql', import.meta.url),
  'utf8',
);
const seed_sql = await readFile(
  new URL('../migrations/0034_spanish_flash_cards.sql', import.meta.url),
  'utf8',
);

const expected_card_count = 1_000;
const expected_phrase_fronts = [
  'por favor',
  'de acuerdo',
  'buena suerte',
  'en general',
  'por supuesto',
  'sin embargo',
  'a través de',
  'al respecto',
];
const finite_verb_fronts = new Set([
  'soy', 'eres', 'es', 'somos', 'son', 'estoy', 'estás', 'está', 'estamos', 'están',
  'hay', 'he', 'has', 'ha', 'han', 'tengo', 'tiene', 'tienen', 'hago', 'hace', 'hacen',
  'puedo', 'puede', 'pueden', 'digo', 'dice', 'dicen', 'voy', 'va', 'van', 'fui', 'fue',
  'fueron', 'era', 'eran', 'quiero', 'quiere', 'quieren', 'sé', 'sabe', 'saben', 've',
  'viene', 'vienen', 'pongo', 'pone', 'ponen', 'salgo', 'sale', 'salen', 'debo', 'debe',
  'deben', 'hablo', 'habla', 'hablan', 'come', 'comen', 'vive', 'viven', 'amo', 'haz',
]);

function create_database() {
  const database = new DatabaseSync(':memory:');
  database.exec(schema_sql);
  return database;
}

function spanish_cards(database) {
  return database.prepare(`
    SELECT id, user_id, subject, front, back, snooze_stage, snoozed_until, snoozed_forever
    FROM knowledge_flash_cards
    WHERE user_id = 'default' AND subject = 'spanish' COLLATE NOCASE
    ORDER BY id
  `).all();
}

test('Spanish seed creates exactly 1,000 clean, ordered cards', () => {
  const database = create_database();
  database.exec(seed_sql);

  const cards = spanish_cards(database);
  assert.equal(cards.length, expected_card_count);
  assert.equal(cards[0].front, 'de');
  assert.equal(cards.at(-1).front, 'memoria');
  assert.equal(new Set(cards.map((card) => card.front.toLocaleLowerCase('es'))).size, expected_card_count);

  for (const card of cards) {
    assert.equal(card.user_id, 'default');
    assert.equal(card.subject, 'spanish');
    assert.equal(card.front, card.front.trim());
    assert.equal(card.back, card.back.trim());
    assert.notEqual(card.front, '');
    assert.notEqual(card.back, '');
    assert.equal(card.front, card.front.normalize('NFC'));
    assert.equal(card.back, card.back.normalize('NFC'));
    assert.doesNotMatch(card.front, /[\u0000-\u001f\u007f]/u);
    assert.doesNotMatch(card.back, /[\u0000-\u001f\u007f]/u);
    assert.doesNotMatch(card.front, /\s{2,}/u);
    assert.doesNotMatch(card.back, /\s{2,}/u);
    assert.doesNotMatch(card.front, /[<>]/u);
    assert.doesNotMatch(card.back, /[<>]/u);
    assert.equal(card.snooze_stage, 0);
    assert.equal(card.snoozed_until, null);
    assert.equal(card.snoozed_forever, 0);
  }

  const phrase_cards = cards.filter((card) => card.front.includes(' '));
  assert.deepEqual(phrase_cards.map((card) => card.front), expected_phrase_fronts);
  assert.ok(phrase_cards.every((card) => card.front.split(/\s+/u).length <= 4));
  assert.ok(cards.some((card) => card.front === 'por favor' && card.back === 'please'));
  assert.ok(cards.some((card) => card.front === 'sin embargo'));
  database.close();
});

test('Spanish seed excludes standalone common finite verb forms', () => {
  const database = create_database();
  database.exec(seed_sql);
  const fronts = new Set(spanish_cards(database).map((card) => card.front));

  for (const finite_front of finite_verb_fronts) {
    assert.equal(fronts.has(finite_front), false, `unexpected finite verb card: ${finite_front}`);
  }
  database.close();
});

test('Spanish seed keeps source-tagged verbs as infinitive fronts and glosses', () => {
  const migration_rows = [...seed_sql.matchAll(/^\s*\((\d+), '((?:[^']|'')*)', '((?:[^']|'')*)'\)[,]?$/gmu)];
  assert.equal(migration_rows.length, expected_card_count);

  const verb_rows = migration_rows.filter(([, , front, back]) => (
    back.startsWith('to ')
    && (front === 'ir' || /(?:ar|er|ir|ír)$/u.test(front))
  ));
  assert.ok(verb_rows.length >= 250);
  assert.ok(verb_rows.every(([, , front]) => front === 'ir' || /(?:ar|er|ir|ír)$/u.test(front)));
});

test('Spanish seed replay preserves matching cards and snooze state', () => {
  const database = create_database();
  database.prepare(`
    INSERT INTO knowledge_flash_cards (
      user_id, subject, front, back, snooze_stage, snoozed_until, snoozed_forever
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('default', 'Spanish', 'DE', 'sentinel translation', 3, '2027-01-01T00:00:00.000Z', 0);

  database.exec(seed_sql);
  database.exec(seed_sql);

  const cards = spanish_cards(database);
  assert.equal(cards.length, expected_card_count);
  const sentinel = cards.find((card) => card.front === 'DE');
  assert.deepEqual(
    {
      back: sentinel?.back,
      snooze_stage: sentinel?.snooze_stage,
      snoozed_until: sentinel?.snoozed_until,
    },
    {
      back: 'sentinel translation',
      snooze_stage: 3,
      snoozed_until: '2027-01-01T00:00:00.000Z',
    },
  );
  assert.equal(
    database.prepare(`
      SELECT COUNT(*) AS card_count
      FROM knowledge_flash_cards
      WHERE user_id = 'someone-else' AND subject = 'spanish' COLLATE NOCASE
    `).get().card_count,
    0,
  );
  database.close();
});
