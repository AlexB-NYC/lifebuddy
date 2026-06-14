import { auth_payload, create_session, create_telegram_link_code, create_user_with_password, session_cookie_header, telegram_setup_payload } from '../../_lib/auth_repository.mjs';
import { error_response, json_response, read_json } from '../../_lib/http.mjs';
import { has_db } from '../../_lib/todo_repository.mjs';

function validate_password_confirmation(body = {}) {
  if (!Object.hasOwn(body, 'password_confirm')) throw new Error('Password confirmation is required.');
  if (String(body.password || '') !== String(body.password_confirm || '')) throw new Error('Passwords do not match.');
}

export async function onRequestPost(context) {
  if (!has_db(context.env)) return error_response('Authentication storage is not configured.', 503);
  const body = await read_json(context.request);
  if (!body) return error_response('Invalid request payload.', 400);
  try {
    validate_password_confirmation(body);
    const now = new Date();
    const user = await create_user_with_password(context.env.DB, {
      email: body.email,
      password: body.password,
      default_user_id: context.env.DEFAULT_USER_ID || 'default',
      iterations: context.env.AUTH_PBKDF2_ITERATIONS ? Number(context.env.AUTH_PBKDF2_ITERATIONS) : undefined,
      now,
    });
    const session = await create_session(context.env.DB, user.id, { request: context.request, now });
    const telegram = await create_telegram_link_code(context.env.DB, user.id, now);
    return json_response({
      success: true,
      data: {
        ...auth_payload(user),
        telegram_setup: telegram_setup_payload({ ...telegram, env: context.env }),
      },
      error: null,
    }, {
      status: 201,
      headers: { 'Set-Cookie': session_cookie_header(session.token, context.request, session.expires_at) },
    });
  } catch (error) {
    return error_response(error.message, 400);
  }
}
