import { auth_payload, create_session, session_cookie_header, verify_login } from '../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/journal_repository.mjs';

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Authentication storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    const now = new Date();
    const user = await verify_login(context.env.DB, { email: body.email, password: body.password, now });
    const session = await create_session(context.env.DB, user.id, { request: context.request, now });
    return json_response({
      success: true,
      data: auth_payload(user),
      error: null,
    }, {
      headers: { 'Set-Cookie': session_cookie_header(session.token, context.request, session.expires_at) },
    });
  } catch {
    return error_response('Invalid email or password.', 401);
  }
}
