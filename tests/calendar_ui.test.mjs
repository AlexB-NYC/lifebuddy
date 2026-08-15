import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_CALENDAR_LOCATION,
  calendar_daily_finance_badges,
  calendar_day_relation,
  calendar_range_for_months,
  calendar_range_for_view,
  calendar_range_for_zoom,
  calendar_range_title,
  calendar_snap_zoom_value,
  calendar_zoom_label,
  calendar_density_for_range,
  calendar_range_step,
  calendar_buffer_plan,
  calendar_section_key,
  get_adjacent_calendar_range,
  commit_calendar_fetch_result,
  detect_active_calendar_section,
  fetch_calendar_data_result,
  preserve_calendar_viewport,
  start_calendar_extension,
  calendar_adjacent_anchor_date,
  calendar_day_indicator_categories,
  format_calendar_range_title,
  calendar_item_display_label,
  calendar_card_location,
  calendar_cell_location,
  calendar_card_snippets,
  normalize_travel_details,
  transport_route_label,
  transport_itinerary_detail,
  format_calendar_date_short,
  calendar_journal_move_updates,
  capture_calendar_scroll_anchor,
  calendar_item_time_range,
  calendar_item_time,
  day_has_work_shifts,
  day_detail_sections,
  display_location_for_day,
  finance_balance_for_day,
  get_scroll_container,
  has_finance_activity,
  is_fitness_tagged_activity,
  layoutDayTimelineItems,
  lodging_items_for_day,
  location_source_for_day,
  calendar_day_colors,
  normalize_calendar_time,
  render_day_finance,
  restore_calendar_scroll_anchor,
  restore_calendar_scroll_position,
  reload_calendar_data,
  refresh_calendar_days,
  save_calendar_scroll_position,
  set_calendar_settings,
  set_calendar_section_loading,
  should_extend_scroll_bottom,
  should_extend_scroll_top,
  update_current_month,
  weekday_short_label,
  whats_going_on_items,
} from '../public/js/calendar.js';

class FakeElement {
  constructor(tagName = 'div') {
    this.tagName = tagName;
    this.attributes = new Map();
    this.children = [];
    this.className = '';
    this.hidden = false;
    this.parentNode = null;
    this.textContent = '';
    this.scrollTop = 0;
    this.scrollHeight = 0;
    this.clientHeight = 0;
    this.dataset = {};
    this.rectTop = 0;
    this.classList = {
      add: (...names) => {
        const next = new Set(this.className.split(/\s+/).filter(Boolean));
        names.forEach((name) => next.add(name));
        this.className = [...next].join(' ');
      },
      remove: (...names) => {
        const remove = new Set(names);
        this.className = this.className.split(/\s+/).filter((name) => name && !remove.has(name)).join(' ');
      },
      contains: (name) => this.className.split(/\s+/).includes(name),
    };
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) || null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  append(...children) {
    children.forEach((child) => {
      child.parentNode = this;
      this.children.push(child);
    });
  }

  appendChild(child) {
    this.append(child);
    return child;
  }

  prepend(child) {
    child.parentNode = this;
    this.children.unshift(child);
  }

  insertAdjacentElement(position, child) {
    if (position !== 'afterend' || !this.parentNode) return;
    const siblings = this.parentNode.children;
    const index = siblings.indexOf(this);
    child.parentNode = this.parentNode;
    siblings.splice(index + 1, 0, child);
  }

  scrollTo({ top }) {
    this.scrollTop = top;
  }

  getBoundingClientRect() {
    return { top: this.rectTop, height: 0 };
  }

