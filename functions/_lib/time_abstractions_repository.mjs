export const BUILTIN_TIME_ABSTRACTIONS = Object.freeze([
  {
    name: 'morning',
    aliases: ['morning', 'in the morning'],
    start_time: '09:00',
    duration_minutes: 180,
    sort_order: 10,
  },
  {
    name: 'afternoon',
    aliases: ['afternoon', 'in the afternoon'],
    start_time: '13:00',
    duration_minutes: 240,
    sort_order: 20,
  },
  {
    name: 'evening',
    aliases: ['evening', 'in the evening'],
    start_time: '18:00',
    duration_minutes: 240,
    sort_order: 30,
  },
  {
    name: 'lunch',
    aliases: ['lunch', 'lunchtime', 'lunch time'],
    start_time: '12:00',
    duration_minutes: 60,
    sort_order: 40,
  },
]);

const TIME_ABSTRACTION_FIELDS = `
  id, user_id, name, aliases, start_time, duration_minutes, sort_order,
  is_builtin, is_enabled, created_at, updated_at
`;

function now_iso(now = new Date()) {
  return now.toISOString();
}

function clean_name(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalize_time_abstraction_alias(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function is_valid_hhmm(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '').trim());
}

function normalize_aliases(value, name) {
  const raw_aliases = Array.isArray(value)
    ? value
    : String(value || '').split(',');
  const aliases = raw_aliases
    .map(normalize_time_abstraction_alias)
    .filter(Boolean);
  aliases.unshift(name);
  return [...new Set(aliases)].slice(0, 20);
}

function normalize_duration(value) {
  const duration = Number(value);
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
    throw new Error('Duration must be an integer from 1 to 1440 minutes.');
  }
  return duration;
}

export function normalize_time_abstraction_input(input = {}, current = null) {
  const name = Object.prototype.hasOwnProperty.call(input, 'name')
    ? clean_name(input.name)
    : clean_name(current?.name);
  if (!name) throw new Error('Name is required.');
  if (name.length > 80) throw new Error('Name must be 80 characters or fewer.');

  const aliases = Object.prototype.hasOwnProperty.call(input, 'aliases')
    ? normalize_aliases(input.aliases, name)
    : normalize_aliases(current?.aliases || [], name);
  if (!aliases.length) throw new Error('At least one alias is required.');
  if (aliases.some((alias) => alias.length > 120)) throw new Error('Aliases must be 120 characters or fewer.');

  const start_time = String(input.start_time ?? current?.start_time ?? '').trim();
  if (!is_valid_hhmm(start_time)) throw new Error('Start time must be HH:MM.');

  const duration_minutes = Object.prototype.hasOwnProperty.call(input, 'duration_minutes')
    ? normalize_duration(input.duration_minutes)
    : normalize_duration(current?.duration_minutes);

  const sort_order = Number.isInteger(Number(input.sort_order ?? current?.sort_order))
    ? Number(input.sort_order ?? current?.sort_order)
    : 100;
  const is_enabled = Object.prototype.hasOwnProperty.call(input, 'is_enabled')
    ? (input.is_enabled === true || input.is_enabled === 1 || input.is_enabled === 'true' ? 1 : 0)
    : Number(current?.is_enabled ?? 1);

  return {
    name,
    aliases,
    start_time,
    duration_minutes,
    sort_order,
    is_enabled,
  };
}

