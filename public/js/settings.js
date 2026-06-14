import { auth_api, settings_api } from './api.js';
import { setup_modal } from './modal.js';

export const DEFAULT_USER_SETTINGS = Object.freeze({
  appearance: 'dark',
  calendar: Object.freeze({
    normal_day_color: '#101A2B',
    work_shift_color: '#14532D',
    display_location: false,
    location_colors: Object.freeze([]),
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
  const calendar = settings.calendar || {};
  return {
    appearance,
    calendar: {
      normal_day_color: normalize_hex_color(calendar.normal_day_color, DEFAULT_USER_SETTINGS.calendar.normal_day_color),
      work_shift_color: normalize_hex_color(calendar.work_shift_color, DEFAULT_USER_SETTINGS.calendar.work_shift_color),
      display_location: calendar.display_location === true,
      location_colors: normalize_location_color_rules(calendar.location_colors || []),
    },
  };
}

export function create_settings_store() {
  return {
    settings: normalize_user_settings(),
    is_loading: false,
    error: null,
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
  try {
    store.settings = normalize_user_settings(await settings_api.get());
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
    appearance: document.getElementById('settings-appearance'),
    normal_color: document.getElementById('settings-normal-day-color'),
    work_color: document.getElementById('settings-work-shift-color'),
    display_location: document.getElementById('settings-display-location'),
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

function settings_payload_from_form(store) {
  const { appearance, normal_color, work_color, display_location } = settings_elements();
  return normalize_user_settings({
    appearance: appearance?.value || store.settings.appearance,
    calendar: {
      normal_day_color: normal_color?.value || store.settings.calendar.normal_day_color,
      work_shift_color: work_color?.value || store.settings.calendar.work_shift_color,
      display_location: display_location?.checked ?? store.settings.calendar.display_location,
      location_colors: store.settings.calendar.location_colors,
    },
  });
}

function calendar_payload_from_form(store) {
  const { display_location } = settings_elements();
  return normalize_user_settings({
    ...store.settings,
    calendar: {
      ...store.settings.calendar,
      display_location: display_location?.checked ?? false,
    },
  });
}

export function render_settings(store) {
  const settings = normalize_user_settings(store.settings);
  const { appearance, normal_color, work_color, display_location, location_rules } = settings_elements();
  if (appearance) appearance.value = settings.appearance;
  if (normal_color) normal_color.value = settings.calendar.normal_day_color;
  if (work_color) work_color.value = settings.calendar.work_shift_color;
  if (display_location) display_location.checked = settings.calendar.display_location;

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
    appearance,
    display_location,
    location_form,
    location_rules,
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

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const next = settings_payload_from_form(store);
        store.settings = await save_settings(store, next);
        apply_user_settings(store.settings);
        render_settings(store);
        await on_change(store.settings);
        set_status('Settings saved.');
      } catch (error) {
        set_status(error.message, true);
      }
    });
  }

  async function save_calendar_settings() {
    const next = calendar_payload_from_form(store);
    store.settings = await save_settings(store, next);
    apply_user_settings(store.settings);
    render_settings(store);
    await on_change(store.settings);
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
