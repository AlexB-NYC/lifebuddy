import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CACHE_KEYS,
  CACHE_SCHEMA_VERSION,
  apply_sync_changes,
  cache_from_bootstrap,
  cache_from_stores,
  clear_lifebuddy_cache,
  read_lifebuddy_cache,
  write_lifebuddy_cache,
} from '../public/js/sync_cache.js';

function memory_storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    value(key) {
      return map.get(key);
    },
  };
}

test('read_lifebuddy_cache reads valid versioned cache and rejects wrong versions', () => {
  const storage = memory_storage();
  const cache = {
    meta: { cache_schema_version: CACHE_SCHEMA_VERSION, last_change_id: 7 },
    journal: { items: [{ id: 'journal-1', title: 'Pack gear' }] },
    calendar: { days_by_date: {}, finance_balances_by_date: {}, loaded_months: ['2026-06'] },
    finances: { initialized: false, range: null, accounts: [], entries: [], recurring: [], balances: [], overview: null },
    work: { initialized: false, range: null, employers: [], templates: [], occurrences: [] },
  };

  assert.equal(write_lifebuddy_cache(cache, storage), true);
  const stored = read_lifebuddy_cache(storage);
  assert.equal(stored.meta.cache_schema_version, CACHE_SCHEMA_VERSION);
  assert.equal(stored.meta.last_change_id, 7);
  assert.equal(stored.meta.last_sync_at, null);
  assert.deepEqual(stored.journal, cache.journal);
  assert.deepEqual(stored.calendar, cache.calendar);
  assert.deepEqual(stored.finances, cache.finances);
  assert.deepEqual(stored.work, cache.work);

  storage.setItem(CACHE_KEYS.meta, JSON.stringify({ cache_schema_version: 0 }));
  assert.equal(read_lifebuddy_cache(storage), null);
});

test('cache helpers survive localStorage read and write errors', () => {
  const throwing_storage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };

  assert.equal(read_lifebuddy_cache(throwing_storage), null);
  assert.equal(write_lifebuddy_cache({ meta: {}, journal: {}, calendar: {}, finances: {}, work: {} }, throwing_storage), false);
  assert.doesNotThrow(() => clear_lifebuddy_cache(throwing_storage));
});

test('cache_from_bootstrap stores module snapshots and calendar-specific finance balances by date', () => {
  const cache = cache_from_bootstrap({
    latest_change_id: 12,
    server_time: '2026-06-12T12:00:00.000Z',
    snapshots: {
      journal: [{ id: 'journal-1', title: 'Call Adam' }],
      calendar: {
        days: [{ date: '2026-06-12', entries: [], journal_entries: [], journal_notes: [] }],
        finance_balances: [
          { date: '2026-06-12', balance: '$500.00', balance_cents: 50000 },
          { date: '2026-07-02', balance: '$475.00', balance_cents: 47500 },
        ],
      },
      finances: {
        range: { start_date: '2026-06-01', end_date: '2026-06-30' },
        accounts: [{ id: 'checking' }],
        entries: [],
        recurring: [],
        balances: [{ date: '2026-06-12', balance: '$500.00', balance_cents: 50000 }],
        overview: { today: '2026-06-12', today_balance: { date: '2026-06-12', balance: '$500.00', balance_cents: 50000 }, balances: [] },
      },
      work: {
        range: { start_date: '2026-06-01', end_date: '2026-06-30' },
        employers: [{ id: 'employer-1', name: 'ACME' }],
        templates: [{ id: 'shift-1', employer_id: 'employer-1' }],
        occurrences: [{ id: 'shift-1:2026-06-12', date: '2026-06-12' }],
      },
    },
  }, { calendar_loaded_months: ['2026-06'] });

  assert.equal(cache.meta.last_change_id, 12);
  assert.equal(cache.journal.items[0].title, 'Call Adam');
  assert.equal(cache.calendar.days_by_date['2026-06-12'].date, '2026-06-12');
  assert.deepEqual(cache.calendar.finance_balances_by_date['2026-06-12'], {
    date: '2026-06-12',
    balance: '$500.00',
    balance_cents: 50000,
  });
  assert.deepEqual(cache.calendar.finance_balances_by_date['2026-07-02'], {
    date: '2026-07-02',
    balance: '$475.00',
    balance_cents: 47500,
  });
  assert.deepEqual(cache.calendar.loaded_months, ['2026-06']);
  assert.equal(cache.finances.initialized, true);
  assert.equal(cache.finances.range.start_date, '2026-06-01');
  assert.deepEqual(cache.finances.balances, [{ date: '2026-06-12', balance: '$500.00', balance_cents: 50000 }]);
  assert.equal(cache.finances.overview.today, '2026-06-12');
  assert.equal(cache.work.initialized, true);
  assert.equal(cache.work.range.start_date, '2026-06-01');
  assert.equal(cache.work.employers[0].name, 'ACME');
  assert.equal(cache.work.occurrences[0].date, '2026-06-12');
});