  querySelector(selector) {
    const date_match = selector.match(/^\.calendar-day\[data-date=\"(.+)\"\]$/);
    if (date_match) {
      return this.querySelectorAll('.calendar-day[data-date]').find((node) => node.dataset.date === date_match[1]) || null;
    }
    if (!selector.startsWith('.')) return null;
    const class_name = selector.slice(1);
    const visit = (node) => {
      if (node.classList?.contains(class_name)) return node;
      for (const child of node.children || []) {
        const found = visit(child);
        if (found) return found;
      }
      return null;
    };
    return visit(this);
  }

  querySelectorAll(selector = '') {
    const results = [];
    const visit = (node) => {
      const is_calendar_day = node.classList?.contains('calendar-day') && node.dataset?.date;
      if (selector === '.calendar-day[data-date]' && is_calendar_day) results.push(node);
      for (const child of node.children || []) visit(child);
    };
    visit(this);
    return results;
  }
}

test('calendar day colors use settings instead of automatic location hashing', () => {
  const settings = {
    appearance: 'dark',
    calendar: {
      normal_day_color: '#111827',
      work_shift_color: '#14532D',
      display_location: false,
      location_colors: [{ location: 'Healy, AK', location_key: 'healy, ak', color: '#7F1D1D' }],
    },
  };

  const normal = calendar_day_colors({ effective_location: 'Hanoi', location_source: 'explicit' }, settings);
  const location = calendar_day_colors({ effective_location: 'Healy, AK', location_source: 'inherited' }, settings);
  const work = calendar_day_colors({ effective_location: 'Healy, AK', location_source: 'inherited', work_shifts: [{}] }, settings);

  assert.equal(normal.background, 'rgba(17, 24, 39, 0.48)');
  assert.equal(location.background, 'rgba(127, 29, 29, 0.48)');
  assert.equal(work.background, 'rgba(20, 83, 45, 0.48)');
  assert.equal(location.border, 'rgba(176, 115, 115, 0.92)');
  assert.equal(work.border, 'rgba(109, 148, 125, 0.92)');
});

test('calendar day borders derive darker colors in light mode', () => {
  const light = calendar_day_colors({}, {
    appearance: 'light',
    calendar: {
      normal_day_color: '#DCfCE7',
      work_shift_color: '#14532D',
      display_location: false,
      location_colors: [],
    },
  });

  assert.equal(light.background, 'rgba(220, 252, 231, 0.34)');
  assert.equal(light.border, 'rgba(128, 146, 134, 0.92)');
});

test('calendar_day_relation compares calendar dates at day granularity', () => {
  assert.equal(calendar_day_relation('2026-06-12', '2026-06-13'), 'past');
  assert.equal(calendar_day_relation('2026-06-13', '2026-06-13'), 'today');
  assert.equal(calendar_day_relation('2026-06-14', '2026-06-13'), 'future');
  assert.equal(calendar_day_relation('bad-date', '2026-06-13'), 'unknown');
});

test('calendar_range_for_months returns inclusive month start and end dates', () => {
  const range = calendar_range_for_months(new Date(2026, 5, 1), new Date(2026, 7, 1));
  assert.deepEqual(range, {
    start: '2026-06-01',
    end: '2026-08-31',
  });
});

test('weekday_short_label maps JavaScript weekdays to mobile labels', () => {
  assert.equal(weekday_short_label(new Date(2026, 5, 7)), 'Su');
  assert.equal(weekday_short_label(new Date(2026, 5, 8)), 'Mo');
  assert.equal(weekday_short_label(new Date(2026, 5, 9)), 'Tu');
  assert.equal(weekday_short_label(new Date(2026, 5, 10)), 'We');
  assert.equal(weekday_short_label(new Date(2026, 5, 11)), 'Th');
  assert.equal(weekday_short_label(new Date(2026, 5, 12)), 'Fr');
  assert.equal(weekday_short_label(new Date(2026, 5, 13)), 'Sa');
});

test('scroll threshold helpers detect top and bottom extension points', () => {
  assert.equal(should_extend_scroll_top({ scroll_top: 40, client_height: 100 }), true);
  assert.equal(should_extend_scroll_top({ scroll_top: 60, client_height: 100 }), false);
  assert.equal(should_extend_scroll_bottom({ scroll_top: 910, client_height: 100, scroll_height: 1000 }), true);
  assert.equal(should_extend_scroll_bottom({ scroll_top: 700, client_height: 100, scroll_height: 1000 }), false);
});


test('calendar buffer plan requests one next range for active July only', () => {
  const july = calendar_range_for_months(new Date(2026, 6, 1), new Date(2026, 6, 1));
  const august = calendar_range_for_months(new Date(2026, 7, 1), new Date(2026, 7, 1));
  july.view = august.view = 'month';
  july.zoom_value = august.zoom_value = 35;
  july.days = august.days = 31;
  july.density = august.density = 'standard';
  const plan = calendar_buffer_plan({ loaded_keys: new Set([calendar_section_key(july, 35)]), active_range: july, zoom_value: 35 });
  assert.equal(plan.direction, 1);
  assert.equal(plan.key, calendar_section_key(august, 35));
});

test('calendar buffer plan does not duplicate an already loaded or loading next month', () => {
  const july = calendar_range_for_months(new Date(2026, 6, 1), new Date(2026, 6, 1));
  const august = calendar_range_for_months(new Date(2026, 7, 1), new Date(2026, 7, 1));
  [july, august].forEach((range) => Object.assign(range, { view: 'month', zoom_value: 35, days: 31, density: 'standard' }));
  const july_key = calendar_section_key(july, 35);
  const august_key = calendar_section_key(august, 35);
  assert.equal(calendar_buffer_plan({ loaded_keys: new Set([july_key, august_key]), active_range: july, zoom_value: 35 }), null);
  assert.equal(calendar_buffer_plan({ loaded_keys: new Set([july_key]), loading_keys: new Set([august_key]), active_range: july, zoom_value: 35 }), null);
});

test('calendar buffer plan advances with active August and preserves range adjacency across views', () => {
  const august = calendar_range_for_months(new Date(2026, 7, 1), new Date(2026, 7, 1));
  Object.assign(august, { view: 'month', zoom_value: 35, days: 31, density: 'standard' });
  const plan = calendar_buffer_plan({ loaded_keys: new Set([calendar_section_key(august, 35)]), active_range: august, zoom_value: 35 });
  assert.equal(plan.range.start, '2026-09-01');
  assert.equal(plan.range.end, '2026-09-30');

  for (const zoom of [0, 35, 65, 100]) {
    const range = calendar_range_for_zoom(new Date(2026, 6, 15), zoom);
    const adjacent = calendar_buffer_plan({ loaded_keys: new Set([calendar_section_key(range, zoom)]), active_range: range, zoom_value: zoom }).range;
    const expected_start = parse_date_string_for_test(range.end);
    expected_start.setDate(expected_start.getDate() + 1);
    assert.equal(adjacent.start, expected_start.toISOString().slice(0, 10));
  }
});

test('adjacent calendar ranges never overlap or leave gaps at any zoom', () => {
  for (const zoom_value of [0, 20, 35, 50, 65, 80, 100]) {
    const current = calendar_range_for_zoom(new Date(2026, 6, 15), zoom_value);
    const previous = get_adjacent_calendar_range(current, -1, zoom_value);
    const next = get_adjacent_calendar_range(current, 1, zoom_value);
    const day_before = parse_date_string_for_test(current.start);
    day_before.setDate(day_before.getDate() - 1);
    const day_after = parse_date_string_for_test(current.end);
    day_after.setDate(day_after.getDate() + 1);
    assert.equal(previous.end, day_before.toISOString().slice(0, 10), `previous ${zoom_value}`);
    assert.equal(next.start, day_after.toISOString().slice(0, 10), `next ${zoom_value}`);
  }
});

test('calendar planner prioritizes current geometry and keeps one forward lookahead', () => {
  const june = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
  const july = calendar_range_for_zoom(new Date(2026, 6, 15), 35);
  const loaded_ranges = [june, july];
  const loaded_keys = new Set(loaded_ranges.map((range) => calendar_section_key(range, 35)));

  assert.equal(calendar_buffer_plan({
    geometry: { scroll_top: 20, client_height: 500, scroll_height: 2400 },
    active_section_index: 1,
    loaded_ranges,
    loaded_keys,
    zoom_value: 35,
  }).direction, -1);
  assert.equal(calendar_buffer_plan({
    geometry: { scroll_top: 1700, client_height: 500, scroll_height: 2200 },
    active_section_index: 1,
    loaded_ranges,
    loaded_keys,
    zoom_value: 35,
  }).direction, 1);
  assert.equal(calendar_buffer_plan({
    geometry: { scroll_top: 0, client_height: 900, scroll_height: 700 },
    active_section_index: 0,
    loaded_ranges: [june],
    loaded_keys: new Set([calendar_section_key(june, 35)]),
    zoom_value: 35,
  }).direction, 1);
  assert.equal(calendar_buffer_plan({
    geometry: { scroll_top: 700, client_height: 500, scroll_height: 2400 },
    active_section_index: 1,
    loaded_ranges,
    loaded_keys,
    zoom_value: 35,
  }).direction, 1);
  assert.equal(calendar_buffer_plan({
    geometry: { scroll_top: 700, client_height: 500, scroll_height: 2400 },
    active_section_index: 0,
    loaded_ranges,
    loaded_keys,
    zoom_value: 35,
  }), null);
  assert.equal(calendar_buffer_plan({
    geometry: { scroll_top: 1700, client_height: 500, scroll_height: 2200 },
    active_section_index: 1,
    loaded_ranges,
    loaded_keys,
    zoom_value: 35,
    extension_request: { key: 'in-flight' },
  }), null);
});

test('active calendar section follows viewport geometry for every zoom mode', () => {
  for (const zoom_value of [0, 35, 50, 65, 100]) {
    const first = calendar_range_for_zoom(new Date(2026, 5, 15), zoom_value);
    const second = calendar_range_for_zoom(calendar_adjacent_anchor_date(parse_date_string_for_test(first.end), 1, zoom_value), zoom_value);
    const sections = [first, second].map((range, index) => ({
      dataset: { calendarSection: calendar_section_key(range, zoom_value) },
      getBoundingClientRect: () => index === 0
        ? { top: -800, bottom: -100, height: 700 }
        : { top: -100, bottom: 700, height: 800 },
    }));
    const container = { querySelectorAll: () => sections };
    const scroll_container = { getBoundingClientRect: () => ({ top: 0, bottom: 600, height: 600 }) };
    const active = detect_active_calendar_section({
      container,
      scroll_container,
      loaded_sections: [first, second],
      zoom_value,
      sticky_height: 80,
    });
    assert.equal(active.index, 1);
    assert.equal(active.range, second);
  }
});

test('prepend extension captures geometry after the deferred fetch', async () => {
  const june = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
  const may = calendar_range_for_zoom(new Date(2026, 4, 15), 35);
  const store = {
    loaded_sections: [june],
    loaded_section_keys: new Set([calendar_section_key(june, 35)]),
    loaded_months: new Set(['2026-06']),
    day_data_by_date: new Map(),
    finance_balances_by_date: new Map(),
    calendar_zoom_value: 35,
    structure_generation: 3,
    extension_request: null,
  };
  const scroll_container = new FakeElement('section');
  scroll_container.scrollTop = 100;
  scroll_container.scrollHeight = 1000;
  scroll_container.clientHeight = 500;
  const existing = new FakeElement('section');
  const inserted = new FakeElement('section');
  const container = new FakeElement('div');
  container.appendChild(existing);
  container.insertBefore = (child) => {
    child.parentNode = container;
    container.children.unshift(child);
    scroll_container.scrollHeight += 250;
  };
  let resolve_fetch;
  const deferred = new Promise((resolve) => { resolve_fetch = resolve; });
  const request = start_calendar_extension(store, {
    direction: -1,
    range: may,
    key: calendar_section_key(may, 35),
  }, {
    container,
    scroll_container,
    fetch_range: () => deferred,
    render_section: () => inserted,
    schedule_evaluation: () => {},
  });

  scroll_container.scrollTop = 180;
  resolve_fetch({
    days: [],
    balances: [],
    covered_month_keys: ['2026-05'],
    start: may.start,
    end: may.end,
    finance_succeeded: true,
    optional_failures: [],
  });
  await request.promise;

  assert.equal(scroll_container.scrollTop, 430);
  assert.equal(container.children[0], inserted);
  assert.equal(store.loaded_sections[0], may);
});

test('append extension never writes scrollTop and only one request can be active', async () => {
  const june = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
  const july = calendar_range_for_zoom(new Date(2026, 6, 15), 35);
  const store = {
    loaded_sections: [june],
    loaded_section_keys: new Set([calendar_section_key(june, 35)]),
    loaded_months: new Set(['2026-06']),
    day_data_by_date: new Map(),
    finance_balances_by_date: new Map(),
    calendar_zoom_value: 35,
    structure_generation: 1,
    extension_request: null,
  };
  const scroll_container = new FakeElement('section');
  scroll_container.scrollTop = 275;
  scroll_container.scrollHeight = 1000;
  const container = new FakeElement('div');
  container.appendChild(new FakeElement('section'));
  const result = Promise.resolve({
    days: [],
    balances: [],
    covered_month_keys: ['2026-07'],
    start: july.start,
    end: july.end,
    finance_succeeded: true,
    optional_failures: [],
  });
  const request = start_calendar_extension(store, {
    direction: 1,
    range: july,
    key: calendar_section_key(july, 35),
  }, {
    container,
    scroll_container,
    fetch_range: () => result,
    render_section: () => new FakeElement('section'),
    schedule_evaluation: () => {},
  });
  assert.equal(start_calendar_extension(store, {
    direction: 1,
    range: july,
    key: calendar_section_key(july, 35),
  }), null);
  await request.promise;
  assert.equal(scroll_container.scrollTop, 275);
});

test('stale and duplicate extension completions cannot mutate structure or scroll', async () => {
  for (const stale_kind of ['generation', 'duplicate']) {
    const june = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
    const may = calendar_range_for_zoom(new Date(2026, 4, 15), 35);
    const may_key = calendar_section_key(may, 35);
    const store = {
      loaded_sections: [june],
      loaded_section_keys: new Set([calendar_section_key(june, 35)]),
      loaded_months: new Set(['2026-06']),
      day_data_by_date: new Map(),
      finance_balances_by_date: new Map(),
      calendar_zoom_value: 35,
      structure_generation: 5,
      extension_request: null,
    };
    const scroll_container = new FakeElement('section');
    scroll_container.scrollTop = 90;
    scroll_container.scrollHeight = 1000;
    const container = new FakeElement('div');
    const original = new FakeElement('section');
    container.appendChild(original);
    let resolve_fetch;
    const request = start_calendar_extension(store, { direction: -1, range: may, key: may_key }, {
      container,
      scroll_container,
      fetch_range: () => new Promise((resolve) => { resolve_fetch = resolve; }),
      render_section: () => new FakeElement('section'),
      schedule_evaluation: () => {},
    });
    if (stale_kind === 'generation') store.structure_generation += 1;
    else store.loaded_section_keys.add(may_key);
    resolve_fetch({
      days: [{ date: '2026-05-01' }],
      balances: [],
      covered_month_keys: ['2026-05'],
      start: may.start,
      end: may.end,
      finance_succeeded: true,
      optional_failures: [],
    });
    await request.promise;
    assert.deepEqual(container.children, [original]);
    assert.equal(scroll_container.scrollTop, 90);
    assert.equal(store.day_data_by_date.has('2026-05-01'), false);
  }
});

test('calendar data success marks months loaded when optional balances fail', async () => {
  const result = await fetch_calendar_data_result('2026-06-01', '2026-06-30', {
    covered_month_keys: ['2026-06'],
    calendar_client: { list_range: async () => ({ days: [{ date: '2026-06-02', notes: 'kept' }] }) },
    finance_client: { balances: async () => { throw new Error('finance unavailable'); } },
  });
  const store = {
    loaded_months: new Set(),
    day_data_by_date: new Map(),
    finance_balances_by_date: new Map(),
  };
  commit_calendar_fetch_result(store, result);
  assert.equal(store.loaded_months.has('2026-06'), true);
  assert.equal(store.day_data_by_date.get('2026-06-02').notes, 'kept');
  assert.equal(result.optional_failures.length, 1);
});

test('synchronous in-place repaint preserves the same mounted day and offset', () => {
  const original_document = globalThis.document;
  const scroll_container = new FakeElement('section');
  scroll_container.rectTop = 0;
  scroll_container.scrollTop = 320;
  const container = new FakeElement('div');
  const day = new FakeElement('button');
  day.className = 'calendar-day';
  day.dataset.date = '2026-06-15';
  day.rectTop = 120;
  container.appendChild(day);
  globalThis.document = {
    getElementById: (id) => id === 'calendar-view' ? scroll_container : id === 'calendar-container' ? container : null,
    querySelector: () => null,
  };
  try {
    preserve_calendar_viewport(container, scroll_container, () => {
      day.rectTop += 45;
    });
    assert.equal(container.children[0], day);
    assert.equal(scroll_container.scrollTop, 365);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
  }
});

test('broad refresh preserves mounted section identity and commits one in-place repaint', async () => {
  const original_document = globalThis.document;
  const calendar_view = new FakeElement('section');
  const container = new FakeElement('div');
  const mounted_child = new FakeElement('section');
  container.appendChild(mounted_child);
  const range = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
  const loaded_sections = [range];
  const store = {
    initialized: true,
    loaded_sections,
    loaded_section_keys: new Set([calendar_section_key(range, 35)]),
    loaded_months: new Set(['2026-06']),
    day_data_by_date: new Map([['2026-06-01', { date: '2026-06-01', notes: 'old' }]]),
    finance_balances_by_date: new Map(),
    data_refresh_generation: 0,
    structure_generation: 2,
  };
  let repaint_count = 0;
  globalThis.document = {
    getElementById(id) {
      if (id === 'calendar-view') return calendar_view;
      if (id === 'calendar-container') return container;
      if (id === 'calendar-status') return new FakeElement('div');
      return null;
    },
  };
  try {
    await reload_calendar_data(store, {
      fetch_range: async (start, end, options) => ({
        start,
        end,
        days: [{ date: '2026-06-01', notes: 'new' }],
        balances: [],
        covered_month_keys: options.covered_month_keys,
        finance_succeeded: true,
        optional_failures: [],
      }),
      repaint: () => { repaint_count += 1; },
    });
    assert.equal(container.children[0], mounted_child);
    assert.equal(store.loaded_sections, loaded_sections);
    assert.equal(store.day_data_by_date.get('2026-06-01').notes, 'new');
    assert.equal(repaint_count, 1);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
  }
});

test('failed and superseded broad refreshes cannot replace valid calendar data', async () => {
  const original_document = globalThis.document;
  const calendar_view = new FakeElement('section');
  const container = new FakeElement('div');
  container.appendChild(new FakeElement('section'));
  const range = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
  const store = {
    initialized: true,
    loaded_sections: [range],
    loaded_section_keys: new Set([calendar_section_key(range, 35)]),
    loaded_months: new Set(['2026-06']),
    day_data_by_date: new Map([['2026-06-01', { date: '2026-06-01', notes: 'valid' }]]),
    finance_balances_by_date: new Map(),
    data_refresh_generation: 0,
    structure_generation: 1,
  };
  globalThis.document = {
    getElementById(id) {
      if (id === 'calendar-view') return calendar_view;
      if (id === 'calendar-container') return container;
      if (id === 'calendar-status') return new FakeElement('div');
      return null;
    },
  };
  try {
    await assert.rejects(reload_calendar_data(store, {
      fetch_range: async () => { throw new Error('offline'); },
      repaint: () => assert.fail('failed refresh must not repaint'),
    }), /offline/);
    assert.equal(store.day_data_by_date.get('2026-06-01').notes, 'valid');

    let resolve_old;
    const old_refresh = reload_calendar_data(store, {
      fetch_range: () => new Promise((resolve) => { resolve_old = resolve; }),
      repaint: () => assert.fail('superseded refresh must not repaint'),
    });
    await reload_calendar_data(store, {
      fetch_range: async (start, end) => ({
        start, end, days: [{ date: '2026-06-01', notes: 'newest' }], balances: [],
        covered_month_keys: ['2026-06'], finance_succeeded: true, optional_failures: [],
      }),
      repaint: () => {},
    });
    resolve_old({
      start: range.start, end: range.end, days: [{ date: '2026-06-01', notes: 'obsolete' }], balances: [],
      covered_month_keys: ['2026-06'], finance_succeeded: true, optional_failures: [],
    });
    assert.equal(await old_refresh, false);
    assert.equal(store.day_data_by_date.get('2026-06-01').notes, 'newest');
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
  }
});

test('affected-day refresh commits source and destination together without structural changes', async () => {
  const range = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
  const loaded_sections = [range];
  const store = {
    initialized: true,
    loaded_sections,
    loaded_section_keys: new Set([calendar_section_key(range, 35)]),
    day_data_by_date: new Map(),
    finance_balances_by_date: new Map(),
    data_refresh_generation: 0,
  };
  const requested = [];
  const repaints = [];
  const days = await refresh_calendar_days(store, ['2026-06-10', '2026-06-11'], {
    get_day: async (date) => {
      requested.push(date);
      return { date, notes: `refreshed ${date}` };
    },
    repaint: (_store, dates) => repaints.push(dates),
  });
  assert.deepEqual(requested.sort(), ['2026-06-10', '2026-06-11']);
  assert.deepEqual(days.map((day) => day.date).sort(), ['2026-06-10', '2026-06-11']);
  assert.equal(store.loaded_sections, loaded_sections);
  assert.deepEqual(repaints, [['2026-06-10', '2026-06-11']]);
});

test('updating the visible calendar label is pure and schedules no viewport work', () => {
  const original_document = globalThis.document;
  const original_window = globalThis.window;
  const range = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
  const month_title = new FakeElement('h4');
  month_title.textContent = 'June 2026';
  const month = {
    dataset: { month: '2026-06' },
    getBoundingClientRect: () => ({ top: 70, bottom: 700, height: 630 }),
    querySelector: () => month_title,
  };
  const section = {
    dataset: { calendarSection: calendar_section_key(range, 35) },
    getBoundingClientRect: () => ({ top: 60, bottom: 800, height: 740 }),
    querySelectorAll: () => [month],
    querySelector: () => month,
  };
  const container = { querySelectorAll: () => [section] };
  const calendar_view = new FakeElement('section');
  calendar_view.getBoundingClientRect = () => ({ top: 0, bottom: 600, height: 600 });
  const display = new FakeElement('div');
  let frame_count = 0;
  globalThis.window = { requestAnimationFrame: () => { frame_count += 1; return frame_count; } };
  globalThis.document = {
    getElementById(id) {
      if (id === 'calendar-view') return calendar_view;
      if (id === 'calendar-current-month') return display;
      return null;
    },
    querySelector: () => null,
  };
  try {
    update_current_month(container, calendar_view, {
      initialized: true,
      controller_started: true,
      calendar_zoom_value: 35,
      loaded_sections: [range],
      scroll_check_frame: null,
    });
    assert.equal(display.textContent, 'June 2026');
    assert.equal(frame_count, 0);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
    if (original_window === undefined) delete globalThis.window;
    else globalThis.window = original_window;
  }
});

test('calendar initialization positions before starting the controller and uses no timer', () => {
  const calendar_js = readFileSync(new URL('../public/js/calendar.js', import.meta.url), 'utf8');
  const start = calendar_js.indexOf('export async function initialize_calendar_view');
  const end = calendar_js.indexOf('export function refresh_calendar_view', start);
  const initializer = calendar_js.slice(start, end);
  assert.ok(initializer.indexOf('scroll_to_today') < initializer.indexOf('store.controller_started = true'));
  assert.ok(initializer.indexOf('store.controller_started = true') < initializer.indexOf('schedule_calendar_viewport_evaluation'));
  assert.doesNotMatch(initializer, /setTimeout/);
});

test('returning to the mounted calendar restores once and schedules one evaluation', () => {
  const original_document = globalThis.document;
  const original_window = globalThis.window;
  const calendar_view = new FakeElement('section');
  calendar_view.scrollHeight = 1800;
  calendar_view.clientHeight = 500;
  const container = new FakeElement('div');
  const display = new FakeElement('div');
  const range = calendar_range_for_zoom(new Date(2026, 5, 15), 35);
  let frame_count = 0;
  globalThis.window = {
    requestAnimationFrame() {
      frame_count += 1;
      return frame_count;
    },
  };
  globalThis.document = {
    getElementById(id) {
      if (id === 'calendar-view') return calendar_view;
      if (id === 'calendar-container') return container;
      if (id === 'calendar-current-month') return display;
      return null;
    },
    querySelector: () => null,
  };
  const store = {
    initialized: true,
    controller_started: false,
    scroll_check_frame: null,
    saved_scroll_top: 640,
    saved_scroll_anchor: null,
    calendar_zoom_value: 35,
    loaded_sections: [range],
    loaded_section_keys: new Set([calendar_section_key(range, 35)]),
  };
  try {
    assert.equal(restore_calendar_scroll_position(store, container, calendar_view), true);
    assert.equal(calendar_view.scrollTop, 640);
    assert.equal(store.controller_started, true);
    assert.equal(frame_count, 1);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
    if (original_window === undefined) delete globalThis.window;
    else globalThis.window = original_window;
  }
});

test('calendar source has one extension slot and no stale direction queue or scroll timer', () => {
  const calendar_js = readFileSync(new URL('../public/js/calendar.js', import.meta.url), 'utf8');
  assert.match(calendar_js, /extension_request: null/);
  assert.doesNotMatch(calendar_js, /pending_extension_directions|extension_draining|is_programmatic_scroll|guard_programmatic_scroll/);
  assert.doesNotMatch(calendar_js, /Loading more calendar range|Loading earlier calendar range/);
  const reload_start = calendar_js.indexOf('export async function reload_calendar_data');
  const reload_body = calendar_js.slice(reload_start);
  assert.doesNotMatch(reload_body, /render_calendar_view|container\.innerHTML|restore_calendar_scroll_position/);
});

test('app refresh and view-switch paths do not repaint the calendar twice', () => {
  const app_js = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  const render_start = app_js.indexOf('function render_current');
  const refresh_start = app_js.indexOf('async function refresh', render_start);
  const render_body = app_js.slice(render_start, refresh_start);
  assert.doesNotMatch(render_body, /refresh_calendar_view|reload_calendar_data/);
  const show_start = app_js.indexOf('async function show_view');
  const nav_start = app_js.indexOf('function nav_elements', show_start);
  const show_body = app_js.slice(show_start, nav_start);
  assert.doesNotMatch(show_body, /refresh_calendar_view/);
  assert.match(show_body, /restore_calendar_scroll_position/);
});

function parse_date_string_for_test(value) {
  const [year, month, day] = String(value).split('-').map(Number);
  return new Date(year, month - 1, day);
}

test('get_scroll_container uses only the Calendar panel', () => {
  const original_document = globalThis.document;
  const calendar_panel = { id: 'calendar-view' };
  const main = { className: 'main' };
  globalThis.document = {
    getElementById(id) {
      return id === 'calendar-view' ? calendar_panel : null;
    },
    querySelector(selector) {
      return selector === '.main' ? main : null;
    },
    documentElement: { nodeName: 'HTML' },
  };

  try {
    assert.equal(get_scroll_container(), calendar_panel);
    globalThis.document.getElementById = () => null;
    assert.equal(get_scroll_container(), null);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
  }
});

test('calendar scroll helpers save visible position and restore with clamping', () => {
  const original_document = globalThis.document;
  const original_window = globalThis.window;
  const calendar_view = new FakeElement('section');
  calendar_view.id = 'calendar-view';
  calendar_view.scrollTop = 420;
  calendar_view.scrollHeight = 1000;
  calendar_view.clientHeight = 300;
  const container = new FakeElement('div');
  container.id = 'calendar-container';
  const store = { saved_scroll_top: null, is_programmatic_scroll: false };

  globalThis.document = {
    getElementById(id) {
      if (id === 'calendar-view') return calendar_view;
      if (id === 'calendar-container') return container;
      return null;
    },
    querySelector() {
      return null;
    },
  };
  globalThis.window = {
    requestAnimationFrame(callback) {
      callback();
      return 1;
    },
    setTimeout(callback) {
      callback();
      return 1;
    },
  };

  try {
    assert.equal(save_calendar_scroll_position(store, calendar_view), 420);
    calendar_view.scrollTop = 0;
    store.saved_scroll_top = 900;
    assert.equal(restore_calendar_scroll_position(store, container, calendar_view), true);
    assert.equal(calendar_view.scrollTop, 700);

    calendar_view.hidden = true;
    calendar_view.scrollTop = 25;
    assert.equal(save_calendar_scroll_position(store, calendar_view), 900);
    assert.equal(restore_calendar_scroll_position(store, container, calendar_view), false);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
    if (original_window === undefined) delete globalThis.window;
    else globalThis.window = original_window;
  }
});


test('calendar scroll anchors restore the same visible date after rerender', () => {
  const original_document = globalThis.document;
  const calendar_view = new FakeElement('section');
  calendar_view.scrollTop = 300;
  calendar_view.scrollHeight = 2000;
  calendar_view.clientHeight = 500;
  calendar_view.rectTop = 100;
  const container = new FakeElement('div');
  const day = new FakeElement('button');
  day.className = 'calendar-day';
  day.dataset.date = '2026-06-15';
  day.rectTop = 180;
  container.appendChild(day);
  globalThis.document = {
    getElementById(id) {
      if (id === 'calendar-view') return calendar_view;
      if (id === 'calendar-container') return container;
      return null;
    },
    querySelector() { return null; },
  };

  try {
    const anchor = capture_calendar_scroll_anchor(container, calendar_view);
    assert.deepEqual(anchor, { date: '2026-06-15', offset: 80, scroll_top: 300 });
    calendar_view.scrollTop = 0;
    day.rectTop = 520;
    assert.equal(restore_calendar_scroll_anchor(anchor, container, calendar_view), true);
    assert.equal(calendar_view.scrollTop, 340);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
  }
});

test('calendar section refresh loading can keep existing content mounted', () => {
  const original_document = globalThis.document;
  const section = new FakeElement('section');
  section.id = 'calendar-view';
  const status = new FakeElement('div');
  status.className = 'journal-states';
  section.append(status);
  const container = new FakeElement('div');
  container.id = 'calendar-container';

  globalThis.document = {
    getElementById(id) {
      if (id === 'calendar-view') return section;
      if (id === 'calendar-container') return container;
      return null;
    },
    createElement(tagName) {
      return new FakeElement(tagName);
    },
  };

  try {
    set_calendar_section_loading(true, 'Refreshing calendar...', { hide_content: false });
    assert.equal(container.hidden, false);
    assert.equal(section.querySelector('.section-loading')?.hidden, false);

    set_calendar_section_loading(true, 'Loading calendar...', { hide_content: true });
    assert.equal(container.hidden, true);

    set_calendar_section_loading(false);
    assert.equal(container.hidden, false);
  } finally {
    if (original_document === undefined) delete globalThis.document;
    else globalThis.document = original_document;
  }
});

test('display_location_for_day falls back to default Home location', () => {
  assert.equal(DEFAULT_CALENDAR_LOCATION, 'Home');
  assert.equal(display_location_for_day({ location: null }), 'Home');
  assert.equal(display_location_for_day({ effective_location: 'Anchorage', location: null }), 'Anchorage');
  assert.equal(display_location_for_day({ location: 'Auckland' }), 'Auckland');
  assert.equal(location_source_for_day({ explicit_location: 'Auckland', effective_location: 'Auckland' }), 'explicit');
  assert.equal(location_source_for_day({ explicit_location: null, effective_location: 'Auckland' }), 'inherited');
  assert.equal(location_source_for_day({ explicit_location: null, effective_location: 'Home' }), 'default');
  assert.equal(calendar_cell_location({ explicit_location: null, effective_location: 'Home', location_source: 'default' }), null);
  assert.equal(calendar_cell_location({ explicit_location: null, effective_location: 'Healy, AK', location_source: 'inherited' }), 'Healy, AK');
});

test('calendar_card_location respects display location setting without affecting color rules', () => {
  const day = {
    explicit_location: null,
    effective_location: 'Healy, AK',
    location_source: 'inherited',
  };
  const hidden_settings = {
    appearance: 'dark',
    calendar: {
      normal_day_color: '#111827',
      work_shift_color: '#14532D',
      display_location: false,
      location_colors: [{ location: 'Healy, AK', location_key: 'healy, ak', color: '#7F1D1D' }],
    },
  };
  const visible_settings = {
    ...hidden_settings,
    calendar: {
      ...hidden_settings.calendar,
      display_location: true,
    },
  };

  assert.equal(calendar_card_location(day, hidden_settings), null);
  assert.equal(calendar_card_location(day, visible_settings), 'Healy, AK');
  assert.equal(calendar_day_colors(day, hidden_settings).background, 'rgba(127, 29, 29, 0.48)');
});

test('day_detail_sections combines activities and Journal entries and collapses transport and lodging into travel', () => {
  const sections = day_detail_sections({
    date: '2026-06-10',
    location: null,
    lodging: { name: 'Cabin', type: 'stay' },
    entries: [
      { kind: 'activity', title: 'Training' },
      { kind: 'transport', title: 'Flight' },
      { kind: 'lodging', title: 'Backup hotel' },
    ],
    journal_entries: [{ title: 'Pack' }],
    notes: 'Bring jacket',
  });

  assert.deepEqual(sections.map((section) => section.title), [
    "What's going on?",
    'Travel',
    'Notes',
    'Finance / Budget',
  ]);
  assert.equal(sections.find((section) => section.id === 'whats-going-on').items.length, 2);
  assert.equal(sections.find((section) => section.id === 'travel').collapsed, true);
  assert.equal(sections.find((section) => section.id === 'travel').items.length, 3);
  assert.deepEqual(lodging_items_for_day({
    lodging: { name: 'Cabin', type: 'stay' },
    entries: [{ kind: 'lodging', title: 'Backup hotel' }],
  }).map((item) => item.name || item.title), ['Cabin', 'Backup hotel']);
  assert.equal(sections.find((section) => section.id === 'finance').empty_text, 'No finance activity scheduled for this day.');
});

function text_content(node) {
  return [node.textContent, ...(node.children || []).map(text_content)].filter(Boolean).join(' ');
}

test('render_day_finance shows summary, accounts, and posted and scheduled entries', () => {
  const original_document = global.document;
  global.document = {
    createElement: (tagName) => new FakeElement(tagName),
  };
  try {
    const body = new FakeElement('div');
    render_day_finance(body, {
      date: '2026-06-10',
      date_relation: 'future',
      has_accounts: true,
      has_meaningful_balance: true,
      projected_total_balance_cents: 31500,
      projected_total_balance: '$315.00',
      savings_projected_balance_cents: 22550,
      day_delta_cents: 1500,
      money_in_cents: 2500,
      money_out_cents: 1000,
      accounts: [
        { id: 'checking', name: 'Checking', projected_balance_cents: 9000, projected_balance: '$90.00', day_delta_cents: -1000 },
        { id: 'savings', name: 'Savings', bank_account_type: 'savings', projected_balance_cents: 22550, projected_balance: '$225.50', day_delta_cents: 2500 },
      ],
      entries: [
        { id: 'posted', kind: 'posted', description: 'Lunch', account_name: 'Checking', amount_cents: -1000 },
        { id: 'scheduled', kind: 'scheduled', description: 'Paycheck', account_name: 'Savings', amount_cents: 2500 },
      ],
    });

    const text = text_content(body);
    assert.match(text, /Projected balance/);
    assert.match(text, /\$315\.00/);
    assert.match(text, /Savings: \+\$226/);
    assert.doesNotMatch(text, /Savings: \+\$225\.50/);
    assert.match(text, /Scheduled net/);
    assert.match(text, /Scheduled in/);
    assert.match(text, /Scheduled out/);
    assert.match(text, /Checking/);
    assert.match(text, /Savings/);
    assert.match(text, /Posted/);
    assert.match(text, /Scheduled/);
    assert.match(text, /Lunch/);
    assert.match(text, /Paycheck/);
  } finally {
    global.document = original_document;
  }
});

test('render_day_finance future scheduled entries do not create a posted group', () => {
  const original_document = global.document;
  global.document = {
    createElement: (tagName) => new FakeElement(tagName),
  };
  try {
    const body = new FakeElement('div');
    render_day_finance(body, {
      date: '2026-06-10',
      date_relation: 'future',
      has_accounts: true,
      has_meaningful_balance: true,
      projected_total_balance: '$95.00',
      day_delta_cents: -500,
      scheduled_day_delta_cents: -500,
      money_in_cents: 0,
      money_out_cents: 500,
      accounts: [{ id: 'checking', name: 'Checking', projected_balance: '$95.00', day_delta_cents: -500 }],
      entries: [
        { id: 'planned', source_kind: 'journal_entry', display_status: 'scheduled', description: 'Pizza', account_name: 'Checking', amount_cents: -500 },
      ],
    });

    const text = text_content(body);
    assert.match(text, /Scheduled/);
    assert.doesNotMatch(text, /Posted/);
  } finally {
    global.document = original_document;
  }
});


test('render_day_finance shows transfer movement amount with neutral styling', () => {
  const original_document = global.document;
  global.document = {
    createElement: (tagName) => new FakeElement(tagName),
  };
  try {
    const body = new FakeElement('div');
    render_day_finance(body, {
      date: '2026-06-10',
      date_relation: 'future',
      has_accounts: true,
      has_meaningful_balance: true,
      projected_total_balance: '$100.00',
      day_delta_cents: 0,
      scheduled_day_delta_cents: 0,
      money_in_cents: 0,
      money_out_cents: 0,
      accounts: [{ id: 'checking', name: 'Checking', projected_balance: '$100.00', day_delta_cents: 0 }],
      entries: [
        { id: 'transfer', display_status: 'scheduled', entry_kind: 'transfer', description: 'Move to savings', account_name: 'Multiple accounts', amount_cents: 0, display_amount_cents: 2500 },
      ],
    });

    const text = text_content(body);
    assert.match(text, /Move to savings/);
    assert.match(text, /\$25\.00/);
    const amount = body.children.at(-1).children.at(-1).children.at(-1);
    assert.match(amount.className, /day-finance-amount--neutral/);
  } finally {
    global.document = original_document;
  }
});

test('render_day_finance handles no accounts with a clean empty state', () => {
  const original_document = global.document;
  global.document = {
    createElement: (tagName) => new FakeElement(tagName),
  };
  try {
    const body = new FakeElement('div');
    render_day_finance(body, {
      date: '2026-06-10',
      has_accounts: false,
      accounts: [],
      entries: [],
    });

    assert.match(text_content(body), /No finance accounts yet/);
  } finally {
    global.document = original_document;
  }
});

test('finance_balance_for_day returns projected balance metadata by date', () => {
  const store = {
    finance_balances_by_date: new Map([
      ['2026-06-10', { date: '2026-06-10', balance_cents: 123456, balance: '$1,234.56' }],
    ]),
  };

  assert.deepEqual(finance_balance_for_day(store, '2026-06-10'), {
    date: '2026-06-10',
    balance_cents: 123456,
    balance: '$1,234.56',
  });
  assert.equal(finance_balance_for_day(store, '2026-06-11'), null);
});

test('calendar_daily_finance_badges formats nonzero debit and credit totals', () => {
  assert.deepEqual(calendar_daily_finance_badges({
    finance: {
      debits_cents: 12345,
      credits_cents: 50000,
      currency: 'USD',
    },
  }).map((badge) => [badge.side, badge.label, badge.className]), [
    ['debits', '-$123.45', 'calendar-day__finance-amount calendar-day__finance--debits'],
    ['credits', '+$500.00', 'calendar-day__finance-amount calendar-day__finance--credits'],
  ]);

  assert.deepEqual(calendar_daily_finance_badges({
    finance: { debits_cents: 0, credits_cents: 0, currency: 'USD' },
  }), []);
});

test('normalize_calendar_time returns zero-padded 24-hour times for precise values', () => {
  assert.equal(normalize_calendar_time('8:30'), '08:30');
  assert.equal(normalize_calendar_time('08:30'), '08:30');
  assert.equal(normalize_calendar_time('18:00'), '18:00');
  assert.equal(normalize_calendar_time('8:30 AM'), '08:30');
  assert.equal(normalize_calendar_time('6:00 PM'), '18:00');
  assert.equal(normalize_calendar_time('9:30a'), '09:30');
  assert.equal(normalize_calendar_time('9:30p'), '21:30');
  assert.equal(normalize_calendar_time('09:00 +1'), '09:00');
  assert.equal(normalize_calendar_time('morning'), null);
  assert.equal(normalize_calendar_time('not a time'), null);
});

test('calendar_item_time prefers journal start_time then start_at', () => {
  assert.equal(calendar_item_time({ title: 'Start time', start_time: '8:30 AM', start_at: '2026-06-10T09:30:00' }), '08:30');
  assert.equal(calendar_item_time({ title: 'Start at', start_at: '2026-06-10T18:00:00' }), '18:00');
  assert.equal(calendar_item_time({ title: 'Label only', start_time: 'morning' }), null);
  assert.equal(calendar_item_time({ kind: 'activity', title: 'Training', start_time: '5:45 PM' }), '17:45');
});

test('calendar_journal_move_updates preserves time metadata while changing calendar dates', () => {
  const updates = calendar_journal_move_updates({
    id: 'journal-1',
    entry_date: '2026-06-10',
    start_at: '2026-06-10T08:30:00.000Z',
    start_time: '08:00',
    end_time: '11:00',
    duration_minutes: 180,
    time_abstraction_id: 'morning-abstraction',
    time_abstraction_name: 'morning',
  }, '2026-06-12');

  assert.deepEqual(updates, {
    entry_date: '2026-06-12',
    start_at: '2026-06-12T08:30:00.000Z',
    start_time: '08:00',
    end_time: '11:00',
    duration_minutes: 180,
    time_abstraction_id: 'morning-abstraction',
    time_abstraction_name: 'morning',
  });
});

test('calendar_journal_move_updates keeps date-only entries date-only', () => {
  assert.deepEqual(calendar_journal_move_updates({
    id: 'journal-2',
    entry_date: '2026-06-10',
  }, '2026-06-13'), {
    entry_date: '2026-06-13',
  });
});

test('calendar_journal_move_updates moves explicit same-day end dates with their start date', () => {
  const entry = {
    id: 'same-day-event',
    entry_date: '2026-06-10',
    end_date: '2026-06-10',
  };

  assert.deepEqual(calendar_journal_move_updates(entry, '2026-06-08'), {
    entry_date: '2026-06-08',
    end_date: '2026-06-08',
  });
  assert.deepEqual(calendar_journal_move_updates(entry, '2026-06-12'), {
    entry_date: '2026-06-12',
    end_date: '2026-06-12',
  });
});

test('calendar item time ranges expose stacked start and end times for range items', () => {
  assert.deepEqual(calendar_item_time_range({
    kind: 'work',
    start_time: '1:30 PM',
    end_time: '9:30 PM',
  }), {
    start_time: '13:30',
    end_time: '21:30',
  });
  assert.deepEqual(calendar_item_time_range({
    kind: 'activity',
    start_time: '8:00',
    end_time: '10:15',
  }), {
    start_time: '08:00',
    end_time: '10:15',
  });
  assert.deepEqual(calendar_item_time_range({
    title: 'Journal',
    start_time: '8:30 AM',
  }), {
    start_time: '08:30',
    end_time: null,
  });
  assert.deepEqual(calendar_item_time_range({
    kind: 'workout',
    start_time: '09:00',
    end_time: '12:00',
    duration_minutes: 180,
  }), {
    start_time: '09:00',
    end_time: null,
  });
});

test('calendar fitness-tagged journal entries reuse workout styling', () => {
  assert.equal(is_fitness_tagged_activity({ tags: [{ name: 'fitness' }] }), true);
  assert.equal(is_fitness_tagged_activity({ tags: [{ name: 'Fitness' }] }), true);
  assert.equal(is_fitness_tagged_activity({ tags: [{ name: 'FITNESS' }] }), true);
  assert.equal(is_fitness_tagged_activity({ tags: [{ name: 'finances' }] }), false);

  const snippets = calendar_card_snippets({
    journal_entries: [
      { id: 'run', title: 'Run', entry_date: '2026-06-20', start_time: '08:00', tags: [{ name: 'FITNESS' }] },
      { id: 'budget', title: 'Budget review', entry_date: '2026-06-20', start_time: '09:00', tags: [{ name: 'finance' }] },
    ],
  });

  assert.deepEqual(snippets.map((snippet) => [snippet.type, snippet.className]), [
    ['workout', 'calendar-line calendar-line--workout'],
    ['journal', 'calendar-line calendar-line--journal'],
  ]);
});

test('calendar card snippets structure timed ranges and single-time items separately', () => {
  const snippets = calendar_card_snippets({
    entries: [
      { kind: 'activity', title: 'Single time training', start_time: '5:45 PM' },
      { kind: 'transport', mode: 'car', origin: 'Healy', destination: 'Anchorage', start_time: '13:30', end_time: '21:30' },
    ],
    work_shifts: [
      { employer_name: 'Denali Park Adventures', effective_job_title: 'HQ Manager', start_time: '13:30', end_time: '21:30' },
    ],
    journal_entries: [
      { title: 'Call with Adam and Jay', start_time: '8:30 AM' },
    ],
  });
  const labels = snippets.map((snippet) => [snippet.type, snippet.start_time, snippet.end_time, snippet.label, snippet.className]);
  assert.deepEqual(labels, [
    ['journal', '08:30', null, 'Call with Adam and Jay', 'calendar-line calendar-line--journal'],
    ['work', '13:30', '21:30', 'Denali Park Adventures - HQ Manager', 'calendar-line calendar-line--work calendar-line--timed-range'],
    ['transport', '13:30', '21:30', 'Drive Healy -> Anchorage', 'calendar-line calendar-line--transport calendar-line--timed-range'],
    ['activity', '17:45', null, 'Single time training', 'calendar-line calendar-line--activity'],
  ]);
});


test('whats_going_on_items marks only journal todos as completable', () => {
  const items = whats_going_on_items({
    entries: [{ id: 'activity-1', kind: 'activity', title: 'Walk' }],
    work_shifts: [{ id: 'shift-1', employer_name: 'Cafe' }],
    journal_entries: [
      { id: 'todo-1', kind: 'entry', entry_type: 'todo', status: 'open', title: 'Pay bill' },
      { id: 'event-1', kind: 'entry', entry_type: 'event', title: 'Dinner' },
    ],
    journal_notes: [{ id: 'note-1', kind: 'note', title: 'Remember' }],
  });

  const todo = items.find((item) => item.id === 'todo-1');
  assert.equal(todo.is_todo, true);
  assert.equal(todo.completed, false);
  assert.equal(items.find((item) => item.id === 'event-1').is_todo, false);
  assert.equal(items.find((item) => item.id === 'note-1').is_todo, false);
  assert.equal(items.find((item) => item.type === 'activity').is_todo, undefined);
  assert.equal(items.find((item) => item.type === 'work').is_todo, undefined);
});

test('day-detail work items carry the source occurrence identity needed for one-day edits', () => {
  const [item] = whats_going_on_items({
    work_shifts: [{
      id: 'shift-1:2026-08-15',
      shift_template_id: 'shift-1',
      occurrence_date: '2026-08-15',
      date: '2026-08-16',
      employer_name: 'Denali Park Adventures',
      effective_job_title: 'HQ Manager',
      start_time: '13:30',
      end_time: '21:30',
      is_override: true,
    }],
  });

  assert.equal(item.is_work_shift, true);
  assert.equal(item.shift_template_id, 'shift-1');
  assert.equal(item.occurrence_date, '2026-08-15');
  assert.equal(item.shift.date, '2026-08-16');
  assert.match(item.label, /Denali Park Adventures - HQ Manager/);
});

test('calendar snippets include scheduled workouts as start-time-only workout items', () => {
  const day = {
    entries: [
      { kind: 'activity', title: 'Coffee', start_time: '09:00' },
    ],
    work_shifts: [
      { employer_name: 'ACME', effective_job_title: 'Server', start_time: '13:00', end_time: '17:00' },
    ],
    workouts: [
      { id: 44, title: 'Push Day', workout_id: 1, scheduled_date: '2026-06-20', start_time: '07:00', end_time: '08:00', duration_minutes: 60 },
    ],
    journal_entries: [
      { id: 'journal-pack', title: 'Pack bag', entry_date: '2026-06-20', start_time: '8:30 AM' },
    ],
  };

  assert.deepEqual(whats_going_on_items(day).map((item) => [item.type, item.label]), [
    ['workout', '7:00 AM Push Day'],
    ['journal', '8:30 AM Pack bag'],
    ['activity', '9:00 AM Coffee'],
    ['work', '1:00 PM-5:00 PM ACME - Server'],
  ]);

  const snippets = calendar_card_snippets(day);
  assert.deepEqual(snippets.map((snippet) => [snippet.type, snippet.start_time, snippet.end_time, snippet.label, snippet.className]), [
    ['workout', '07:00', null, 'Push Day', 'calendar-line calendar-line--workout'],
    ['journal', '08:30', null, 'Pack bag', 'calendar-line calendar-line--journal'],
    ['activity', '09:00', null, 'Coffee', 'calendar-line calendar-line--activity'],
    ['work', '13:00', '17:00', 'ACME - Server', 'calendar-line calendar-line--work calendar-line--timed-range'],
  ]);
  assert.equal(snippets[0].text, '7:00 AM Push Day');
  assert.deepEqual(snippets.filter((snippet) => snippet.drag_type).map((snippet) => [
    snippet.type,
    snippet.drag_type,
    snippet.drag_id,
    snippet.drag_source_date,
  ]), [
    ['workout', 'workout', 44, '2026-06-20'],
    ['journal', 'journal', 'journal-pack', '2026-06-20'],
  ]);
});

test('calendar card snippets hide semantic time labels while placing by abstraction start time', () => {
  const snippets = calendar_card_snippets({
    journal_entries: [
      {
        title: 'Respond to Datamoon email',
        time_abstraction_name: 'morning',
        start_time: '09:00',
        duration_minutes: 180,
      },
      { title: 'Pack gear', start_time: '8:30 AM' },
    ],
  });

  assert.deepEqual(snippets.map((snippet) => [snippet.label, snippet.text, snippet.display_time, snippet.sort_time, snippet.start_minute]), [
    ['Respond to Datamoon email', 'Respond to Datamoon email', null, '08:00', 480],
    ['Pack gear', '8:30 AM Pack gear', '08:30', '08:30', 510],
  ]);
});

test('calendar card snippets place unresolved semantic morning at the 08:00 fallback anchor', () => {
  const snippets = calendar_card_snippets({
    journal_entries: [
      {
        title: 'Respond to email',
        start_time: 'morning',
        time_abstraction_name: 'morning',
      },
      { title: 'Pack gear', start_time: '8:00 AM' },
    ],
  });

  const by_label = new Map(snippets.map((snippet) => [snippet.label, snippet]));
  assert.equal(by_label.get('Respond to email').display_time, null);
  assert.equal(by_label.get('Respond to email').text, 'Respond to email');
  assert.equal(by_label.get('Respond to email').sort_time, '08:00');
  assert.equal(by_label.get('Respond to email').start_minute, 8 * 60);
  assert.equal(by_label.get('Pack gear').display_time, '08:00');
  assert.equal(by_label.get('Pack gear').sort_time, '08:00');
  assert.equal(by_label.get('Pack gear').start_minute, 8 * 60);
});

test('calendar card snippets hide abstract afternoon evening and night labels', () => {
  const snippets = calendar_card_snippets({
    journal_entries: [
      { title: 'Review notes', start_time: 'afternoon' },
      { title: 'Call home', start_time: 'evening' },
      { title: 'Pack bag', start_time: 'night' },
    ],
  });
  const by_label = new Map(snippets.map((snippet) => [snippet.label, snippet]));

  assert.equal(by_label.get('Review notes').text, 'Review notes');
  assert.equal(by_label.get('Review notes').display_time, null);
  assert.equal(by_label.get('Review notes').sort_time, '12:00');
  assert.equal(by_label.get('Call home').text, 'Call home');
  assert.equal(by_label.get('Call home').display_time, null);
  assert.equal(by_label.get('Call home').sort_time, '17:00');
  assert.equal(by_label.get('Pack bag').text, 'Pack bag');
  assert.equal(by_label.get('Pack bag').display_time, null);
  assert.equal(by_label.get('Pack bag').sort_time, '21:00');
});

test('calendar card snippets place date-only To-Dos at 18:00 without displaying a fake time', () => {
  const snippets = calendar_card_snippets({
    journal_entries: [
      {
        title: 'Buy groceries',
        entry_type: 'todo',
        entry_date: '2026-06-08',
      },
    ],
  });

  assert.equal(snippets.length, 1);
  assert.equal(snippets[0].label, 'Buy groceries');
  assert.equal(snippets[0].text, 'Buy groceries');
  assert.equal(snippets[0].display_time, null);
  assert.equal(snippets[0].sort_time, '18:00');
  assert.equal(snippets[0].start_minute, 18 * 60);
});

test('calendar card snippets keep date-only event fallback separate from To-Dos', () => {
  const snippets = calendar_card_snippets({
    journal_entries: [
      {
        title: 'Date-only event',
        entry_type: 'event',
        entry_date: '2026-06-08',
      },
    ],
  });

  assert.equal(snippets.length, 1);
  assert.equal(snippets[0].label, 'Date-only event');
  assert.equal(snippets[0].text, 'Date-only event');
  assert.equal(snippets[0].display_time, null);
  assert.equal(snippets[0].sort_time, '06:00');
  assert.equal(snippets[0].start_minute, 6 * 60);
});

test('calendar card snippets place multi-day events at a display-only 08:00 anchor', () => {
  const day = {
    date: '2026-08-09',
    journal_entries: [
      {
        id: 'early',
        title: 'Early event',
        entry_type: 'event',
        entry_date: '2026-08-09',
        start_time: '07:30',
      },
      {
        id: 'trip',
        title: 'Packrafting trip',
        kind: 'entry',
        entry_type: 'event',
        entry_date: '2026-08-08',
        end_date: '2026-08-10',
        calendar_date: '2026-08-09',
      },
      {
        id: 'late',
        title: 'Late event',
        entry_type: 'event',
        entry_date: '2026-08-09',
        start_time: '08:30',
      },
    ],
  };

  const snippets = calendar_card_snippets(day);
  assert.deepEqual(snippets.map((snippet) => snippet.label), ['Early event', 'Packrafting trip', 'Late event']);
  const trip = snippets.find((snippet) => snippet.label === 'Packrafting trip');
  assert.equal(trip.text, 'Packrafting trip');
  assert.equal(trip.display_time, null);
  assert.equal(trip.sort_time, '08:00');
  assert.equal(trip.start_minute, 8 * 60);
  assert.equal(trip.drag_type, null);
  assert.equal(trip.drag_id, null);
  assert.equal(trip.drag_source_date, null);

  const detail = whats_going_on_items(day).find((item) => item.id === 'trip');
  assert.equal(detail.time, '08:00');
  assert.equal(detail.label, 'Packrafting trip');
});

test('calendar card snippets honor a backend display-only calendar anchor', () => {
  const [snippet] = calendar_card_snippets({
    date: '2026-08-09',
    journal_entries: [
      {
        id: 'projected-trip',
        title: 'Packrafting trip',
        entry_type: 'event',
        entry_date: '2026-08-08',
        calendar_date: '2026-08-09',
        calendar_anchor_time: '08:00',
      },
    ],
  });

  assert.equal(snippet.text, 'Packrafting trip');
  assert.equal(snippet.display_time, null);
  assert.equal(snippet.sort_time, '08:00');
  assert.equal(snippet.start_minute, 8 * 60);
  assert.equal(snippet.drag_type, null);
  assert.equal(snippet.drag_id, null);
  assert.equal(snippet.drag_source_date, null);
});

test('calendar card snippets place date-only To-Dos below morning work shifts', () => {
  const snippets = calendar_card_snippets({
    date: '2026-06-26',
    work_shifts: [
      {
        employer_name: 'LifeBuddy',
        effective_job_title: 'Shift',
        start_time: '06:30',
        end_time: '14:30',
      },
    ],
    journal_entries: [
      {
        id: 'pay-phone',
        title: 'pay phone bill',
        entry_type: 'todo',
        entry_date: '2026-06-26',
      },
      {
        id: 'domain',
        title: 'get lifebuddy domain',
        entry_type: 'todo',
        entry_date: '2026-06-26',
      },
    ],
  });

  assert.deepEqual(snippets.map((snippet) => snippet.label), [
    'LifeBuddy - Shift',
    'pay phone bill',
    'get lifebuddy domain',
  ]);
  const todo_snippets = snippets.filter((snippet) => snippet.type === 'journal');
  assert.equal(todo_snippets.length, 2);
  for (const snippet of todo_snippets) {
    assert.equal(snippet.sort_time, '18:00');
    assert.equal(snippet.display_time, null);
    assert.equal(snippet.start_minute, 18 * 60);
    assert.equal(snippet.text, snippet.label);
    assert.doesNotMatch(snippet.text, /^18:00\b/);
  }
});

test('day timeline layout keeps date-only To-Dos below a morning shift without overlap', () => {
  const snippets = calendar_card_snippets({
    date: '2026-06-26',
    work_shifts: [
      {
        employer_name: 'LifeBuddy',
        effective_job_title: 'Shift',
        start_time: '06:30',
        end_time: '14:30',
      },
    ],
    journal_entries: [
      {
        id: 'pay-phone',
        title: 'pay phone bill',
        entry_type: 'todo',
        entry_date: '2026-06-26',
      },
      {
        id: 'domain',
        title: 'get lifebuddy domain',
        entry_type: 'todo',
        entry_date: '2026-06-26',
      },
    ],
  });
  const layout = layoutDayTimelineItems(snippets, {
    visible_height: 104,
    current_minute: 12 * 60,
  });

  assert.deepEqual(layout.items.map((item) => item.label), [
    'LifeBuddy - Shift',
    'pay phone bill',
    'get lifebuddy domain',
  ]);
  const shift = layout.items[0];
  const first_todo = layout.items[1];
  const second_todo = layout.items[2];
  assert.ok(first_todo.top >= shift.bottom + 4);
  assert.ok(second_todo.top >= first_todo.bottom + 4);
  assert.equal(first_todo.start_minute, 18 * 60);
  assert.equal(second_todo.start_minute, 18 * 60);
  assert.equal(layout.viewport_offset, 0);
  assert.equal(layout.overflow, false);
});

test('day timeline layout positions sparse items relative to time of day', () => {
  const layout = layoutDayTimelineItems([
    { id: 'morning', title: 'Morning task', start_minute: 8 * 60 },
    { id: 'evening', title: 'Evening task', start_minute: 18 * 60 },
  ], {
    visible_height: 100,
    current_minute: 12 * 60,
  });

  assert.equal(layout.overflow, false);
  assert.equal(layout.items.length, 2);
  assert.equal(layout.items[0].id, 'morning');
  assert.equal(layout.items[1].id, 'evening');
  assert.ok(layout.items[0].top < layout.items[1].top);
  assert.ok(layout.items[0].top >= 11 && layout.items[0].top <= 13);
  assert.ok(layout.items[1].top >= 69 && layout.items[1].top <= 71);
});

test('day timeline layout maps 06:00 12:00 and 18:00 to calibrated anchors', () => {
  const layout = layoutDayTimelineItems([
    { id: 'start', start_time: '06:00' },
    { id: 'midpoint', start_time: '12:00' },
    { id: 'end', start_time: '18:00' },
  ], {
    visible_height: 100,
    current_minute: 12 * 60,
  });

  const by_id = new Map(layout.items.map((item) => [item.id, item]));
  assert.equal(layout.overflow, false);
  assert.equal(layout.viewport_offset, 0);
  assert.equal(by_id.get('start').top, 0);
  assert.ok(by_id.get('midpoint').top >= 34 && by_id.get('midpoint').top <= 36);
  assert.ok(by_id.get('end').top >= 69 && by_id.get('end').top <= 71);
});

test('day timeline layout places early morning entries near the top of the timeline area', () => {
  const layout = layoutDayTimelineItems([
    { id: 'early', start_time: '06:30' },
  ], {
    visible_height: 100,
    current_minute: 12 * 60,
  });

  assert.equal(layout.overflow, false);
  assert.equal(layout.items[0].start_minute, (6 * 60) + 30);
  assert.ok(layout.items[0].top >= 1);
  assert.ok(layout.items[0].top <= 4);
});

test('day timeline layout clamps out-of-range times to preview anchors', () => {
  const layout = layoutDayTimelineItems([
    { id: 'before', start_time: '05:30' },
    { id: 'after', start_time: '21:30' },
  ], {
    visible_height: 100,
    current_minute: 12 * 60,
  });
  const anchors = layoutDayTimelineItems([
    { id: 'start', start_time: '06:00' },
    { id: 'end', start_time: '18:00' },
  ], {
    visible_height: 100,
    current_minute: 12 * 60,
  });

  assert.equal(layout.items.find((item) => item.id === 'before').top, anchors.items.find((item) => item.id === 'start').top);
  assert.equal(layout.items.find((item) => item.id === 'after').top, anchors.items.find((item) => item.id === 'end').top);
  assert.equal(layout.items.find((item) => item.id === 'before').start_minute, (5 * 60) + 30);
  assert.equal(layout.items.find((item) => item.id === 'after').start_minute, (21 * 60) + 30);
});

test('day timeline layout uses consistent anchors for the same time across sparse days', () => {
  const solo = layoutDayTimelineItems([
    { id: 'solo-shift', start_minute: (13 * 60) + 30, end_minute: (21 * 60) + 30 },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });
  const mixed = layoutDayTimelineItems([
    { id: 'morning', start_minute: 8 * 60 },
    { id: 'mixed-shift', start_minute: (13 * 60) + 30, end_minute: (21 * 60) + 30 },
    { id: 'evening', start_minute: 18 * 60 },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });
  const single_time_same_anchor = layoutDayTimelineItems([
    { id: 'single-time', start_minute: (13 * 60) + 30 },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });

  assert.equal(solo.overflow, false);
  assert.equal(mixed.overflow, false);
  assert.equal(solo.items[0].top, mixed.items.find((item) => item.id === 'mixed-shift').top);
  assert.equal(solo.items[0].top, single_time_same_anchor.items[0].top);
});

test('day timeline layout positions time ranges by start time', () => {
  const range = layoutDayTimelineItems([
    { id: 'range', start_time: '13:30', end_time: '21:30' },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });
  const start_only = layoutDayTimelineItems([
    { id: 'start', start_time: '13:30' },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });

  assert.equal(range.items[0].top, start_only.items[0].top);
  assert.equal(range.items[0].start_minute, (13 * 60) + 30);
  assert.equal(range.items[0].end_minute, (21 * 60) + 30);
});

test('day timeline layout compacts whitespace before shifting the viewport', () => {
  const layout = layoutDayTimelineItems([
    { id: 'morning-shift', start_time: '06:30', end_time: '14:30' },
    { id: 'evening-item', start_time: '17:00' },
    { id: 'night-item', start_time: '21:00' },
  ], {
    visible_height: 104,
    current_minute: 12 * 60,
  });
  const natural_first = layoutDayTimelineItems([
    { id: 'morning-shift', start_time: '06:30', end_time: '14:30' },
  ], {
    visible_height: 104,
    current_minute: 12 * 60,
  }).items[0];
  const by_id = new Map(layout.items.map((item) => [item.id, item]));

  assert.equal(layout.viewport_offset, 0);
  assert.equal(layout.overflow, false);
  assert.equal(by_id.get('morning-shift').top, natural_first.top);
  assert.ok(by_id.get('morning-shift').top >= 2 && by_id.get('morning-shift').top <= 4);
  assert.ok(by_id.get('evening-item').top < 68);
  assert.ok(by_id.get('night-item').bottom <= layout.visible_height);
  for (let index = 1; index < layout.items.length; index += 1) {
    assert.ok(layout.items[index].top >= layout.items[index - 1].bottom + 4);
  }
});

test('day timeline layout aligns semantic morning with 08:00', () => {
  const semantic = layoutDayTimelineItems([
    { id: 'label-morning', start_time: 'morning' },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });
  const exact = layoutDayTimelineItems([
    { id: 'clock-morning', start_time: '08:00' },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });

  assert.equal(semantic.items[0].top, exact.items[0].top);
  assert.equal(semantic.items[0].start_minute, 8 * 60);
  assert.equal(exact.items[0].start_minute, 8 * 60);
});

test('day timeline layout places semantic morning above 13:30 items', () => {
  const layout = layoutDayTimelineItems([
    { id: 'morning', start_time: 'morning' },
    { id: 'shift', start_time: '13:30' },
  ], {
    visible_height: 100,
    current_minute: 12 * 60,
  });

  assert.equal(layout.overflow, false);
  assert.ok(layout.items.find((item) => item.id === 'morning').top < layout.items.find((item) => item.id === 'shift').top);
  assert.ok(layout.items.find((item) => item.id === 'shift').top > 35);
});

test('calendar day-card previews do not render a current-time marker', () => {
  const calendar_js = readFileSync(new URL('../public/js/calendar.js', import.meta.url), 'utf8');
  const app_css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');

  assert.equal(calendar_js.includes('calendar-day__now-marker'), false);
  assert.equal(app_css.includes('calendar-day__now-marker'), false);
});

test('day timeline layout stacks dense morning items without overlap', () => {
  const layout = layoutDayTimelineItems(
    Array.from({ length: 8 }, (_, index) => ({
      id: `morning-${index}`,
      start_minute: (8 * 60) + (index * 5),
    })),
    {
      visible_height: 80,
      current_minute: 8 * 60,
    },
  );

  assert.equal(layout.items.length, 8);
  for (let index = 1; index < layout.items.length; index += 1) {
    assert.ok(layout.items[index].top >= layout.items[index - 1].bottom + 4);
  }
  assert.equal(layout.overflow_below, true);
});

test('day timeline layout stacks dense afternoon items without overlap', () => {
  const layout = layoutDayTimelineItems(
    Array.from({ length: 8 }, (_, index) => ({
      id: `afternoon-${index}`,
      start_minute: (14 * 60) + (index * 5),
    })),
    {
      visible_height: 80,
      current_minute: 14 * 60,
    },
  );

  assert.equal(layout.items.length, 8);
  for (let index = 1; index < layout.items.length; index += 1) {
    assert.ok(layout.items[index].top >= layout.items[index - 1].bottom + 4);
  }
  assert.equal(layout.overflow, true);
});

test('day timeline layout stacks close times locally without moving unrelated later items', () => {
  const later_only = layoutDayTimelineItems([
    { id: 'later', start_minute: 18 * 60 },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });
  const clustered = layoutDayTimelineItems([
    { id: 'early-1', start_minute: 8 * 60 },
    { id: 'early-2', start_minute: (8 * 60) + 5 },
    { id: 'later', start_minute: 18 * 60 },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });

  assert.equal(clustered.overflow, false);
  assert.ok(clustered.items[1].top >= clustered.items[0].bottom + 4);
  assert.equal(clustered.items.find((item) => item.id === 'later').top, later_only.items[0].top);
});

test('day timeline layout preserves chronological order for mixed dense and sparse items', () => {
  const layout = layoutDayTimelineItems([
    { id: 'late', start_minute: 19 * 60, order: 3 },
    { id: 'cluster-2', start_minute: (8 * 60) + 10, order: 2 },
    { id: 'cluster-1', start_minute: 8 * 60, order: 1 },
    { id: 'midday', start_minute: 12 * 60, order: 4 },
  ], {
    visible_height: 96,
    current_minute: 12 * 60,
  });

  assert.deepEqual(layout.items.map((item) => item.id), ['cluster-1', 'cluster-2', 'midday', 'late']);
  for (let index = 1; index < layout.items.length; index += 1) {
    assert.ok(layout.items[index].top >= layout.items[index - 1].bottom + 4);
  }
});

test('day timeline layout overflows only when stacked content cannot fit', () => {
  const sparse = layoutDayTimelineItems([
    { id: 'early-1', start_minute: 8 * 60 },
    { id: 'early-2', start_minute: (8 * 60) + 5 },
    { id: 'later', start_minute: 18 * 60 },
  ], {
    visible_height: 120,
    current_minute: 12 * 60,
  });
  const dense = layoutDayTimelineItems(
    Array.from({ length: 8 }, (_, index) => ({
      id: `dense-${index}`,
      start_minute: (8 * 60) + (index * 5),
    })),
    {
      visible_height: 80,
      current_minute: 12 * 60,
    },
  );

  assert.equal(sparse.overflow, false);
  assert.equal(dense.overflow, true);
  assert.ok(dense.virtual_height > dense.visible_height);
});

test('day timeline layout reports overflow above, below, and both directions', () => {
  const items = Array.from({ length: 8 }, (_, index) => ({
    id: String(index),
    start_minute: (8 * 60) + (index * 5),
  }));

  const top_view = layoutDayTimelineItems(items, { visible_height: 80, current_minute: 0 });
  assert.equal(top_view.overflow_above, false);
  assert.equal(top_view.overflow_below, true);

  const bottom_view = layoutDayTimelineItems(items, { visible_height: 80, current_minute: 1439 });
  assert.equal(bottom_view.overflow_above, true);
  assert.equal(bottom_view.overflow_below, false);

  const middle_view = layoutDayTimelineItems(items, { visible_height: 80, current_minute: 12 * 60 });
  assert.equal(middle_view.overflow_above, true);
  assert.equal(middle_view.overflow_below, true);
});

test('day timeline layout anchors current time near top when overflowed', () => {
  const layout = layoutDayTimelineItems(
    Array.from({ length: 8 }, (_, index) => ({
      id: String(index),
      start_minute: (8 * 60) + (index * 5),
    })),
    {
      visible_height: 80,
      current_minute: 12 * 60,
    },
  );

  assert.ok(layout.overflow);
  assert.ok(layout.current_marker_y >= 8);
  assert.ok(layout.current_marker_y <= 12);
});

test('day timeline layout separates untimed items from timed track', () => {
  const layout = layoutDayTimelineItems([
    { id: 'timed', start_minute: 9 * 60 },
    { id: 'untimed', title: 'All day note' },
  ], {
    visible_height: 80,
    current_minute: 9 * 60,
  });

  assert.deepEqual(layout.items.map((item) => item.id), ['timed']);
  assert.deepEqual(layout.untimed_items.map((item) => item.id), ['untimed']);
});

test('day_has_work_shifts identifies days that should get work styling', () => {
  assert.equal(day_has_work_shifts({ work_shifts: [{}] }), true);
  assert.equal(day_has_work_shifts({ work_shifts: [] }), false);
  assert.equal(day_has_work_shifts(null), false);
});

test('whats_going_on_items prefixes timed items in 24-hour format and leaves untimed items clean', () => {
  set_calendar_settings({}, { time_format: '24h' });
  const items = whats_going_on_items({
    entries: [
      { kind: 'activity', title: 'Untimed training' },
      { kind: 'activity', title: 'City Kickboxing training', start_time: '5:45 PM' },
    ],
    work_shifts: [
      { employer_name: 'ACME', effective_job_title: 'Warehouse', start_time: '9:00 AM', end_time: '5:00 PM' },
    ],
    journal_entries: [
      {
        title: 'Respond to Datamoon email',
        start_time: 'morning',
        time_abstraction_name: 'morning',
        start_time: '09:00',
        duration_minutes: 180,
      },
      { title: 'Call with Adam and Jay', start_time: '8:30 AM' },
      { title: 'White water rafting', start_at: '2026-06-10T18:00:00' },
      { title: 'Untimed journal' },
    ],
  });

  assert.deepEqual(items.map((item) => item.label), [
    'morning Respond to Datamoon email',
    '08:30 Call with Adam and Jay',
    '09:00-17:00 ACME - Warehouse',
    '17:45 City Kickboxing training',
    '18:00 White water rafting',
    'Untimed training',
    'Untimed journal',
  ]);
  assert.equal(items.some((item) => /\bTODO\b|\[ \]|\[\]/.test(item.label)), false);
  set_calendar_settings({}, { time_format: 'ampm' });
});

test('calendar view ranges derive week, month, three-month, and year windows', () => {
  assert.deepEqual(calendar_range_for_view('week', new Date(2026, 6, 8)), {
    start: '2026-07-05',
    end: '2026-07-11',
    first_month: new Date(2026, 6, 1),
    last_month: new Date(2026, 6, 1),
  });
  assert.deepEqual(calendar_range_for_view('month', new Date(2026, 6, 8)).start, '2026-07-01');
  assert.deepEqual(calendar_range_for_view('three_month', new Date(2026, 6, 8)).end, '2026-09-30');
  assert.deepEqual(calendar_range_for_view('year', new Date(2026, 6, 8)).end, '2026-12-31');
});

test('calendar range titles match active view', () => {
  assert.equal(calendar_range_title('month', new Date(2026, 6, 8)), 'July 2026');
  assert.equal(calendar_range_title('week', new Date(2026, 6, 8)), 'Jul 5 – Jul 11, 2026');
  assert.equal(calendar_range_title('three_month', new Date(2026, 6, 8)), 'July – September 2026');
  assert.equal(calendar_range_title('year', new Date(2026, 6, 8)), '2026');
});

test('calendar item display labels remove only redundant workout prefixes', () => {
  assert.equal(calendar_item_display_label({ kind: 'workout', title: 'Workout: Otto Lake Workout #1' }), 'Otto Lake Workout #1');
  assert.equal(calendar_item_display_label({ kind: 'activity', title: 'Workout: planning meeting' }), 'Workout: planning meeting');
  assert.equal(calendar_item_display_label({ kind: 'workout', workout_name: 'Strength Day' }), 'Strength Day');
});


test('calendar zoom ranges preserve sticky stops and useful intermediate windows', () => {
  const anchor = new Date(2026, 6, 8);
  assert.deepEqual(calendar_range_for_zoom(anchor, 0).start, '2026-07-05');
  assert.deepEqual(calendar_range_for_zoom(anchor, 35).start, '2026-07-01');
  assert.deepEqual(calendar_range_for_zoom(anchor, 65).end, '2026-09-30');
  assert.deepEqual(calendar_range_for_zoom(anchor, 100).end, '2026-12-31');
  const intermediate = calendar_range_for_zoom(anchor, 50);
  assert.equal(intermediate.view, 'range');
  assert.equal(intermediate.days > 31 && intermediate.days < 92, true);
});

test('calendar zoom snap behavior is magnetic but preserves intermediates', () => {
  assert.equal(calendar_snap_zoom_value(33), 35);
  assert.equal(calendar_snap_zoom_value(64), 65);
  assert.equal(calendar_snap_zoom_value(69), 69);
  assert.equal(calendar_snap_zoom_value(96), 96);
  assert.equal(calendar_snap_zoom_value(99), 100);
});

test('calendar range stepping matches sticky and intermediate zoom scales', () => {
  const anchor = new Date(2026, 6, 5);
  assert.equal(calendar_range_step(calendar_range_for_zoom(anchor, 0), 0).amount, 7);
  assert.equal(calendar_adjacent_anchor_date(anchor, 1, 0).toISOString().slice(0, 10), '2026-07-12');
  assert.equal(calendar_adjacent_anchor_date(anchor, 1, 35).toISOString().slice(0, 10), '2026-08-01');
  assert.equal(calendar_adjacent_anchor_date(anchor, 1, 65).toISOString().slice(0, 10), '2026-10-01');
  assert.equal(calendar_adjacent_anchor_date(anchor, 1, 100).toISOString().slice(0, 10), '2027-01-01');
  assert.ok(calendar_range_step(calendar_range_for_zoom(anchor, 50), 50).amount >= 35);
});

test('calendar day indicator categories summarize symbolic year cells without labels', () => {
  assert.deepEqual(calendar_day_indicator_categories({
    workouts: [{ title: 'Workout: Otto Lake Workout #1' }],
    journal_entries: [{ entry_type: 'todo', title: 'Pack' }],
    notes: 'Bring jacket',
    finance: { debits_cents: 100 },
  }), ['workout', 'todo', 'finance', 'note']);
});

test('calendar finance activity ignores projected balance-only metadata', () => {
  const balance = { date: '2026-07-05', balance_cents: 12345, checking_balance: '$123.45' };
  const finance = {
    projected_total_balance_cents: 12345,
    checking_projected_balance_cents: 12345,
    accounts: [{ projected_balance_cents: 12345 }],
    entries: [],
  };

  assert.equal(has_finance_activity({ finance }), false);
  assert.deepEqual(calendar_day_indicator_categories({
    journal_entries: [{ entry_type: 'todo', title: 'Pack' }],
    finance,
  }, balance), ['todo']);
});

test('calendar finance activity detects debits credits and transfer entries', () => {
  assert.equal(has_finance_activity({ finance: { debits_cents: 2500 } }), true);
  assert.equal(has_finance_activity({ finance: { credits_cents: 5000 } }), true);
  assert.equal(has_finance_activity({
    finance: {
      debits_cents: 0,
      credits_cents: 0,
      entries: [{ entry_kind: 'transfer', amount_cents: 0, description: 'Move to savings' }],
    },
  }), true);
  assert.deepEqual(calendar_day_indicator_categories({
    work_shifts: [{ title: 'Shift' }],
    workouts: [{ title: 'Otto Lake Workout #1' }],
    journal_entries: [{ entry_type: 'todo', title: 'Pack' }],
    finance: { entries: [{ entry_kind: 'transfer', amount_cents: 0 }] },
  }), ['work', 'workout', 'todo', 'finance']);
});

test('calendar zoom labels and range titles describe actual ranges', () => {
  const anchor = new Date(2026, 6, 8);
  assert.equal(calendar_zoom_label(0, calendar_range_for_zoom(anchor, 0)), 'Week');
  assert.equal(calendar_zoom_label(35, calendar_range_for_zoom(anchor, 35)), 'Month');
  assert.equal(calendar_zoom_label(50, calendar_range_for_zoom(anchor, 50)), '2 months');
  assert.equal(calendar_zoom_label(100, calendar_range_for_zoom(anchor, 100)), 'Year');
  assert.equal(format_calendar_range_title(calendar_range_for_zoom(anchor, 50)), 'Jun 8 – Aug 8, 2026');
});

test('calendar density derives roomy standard compact and symbolic tiers', () => {
  assert.equal(calendar_density_for_range({ days: 7 }), 'roomy');
  assert.equal(calendar_density_for_range({ days: 31 }), 'standard');
  assert.equal(calendar_density_for_range({ days: 92 }), 'compact');
  assert.equal(calendar_density_for_range({ days: 365 }), 'symbolic');
});

test('calendar card snippets honor 24-hour time format', () => {
  set_calendar_settings({}, { time_format: '24h' });
  const [snippet] = calendar_card_snippets({
    entries: [{ kind: 'activity', title: 'Lunch', start_time: '13:30' }],
  });
  assert.equal(snippet.text, '13:30 Lunch');
  assert.ok(!snippet.text.includes('1:30 PM'));
  set_calendar_settings({}, { time_format: 'ampm' });
});


test('travel helpers normalize legacy details and render layover routes', () => {
  const legacy = normalize_travel_details({ date: '2026-09-17' });
  assert.equal(legacy.departure_date, '2026-09-17');
  assert.equal(legacy.arrival_date, '2026-09-17');
  assert.deepEqual(legacy.layovers, []);

  const entry = {
    kind: 'transport', mode: 'flight', date: '2026-09-17', origin: 'ANC - Anchorage', destination: 'LGA - New York LaGuardia', start_time: '21:54', end_time: '11:30',
    details: { travel: { departure_date: '2026-09-17', arrival_date: '2026-09-18', layovers: [{ airport_code: 'ORD', airport_label: "ORD - Chicago O'Hare", arrival_date: '2026-09-18', arrival_time: '07:25', departure_date: '2026-09-18', departure_time: '08:14' }] } },
  };
  assert.equal(transport_route_label(entry, true), 'ANC → ORD → LGA');
  assert.equal(transport_route_label(entry), "ANC - Anchorage → ORD - Chicago O'Hare → LGA - New York LaGuardia");
  assert.match(transport_itinerary_detail(entry), /Arrive Sep 18/);
  assert.equal(format_calendar_date_short('2026-09-18'), 'Sep 18');
});

class TravelMiniElement {
  constructor(tagName = 'div') {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = {};
    this.value = '';
    this.name = '';
    this.type = '';
    this.required = false;
    this.placeholder = '';
    this.options = [];
    this.className = '';
  }
  set innerHTML(html) {
    this._html = html;
    this.children = [];
    const tagRe = /<(input|select|button|div|p)\b([^>]*)>/gi;
    let m;
    while ((m = tagRe.exec(html))) {
      const el = new TravelMiniElement(m[1]);
      const attrs = m[2] || '';
      const after = html.slice(tagRe.lastIndex);
      attrs.replace(/([\w-]+)(?:="([^"]*)")?/g, (_, k, v = '') => { el.setAttribute(k, v || ''); return ''; });
      if (el.tagName === 'SELECT') {
        const body = after.slice(0, after.indexOf('</select>'));
        el.options = [...body.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].map((opt) => ({ value: opt[1], textContent: opt[2] }));
        el.value = el.options[0]?.value || '';
      }
      this.appendChild(el);
    }
  }
  get innerHTML() { return this._html || ''; }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
    if (k === 'name') this.name = String(v);
    if (k === 'type') this.type = String(v);
    if (k === 'placeholder') this.placeholder = String(v);
    if (k === 'required') this.required = true;
    if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v || 'true';
  }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  insertBefore(child, ref) { const i = this.children.indexOf(ref); child.parentNode = this; if (i >= 0) this.children.splice(i, 0, child); else this.children.push(child); return child; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatchEvent(event) { (this.listeners[event.type] || []).forEach((fn) => fn(event)); }
  closest(sel) { let n = this; while (n) { if (matchesTravel(n, sel)) return n; n = n.parentNode; } return null; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) { const out = []; const visit = (n) => { if (matchesTravel(n, sel)) out.push(n); n.children.forEach(visit); }; this.children.forEach(visit); return out; }
}
function matchesTravel(el, sel) {
  if (sel === 'form') return el.tagName === 'FORM';
  let m = sel.match(/^\[name="([^"]+)"\]$/); if (m) return el.name === m[1];
  m = sel.match(/^\[data-([\w-]+)\]$/); if (m) return Object.prototype.hasOwnProperty.call(el.dataset, m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase()));
  m = sel.match(/^(input|select)\[name="([^"]+)"\]$/); if (m) return el.tagName === m[1].toUpperCase() && el.name === m[2];
  if (sel === '[data-airport-field]') return Object.prototype.hasOwnProperty.call(el.dataset, 'airportField');
  if (sel === '[data-travel-time-field]') return Object.prototype.hasOwnProperty.call(el.dataset, 'travelTimeField');
  return false;
}

test('transport action form initializes selected day controls autocomplete layovers and time format', async () => {
  const oldDocument = global.document;
  const oldFetch = global.fetch;
  global.document = { createElement: (tag) => new TravelMiniElement(tag) };
  let fetches = 0;
  global.fetch = async () => { fetches += 1; return { ok: true, json: async () => [{ code: 'ANC', display_location: 'Anchorage' }] }; };
  const { action_form, set_calendar_settings: set_dynamic_calendar_settings } = await import('../public/js/calendar.js?travel-init-test=' + Date.now());
  set_dynamic_calendar_settings({}, { time_format: 'ampm' });
  const form = action_form('transport', { date: '2026-09-16' });
  assert.equal(form.querySelector('select[name="mode"]').value, 'flight');
  assert.deepEqual(form.querySelector('select[name="mode"]').options.map((o) => o.value), ['flight', 'train', 'bus', 'ferry', 'car', 'other']);
  assert.equal(form.querySelector('[name="departure_date"]').value, '2026-09-16');
  assert.equal(form.querySelector('[name="arrival_date"]').value, '2026-09-16');
  assert.equal(form.querySelector('[name="origin"]').dataset.airportAutocompleteInitialized, 'true');
  assert.equal(form.querySelector('[name="destination"]').dataset.airportAutocompleteInitialized, 'true');
  assert.equal(form.querySelector('[name="start_time"]').placeholder, '00:00');
  assert.equal(form.querySelector('[data-add-layover]').listeners.click.length, 1);
  form.querySelector('[data-add-layover]').dispatchEvent({ type: 'click' });
  assert.equal(form.querySelector('[name="layover_arrival_date"]').value, '2026-09-16');
  assert.equal(form.querySelector('[name="layover_arrival_time"]').placeholder, '00:00');
  assert.equal(form.querySelector('[name="layover_departure_time"]').placeholder, '00:00');
  global.document = oldDocument; global.fetch = oldFetch;
  assert.equal(fetches, 1);
});



test('transport compact travel times normalize in AM/PM mode', async () => {
  const oldDocument = global.document;
  const oldFetch = global.fetch;
  global.document = { createElement: (tag) => new TravelMiniElement(tag) };
  global.fetch = async () => ({ ok: true, json: async () => [] });
  const { action_form, set_calendar_settings: set_dynamic_calendar_settings } = await import('../public/js/calendar.js?travel-ampm-compact-test=' + Date.now());
  set_dynamic_calendar_settings({}, { time_format: 'ampm' });
  const form = action_form('transport', { date: '2026-10-03' });
  const start = form.querySelector('[name="start_time"]');
  start.value = '0814';
  start.dispatchEvent({ type: 'input' });
  assert.equal(start.value, '08:14');
  start.dispatchEvent({ type: 'blur' });
  assert.equal(start.value, '8:14 AM');
  const end = form.querySelector('[name="end_time"]');
  end.value = '2154';
  end.dispatchEvent({ type: 'input' });
  end.dispatchEvent({ type: 'blur' });
  assert.equal(end.value, '9:54 PM');
  end.value = '814p';
  end.dispatchEvent({ type: 'blur' });
  assert.equal(end.value, '8:14 PM');
  global.document = oldDocument; global.fetch = oldFetch;
});

test('transport time fields normalize and validate without native time inputs', async () => {
  const oldDocument = global.document;
  const oldFetch = global.fetch;
  const oldFormData = global.FormData;
  global.document = { createElement: (tag) => new TravelMiniElement(tag) };
  global.fetch = async () => ({ ok: true, json: async () => [] });
  global.FormData = class { constructor(form) { this.form = form; } get(name) { return this.form.querySelector(`[name="${name}"]`)?.value || ''; } };
  const { action_form, serialize_transport_form, invalid_transport_time_label, set_calendar_settings: set_dynamic_calendar_settings } = await import('../public/js/calendar.js?travel-time-test=' + Date.now());
  set_dynamic_calendar_settings({}, { time_format: '24h' });
  const form = action_form('transport', { date: '2026-10-03' });
  assert.equal(form.querySelector('[name="start_time"]').type, 'text');
  assert.equal(form.querySelector('[name="start_time"]').placeholder, '00:00');
  assert.equal(form.querySelector('[name="end_time"]').placeholder, '00:00');
  form.querySelector('[name="start_time"]').value = '0814';
  form.querySelector('[name="start_time"]').dispatchEvent({ type: 'input' });
  assert.equal(form.querySelector('[name="start_time"]').value, '08:14');
  form.querySelector('[name="start_time"]').value = '9:54 PM';
  form.querySelector('[name="start_time"]').dispatchEvent({ type: 'blur' });
  form.querySelector('[name="end_time"]').value = '11:30 AM';
  assert.equal(form.querySelector('[name="start_time"]').value, '21:54');
  assert.equal(serialize_transport_form(form, '2026-10-03').start_time, '21:54');
  assert.equal(serialize_transport_form(form, '2026-10-03').end_time, '11:30');
  form.querySelector('[name="start_time"]').value = '0814';
  assert.equal(serialize_transport_form(form, '2026-10-03').start_time, '08:14');
  form.querySelector('[data-add-layover]').dispatchEvent({ type: 'click' });
  form.querySelector('[name="layover_arrival_time"]').value = '2154';
  form.querySelector('[name="layover_arrival_time"]').dispatchEvent({ type: 'input' });
  assert.equal(form.querySelector('[name="layover_arrival_time"]').value, '21:54');
  form.querySelector('[name="layover_departure_time"]').value = '814p';
  form.querySelector('[name="layover_departure_time"]').dispatchEvent({ type: 'blur' });
  assert.equal(form.querySelector('[name="layover_departure_time"]').value, '20:14');
  const with_layover = serialize_transport_form(form, '2026-10-03');
  assert.equal(with_layover.details.travel.layovers[0].arrival_time, '21:54');
  assert.equal(with_layover.details.travel.layovers[0].departure_time, '20:14');
  form.querySelector('[name="end_time"]').value = 'not a time';
  assert.equal(invalid_transport_time_label(form), 'Arrival time');
  global.document = oldDocument; global.fetch = oldFetch; global.FormData = oldFormData;
});
