import assert from 'node:assert/strict';
import test from 'node:test';

import { FakeD1 } from './fake_d1.mjs';
import { latest_sync_cursor, list_sync_changes, record_sync_change } from '../functions/_lib/sync_repository.mjs';

test('record_sync_change stores ordered create update and delete rows', async () => {
  const db = new FakeD1();
  await record_sync_change(db, {
    user_id: 'test-user',
    entity_type: 'journal_entry',
    entity_id: 'journal-1',
    operation: 'create',
    changed_at: '2026-06-10T00:00:00.000Z',
    record_json: { id: 'journal-1', title: 'Pack' },
    scope_json: { modules: ['journal'], dates: ['2026-06-10'] },
    source: 'api',
  });
  await record_sync_change(db, {
    user_id: 'test-user',
    entity_type: 'journal_entry',
    entity_id: 'journal-1',
    operation: 'update',
    changed_at: '2026-06-10T00:01:00.000Z',
    record_json: { id: 'journal-1', title: 'Pack bag' },
    scope_json: { modules: ['journal', 'calendar'] },
    source: 'web',
  });
  await record_sync_change(db, {
    user_id: 'test-user',
    entity_type: 'journal_entry',
    entity_id: 'journal-1',
    operation: 'delete',
    changed_at: '2026-06-10T00:02:00.000Z',
    record_json: null,
    scope_json: { modules: ['journal'] },
    source: 'api',
  });

  const all = await list_sync_changes(db, { user_id: 'test-user', since_id: 0, limit: 10 });
  assert.deepEqual(all.map((change) => [change.id, change.operation, change.record?.title || null]), [
    [1, 'create', 'Pack'],
    [2, 'update', 'Pack bag'],
    [3, 'delete', null],
  ]);
  assert.deepEqual(all[0].scope, { modules: ['journal'], dates: ['2026-06-10'] });

  const after_first = await list_sync_changes(db, { user_id: 'test-user', since_id: 1, limit: 10 });
  assert.deepEqual(after_first.map((change) => change.id), [2, 3]);

  const after_time = await list_sync_changes(db, {
    user_id: 'test-user',
    since_id: 0,
    since_at: '2026-06-10T00:01:00.000Z',
    limit: 10,
  });
  assert.deepEqual(after_time.map((change) => change.id), [3]);

  assert.deepEqual(await latest_sync_cursor(db, 'test-user'), {
    latest_change_id: 3,
    latest_changed_at: '2026-06-10T00:02:00.000Z',
  });
});
