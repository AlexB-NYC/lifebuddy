import {
  get_active_user_file,
  mark_user_file_deleted,
  my_files_limits,
  safe_header_filename,
  usage_payload,
  user_file_usage,
} from '../../_lib/files_repository.mjs';
import { error_response, json_response } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';

function has_bucket(env = {}) {
  return !!env.FILE_BUCKET;
}

function valid_same_origin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function content_disposition(type, filename) {
  return `${type}; filename="${safe_header_filename(filename)}"`;
}

function inline_csp() {
  return "sandbox; default-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'";
}

function require_current_user_id(context) {
  const user_id = context.data?.current_user?.id;
  if (!user_id) throw new Error('Authentication required.');
  return user_id;
}

async function active_file_or_404(context) {
  const file = await get_active_user_file(context.env.DB, require_current_user_id(context), context.params.id);
  if (!file) throw new Error('File not found.');
  return file;
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('File metadata storage is not configured.', 503);
  if (!has_bucket(context.env)) return error_response('File storage bucket is not configured.', 503);

  try {
    const file = await active_file_or_404(context);
    const object = await context.env.FILE_BUCKET.get(file.storage_key);
    if (!object) return error_response('File not found.', 404);

    const url = new URL(context.request.url);
    const is_inline = url.searchParams.get('disposition') === 'inline';
    const headers = new Headers();
    object.writeHttpMetadata?.(headers);
    headers.set('Content-Type', headers.get('Content-Type') || file.content_type || 'application/octet-stream');
    headers.set('Content-Disposition', content_disposition(is_inline ? 'inline' : 'attachment', file.original_filename));
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    if (is_inline) headers.set('Content-Security-Policy', inline_csp());
    if (object.httpEtag) headers.set('ETag', object.httpEtag);
    if (object.size !== undefined) headers.set('Content-Length', String(object.size));
    return new Response(object.body, { headers });
  } catch (error) {
    return error_response(error.message, /Authentication required/i.test(error.message) ? 401 : /not found/i.test(error.message) ? 404 : 400);
  }
}

export async function onRequestDelete(context) {
  if (!has_db(context.env)) return error_response('File metadata storage is not configured.', 503);
  if (!has_bucket(context.env)) return error_response('File storage bucket is not configured.', 503);
  if (!valid_same_origin(context.request)) return error_response('Invalid request origin.', 403);

  try {
    const user_id = require_current_user_id(context);
    const file = await active_file_or_404(context);
    await context.env.FILE_BUCKET.delete(file.storage_key);
    await mark_user_file_deleted(context.env.DB, user_id, file.id);
    const usage = await user_file_usage(context.env.DB, user_id);
    return json_response({
      success: true,
      data: {
        file: { id: file.id, status: 'deleted' },
        usage: usage_payload(usage, my_files_limits(context.env)),
      },
      error: null,
    });
  } catch (error) {
    return error_response(error.message, /Authentication required/i.test(error.message) ? 401 : /not found/i.test(error.message) ? 404 : 400);
  }
}
