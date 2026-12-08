import { authenticate_request } from './auth_repository.mjs';
import { get_app_timezone, to_local_date_string } from './date_utils.mjs';
import { get_active_user_file, safe_header_filename, storage_key_for } from './files_repository.mjs';
import { is_valid_journal_date } from './journal_repository.mjs';
import { authenticate_reader, handle_reader_grants, handle_reader_revoke, handle_reader_sign_in,
  handle_reader_sign_out, has_reader_cookie } from './reader_grants.mjs';
import { organizer_sections } from './reader_organizer.mjs';
import { personal_sections } from './reader_personal.mjs';
import { access_page, catalog_page, section_page, sign_in_page } from './reader_pages.mjs';
import { algebra_chapters } from '../../public/js/mathematics/catalog.js';

export const reader_sections = Object.freeze({ ...organizer_sections, ...personal_sections });
const script_path = '/js/reader_access.js';

export function is_reader_request(request, path) {
  return has_reader_cookie(request) || path === '/reader' || path.startsWith('/reader/') ||
    path === '/api/reader-grants' || path.startsWith('/api/reader-grants/') || path === script_path;
}

function failure(status, message) {
  return new Response(message, { status, headers: {
    'Cache-Control': 'private, no-store', 'Content-Type': 'text/plain; charset=utf-8',
    'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
  } });
}

// Only internal, audited queries reach this adapter. Additional safeguards prevent
// reused owner helpers from performing lazy initialization or sync writes on reads.
function select_only(db) {
  return { prepare(sql) {
    if (!/^\s*SELECT\b/i.test(sql) || sql.trimEnd().replace(/;$/, '').includes(';')) {
      throw new Error('Reader requires one SELECT.');
    }
    const query = db.prepare(sql);
    const reads = (s) => ({ all: () => s.all(), first: (...args) => s.first(...args) });
    return { ...reads(query), bind: (...args) => reads(query.bind(...args)) };
  } };
}

async function show_section(env, owner_id, url, slug) {
  if (!Object.hasOwn(reader_sections, slug)) return failure(404, 'Section not found.');
  const section = reader_sections[slug];
  const page_text = url.searchParams.get('page') ?? '1';
  if (!/^[1-9]\d{0,8}$/.test(page_text)) return failure(400, 'Invalid page.');
  const page = Number(page_text);
  const date = section.date
    ? url.searchParams.get('date') ?? to_local_date_string(new Date(), get_app_timezone(env)) : null;
  if (section.date && !is_valid_journal_date(date)) return failure(400, 'Use a valid YYYY-MM-DD date.');
  const db = select_only(env.DB);
  let rows;
  if (section.read) {
    rows = await section.read(db, owner_id, url, page, { APP_TIMEZONE: env.APP_TIMEZONE });
  } else {
    // Identifiers and clauses come exclusively from the catalog. Request values are bound.
    const result = await db.prepare(`SELECT ${section.fields} FROM ${section.from}
      WHERE ${section.where} ORDER BY ${section.order} LIMIT 51 OFFSET ?2`)
      .bind(owner_id, (page - 1) * 50).all();
    rows = result.results;
  }
  const visible = rows.slice(0, 50);
  return section_page(slug, section.label, section.map_rows ? section.map_rows(visible) : visible, page, rows.length > 50, date);
}

async function download_file(env, owner_id, file_id) {
  const file = await get_active_user_file(select_only(env.DB), owner_id, file_id);
  if (!file || file.storage_key !== storage_key_for({
    user_id: owner_id, file_id: file.id, safe_filename: file.safe_filename,
  })) return failure(404, 'File not found.');
  if (!env.FILE_BUCKET) return failure(503, 'File storage is unavailable.');
  const object = await env.FILE_BUCKET.get(file.storage_key);
  if (!object) return failure(404, 'File not found.');
  const name = safe_header_filename(file.original_filename);
  // User uploads are downloads even if the stored MIME type describes executable content.
  return new Response(object.body, { headers: {
    'Content-Disposition': `attachment; filename="${name.replace(/[^\x20-\x7E]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16))}`,
    'Content-Type': 'application/octet-stream', 'Content-Security-Policy': "sandbox; default-src 'none'",
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
  } });
}

async function show_reference(context, name) {
  const path = algebra_chapters.find((chapter) => chapter.pdf_url.split('/').pop() === name)?.pdf_url;
  if (!path) return failure(404, 'Chapter not found.');
  const asset = await context.env.ASSETS.fetch(new Request(new URL(path, context.request.url)));
  if (!asset.ok || !asset.headers.get('content-type')?.toLowerCase().startsWith('application/pdf')) {
    return failure(404, 'Chapter not found.');
  }
  return new Response(asset.body, { headers: {
    'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'",
  } });
}

async function owner_access(request, db, url) {
  if (has_reader_cookie(request)) return failure(403, 'Owner sign-in required in a separate browser.');
  const auth = await authenticate_request(db, request);
  if (!auth?.user) {
    if (url.pathname === '/reader/access' && request.method === 'GET') return Response.redirect(new URL('/login', url), 302);
    return failure(401, 'Owner sign-in required.');
  }
  const owner_id = auth.user.id;
  if (url.pathname === '/api/reader-grants') return handle_reader_grants(request, db, owner_id);
  const revoke = url.pathname.match(/^\/api\/reader-grants\/([\w-]+)\/revoke$/);
  if (revoke) return handle_reader_revoke(request, db, owner_id, revoke[1]);
  if (url.pathname !== '/reader/access') return failure(404, 'Route not found.');
  if (request.method !== 'GET') return failure(405, 'GET required.');
  const listing = await handle_reader_grants(request, db, owner_id);
  if (!listing.ok) return listing;
  return access_page((await listing.json()).data);
}

async function dispatch(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  if (env.READER_PREVIEW !== '1') return failure(404, 'Route not found.');
  if (path === script_path && request.method === 'GET') return context.next();
  if (path === '/reader/sign-out') return handle_reader_sign_out(request);
  if (path !== '/reader' && !path.startsWith('/reader/') && !path.startsWith('/api/reader-grants')) {
    return failure(403, 'The reader can only open its organizer views.');
  }
  if (!env.DB) return failure(503, 'Reader storage is unavailable.');
  if (path === '/reader/access' || path.startsWith('/api/reader-grants')) return owner_access(request, env.DB, url);
  if (path === '/reader/sign-in') return handle_reader_sign_in(request, env.DB);
  if (request.method !== 'GET') return failure(405, 'GET required.');

  const reader = await authenticate_reader(request, env.DB);
  if (path === '/reader' || path === '/reader/') return reader ? catalog_page(reader_sections) : sign_in_page(has_reader_cookie(request));
  if (!reader) return failure(401, 'Reader sign-in required.');
  const section = path.match(/^\/reader\/sections\/([a-z0-9-]+)$/);
  if (section) return show_section(env, reader.user_id, url, section[1]);
  const file = path.match(/^\/reader\/files\/([\w-]+)$/);
  if (file) return download_file(env, reader.user_id, file[1]);
  const reference = path.match(/^\/reader\/references\/([a-z0-9_]+\.pdf)$/);
  if (reference) return show_reference(context, reference[1]);
  return failure(404, 'Route not found.');
}

export async function handle_reader_request(context) {
  try { return await dispatch(context); }
  catch { return failure(503, 'The requested reader view is unavailable.'); }
}