export function normalize_time_abstraction(row) {
  if (!row) return null;
  let aliases = [];
  try {
    aliases = JSON.parse(row.aliases || '[]');
  } catch {
    aliases = [];
  }
  aliases = normalize_aliases(aliases, row.name);
  return {
    id: row.id,
    user_id: row.user_id || 'default',
    name: clean_name(row.name),
    aliases,
    start_time: row.start_time,
    duration_minutes: Number(row.duration_minutes),
    sort_order: Number(row.sort_order || 0),
    is_builtin: Number(row.is_builtin || 0) === 1,
    is_enabled: Number(row.is_enabled ?? 1) === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function ensure_builtin_time_abstractions(db, user_id = 'default', now = new Date()) {
  const timestamp = now_iso(now);
  for (const builtin of BUILTIN_TIME_ABSTRACTIONS) {
    const existing = await db.prepare(`
      SELECT ${TIME_ABSTRACTION_FIELDS}
      FROM calendar_time_abstractions
      WHERE user_id = ?1 AND name = ?2
    `).bind(user_id, builtin.name).first();
    if (existing) continue;

    await db.prepare(`
      INSERT INTO calendar_time_abstractions (
        id, user_id, name, aliases, start_time, duration_minutes, sort_order,
        is_builtin, is_enabled, created_at, updated_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, 1, ?8, ?9)
    `).bind(
      crypto.randomUUID(),
      user_id,
      builtin.name,
      JSON.stringify(builtin.aliases),
      builtin.start_time,
      builtin.duration_minutes,
      builtin.sort_order,
      timestamp,
      timestamp,
    ).run();
  }
}

export async function list_time_abstractions(db, user_id = 'default', { include_disabled = true, ensure_builtins = true } = {}) {
  if (ensure_builtins) await ensure_builtin_time_abstractions(db, user_id);
  const clause = include_disabled ? '' : 'AND is_enabled = 1';
  const result = await db.prepare(`
    SELECT ${TIME_ABSTRACTION_FIELDS}
    FROM calendar_time_abstractions
    WHERE user_id = ?1 ${clause}
    ORDER BY sort_order ASC, name ASC
  `).bind(user_id).all();
  return (result.results || []).map(normalize_time_abstraction).filter(Boolean);
}

export async function get_time_abstraction(db, user_id, id) {
  const row = await db.prepare(`
    SELECT ${TIME_ABSTRACTION_FIELDS}
    FROM calendar_time_abstractions
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, id).first();
  return normalize_time_abstraction(row);
}

export async function create_time_abstraction(db, user_id, input, now = new Date()) {
  await ensure_builtin_time_abstractions(db, user_id, now);
  const normalized = normalize_time_abstraction_input(input);
  const timestamp = now_iso(now);
  const row = {
    id: crypto.randomUUID(),
    user_id,
    ...normalized,
    is_builtin: 0,
    created_at: timestamp,
    updated_at: timestamp,
  };
  await db.prepare(`
    INSERT INTO calendar_time_abstractions (
      id, user_id, name, aliases, start_time, duration_minutes, sort_order,
      is_builtin, is_enabled, created_at, updated_at
    )
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?9, ?10)
  `).bind(
    row.id,
    row.user_id,
    row.name,
    JSON.stringify(row.aliases),
    row.start_time,
    row.duration_minutes,
    row.sort_order,
    row.is_enabled,
    row.created_at,
    row.updated_at,
  ).run();
  return get_time_abstraction(db, user_id, row.id);
}

export async function update_time_abstraction(db, user_id, id, updates, now = new Date()) {
  const current = await get_time_abstraction(db, user_id, id);
  if (!current) return null;
  const normalized = normalize_time_abstraction_input(current.is_builtin ? { ...updates, name: current.name } : updates, current);
  const timestamp = now_iso(now);
  await db.prepare(`
    UPDATE calendar_time_abstractions
    SET name = ?3,
        aliases = ?4,
        start_time = ?5,
        duration_minutes = ?6,
        sort_order = ?7,
        is_enabled = ?8,
        updated_at = ?9
    WHERE user_id = ?1 AND id = ?2
  `).bind(
    user_id,
    id,
    normalized.name,
    JSON.stringify(normalized.aliases),
    normalized.start_time,
    normalized.duration_minutes,
    normalized.sort_order,
    normalized.is_enabled,
    timestamp,
  ).run();
  return get_time_abstraction(db, user_id, id);
}

export async function archive_time_abstraction(db, user_id, id, now = new Date()) {
  const current = await get_time_abstraction(db, user_id, id);
  if (!current) return null;
  const timestamp = now_iso(now);
  await db.prepare(`
    UPDATE calendar_time_abstractions
    SET is_enabled = 0,
        updated_at = ?3
    WHERE user_id = ?1 AND id = ?2
  `).bind(user_id, id, timestamp).run();
  return get_time_abstraction(db, user_id, id);
}
