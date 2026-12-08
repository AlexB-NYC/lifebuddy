import { algebra_chapters } from '../../public/js/mathematics/catalog.js';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escape_html(value) {
  return String(value).replace(/[&<>"']/g, (character) => entities[character]);
}

function page_response(title, body, { forms = false, get_form = false } = {}) {
  const nonce = crypto.randomUUID();
  const script = forms ? '<script type="module" src="/js/reader_access.js"></script>' : '';
  const csp = [
    "default-src 'none'", `style-src 'nonce-${nonce}'`, "base-uri 'none'", "frame-ancestors 'none'",
    forms ? "script-src 'self'; connect-src 'self'; form-action 'self'" : (get_form ? "form-action 'self'" : "form-action 'none'"),
  ].join('; ');
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape_html(title)} · LifeBuddy</title>
<style nonce="${nonce}">
  :root {color-scheme:light dark;font:1rem/1.55 system-ui,sans-serif}
  body {max-width:60rem;margin:0 auto;padding:1.25rem clamp(1rem,4vw,3rem) 4rem}
  h1,h2 {line-height:1.2} h1 {margin:.6rem 0 1.5rem} h2 {margin-top:2rem;font-size:1.3rem}
  header,article {border-bottom:1px solid GrayText} header,article,nav {padding:.75rem 0}
  a {text-underline-offset:.15em} ul {padding-left:1.4rem} li {margin:.35rem 0}
  form {margin:1rem 0} label {display:block;margin:.6rem 0} input,button {font:inherit;padding:.4rem .65rem;max-width:100%;box-sizing:border-box}
  input {display:block} button {cursor:pointer} nav {display:flex;gap:1rem;align-items:center;flex-wrap:wrap}
  dl {margin:.4rem 0} dl div {display:grid;grid-template-columns:minmax(8rem,28%) minmax(0,1fr);gap:.5rem}
  dt {font-weight:600} dd {margin:0;white-space:pre-wrap;overflow-wrap:anywhere} code,output {overflow-wrap:anywhere}
  @media(max-width:32rem){dl div{display:block;margin-bottom:.55rem}}
</style></head><body><header>LifeBuddy · Reader access</header><main><h1>${escape_html(title)}</h1>${body}</main>${script}</body></html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': csp,
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

const sign_out_form = '<form id="reader-sign-out" method="post" action="/reader/sign-out"><button type="submit">Sign out of the reader</button></form>';

export function sign_in_page(stale_session = false) {
  return page_response('Sign in to the reader', `
    <form id="reader-sign-in" method="post" action="/reader/sign-in">
      <label>One-time access code<input type="password" name="code" required autocomplete="off" spellcheck="false" autocapitalize="none"></label>
      <button type="submit">Sign in</button>
    </form>
    ${stale_session ? sign_out_form : ''}
    <p id="status" role="status"></p>
    <noscript>Enable JavaScript to submit your access code.</noscript>`, { forms: true });
}

export function catalog_page(sections) {
  const links = Object.entries(sections).map(([slug, section]) =>
    `<li><a href="/reader/sections/${encodeURIComponent(slug)}">${escape_html(section.label)}</a></li>`);
  const chapters = algebra_chapters.map((chapter) => {
    const name = chapter.pdf_url.split('/').pop();
    return `<li><a href="/reader/references/${encodeURIComponent(name)}">${escape_html(chapter.title)} (PDF)</a></li>`;
  });
  return page_response('Organizer', `<nav aria-label="Organizer sections"><ul>${links.join('')}</ul></nav>
    <h2>Algebra reference chapters</h2><ol>${chapters.join('')}</ol>${sign_out_form}<p id="status" role="status"></p>`, { forms: true });
}

function field_label(key) {
  const words = key.replace(/_/g, ' ');
  return words[0].toUpperCase() + words.slice(1);
}

function field_value(value) {
  if (value === null || value === '' || value === undefined) return '—';
  return escape_html(typeof value === 'object' ? JSON.stringify(value, null, 2) : value);
}

export function section_page(slug, label, rows, page, has_more, date = null) {
  const path = `/reader/sections/${encodeURIComponent(slug)}`;
  const date_query = date ? `&amp;date=${encodeURIComponent(date)}` : '';
  const date_form = date ? `<form method="get" action="${path}"><label>Projection date<input type="date" name="date" value="${escape_html(date)}" required></label><button>Show date</button></form>` : '';
  const previous = page > 1 ? `<a rel="prev" href="${path}?page=${page - 1}${date_query}">Previous page</a>` : '';
  const next = has_more ? `<a rel="next" href="${path}?page=${page + 1}${date_query}">Next page</a>` : '';
  const navigation = `<nav aria-label="Pages">${previous}<span>Page ${page}</span>${next}</nav>`;
  const records = rows.map((row) => {
    const fields = Object.entries(row).map(([key, value]) =>
      `<div><dt>${escape_html(field_label(key))}</dt><dd>${field_value(value)}</dd></div>`);
    const file = slug === 'files' ? `<p><a href="/reader/files/${encodeURIComponent(row.id)}">Download ${escape_html(row.original_filename || row.name || 'file')}</a></p>` : '';
    return `<article><dl>${fields.join('')}</dl>${file}</article>`;
  }).join('');
  return page_response(label, `<a href="/reader">All sections</a>${date_form}${navigation}${records || '<p>No records on this page.</p>'}${rows.length && (has_more || page > 1) ? navigation : ''}`, { get_form: Boolean(date) });
}

function grant_item(grant) {
  let state = 'Awaiting sign-in';
  if (grant.revoked_at) state = 'Revoked';
  else if (Date.parse(grant.expires_at) <= Date.now()) state = 'Expired';
  else if (grant.redeemed_at) state = 'Signed in';
  else if (Date.parse(grant.code_expires_at) <= Date.now()) state = 'Sign-in code expired';
  const live = !grant.revoked_at && Date.parse(grant.expires_at) > Date.now();
  return `<article><h3>${escape_html(grant.label)}</h3><dl><div><dt>Status</dt><dd>${state}</dd></div>
    <div><dt>Issued</dt><dd>${escape_html(grant.created_at)}</dd></div>
    <div><dt>Expires</dt><dd>${escape_html(grant.expires_at)}</dd></div></dl>
    ${live ? `<form data-revoke method="post" action="/api/reader-grants/${encodeURIComponent(grant.id)}/revoke"><button type="submit">Revoke access</button></form>` : ''}</article>`;
}

export function access_page(grants) {
  return page_response('Manage reader access', `<p>Each grant gives one browser read access to your organizer and files until it expires or you revoke it.</p>
    <form id="issue-grant" method="post" action="/api/reader-grants">
      <p>This preview uses your LifeBuddy database. Issuing the first code creates a table there to store reader grants.</p>
      <label>Reader name<input name="label" required value="Kit" maxlength="80"></label>
      <label>Days of access<input type="number" name="days" required min="1" max="30" value="7"></label>
      <button type="submit">Issue access code</button>
    </form>
    <section id="issued-code" hidden aria-labelledby="code-title"><h2 id="code-title">One-time access code</h2>
      <p>In Kit’s browser, open <a href="/reader">the reader sign-in page</a>, take control, and enter this code directly.</p>
      <code id="code-value"></code><p>Enter it before <time id="code-expires"></time>. This page shows it once.</p>
      <button type="button" id="dismiss-code">Done</button>
    </section>
    <p id="status" role="status"></p><noscript>Enable JavaScript to manage grants.</noscript>
    <h2>Issued grants</h2>${grants.length ? grants.map(grant_item).join('') : '<p>No grants issued.</p>'}`, { forms: true });
}
