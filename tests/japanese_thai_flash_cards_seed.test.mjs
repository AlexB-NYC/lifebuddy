import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const seed_sql = await readFile(
  new URL('../migrations/0038_japanese_thai_flash_cards.sql', import.meta.url),
  'utf8',
);

const expected_card_count = 1_000;

function create_database() {
  const database = new DatabaseSync(':memory:');
  database.exec(`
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
  `);
  return database;
}

function language_cards(database, subject) {
  return database.prepare(`
    SELECT id, user_id, subject, front, back, snooze_stage, snoozed_until, snoozed_forever
    FROM knowledge_flash_cards
    WHERE user_id = 'default' AND subject = ? COLLATE NOCASE
    ORDER BY id
  `).all(subject);
}

function assert_clean_deck(cards, subject, natural_pattern) {
  assert.equal(cards.length, expected_card_count);
  assert.equal(new Set(cards.map((card) => card.front.toLocaleLowerCase('en'))).size, expected_card_count);

  for (const card of cards) {
    assert.equal(card.user_id, 'default');
    assert.equal(card.subject, subject);
    assert.equal(card.front, card.front.trim());
    assert.equal(card.back, card.back.trim());
    assert.equal(card.front, card.front.normalize('NFC'));
    assert.equal(card.back, card.back.normalize('NFC'));
    assert.notEqual(card.back, '');
    assert.doesNotMatch(card.back, /[\u0000-\u001f\u007f]/u);
    assert.doesNotMatch(card.back, /[<>]/u);
    assert.equal(card.snooze_stage, 0);
    assert.equal(card.snoozed_until, null);
    assert.equal(card.snoozed_forever, 0);

    const front_lines = card.front.split('\n');
    assert.equal(front_lines.length, 2);
    assert.match(front_lines[0], natural_pattern);
    assert.match(front_lines[1], /^[a-z][a-z' -]*$/u);
  }
}

test('Japanese and Thai seeds create 1,000 ordered two-line cards per language', () => {
  const database = create_database();
  database.exec(seed_sql);

  const japanese_cards = language_cards(database, 'japanese');
  const thai_cards = language_cards(database, 'thai');

  assert_clean_deck(
    japanese_cards,
    'japanese',
    /^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}々ー]+$/u,
  );
  assert_clean_deck(thai_cards, 'thai', /^\p{Script=Thai}+$/u);

  assert.equal(japanese_cards[0].front, 'の\nno');
  assert.equal(japanese_cards.at(-1).front, '無理\nmuri');
  assert.equal(thai_cards[0].front, 'ที่\nthi');
  assert.equal(thai_cards.at(-1).front, 'แผ่น\nphaen');
  database.close();
});

test('Japanese and Thai seed replay preserves matching cards and snooze state', () => {
  const database = create_database();
  database.prepare(`
    INSERT INTO knowledge_flash_cards (
      user_id, subject, front, back, snooze_stage, snoozed_until, snoozed_forever,
      last_snooze_option
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'default',
    'Japanese',
    'の\nNO',
    'sentinel translation',
    3,
    '2027-01-01T00:00:00.000Z',
    0,
    '1_month',
  );

  database.exec(seed_sql);
  database.exec(seed_sql);

  assert.equal(language_cards(database, 'japanese').length, expected_card_count);
  assert.equal(language_cards(database, 'thai').length, expected_card_count);

  const sentinel = database.prepare(`
    SELECT back, snooze_stage, snoozed_until, last_snooze_option
    FROM knowledge_flash_cards
    WHERE user_id = 'default' AND subject = 'japanese' COLLATE NOCASE
      AND front = 'の\nNO'
  `).get();
  assert.deepEqual({ ...sentinel }, {
    back: 'sentinel translation',
    snooze_stage: 3,
    snoozed_until: '2027-01-01T00:00:00.000Z',
    last_snooze_option: '1_month',
  });

  assert.equal(
    database.prepare(`
      SELECT COUNT(*) AS card_count
      FROM knowledge_flash_cards
      WHERE user_id = 'someone-else'
        AND subject IN ('japanese', 'thai')
    `).get().card_count,
    0,
  );
  database.close();
});
