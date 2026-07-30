import { current_user_id } from '../../_lib/auth_repository.mjs';
import { get_app_timezone } from '../../_lib/date_utils.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { parse_journal_input } from '../../_lib/journal_parser.mjs';
import { list_time_abstractions } from '../../_lib/time_abstractions_repository.mjs';

export async function onRequestPost(context) {
  const body = await read_json(context.request);
  const text = String(body?.text || body?.raw_text || '').trim();
  if (!text) return error_response('Text is required.', 400);
  if (text.length > 2000) return error_response('Text is too long.', 400);

  const now = body?.now ? new Date(body.now) : undefined;
  if (body?.now && Number.isNaN(now.getTime())) return error_response('Invalid now value.', 400);

  const time_abstractions = context.env.DB
    ? await list_time_abstractions(context.env.DB, current_user_id(context), { include_disabled: false })
    : undefined;
  let parsed;
  try {
    parsed = parse_journal_input(text, {
      timezone: get_app_timezone(context.env),
      time_abstractions,
      now,
    });
  } catch (error) {
    return error_response(error.message || 'Journal input could not be parsed.', 400);
  }
  return json_response({ success: true, data: parsed, error: null });
}
