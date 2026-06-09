import { get_app_timezone } from '../../_lib/date_utils.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { parse_todo_input } from '../../_lib/todo_parser.mjs';

export async function onRequestPost(context) {
  const body = await read_json(context.request);
  const text = String(body?.text || body?.raw_text || '').trim();
  if (!text) return error_response('Text is required.', 400);
  if (text.length > 2000) return error_response('Text is too long.', 400);

  const now = body?.now ? new Date(body.now) : undefined;
  if (body?.now && Number.isNaN(now.getTime())) return error_response('Invalid now value.', 400);

  const parsed = parse_todo_input(text, {
    timezone: get_app_timezone(context.env),
    now,
  });
  return json_response({ success: true, data: parsed, error: null });
}
