import assert from 'node:assert/strict';
import test from 'node:test';
import { reader_fixture, seed_organizer } from './reader_fixture.mjs';
import { organizer_sections } from '../functions/_lib/reader_organizer.mjs';

const date = '2026-12-07';
const dated_url = new URL('https://example.test/reader?date=' + date);

async function read_section(section, fixture, user_id, page = 1) {
  if (section.read) return section.read(fixture.db, user_id, dated_url, page, fixture.env);
  const { results } = await fixture.db.prepare(`SELECT ${section.fields} FROM ${section.from}
    WHERE ${section.where} ORDER BY ${section.order} LIMIT 51 OFFSET ?2`).bind(user_id, (page - 1) * 50).all();
  return section.map_rows ? section.map_rows(results) : results;
}

test('every organizer section reads the signed-in owner with SQLite writes disabled', async (t) => {
  const fixture = reader_fixture();
  t.after(fixture.close);
  seed_organizer(fixture.sqlite, 'owner');
  seed_organizer(fixture.sqlite, 'neighbor');
  fixture.sqlite.exec('PRAGMA query_only = ON');
  for (const [slug, section] of Object.entries(organizer_sections)) {
    const rows = await read_section(section, fixture, 'owner');
    const serialized = JSON.stringify(rows);
    assert.match(serialized, /owner-/, slug);
    assert.doesNotMatch(serialized, /neighbor-|internal-only/, slug);
  }
  const balances = await read_section(organizer_sections['finance-balances'], fixture, 'owner');
  // One skipped $10, one virtual $10 and a $5 posted override. The other account has the same schedule.
  assert.equal(balances[0].projected_total_balance_cents, 8500);
  const agenda = await read_section(organizer_sections['calendar-agenda'], fixture, 'owner');
  assert.equal(agenda[0].location, 'owner-city');
  assert.ok(agenda.some((item) => item.notes === 'owner-edited shift' && item.start_time === '10:00'));
  assert.ok(agenda.some((item) => item.tags?.includes('owner-fitness')));

  for (const section of Object.values(organizer_sections)) await read_section(section, fixture, 'empty');
  assert.equal(fixture.sqlite.prepare("SELECT COUNT(*) AS n FROM finance_accounts WHERE user_id='empty'").get().n, 0);
  assert.equal(fixture.sqlite.prepare("SELECT COUNT(*) AS n FROM calendar_time_abstractions WHERE user_id='empty'").get().n, 0);
});

test('child records cannot disclose the linked record from a different owner', async (t) => {
  const fixture = reader_fixture();
  t.after(fixture.close);
  seed_organizer(fixture.sqlite, 'owner');
  seed_organizer(fixture.sqlite, 'neighbor');
  fixture.sqlite.exec(`
    INSERT INTO taggings VALUES ('owner','neighbor-tag','journal_entry','owner-todo','2026-12-07');
    INSERT INTO taggings VALUES ('owner','owner-tag','journal_entry','neighbor-todo','2026-12-07');
    INSERT INTO finance_journal_lines VALUES ('broken-line','owner-posting','neighbor-bank',0,999999,'hidden broken line','2026-12-07');
    UPDATE work_shift_templates SET employer_id='neighbor-job' WHERE id='owner-shift';
    PRAGMA query_only = ON;
  `);
  for (const key of ['tag-assignments','finance-lines','finance-balances','shifts','calendar-agenda']) {
    const rows = await read_section(organizer_sections[key], fixture, 'owner');
    assert.doesNotMatch(JSON.stringify(rows), /neighbor-|hidden broken line/, key);
  }
});