test('cache_from_bootstrap does not backfill calendar balances from finance page range', () => {
  const cache = cache_from_bootstrap({
    latest_change_id: 12,
    server_time: '2026-06-12T12:00:00.000Z',
    snapshots: {
      journal: [],
      calendar: {
        days: [],
        finance_balances: [{ date: '2026-07-02', balance: '$475.00', balance_cents: 47500 }],
      },
      finances: {
        range: { start_date: '2026-05-27', end_date: '2026-06-25' },
        accounts: [{ id: 'checking' }],
        entries: [],
        recurring: [],
        balances: [{ date: '2026-06-25', balance: '$495.00', balance_cents: 49500 }],
        overview: null,
      },
      work: {},
    },
  }, { calendar_loaded_months: ['2026-06', '2026-07'] });

  assert.deepEqual(Object.keys(cache.calendar.finance_balances_by_date), ['2026-07-02']);
  assert.equal(cache.calendar.finance_balances_by_date['2026-06-25'], undefined);
  assert.deepEqual(cache.finances.balances, [{ date: '2026-06-25', balance: '$495.00', balance_cents: 49500 }]);
  assert.deepEqual(cache.calendar.loaded_months, ['2026-06', '2026-07']);
});

test('cache_from_stores keeps unloaded finance and work snapshots uninitialized', () => {
  const cache = cache_from_stores({
    journal_store: { items: [] },
    calendar_store: {
      day_data_by_date: new Map(),
      finance_balances_by_date: new Map(),
      loaded_months: new Set(),
    },
    finance_store: {
      initialized: false,
      start_date: '2026-06-01',
      end_date: '2026-08-12',
      accounts: [{ id: 'checking' }],
      entries: [{ id: 'entry-1' }],
      recurring: [{ id: 'recurring-1' }],
      balances: [{ date: '2026-06-01', balance: '$500.00' }],
    },
    work_store: {
      initialized: false,
      start_date: '2026-06-01',
      end_date: '2026-08-12',
      employers: [{ id: 'employer-1' }],
      templates: [{ id: 'shift-1' }],
      occurrences: [{ id: 'shift-1:2026-06-01' }],
    },
  });

  assert.deepEqual(cache.finances, {
    initialized: false,
    range: null,
    accounts: [],
    entries: [],
    recurring: [],
    balances: [],
    overview: null,
  });
  assert.deepEqual(cache.work, {
    initialized: false,
    range: null,
    employers: [],
    templates: [],
    occurrences: [],
  });
});

test('cache_from_stores preserves initialized finance and work snapshots', () => {
  const cache = cache_from_stores({
    journal_store: { items: [] },
    calendar_store: {
      day_data_by_date: new Map(),
      finance_balances_by_date: new Map(),
      loaded_months: new Set(),
    },
    finance_store: {
      initialized: true,
      start_date: '2026-06-01',
      end_date: '2026-08-12',
      accounts: [{ id: 'checking' }],
      entries: [{ id: 'entry-1' }],
      recurring: [{ id: 'recurring-1' }],
      balances: [{ date: '2026-06-01', balance: '$500.00' }],
      overview: { today: '2026-06-12' },
    },
    work_store: {
      initialized: true,
      start_date: '2026-06-01',
      end_date: '2026-08-12',
      employers: [{ id: 'employer-1' }],
      templates: [{ id: 'shift-1' }],
      occurrences: [{ id: 'shift-1:2026-06-01' }],
    },
  });

  assert.equal(cache.finances.initialized, true);
  assert.deepEqual(cache.finances.range, { start_date: '2026-06-01', end_date: '2026-08-12' });
  assert.deepEqual(cache.finances.entries, [{ id: 'entry-1' }]);
  assert.deepEqual(cache.finances.overview, { today: '2026-06-12' });
  assert.equal(cache.work.initialized, true);
  assert.deepEqual(cache.work.range, { start_date: '2026-06-01', end_date: '2026-08-12' });
  assert.deepEqual(cache.work.occurrences, [{ id: 'shift-1:2026-06-01' }]);
});

