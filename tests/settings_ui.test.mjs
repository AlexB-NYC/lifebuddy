import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calendar_background_for_day,
  explicit_or_inherited_location,
  normalize_location_key,
  normalize_user_settings,
} from '../public/js/settings.js';

const settings = normalize_user_settings({
  appearance: 'dark',
  calendar: {
    normal_day_color: '#111827',
    work_shift_color: '#14532D',
    display_location: false,
    location_colors: [
      { location: 'Healy, AK', color: '#7F1D1D' },
    ],
  },
});

test('calendar_background_for_day applies deterministic priority', () => {
  assert.deepEqual(calendar_background_for_day({
    effective_location: 'Healy, AK',
    location_source: 'inherited',
    work_shifts: [{}],
  }, settings), {
    color: '#14532D',
    source: 'work',
  });

  assert.deepEqual(calendar_background_for_day({
    effective_location: 'Healy, AK',
    location_source: 'inherited',
  }, settings), {
    color: '#7F1D1D',
    source: 'location',
    location: 'Healy, AK',
  });

  assert.deepEqual(calendar_background_for_day({
    effective_location: 'Home',
    location_source: 'default',
  }, settings), {
    color: '#111827',
    source: 'normal',
  });
});

test('explicit_or_inherited_location ignores default Home and returns user-set locations', () => {
  assert.equal(explicit_or_inherited_location({ effective_location: 'Home', location_source: 'default' }), null);
  assert.equal(explicit_or_inherited_location({ effective_location: 'Healy, AK', location_source: 'inherited' }), 'Healy, AK');
  assert.equal(explicit_or_inherited_location({ location: 'Hanoi' }), 'Hanoi');
});

test('frontend settings normalization keeps only valid location rules', () => {
  const normalized = normalize_user_settings({
    appearance: 'light',
    calendar: {
      normal_day_color: '#ffffff',
      work_shift_color: '#dcfce7',
      location_colors: [
        { location: '  Healy,   AK ', color: '#7f1d1d' },
        { location: '', color: '#ffffff' },
        { location: 'Hanoi', color: 'red' },
      ],
    },
  });

  assert.equal(normalized.appearance, 'light');
  assert.equal(normalized.calendar.normal_day_color, '#FFFFFF');
  assert.equal(normalized.calendar.display_location, false);
  assert.equal(normalized.calendar.location_colors.length, 1);
  assert.equal(normalized.calendar.location_colors[0].location_key, 'healy, ak');
  assert.equal(normalize_location_key('  Healy,   AK  '), 'healy, ak');
});

test('frontend settings normalization preserves display location only when true', () => {
  assert.equal(normalize_user_settings().calendar.display_location, false);
  assert.equal(normalize_user_settings({ calendar: { display_location: true } }).calendar.display_location, true);
  assert.equal(normalize_user_settings({ calendar: { display_location: 'true' } }).calendar.display_location, false);
});

test('frontend settings normalization preserves valid journal snooze defaults', () => {
  assert.deepEqual(normalize_user_settings().journal.default_snooze, {
    mode: 'for',
    unit: 'days',
    amount: 1,
  });
  assert.deepEqual(normalize_user_settings({
    journal: {
      default_snooze: {
        mode: 'until',
        unit: 'hours',
        amount: 6,
      },
    },
  }).journal.default_snooze, {
    mode: 'until',
    unit: 'hours',
    amount: 6,
  });
  assert.deepEqual(normalize_user_settings({
    journal: {
      default_snooze: {
        mode: 'later',
        unit: 'weeks',
        amount: -1,
      },
    },
  }).journal.default_snooze, {
    mode: 'for',
    unit: 'days',
    amount: 1,
  });
  assert.deepEqual(normalize_user_settings({
    journal: {
      default_snooze: {
        mode: 'for',
        unit: 'days',
        amount: 400,
      },
    },
  }).journal.default_snooze, {
    mode: 'for',
    unit: 'days',
    amount: 1,
  });
});

class FakeSettingsElement {
  constructor({ value = '', checked = false } = {}) {
    this.value = value;
    this.checked = checked;
    this.textContent = '';
    this.hidden = false;
    this.children = [];
    this.className = '';
    this.dataset = {};
    this.style = { setProperty() {} };
    this.listeners = new Map();
    this.classList = {
      toggle: () => {},
      add: () => {},
      remove: () => {},
    };
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  async dispatch(type) {
    await this.listeners.get(type)?.({ preventDefault() {}, target: this });
  }

  appendChild(child) { this.children.push(child); return child; }

  append(...children) { children.forEach((child) => this.appendChild(child)); }

  setAttribute() {}
}

function install_settings_dom() {
  const elements = new Map();
  const ids = [
    'settings-modal', 'open-settings-modal', 'close-settings-modal', 'user-settings-form',
    'calendar-settings-form', 'journal-settings-form', 'settings-appearance', 'settings-time-format',
    'settings-normal-day-color', 'settings-work-shift-color', 'settings-display-location',
    'settings-display-notes', 'settings-notes-immutable', 'settings-default-snooze-mode',
    'settings-default-snooze-unit', 'settings-default-snooze-amount', 'settings-time-abstractions',
    'settings-time-abstraction-form', 'settings-location-form', 'settings-location-rules',
    'settings-generate-telegram-code', 'settings-telegram-code', 'settings-logout', 'settings-status',
  ];
  ids.forEach((id) => elements.set(id, new FakeSettingsElement()));
  elements.get('settings-appearance').value = 'dark';
  elements.get('settings-time-format').value = 'ampm';
  elements.get('settings-normal-day-color').value = '#101A2B';
  elements.get('settings-work-shift-color').value = '#14532D';
  elements.get('settings-default-snooze-mode').value = 'for';
  elements.get('settings-default-snooze-unit').value = 'days';
  elements.get('settings-default-snooze-amount').value = '1';

  globalThis.document = {
    documentElement: elements.get('documentElement') || new FakeSettingsElement(),
    body: new FakeSettingsElement(),
    activeElement: null,
    getElementById: (id) => elements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    createElement: () => new FakeSettingsElement(),
  };
  globalThis.window = { setTimeout: (fn) => fn(), location: { href: '' } };
  return elements;
}

test('frontend settings normalization preserves valid time format', () => {
  assert.equal(normalize_user_settings({ time_format: '24h' }).time_format, '24h');
  assert.equal(normalize_user_settings({ time_format: 'bad' }).time_format, 'ampm');
});

test('time format dropdown change saves settings and notifies app immediately', async () => {
  const { create_settings_store, render_settings, wire_settings_controls } = await import('../public/js/settings.js');
  const elements = install_settings_dom();
  const store = create_settings_store();
  render_settings(store);

  const saved_payloads = [];
  globalThis.fetch = async (_path, options = {}) => {
    saved_payloads.push(JSON.parse(options.body));
    return {
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: JSON.parse(options.body) }),
    };
  };
  const changes = [];
  wire_settings_controls(store, (settings) => changes.push(settings.time_format));

  elements.get('settings-time-format').value = '24h';
  await elements.get('settings-time-format').dispatch('change');

  assert.equal(saved_payloads.length, 1);
  assert.equal(saved_payloads[0].time_format, '24h');
  assert.equal(store.settings.time_format, '24h');
  assert.deepEqual(changes, ['24h']);
  assert.equal(elements.get('settings-status').textContent, 'Time format saved.');
});
