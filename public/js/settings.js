import { auth_api, settings_api, time_abstractions_api } from './api.js';
import { setup_modal } from './modal.js';
import { format_hhmm_for_user, normalize_time_format, parse_time_input_to_hhmm } from './date_utils.js';

export const DEFAULT_USER_SETTINGS = Object.freeze({
  appearance: 'dark',
  time_format: 'ampm',
  weight_unit: 'lbs',
  calendar: Object.freeze({
    normal_day_color: '#101A2B',
    work_shift_color: '#14532D',
    display_location: false,
    display_notes: false,
    location_colors: Object.freeze([]),
  }),
  journal: Object.freeze({
    notes_immutable: false,
    default_snooze: Object.freeze({
      mode: 'for',
      unit: 'days',
      amount: 1,
    }),
  }),
});

export function normalize_location_key(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function is_hex_color(value) {
  return /^#[0-9a-fA-F]{6}$/.test(String(value || '').trim());
}

function normalize_hex_color(value, fallback) {
  const color = String(value || '').trim();
  return is_hex_color(color) ? color.toUpperCase() : fallback;
}

export function normalize_location_color_rules(value = []) {
  if (!Array.isArray(value)) return [];
  const by_key = new Map();
  value.forEach((rule) => {
    const location = String(rule?.location || '').trim().replace(/\s+/g, ' ');
    const location_key = normalize_location_key(location);
    const color = normalize_hex_color(rule?.color, null);
    if (!location_key || !color) return;
    by_key.set(location_key, { location, location_key, color });
  });
  return [...by_key.values()].sort((left, right) => left.location_key.localeCompare(right.location_key));
}

export function normalize_user_settings(settings = {}) {
  const appearance = ['dark', 'light'].includes(settings.appearance) ? settings.appearance : DEFAULT_USER_SETTINGS.appearance;
  const time_format = normalize_time_format(settings.time_format);
  const calendar = settings.calendar || {};
  const default_snooze = settings.journal?.default_snooze || {};
  const snooze_unit = ['hours', 'days'].includes(default_snooze.unit) ? default_snooze.unit : DEFAULT_USER_SETTINGS.journal.default_snooze.unit;
  const snooze_amount = Number(default_snooze.amount);
  const snooze_max = snooze_unit === 'hours' ? 8760 : 365;
  return {
    appearance,
    time_format,
    weight_unit: settings.weight_unit === 'kg' ? 'kg' : DEFAULT_USER_SETTINGS.weight_unit,
    calendar: {
      normal_day_color: normalize_hex_color(calendar.normal_day_color, DEFAULT_USER_SETTINGS.calendar.normal_day_color),
      work_shift_color: normalize_hex_color(calendar.work_shift_color, DEFAULT_USER_SETTINGS.calendar.work_shift_color),
      display_location: calendar.display_location === true,
      display_notes: calendar.display_notes === true,
      location_colors: normalize_location_color_rules(calendar.location_colors || []),
    },
    journal: {
      notes_immutable: settings.journal?.notes_immutable === true,
      default_snooze: {
        mode: ['for', 'until'].includes(default_snooze.mode) ? default_snooze.mode : DEFAULT_USER_SETTINGS.journal.default_snooze.mode,
        unit: snooze_unit,
        amount: Number.isInteger(snooze_amount) && snooze_amount > 0 && snooze_amount <= snooze_max ? snooze_amount : DEFAULT_USER_SETTINGS.journal.default_snooze.amount,
      },
    },
  };
}

export function create_settings_store() {
  return {
    settings: normalize_user_settings(),
    time_abstractions: [],
    is_loading: false,
    error: null,
    time_abstractions_error: null,
  };
}

export function explicit_or_inherited_location(day = {}) {
  const source = day?.location_source || (day?.explicit_location || day?.location ? 'explicit' : null);
  if (source === 'default') return null;
  return String(day?.effective_location || day?.explicit_location || day?.location || '').trim() || null;
}

function day_has_work(day = {}) {
  return !!day?.work_shifts?.length;
}

export function calendar_background_for_day(day = {}, settings = DEFAULT_USER_SETTINGS) {
  const normalized = normalize_user_settings(settings);
  if (day_has_work(day)) {
    return {
      color: normalized.calendar.work_shift_color,
      source: 'work',
    };
  }

  const location = explicit_or_inherited_location(day);
  const location_key = normalize_location_key(location);
  const rule = normalized.calendar.location_colors.find((candidate) => candidate.location_key === location_key);
  if (rule) {
    return {
      color: rule.color,
      source: 'location',
      location: rule.location,
    };
  }

  return {
    color: normalized.calendar.normal_day_color,
    source: 'normal',
  };
}

export function apply_user_settings(settings = DEFAULT_USER_SETTINGS) {
  const normalized = normalize_user_settings(settings);
  document.documentElement.dataset.theme = normalized.appearance;
  document.documentElement.style.setProperty('--calendar-normal-day-bg', normalized.calendar.normal_day_color);
  document.documentElement.style.setProperty('--calendar-work-day-bg', normalized.calendar.work_shift_color);
  return normalized;
}

export async function load_settings(store) {
  store.is_loading = true;
  store.error = null;
  store.time_abstractions_error = null;
  try {
    const [settings, time_abstractions] = await Promise.all([
      settings_api.get(),
      time_abstractions_api.list().catch((error) => {
        store.time_abstractions_error = error;
        return [];
      }),
    ]);
    store.app_timezone = settings.app_timezone;
    store.settings = normalize_user_settings(settings);
    store.time_abstractions = Array.isArray(time_abstractions) ? time_abstractions : [];
  } catch (error) {
    store.error = error;
    store.settings = normalize_user_settings(store.settings);
  } finally {
    store.is_loading = false;
  }
  return store.settings;
}

async function save_settings(store, updates) {
  const next = normalize_user_settings({
    ...store.settings,
    ...updates,
    calendar: {
      ...store.settings.calendar,
      ...(updates.calendar || {}),
    },
    journal: {
      ...store.settings.journal,
      ...(updates.journal || {}),
    },
  });
  store.settings = normalize_user_settings(await settings_api.update(next));
  return store.settings;
}

function settings_elements() {
  return {
    modal: document.getElementById('settings-modal'),
    open_button: document.getElementById('open-settings-modal'),
    close_button: document.getElementById('close-settings-modal'),
    form: document.getElementById('user-settings-form'),
    calendar_form: document.getElementById('calendar-settings-form'),
    journal_form: document.getElementById('journal-settings-form'),
    appearance: document.getElementById('settings-appearance'),
    time_format: document.getElementById('settings-time-format'),
    weight_unit: document.getElementById('settings-weight-unit'),
    normal_color: document.getElementById('settings-normal-day-color'),
    work_color: document.getElementById('settings-work-shift-color'),
    display_location: document.getElementById('settings-display-location'),
    display_notes: document.getElementById('settings-display-notes'),
    notes_immutable: document.getElementById('settings-notes-immutable'),
    snooze_mode: document.getElementById('settings-default-snooze-mode'),
    snooze_unit: document.getElementById('settings-default-snooze-unit'),
    snooze_amount: document.getElementById('settings-default-snooze-amount'),
    time_abstraction_list: document.getElementById('settings-time-abstractions'),
    time_abstraction_form: document.getElementById('settings-time-abstraction-form'),
    location_form: document.getElementById('settings-location-form'),
    location_rules: document.getElementById('settings-location-rules'),
    tab_buttons: [...document.querySelectorAll('[data-settings-tab]')],
    tab_panels: [...document.querySelectorAll('[data-settings-panel]')],
    telegram_code_button: document.getElementById('settings-generate-telegram-code'),
    telegram_code: document.getElementById('settings-telegram-code'),
    logout_button: document.getElementById('settings-logout'),
    status: document.getElementById('settings-status'),
  };
}

function aliases_text(aliases = []) {
  return (Array.isArray(aliases) ? aliases : []).join(', ');
}

function time_abstraction_payload_from_form(form, base = {}) {
  const data = new FormData(form);
  return {
    name: String(data.get('name') || base.name || '').trim(),
    aliases: String(data.get('aliases') || '').split(',').map((alias) => alias.trim()).filter(Boolean),
    start_time: parse_time_input_to_hhmm(data.get('start_time') || base.start_time || '') || String(data.get('start_time') || base.start_time || '').trim(),
    duration_minutes: Number(data.get('duration_minutes') || base.duration_minutes || 0),
    sort_order: base.sort_order ?? 100,
    is_enabled: form.elements.is_enabled ? form.elements.is_enabled.checked : base.is_enabled !== false,
  };
}

function clear_lifebuddy_storage() {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('lifebuddy.'))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore unavailable storage.
  }
}