test('apply_sync_changes applies journal snapshots and tombstones', () => {
  const initial = {
    meta: { cache_schema_version: CACHE_SCHEMA_VERSION, last_change_id: 1 },
    journal: { items: [{ id: 'journal-1', title: 'Old title' }] },
    calendar: { days_by_date: {}, finance_balances_by_date: {}, loaded_months: [] },
    finances: { initialized: false, range: null, accounts: [], entries: [], recurring: [], balances: [], overview: null },
    work: { initialized: false, range: null, employers: [], templates: [], occurrences: [] },
  };

  const updated = apply_sync_changes(initial, [{
    id: 2,
    entity_type: 'journal_entry',
    entity_id: 'journal-1',
    operation: 'update',
    changed_at: '2026-06-12T12:00:00.000Z',
    record: { id: 'journal-1', title: 'New title' },
    scope: { modules: ['journal', 'calendar'], dates: ['2026-06-12'] },
  }], { latest_change_id: 2, server_time: '2026-06-12T12:00:01.000Z' });

  assert.equal(updated.dirty.journal, true);
  assert.equal(updated.dirty.calendar, true);
  assert.deepEqual(updated.cache.journal.items, [{ id: 'journal-1', title: 'New title' }]);
  assert.equal(updated.cache.meta.last_change_id, 2);

  const deleted = apply_sync_changes(updated.cache, [{
    id: 3,
    entity_type: 'journal_entry',
    entity_id: 'journal-1',
    operation: 'delete',
    changed_at: '2026-06-12T12:00:02.000Z',
    record: null,
    scope: { modules: ['journal', 'calendar'] },
  }], { latest_change_id: 3 });

  assert.deepEqual(deleted.cache.journal.items, []);
  assert.equal(deleted.dirty.journal, true);
});

test('apply_sync_changes applies work snapshots and marks calendar dirty', () => {
  const result = apply_sync_changes({
    meta: { cache_schema_version: CACHE_SCHEMA_VERSION, last_change_id: 1 },
    journal: { items: [] },
    calendar: { days_by_date: {}, finance_balances_by_date: {}, loaded_months: [] },
    finances: { initialized: false, range: null, accounts: [], entries: [], recurring: [], balances: [], overview: null },
    work: { initialized: false, range: null, employers: [], templates: [], occurrences: [] },
  }, [
    {
      id: 2,
      entity_type: 'work_employer',
      entity_id: 'employer-1',
      operation: 'create',
      changed_at: '2026-06-12T12:00:00.000Z',
      record: { id: 'employer-1', name: 'ACME' },
      scope: { modules: ['work'] },
    },
    {
      id: 3,
      entity_type: 'work_shift_template',
      entity_id: 'shift-1',
      operation: 'create',
      changed_at: '2026-06-12T12:01:00.000Z',
      record: { id: 'shift-1', employer_id: 'employer-1' },
      scope: { modules: ['work', 'calendar'], dirty_from: '2026-06-01' },
    },
  ], { latest_change_id: 3 });

  assert.equal(result.dirty.work, true);
  assert.equal(result.dirty.calendar, true);
  assert.equal(result.cache.work.employers[0].name, 'ACME');
  assert.equal(result.cache.work.templates[0].id, 'shift-1');
});

test('apply_sync_changes marks derived calendar and finance data dirty', () => {
  const result = apply_sync_changes(null, [
    {
      id: 1,
      entity_type: 'calendar_entry',
      entity_id: 'entry-1',
      operation: 'create',
      record: { id: 'entry-1', date: '2026-06-12' },
      scope: { modules: ['calendar'], dates: ['2026-06-12'] },
    },
    {
      id: 2,
      entity_type: 'finance_entry',
      entity_id: 'entry-2',
      operation: 'create',
      record: { id: 'entry-2', entry_date: '2026-06-12' },
      scope: { modules: ['finances', 'calendar'], dates: ['2026-06-12'] },
    },
  ], { latest_change_id: 2 });

  assert.equal(result.dirty.calendar, true);
  assert.equal(result.dirty.finances, true);
  assert.equal(result.cache.meta.last_change_id, 2);
});

test('apply_sync_changes reports full resync requirements without applying changes', () => {
  const result = apply_sync_changes(null, [], { requires_full_resync: true });

  assert.equal(result.dirty.full_resync, true);
  assert.equal(result.dirty.journal, false);
  assert.equal(result.cache.meta.cache_schema_version, CACHE_SCHEMA_VERSION);
});
