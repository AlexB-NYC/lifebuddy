function clean_spaces(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

export function normalize_tag_name(raw_tag, options = {}) {
  let name = clean_spaces(raw_tag)
    .replace(/^#/, '')
    .replace(/^["'`]+|["'`]+$/g, '');
  if (options.strip_trailing_project) {
    name = name
      .replace(/[,.;:!?]+$/g, '')
      .replace(/\s+project\s*$/i, '')
      .replace(/[,.;:!?]+$/g, '');
  }
  name = clean_spaces(name);
  return name || null;
}

export function slugify_tag_name(name) {
  return clean_spaces(name)
    .toLowerCase()
    .replace(/^#/, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parse_tag_names(value, options = {}) {
  if (value === undefined || value === null) return [];
  const raw_values = Array.isArray(value) ? value : [value];
  const raw_tags = raw_values.flatMap((raw_value) => String(raw_value).split(','));
  const seen = new Set();
  const tags = [];

  for (const raw_tag of raw_tags) {
    const name = normalize_tag_name(raw_tag, options);
    if (!name) continue;
    const slug = slugify_tag_name(name);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    tags.push(name);
  }

  return tags;
}

async function find_existing_tag(db, user_id, name, slug) {
  const tag = await db.prepare(`
    SELECT id, user_id, name, slug, created_at, updated_at
    FROM tags
    WHERE user_id = ?1 AND lower(name) = lower(?2)
    ORDER BY created_at ASC, id ASC
    LIMIT 1
  `).bind(user_id, name).first();
  if (tag) return tag;

  return db.prepare(`
    SELECT id, user_id, name, slug, created_at, updated_at
    FROM tags
    WHERE user_id = ?1 AND slug = ?2
    ORDER BY created_at ASC, id ASC
    LIMIT 1
  `).bind(user_id, slug).first();
}

export async function ensure_tags(db, user_id, tag_names) {
  const normalized = parse_tag_names(tag_names);
  const now = new Date().toISOString();
  const tags = [];

  for (const name of normalized) {
    const slug = slugify_tag_name(name);
    // Prefer an existing row with the same display name ignoring case so
    // incoming casing does not create duplicate tags or rename canonical tags.
    // If legacy duplicates differ only by case, choose the oldest/lowest id.
    let tag = await find_existing_tag(db, user_id, name, slug);

    if (!tag) {
      await db.prepare(`
        INSERT OR IGNORE INTO tags (id, user_id, name, slug, created_at, updated_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      `).bind(crypto.randomUUID(), user_id, name, slug, now, now).run();

      tag = await find_existing_tag(db, user_id, name, slug);
    }

    if (tag) tags.push(tag);
  }

  return tags;
}

export async function set_entity_tags(db, user_id, entity_type, entity_id, tag_names) {
  const tags = await ensure_tags(db, user_id, tag_names);
  const now = new Date().toISOString();

  await db.prepare(`
    DELETE FROM taggings
    WHERE user_id = ?1 AND entity_type = ?2 AND entity_id = ?3
  `).bind(user_id, entity_type, entity_id).run();

  for (const tag of tags) {
    await db.prepare(`
      INSERT OR IGNORE INTO taggings (user_id, tag_id, entity_type, entity_id, created_at)
      VALUES (?1, ?2, ?3, ?4, ?5)
    `).bind(user_id, tag.id, entity_type, entity_id, now).run();
  }

  return tags;
}

// Stay comfortably below D1's ?1 through ?100 numbered-variable ceiling.
const TAG_ENTITY_QUERY_BATCH_SIZE = 50;

export async function get_tags_for_entities(db, user_id, entity_type, entity_ids) {
  const ids = [...new Set((entity_ids || []).filter(Boolean))];
  const tag_map = Object.fromEntries(ids.map((id) => [id, []]));
  if (!ids.length) return tag_map;

  for (let offset = 0; offset < ids.length; offset += TAG_ENTITY_QUERY_BATCH_SIZE) {
    const batch = ids.slice(offset, offset + TAG_ENTITY_QUERY_BATCH_SIZE);
    const placeholders = batch.map((_, index) => `?${index + 3}`).join(', ');
    const result = await db.prepare(`
      SELECT tg.entity_id, t.id, t.name, t.slug
      FROM taggings tg
      JOIN tags t ON t.id = tg.tag_id AND t.user_id = tg.user_id
      WHERE tg.user_id = ?1
        AND tg.entity_type = ?2
        AND tg.entity_id IN (${placeholders})
      ORDER BY lower(t.name), t.name
    `).bind(user_id, entity_type, ...batch).all();

    for (const row of result.results || []) {
      if (!tag_map[row.entity_id]) tag_map[row.entity_id] = [];
      tag_map[row.entity_id].push({
        id: row.id,
        name: row.name,
        slug: row.slug,
      });
    }
  }

  return tag_map;
}

export async function list_tags(db, user_id) {
  const result = await db.prepare(`
    SELECT id, name, slug
    FROM tags
    WHERE user_id = ?1
    ORDER BY lower(name), name
  `).bind(user_id).all();

  return result.results || [];
}