function set_status(message, is_error = false) {
  const { status } = settings_elements();
  if (!status) return;
  status.textContent = message || '';
  status.classList.toggle('settings-status--error', !!is_error);
}

function default_snooze_from_form(store) {
  const { snooze_mode, snooze_unit, snooze_amount } = settings_elements();
  return {
    mode: snooze_mode?.value || store.settings.journal.default_snooze.mode,
    unit: snooze_unit?.value || store.settings.journal.default_snooze.unit,
    amount: Number(snooze_amount?.value || store.settings.journal.default_snooze.amount),
  };
}

function settings_payload_from_form(store) {
  const { appearance, time_format, weight_unit, normal_color, work_color, display_location, display_notes, notes_immutable } = settings_elements();
  return normalize_user_settings({
    appearance: appearance?.value || store.settings.appearance,
    time_format: time_format?.value || store.settings.time_format,
    weight_unit: weight_unit?.value || store.settings.weight_unit,
    calendar: {
      normal_day_color: normal_color?.value || store.settings.calendar.normal_day_color,
      work_shift_color: work_color?.value || store.settings.calendar.work_shift_color,
      display_location: display_location?.checked ?? store.settings.calendar.display_location,
      display_notes: display_notes?.checked ?? store.settings.calendar.display_notes,
      location_colors: store.settings.calendar.location_colors,
    },
    journal: {
      notes_immutable: notes_immutable?.checked ?? store.settings.journal.notes_immutable,
      default_snooze: default_snooze_from_form(store),
    },
  });
}

