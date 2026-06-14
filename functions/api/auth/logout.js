import { clear_session_cookie_headers, revoke_session_token, session_token_from_request } from '../../_lib/auth_repository.mjs';
import { json_response } from '../../_lib/http.mjs';

export async function onRequestPost(context) {
  if (context.env.DB) {
    await revoke_session_token(context.env.DB, session_token_from_request(context.request)).catch(() => false);
  }
  const headers = new Headers();
  clear_session_cookie_headers(context.request).forEach((cookie) => headers.append('Set-Cookie', cookie));
  return json_response({ success: true, data: { ok: true }, error: null }, { headers });
}
