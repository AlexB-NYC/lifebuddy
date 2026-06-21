import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  ACTIVE_VIEW_STORAGE_KEY,
  DEFAULT_VIEW_ID,
  persist_active_view_id,
  resolve_initial_view_id,
} from '../public/js/view_state.js';

const valid_view_ids = ['journal-view', 'calendar-view', 'finances-view'];

function memory_storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
    value(key) {
      return map.get(key);
    },
  };
}

test('resolve_initial_view_id defaults to Calendar with no stored view', () => {
  assert.equal(resolve_initial_view_id({
    storage: memory_storage(),
    valid_view_ids,
  }), DEFAULT_VIEW_ID);
});

test('resolve_initial_view_id restores stored Journal and Finances views', () => {
  assert.equal(resolve_initial_view_id({
    storage: memory_storage({ [ACTIVE_VIEW_STORAGE_KEY]: 'journal-view' }),
    valid_view_ids,
  }), 'journal-view');
  assert.equal(resolve_initial_view_id({
    storage: memory_storage({ [ACTIVE_VIEW_STORAGE_KEY]: 'finances-view' }),
    valid_view_ids,
  }), 'finances-view');
});

test('resolve_initial_view_id falls back to Calendar for invalid stored views', () => {
  assert.equal(resolve_initial_view_id({
    storage: memory_storage({ [ACTIVE_VIEW_STORAGE_KEY]: 'nutrition-view' }),
    valid_view_ids,
  }), DEFAULT_VIEW_ID);
});

test('persist_active_view_id stores only valid enabled app views', () => {
  const storage = memory_storage();
  assert.equal(persist_active_view_id('journal-view', { storage, valid_view_ids }), true);
  assert.equal(storage.value(ACTIVE_VIEW_STORAGE_KEY), 'journal-view');
  assert.equal(persist_active_view_id('nutrition-view', { storage, valid_view_ids }), false);
  assert.equal(storage.value(ACTIVE_VIEW_STORAGE_KEY), 'journal-view');
});

test('view state helpers ignore storage read and write errors', () => {
  const throwing_storage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };

  assert.equal(resolve_initial_view_id({
    storage: throwing_storage,
    valid_view_ids,
  }), DEFAULT_VIEW_ID);
  assert.equal(persist_active_view_id('calendar-view', {
    storage: throwing_storage,
    valid_view_ids,
  }), false);
});

test('index markup defaults to Calendar before JavaScript restoration', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

  assert.match(html, /<body class="is-calendar-view">/);
  assert.match(html, /<button class="nav__item is-active" type="button" data-view-target="calendar-view">Calendar<\/button>/);
  assert.match(html, /<section class="journal-panel card app-view" id="journal-view"[^>]*hidden>/);
  assert.match(html, /<section class="calendar-panel card app-view" id="calendar-view" aria-labelledby="calendar-panel-title">/);
  assert.match(html, /<button class="sidebar-settings__button" id="open-settings-modal" type="button" aria-label="Open settings">/);
  assert.match(html, /<div class="modal-backdrop" id="settings-modal" hidden>/);
  assert.doesNotMatch(html, /<details class="sidebar-settings"/);
});
