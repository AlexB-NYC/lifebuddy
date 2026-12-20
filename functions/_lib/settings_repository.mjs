import { DEFAULT_JOURNAL_SNOOZE, normalize_snooze_settings } from './journal_snooze_repository.mjs';

export const TIME_FORMATS = Object.freeze(['ampm', '24h']);

export function normalize_time_format(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!TIME_FORMATS.includes(normalized)) throw new Error('Time format must be ampm or 24h.');
  return normalized;
}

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
    default_snooze: DEFAULT_JOURNAL_SNOOZE,
  }),
});

const SETTINGS_KEYS = Object.freeze({
  appearance: 'appearance',
  time_format: 'time_format',
  weight_unit: 'weight_unit',
  normal_day_color: 'calendar.normal_day_color',
  work_shift_color: 'calendar.work_shift_color',
  display_location: 'calendar.display_location',
  display_notes: 'calendar.display_notes',
  location_colors: 'calendar.location_colors',
  notes_immutable: 'journal.notes_immutable',
  default_snooze_mode: 'journal.default_snooze.mode',
  default_snooze_unit: 'journal.default_snooze.unit',
  default_snooze_amount: 'journal.default_snooze.amount',
});

function now_iso(now = new Date()) {
  return now.toISOString();
}

function clone_default_settings() {
  return {
    appearance: DEFAULT_USER_SETTINGS.appearance,
    time_format: DEFAULT_USER_SETTINGS.time_format,
    weight_unit: DEFAULT_USER_SETTINGS.weight_unit,
    calendar: {
      normal_day_color: DEFAULT_USER_SETTINGS.calendar.normal_day_color,
      work_shift_color: DEFAULT_USER_SETTINGS.calendar.work_shift_color,
      display_location: DEFAULT_USER_SETTINGS.calendar.display_location,
      display_notes: DEFAULT_USER_SETTINGS.calendar.display_notes,
      location_colors: [],
    },
    journal: {
      notes_immutable: DEFAULT_USER_SETTINGS.journal.notes_immutable,
      default_snooze: { ...DEFAULT_USER_SETTINGS.journal.default_snooze },
    },
  };
}

