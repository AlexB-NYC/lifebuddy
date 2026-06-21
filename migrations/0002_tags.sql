CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, slug)
);

CREATE TABLE IF NOT EXISTS taggings (
  user_id TEXT NOT NULL DEFAULT 'default',
  tag_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, entity_type, entity_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_tags_user_slug
ON tags (user_id, slug);

CREATE INDEX IF NOT EXISTS idx_taggings_entity
ON taggings (user_id, entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_taggings_tag
ON taggings (user_id, tag_id);
