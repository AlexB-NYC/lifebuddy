import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeD1 } from './fake_d1.mjs';
import {
  create_time_abstraction,
  ensure_builtin_time_abstractions,
  list_time_abstractions,
  update_time_abstraction,
} from '../functions/_lib/time_abstractions_repository.mjs';

test('built-in time abstractions initialize without duplication', async () => {
  const db = new FakeD1();

  await ensure_builtin_time_abstractions(db, 'default', new Date('2026-06-01T00:00:00.000Z'));
  await ensure_builtin_time_abstractions(db, 'default', new Date('2026-06-02T00:00:00.000Z'));
  const abstractions = await list_time_abstractions(db, 'default');

  assert.deepEqual(abstractions.map((item) => item.name), ['morning', 'afternoon', 'evening', 'lunch']);
  assert.equal(abstractions.find((item) => item.name === 'morning').start_time, '09:00');
  assert.equal(abstractions.find((item) => item.name === 'lunch').duration_minutes, 60);
});

test('custom time abstractions normalize aliases and can be edited', async () => {
  const db = new FakeD1();

  const created = await create_time_abstraction(db, 'default', {
    name: 'Commute',
    aliases: ['commute', 'travel time', ' commute '],
    start_time: '08:00',
    duration_minutes: 45,
  }, new Date('2026-06-01T00:00:00.000Z'));

  assert.equal(created.name, 'commute');
  assert.deepEqual(created.aliases, ['commute', 'travel time']);
  assert.equal(created.start_time, '08:00');
  assert.equal(created.duration_minutes, 45);

  const updated = await update_time_abstraction(db, 'default', created.id, {
    start_time: '08:30',
    duration_minutes: 60,
  }, new Date('2026-06-02T00:00:00.000Z'));

  assert.equal(updated.name, 'commute');
  assert.equal(updated.start_time, '08:30');
  assert.equal(updated.duration_minutes, 60);
  assert.deepEqual(updated.aliases, ['commute', 'travel time']);
});

test('invalid time abstraction settings are rejected', async () => {
  const db = new FakeD1();

  await assert.rejects(
    () => create_time_abstraction(db, 'default', { name: '', start_time: '08:00', duration_minutes: 60 }),
    /Name is required/,
  );
  await assert.rejects(
    () => create_time_abstraction(db, 'default', { name: 'bad', start_time: '8am', duration_minutes: 60 }),
    /Start time must be HH:MM/,
  );
  await assert.rejects(
    () => create_time_abstraction(db, 'default', { name: 'bad', start_time: '08:00', duration_minutes: 0 }),
    /Duration must be an integer/,
  );
});
