import { handle_reader_request, is_reader_request } from './_lib/reader_router.mjs';
import { authenticate_request } from './_lib/auth_repository.mjs';
import { error_response } from './_lib/http.mjs';
import { has_db } from './_lib/journal_repository.mjs';

const PUBLIC_PREFIXES = [
  '/api/telegram/webhook',
  '/css/',
];

const PUBLIC_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/signup',
  '/login',
  '/login.html',
  '/js/api.js',
  '/js/auth.js',
  '/favicon.ico',
]);

const LOGIN_PATHS = new Set(['/login', '/login.html']);

function is_public_path(pathname) {
  return PUBLIC_PATHS.has(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function is_api_path(pathname) {
  return pathname.startsWith('/api/');
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const pathname = url.pathname;
  if (is_reader_request(context.request, pathname)) return handle_reader_request(context);
  if (is_public_path(pathname)) {
    if (LOGIN_PATHS.has(pathname) && has_db(context.env)) {
      const auth = await authenticate_request(context.env.DB, context.request).catch(() => null);
      if (auth?.user) return Response.redirect(new URL('/', context.request.url), 302);
    }
    return context.next();
  }

  if (!has_db(context.env)) {
    if (is_api_path(pathname)) return error_response('Authentication storage is not configured.', 503);
    return context.next();
  }

  const auth = await authenticate_request(context.env.DB, context.request).catch(() => null);
  if (auth?.user) {
    context.data = context.data || {};
    context.data.current_user = auth.user;
    context.data.current_session = auth.session;
    return context.next();
  }

  if (is_api_path(pathname)) return error_response('Authentication required.', 401);
  return Response.redirect(new URL('/login', context.request.url), 302);
}
