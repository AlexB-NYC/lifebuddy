import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import {
  ensure_tags,
  get_tags_for_entities,
  list_tags,
  normalize_tag_name,
  parse_tag_names,
  set_entity_tags,
  slugify_tag_name,
} from '../functions/_lib/tag_repository.mjs';

test('normalizes and slugifies tag names', () => {
  assert.equal(normalize_tag_name('  #"ACME Project"  '), 'ACME Project');
  assert.equal(slugify_tag_name('ACME Project'), 'acme-project');
  assert.deepEqual(parse_tag_names(' ACME, #errands, acme '), ['ACME', 'errands']);
  assert.deepEqual(parse_tag_names(['conditioning, running', 'running']), ['conditioning', 'running']);
  assert.deepEqual(parse_tag_names('mountaineering project, conditioning', { strip_trailing_project: true }), ['mountaineering', 'conditioning']);
});

test('ensures tags with stable first-created casing', async () => {
  const db = new FakeD1();

  const first = await ensure_tags(db, 'user-1', ['ACME']);
  const second = await ensure_tags(db, 'user-1', ['acme']);

  assert.equal(first[0].name, 'ACME');
  assert.equal(second[0].name, 'ACME');
  assert.equal(db.tags.size, 1);
});

test('sets and replaces entity tags', async () => {
  const db = new FakeD1();

  await set_entity_tags(db, 'user-1', 'journal_entry', 'journal-1', ['ACME', 'errands']);
  let tags = await get_tags_for_entities(db, 'user-1', 'journal_entry', ['journal-1']);
  assert.deepEqual(tags['journal-1'].map((tag) => tag.name), ['ACME', 'errands']);

  await set_entity_tags(db, 'user-1', 'journal_entry', 'journal-1', ['home']);
  tags = await get_tags_for_entities(db, 'user-1', 'journal_entry', ['journal-1']);
  assert.deepEqual(tags['journal-1'].map((tag) => tag.name), ['home']);

  const all_tags = await list_tags(db, 'user-1');
  assert.deepEqual(all_tags.map((tag) => tag.slug), ['acme', 'errands', 'home']);
});

test('entity tag lookups stay within the D1 100-variable limit', async () => {
  const db = new FakeD1();
  const entity_ids = Array.from({ length: 99 }, (_, index) => `journal-${index}`);
  await set_entity_tags(db, 'user-1', 'journal_entry', 'journal-98', ['later batch']);

  const prepared_sql = [];
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    prepared_sql.push(sql);
    const variable_numbers = [...sql.matchAll(/\?(\d+)/g)].map((match) => Number(match[1]));
    assert.ok(Math.max(...variable_numbers) <= 100);
    return prepare(sql);
  };

  const tags = await get_tags_for_entities(db, 'user-1', 'journal_entry', entity_ids);

  assert.equal(prepared_sql.length, 2);
  assert.deepEqual(tags['journal-98'].map((tag) => tag.name), ['later batch']);
});