function calendar_payload_from_form(store) {
  const { display_location, display_notes } = settings_elements();
  return normalize_user_settings({
    ...store.settings,
    calendar: {
      ...store.settings.calendar,
      display_location: display_location?.checked ?? false,
      display_notes: display_notes?.checked ?? false,
    },
  });
}

export function render_settings(store) {
  const settings = normalize_user_settings(store.settings);
  const {
    appearance,
    time_format,
    weight_unit,
    normal_color,
    work_color,
    display_location,
    display_notes,
    notes_immutable,
    snooze_mode,
    snooze_unit,
    snooze_amount,
    location_rules,
    time_abstraction_list,
  } = settings_elements();
  if (appearance) appearance.value = settings.appearance;
  if (time_format) time_format.value = settings.time_format;
  if (weight_unit) weight_unit.value = settings.weight_unit;
  if (normal_color) normal_color.value = settings.calendar.normal_day_color;
  if (work_color) work_color.value = settings.calendar.work_shift_color;
  if (display_location) display_location.checked = settings.calendar.display_location;
  if (display_notes) display_notes.checked = settings.calendar.display_notes;
  if (notes_immutable) notes_immutable.checked = settings.journal.notes_immutable;
  if (snooze_mode) snooze_mode.value = settings.journal.default_snooze.mode;
  if (snooze_unit) snooze_unit.value = settings.journal.default_snooze.unit;
  if (snooze_amount) {
    snooze_amount.max = settings.journal.default_snooze.unit === 'hours' ? '8760' : '365';
    snooze_amount.value = String(settings.journal.default_snooze.amount);
  }

  if (location_rules) {
    location_rules.innerHTML = '';
    if (!settings.calendar.location_colors.length) {
      const empty = document.createElement('p');
      empty.className = 'settings-empty';
      empty.textContent = 'No location color rules yet.';
      location_rules.appendChild(empty);
    }
    settings.calendar.location_colors.forEach((rule) => {
      const row = document.createElement('form');
      row.className = 'settings-location-rule';
      row.dataset.locationKey = rule.location_key;
      row.innerHTML = `
        <input name="location" maxlength="160" aria-label="Location name" value="">
        <input name="color" type="color" aria-label="Location color" value="${rule.color}">
        <button class="btn-subtle" type="submit">Save</button>
        <button class="btn-subtle" type="button" data-delete-location-rule>Delete</button>
      `;
      row.elements.location.value = rule.location;
      location_rules.appendChild(row);
    });
  }

  if (time_abstraction_list) {
    time_abstraction_list.innerHTML = '';
    if (store.time_abstractions_error) {
      const error = document.createElement('p');
      error.className = 'settings-empty settings-status--error';
      error.textContent = `Unable to load time abstractions: ${store.time_abstractions_error.message}`;
      time_abstraction_list.appendChild(error);
    } else if (!store.time_abstractions.length) {
      const empty = document.createElement('p');
      empty.className = 'settings-empty';
      empty.textContent = 'No time abstractions yet.';
      time_abstraction_list.appendChild(empty);
    }

    store.time_abstractions.forEach((abstraction) => {
      const row = document.createElement('form');
      row.className = 'settings-time-abstraction';
      row.dataset.timeAbstractionId = abstraction.id;
      row.innerHTML = `
        <div class="settings-time-abstraction__head">
          <strong data-time-abstraction-name></strong>
          <span data-time-abstraction-kind></span>
        </div>
        <div class="settings-time-abstraction__grid">
          <label>Name <input name="name" maxlength="80" value=""></label>
          <label>Aliases <input name="aliases" maxlength="500" value=""></label>
          <label>Start <input name="start_time" type="text" inputmode="numeric" value=""></label>
          <label>Duration <input name="duration_minutes" type="number" min="1" max="1440" step="1" value=""></label>
          <label>Enabled <input name="is_enabled" type="checkbox"></label>
        </div>
        <div class="settings-time-abstraction__actions">
          <button class="btn-subtle" type="submit">Save</button>
          <button class="btn-subtle btn-danger" type="button" data-disable-time-abstraction>${abstraction.is_builtin ? 'Disable' : 'Delete'}</button>
        </div>
      `;
      row.querySelector('[data-time-abstraction-name]').textContent = abstraction.name || '';
      row.querySelector('[data-time-abstraction-kind]').textContent = abstraction.is_builtin ? 'Built-in' : 'Custom';
      row.elements.name.value = abstraction.name || '';
      row.elements.name.readOnly = !!abstraction.is_builtin;
      row.elements.aliases.value = aliases_text(abstraction.aliases);
      row.elements.start_time.value = format_hhmm_for_user(abstraction.start_time, settings.time_format) || abstraction.start_time || '';
      row.elements.duration_minutes.value = abstraction.duration_minutes || '';
      row.elements.is_enabled.checked = abstraction.is_enabled !== false;
      if (abstraction.is_enabled === false) row.classList.add('is-disabled');
      time_abstraction_list.appendChild(row);
    });
  }

  if (store.error) set_status(`Using default settings: ${store.error.message}`, true);
}

