import { create_user_file, list_user_files, my_files_limits, usage_payload, user_file_usage } from '../../_lib/files_repository.mjs';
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

function require_current_user_id(context) {
  const user_id = context.data?.current_user?.id;
  if (!user_id) throw new Error('Authentication required.');
  return user_id;
}

async function files_payload(context) {
  const user_id = require_current_user_id(context);
  const limits = my_files_limits(context.env);
  const [files, usage] = await Promise.all([
    list_user_files(context.env.DB, user_id),
    user_file_usage(context.env.DB, user_id),
  ]);
  return {
    files,
    usage: usage_payload(usage, limits),
  };
}

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('File metadata storage is not configured.', 503);
  try {
    return json_response({ success: true, data: await files_payload(context), error: null });
  } catch (error) {
    return error_response(error.message, /Authentication required/i.test(error.message) ? 401 : 400);
  }
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('File metadata storage is not configured.', 503);
  if (!has_bucket(context.env)) return error_response('File storage bucket is not configured.', 503);
  if (!valid_same_origin(context.request)) return error_response('Invalid request origin.', 403);

  try {
    const form = await context.request.formData();
    const file = form.get('file');
    const source = form.get('source') === 'text' ? 'text' : 'upload';
    const user_id = require_current_user_id(context);
    const uploaded = await create_user_file(context.env.DB, context.env.FILE_BUCKET, user_id, file, {
      env: context.env,
      source,
    });
    const usage = await user_file_usage(context.env.DB, user_id);
    return json_response({
      success: true,
      data: {
        file: uploaded,
        usage: usage_payload(usage, my_files_limits(context.env)),
      },
      error: null,
    }, { status: 201 });
  } catch (error) {
    return error_response(error.message, /Authentication required/i.test(error.message) ? 401 : 400);
  }
}