export function normalize_location_key(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function is_hex_color(value) {
  return /^#[0-9a-fA-F]{6}$/.test(String(value || '').trim());
}

function normalize_hex_color(value, label) {
  const color = String(value || '').trim();
  if (!is_hex_color(color)) throw new Error(`${label} must be a #RRGGBB color.`);
  return color.toUpperCase();
}

function normalize_boolean(value, label) {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${label} must be true or false.`);
}

function normalize_location_color_rule(rule) {
  const location = String(rule?.location || '').trim().replace(/\s+/g, ' ');
  if (!location) throw new Error('Location name is required.');
  if (location.length > 160) throw new Error('Location name must be 160 characters or fewer.');
  const location_key = normalize_location_key(location);
  return {
    location,
    location_key,
    color: normalize_hex_color(rule?.color, 'Location color'),
  };
}

export function normalize_location_color_rules(value = []) {
  if (!Array.isArray(value)) throw new Error('Location colors must be an array.');
  const by_key = new Map();
  for (const rule of value) {
    const normalized = normalize_location_color_rule(rule);
    by_key.set(normalized.location_key, normalized);
  }
  return [...by_key.values()].sort((left, right) => (
    left.location_key.localeCompare(right.location_key)
  ));
}

function parse_location_colors(value) {
  if (!value) return [];
  try {
    return normalize_location_color_rules(JSON.parse(value));
  } catch {
    return [];
  }
}

export function normalize_user_settings(input = {}, base = DEFAULT_USER_SETTINGS) {
  const normalized = {
    appearance: base.appearance || DEFAULT_USER_SETTINGS.appearance,
    time_format: normalize_time_format(base.time_format || DEFAULT_USER_SETTINGS.time_format),
    weight_unit: base.weight_unit || DEFAULT_USER_SETTINGS.weight_unit,
    calendar: {
      normal_day_color: base.calendar?.normal_day_color || DEFAULT_USER_SETTINGS.calendar.normal_day_color,
      work_shift_color: base.calendar?.work_shift_color || DEFAULT_USER_SETTINGS.calendar.work_shift_color,
      display_location: normalize_boolean(
        base.calendar?.display_location ?? DEFAULT_USER_SETTINGS.calendar.display_location,
        'Display location',
      ),
      display_notes: normalize_boolean(
        base.calendar?.display_notes ?? DEFAULT_USER_SETTINGS.calendar.display_notes,
        'Display notes on calendar',
      ),
      location_colors: normalize_location_color_rules(base.calendar?.location_colors || []),
    },
    journal: {
      notes_immutable: normalize_boolean(
        base.journal?.notes_immutable ?? DEFAULT_USER_SETTINGS.journal.notes_immutable,
        'Make notes immutable',
      ),
      default_snooze: normalize_snooze_settings(
        base.journal?.default_snooze || {},
        DEFAULT_USER_SETTINGS.journal.default_snooze,
      ),
    },
  };

  if (Object.prototype.hasOwnProperty.call(input, 'time_format')) {
    normalized.time_format = normalize_time_format(input.time_format);
  }

  if (Object.prototype.hasOwnProperty.call(input, 'weight_unit')) {
    if (!['lbs', 'kg'].includes(input.weight_unit)) throw new Error('Weight unit must be lbs or kg.');
    normalized.weight_unit = input.weight_unit;
  }

  if (Object.prototype.hasOwnProperty.call(input, 'appearance')) {
    const appearance = String(input.appearance || '').trim().toLowerCase();
    if (!['dark', 'light'].includes(appearance)) throw new Error('Appearance must be dark or light.');
    normalized.appearance = appearance;
  }

  const calendar = input.calendar || {};
  if (Object.prototype.hasOwnProperty.call(calendar, 'normal_day_color')) {
    normalized.calendar.normal_day_color = normalize_hex_color(calendar.normal_day_color, 'Normal day color');
  }
  if (Object.prototype.hasOwnProperty.call(calendar, 'work_shift_color')) {
    normalized.calendar.work_shift_color = normalize_hex_color(calendar.work_shift_color, 'Work shift color');
  }
  if (Object.prototype.hasOwnProperty.call(calendar, 'display_location')) {
    normalized.calendar.display_location = normalize_boolean(calendar.display_location, 'Display location');
  }
  if (Object.prototype.hasOwnProperty.call(calendar, 'display_notes')) {
    normalized.calendar.display_notes = normalize_boolean(calendar.display_notes, 'Display notes on calendar');
  }
  if (Object.prototype.hasOwnProperty.call(calendar, 'location_colors')) {
    normalized.calendar.location_colors = normalize_location_color_rules(calendar.location_colors);
  }

  const journal = input.journal || {};
  if (Object.prototype.hasOwnProperty.call(journal, 'notes_immutable')) {
    normalized.journal.notes_immutable = normalize_boolean(journal.notes_immutable, 'Make notes immutable');
  }
  if (Object.prototype.hasOwnProperty.call(journal, 'default_snooze')) {
    normalized.journal.default_snooze = normalize_snooze_settings(
      journal.default_snooze,
      normalized.journal.default_snooze,
    );
  }

  return normalized;
}

function rows_to_settings(rows = []) {
  const settings = clone_default_settings();
  for (const row of rows) {
    if (row.setting_key === SETTINGS_KEYS.appearance) {
      settings.appearance = row.setting_value;
    }
    if (row.setting_key === SETTINGS_KEYS.time_format) {
      settings.time_format = row.setting_value;
    }
    if (row.setting_key === SETTINGS_KEYS.weight_unit) {
      settings.weight_unit = row.setting_value;
    }
    if (row.setting_key === SETTINGS_KEYS.normal_day_color) {
      settings.calendar.normal_day_color = row.setting_value;
    }
    if (row.setting_key === SETTINGS_KEYS.work_shift_color) {
      settings.calendar.work_shift_color = row.setting_value;
    }
    if (row.setting_key === SETTINGS_KEYS.display_location) {
      settings.calendar.display_location = row.setting_value === 'true';
    }
    if (row.setting_key === SETTINGS_KEYS.display_notes) {
      settings.calendar.display_notes = row.setting_value === 'true';
    }
    if (row.setting_key === SETTINGS_KEYS.location_colors) {
      settings.calendar.location_colors = parse_location_colors(row.setting_value);
    }
    if (row.setting_key === SETTINGS_KEYS.notes_immutable) {
      settings.journal.notes_immutable = row.setting_value === 'true';
    }
    if (row.setting_key === SETTINGS_KEYS.default_snooze_mode) {
      settings.journal.default_snooze.mode = row.setting_value;
    }
    if (row.setting_key === SETTINGS_KEYS.default_snooze_unit) {
      settings.journal.default_snooze.unit = row.setting_value;
    }
    if (row.setting_key === SETTINGS_KEYS.default_snooze_amount) {
      settings.journal.default_snooze.amount = Number(row.setting_value);
    }
  }
  return normalize_user_settings(settings, clone_default_settings());
}

function settings_rows(settings) {
  return [
    [SETTINGS_KEYS.appearance, settings.appearance],
    [SETTINGS_KEYS.time_format, settings.time_format],
    [SETTINGS_KEYS.weight_unit, settings.weight_unit],
    [SETTINGS_KEYS.normal_day_color, settings.calendar.normal_day_color],
    [SETTINGS_KEYS.work_shift_color, settings.calendar.work_shift_color],
    [SETTINGS_KEYS.display_location, String(settings.calendar.display_location)],
    [SETTINGS_KEYS.display_notes, String(settings.calendar.display_notes)],
    [SETTINGS_KEYS.location_colors, JSON.stringify(settings.calendar.location_colors)],
    [SETTINGS_KEYS.notes_immutable, String(settings.journal.notes_immutable)],
    [SETTINGS_KEYS.default_snooze_mode, settings.journal.default_snooze.mode],
    [SETTINGS_KEYS.default_snooze_unit, settings.journal.default_snooze.unit],
    [SETTINGS_KEYS.default_snooze_amount, String(settings.journal.default_snooze.amount)],
  ];
}

export async function load_user_settings(db, user_id = 'default') {
  const result = await db.prepare(`
    SELECT setting_key, setting_value
    FROM user_settings
    WHERE user_id = ?1
    ORDER BY setting_key ASC
  `).bind(user_id).all();
  return rows_to_settings(result.results || []);
}

export async function save_user_settings(db, user_id = 'default', input = {}, now = new Date()) {
  const current = await load_user_settings(db, user_id);
  const settings = normalize_user_settings(input, current);
  const timestamp = now_iso(now);

  for (const [key, value] of settings_rows(settings)) {
    await db.prepare(`
      INSERT INTO user_settings (user_id, setting_key, setting_value, created_at, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5)
      ON CONFLICT(user_id, setting_key) DO UPDATE SET
        setting_value = excluded.setting_value,
        updated_at = excluded.updated_at
    `).bind(user_id, key, value, timestamp, timestamp).run();
  }

  return load_user_settings(db, user_id);
}