function activate_settings_tab(tab_name = 'appearance') {
  const { tab_buttons, tab_panels } = settings_elements();
  tab_buttons.forEach((button) => {
    const is_active = button.dataset.settingsTab === tab_name;
    button.classList.toggle('is-active', is_active);
    button.setAttribute('aria-selected', is_active ? 'true' : 'false');
    button.tabIndex = is_active ? 0 : -1;
  });
  tab_panels.forEach((panel) => {
    panel.hidden = panel.dataset.settingsPanel !== tab_name;
  });
}

export function wire_settings_controls(store, on_change = () => {}) {
  const {
    modal,
    open_button,
    close_button,
    form,
    calendar_form,
    journal_form,
    appearance,
    time_format,
    weight_unit,
    display_location,
    display_notes,
    notes_immutable,
    snooze_mode,
    snooze_unit,
    snooze_amount,
    location_form,
    location_rules,
    time_abstraction_list,
    time_abstraction_form,
    tab_buttons,
    telegram_code_button,
    telegram_code,
    logout_button,
  } = settings_elements();
  setup_modal({
    modal,
    open_button,
    close_button,
    focus_on_open: appearance,
    return_focus_to: open_button,
    on_open: () => activate_settings_tab('appearance'),
  });

  tab_buttons.forEach((button) => {
    button.addEventListener('click', () => activate_settings_tab(button.dataset.settingsTab));
  });

  async function save_and_apply_settings(next) {
    store.settings = await save_settings(store, next);
    apply_user_settings(store.settings);
    render_settings(store);
    await on_change(store.settings);
    return store.settings;
  }

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        await save_and_apply_settings(settings_payload_from_form(store));
        set_status('Settings saved.');
      } catch (error) {
        set_status(error.message, true);
      }
    });
  }

  async function save_format(label) {
    try {
      await save_and_apply_settings(settings_payload_from_form(store));
      set_status(`${label} saved.`);
    } catch (error) {
      set_status(error.message, true);
      render_settings(store);
    }
  }

  time_format?.addEventListener('change', () => save_format('Time format'));
  weight_unit?.addEventListener('change', () => save_format('Weight unit'));

  async function save_calendar_settings() {
    const next = calendar_payload_from_form(store);
    await save_and_apply_settings(next);
  }

  async function save_journal_settings() {
    const next = normalize_user_settings({
      ...store.settings,
      journal: {
        ...store.settings.journal,
        notes_immutable: notes_immutable?.checked ?? false,
        default_snooze: default_snooze_from_form(store),
      },
    });
    await save_and_apply_settings(next);
  }

  calendar_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await save_calendar_settings();
      set_status('Calendar settings saved.');
    } catch (error) {
      set_status(error.message, true);
    }
  });

  display_location?.addEventListener('change', async () => {
    try {
      await save_calendar_settings();
      set_status('Calendar settings saved.');
    } catch (error) {
      set_status(error.message, true);
      render_settings(store);
    }
  });

  display_notes?.addEventListener('change', async () => {
    try {
      await save_calendar_settings();
      set_status('Calendar settings saved.');
    } catch (error) {
      set_status(error.message, true);
      render_settings(store);
    }
  });

  journal_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await save_journal_settings();
      set_status('Journal settings saved.');
    } catch (error) {
      set_status(error.message, true);
    }
  });

  notes_immutable?.addEventListener('change', async () => {
    try {
      await save_journal_settings();
      set_status('Journal settings saved.');
    } catch (error) {
      set_status(error.message, true);
      render_settings(store);
    }
  });

  [snooze_mode, snooze_unit, snooze_amount].forEach((control) => {
    control?.addEventListener('change', async () => {
      try {
        await save_journal_settings();
        set_status('Journal settings saved.');
      } catch (error) {
        set_status(error.message, true);
        render_settings(store);
      }
    });
  });

  async function reload_time_abstractions() {
    store.time_abstractions_error = null;
    try {
      store.time_abstractions = await time_abstractions_api.list();
    } catch (error) {
      store.time_abstractions_error = error;
    }
    render_settings(store);
  }

  time_abstraction_form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await time_abstractions_api.create(time_abstraction_payload_from_form(time_abstraction_form));
      time_abstraction_form.reset();
      time_abstraction_form.elements.start_time.value = format_hhmm_for_user('08:00', store.settings.time_format) || '08:00';
      time_abstraction_form.elements.duration_minutes.value = '60';
      await reload_time_abstractions();
      set_status('Time abstraction added.');
    } catch (error) {
      set_status(error.message, true);
    }
  });

  time_abstraction_list?.addEventListener('submit', async (event) => {
    const row = event.target.closest('.settings-time-abstraction');
    if (!row) return;
    event.preventDefault();
    const current = store.time_abstractions.find((item) => item.id === row.dataset.timeAbstractionId) || {};
    try {
      await time_abstractions_api.update(row.dataset.timeAbstractionId, time_abstraction_payload_from_form(row, current));
      await reload_time_abstractions();
      set_status('Time abstraction saved.');
    } catch (error) {
      set_status(error.message, true);
    }
  });

  time_abstraction_list?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-disable-time-abstraction]');
    if (!button) return;
    const row = button.closest('.settings-time-abstraction');
    if (!row) return;
    try {
      await time_abstractions_api.delete(row.dataset.timeAbstractionId);
      await reload_time_abstractions();
      set_status('Time abstraction disabled.');
    } catch (error) {
      set_status(error.message, true);
    }
  });

  telegram_code_button?.addEventListener('click', async () => {
    try {
      set_status('Generating Telegram code...');
      const setup = await auth_api.telegram_link_code();
      if (telegram_code) {
        const bot_label = setup.bot_username ? `@${setup.bot_username.replace(/^@/, '')}` : 'your configured LifeBuddy Telegram bot';
        telegram_code.hidden = false;
        telegram_code.innerHTML = `
          <p>Open ${bot_label} and send:</p>
          <code>/link ${setup.code}</code>
          <p>Code expires at ${setup.expires_at}.</p>
        `;
      }
      set_status('Telegram link code generated.');
    } catch (error) {
      set_status(error.message, true);
    }
  });

  logout_button?.addEventListener('click', async () => {
    try {
      await auth_api.logout();
    } catch {
      // Continue with local logout cleanup even if the network request fails.
    }
    clear_lifebuddy_storage();
    window.location.href = '/login.html';
  });

  if (location_form) {
    location_form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(location_form);
      const location = String(data.get('location') || '').trim();
      const color = String(data.get('color') || '').trim();
      try {
        const location_colors = normalize_location_color_rules([
          ...store.settings.calendar.location_colors,
          { location, color },
        ]);
        store.settings = await save_settings(store, { calendar: { location_colors } });
        location_form.reset();
        location_form.elements.color.value = '#4CC9F0';
        apply_user_settings(store.settings);
        render_settings(store);
        await on_change(store.settings);
        set_status('Location color saved.');
      } catch (error) {
        set_status(error.message, true);
      }
    });
  }

  if (location_rules) {
    location_rules.addEventListener('submit', async (event) => {
      const row = event.target.closest('.settings-location-rule');
      if (!row) return;
      event.preventDefault();
      const data = new FormData(row);
      try {
        const location_colors = normalize_location_color_rules(store.settings.calendar.location_colors.map((rule) => (
          rule.location_key === row.dataset.locationKey
            ? { location: data.get('location'), color: data.get('color') }
            : rule
        )));
        store.settings = await save_settings(store, { calendar: { location_colors } });
        apply_user_settings(store.settings);
        render_settings(store);
        await on_change(store.settings);
        set_status('Location color updated.');
      } catch (error) {
        set_status(error.message, true);
      }
    });

    location_rules.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-delete-location-rule]');
      if (!button) return;
      const row = button.closest('.settings-location-rule');
      if (!row) return;
      try {
        const location_colors = store.settings.calendar.location_colors.filter((rule) => rule.location_key !== row.dataset.locationKey);
        store.settings = await save_settings(store, { calendar: { location_colors } });
        apply_user_settings(store.settings);
        render_settings(store);
        await on_change(store.settings);
        set_status('Location color removed.');
      } catch (error) {
        set_status(error.message, true);
      }
    });
  }
}
