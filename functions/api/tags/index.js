import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { ensure_tags, list_tags } from '../../_lib/tag_repository.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';
import { current_user_id } from '../../_lib/auth_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);
  const tags = await list_tags(context.env.DB, current_user_id(context));
  return json_response({ success: true, data: tags, error: null });
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Journal storage is not configured.', 503);

  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);

  const tags = await ensure_tags(context.env.DB, current_user_id(context), body.tags ?? body.tag_names ?? body.name);
  if (!tags.length) return error_response('Tag name is required.', 400);
  return json_response({ success: true, data: tags[0], error: null }, { status: 201 });
}
