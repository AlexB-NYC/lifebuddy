import { auth_payload, authenticate_request } from '../../_lib/auth_repository.mjs';
import { error_response, json_response } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';

export async function onRequestGet(context) {
  if (!has_db(context.env)) return error_response('Authentication storage is not configured.', 503);
  const auth = context.data?.current_user
    ? { user: context.data.current_user }
    : await authenticate_request(context.env.DB, context.request).catch(() => null);
  if (!auth?.user) return error_response('Authentication required.', 401);
  return json_response({ success: true, data: auth_payload(auth.user), error: null });
}
