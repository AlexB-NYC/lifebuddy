import { error_response, json_response } from '../../_lib/http.mjs';
import { list_platform_logs } from '../../_lib/platform_logger.mjs';

const LEVELS = new Set(['debug', 'info', 'warn', 'error']);
const SOURCES = new Set(['telegram', 'journal', 'finance', 'workout', 'calendar', 'api', 'db']);

function parse_positive_integer(value, { fallback = null, max = null } = {}) {
  if (value == null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return NaN;
  return max ? Math.min(parsed, max) : parsed;
}

export async function onRequestGet(context) {
  if (!context.env?.DB) return error_response('Platform logs storage is not configured.', 503);

  const url = new URL(context.request.url);
  const limit = parse_positive_integer(url.searchParams.get('limit'), { fallback: 200, max: 500 });
  const after_id = parse_positive_integer(url.searchParams.get('after_id'), { fallback: null });
  const source = url.searchParams.get('source')?.trim() || null;
  const level = url.searchParams.get('level')?.trim().toLowerCase() || null;
  const request_id = url.searchParams.get('request_id')?.trim() || null;
  const q = url.searchParams.get('q')?.trim() || null;

  if (Number.isNaN(limit)) return error_response('limit must be a positive integer.', 400);
  if (Number.isNaN(after_id)) return error_response('after_id must be a positive integer.', 400);
  if (source && !SOURCES.has(source)) return error_response('Unsupported log source.', 400);
  if (level && !LEVELS.has(level)) return error_response('Unsupported log level.', 400);

  try {
    const logs = await list_platform_logs(context.env.DB, { limit, after_id, source, level, request_id, q });
    const latest_id = logs.reduce((latest, log) => Math.max(latest, Number(log.id || 0)), after_id || 0);
    return json_response({
      success: true,
      ok: true,
      logs,
      latest_id,
      data: { logs, latest_id },
      error: null,
    });
  } catch (error) {
    return error_response(error.message || 'Could not read platform logs.', 400);
  }
}
