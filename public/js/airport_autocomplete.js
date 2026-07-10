const AIRPORT_URL = '/data/airports.json';
let airports_promise = null;
let airports_cache = null;

// Keep city/location shortcuts conservative and exact. Values are canonical
// search text, not airport-code selections.
export const AIRPORT_LOCATION_ALIASES = Object.freeze({
  nyc: 'New York',
  la: 'Los Angeles',
  nola: 'New Orleans',
});

const AIRPORT_LOCATION_ALIAS_EXTRA_TERMS = Object.freeze({
  nyc: ['Newark'],
});

export function normalize_airport_search_text(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function airport_label(airport = {}) {
  const code = String(airport.code || '').trim().toUpperCase();
  const location = String(airport.display_location || '').trim();
  return code && location ? `${code} - ${location}` : [code, location].filter(Boolean).join(' - ');
}

export function airport_code_from_label(value, airports = []) {
  const text = String(value || '').trim();
  const prefix = text.match(/^([A-Za-z]{3})\s+-\s+/);
  if (prefix) return prefix[1].toUpperCase();
  const normalized = normalize_airport_search_text(text);
  const found = airports.find((airport) => normalize_airport_search_text(airport_label(airport)) === normalized);
  return found ? String(found.code).toUpperCase() : null;
}

export function resolve_airport_search_query(query) {
  const normalized = normalize_airport_search_text(query);
  return AIRPORT_LOCATION_ALIASES[normalized] || query;
}

export function rank_airport_match(airport, query) {
  const q = normalize_airport_search_text(query);
  if (!q) return null;
  const code = normalize_airport_search_text(airport.code);
  const fields = [airport.display_location, airport.city, airport.name, airport.region, airport.country].map(normalize_airport_search_text).filter(Boolean);
  if (code === q) return 0;
  if (code.startsWith(q)) return 1;
  if (fields.some((field) => field.startsWith(q))) return 2;
  if (fields.some((field) => field.split(' ').some((part) => part.startsWith(q)))) return 3;
  if ([code, ...fields].some((field) => field.includes(q))) return 4;
  return null;
}

export function search_airports(airports = [], query = '', limit = 10) {
  const normalized_query = normalize_airport_search_text(query);
  const exact_code = airports.find((airport) => normalize_airport_search_text(airport.code) === normalized_query);
  const alias_key = exact_code ? '' : normalized_query;
  const search_queries = [exact_code ? query : resolve_airport_search_query(query), ...(AIRPORT_LOCATION_ALIAS_EXTRA_TERMS[alias_key] || [])];
  const seen_codes = new Set();
  return search_queries.flatMap((search_query, query_index) => airports.map((airport, index) => ({ airport, index, query_index, rank: rank_airport_match(airport, search_query) })))
    .filter((item) => item.rank !== null)
    .sort((a, b) => a.query_index - b.query_index || a.rank - b.rank || String(a.airport.code).localeCompare(String(b.airport.code)) || a.index - b.index)
    .filter((item) => {
      const code = String(item.airport.code || '').toUpperCase();
      if (seen_codes.has(code)) return false;
      seen_codes.add(code);
      return true;
    })
    .slice(0, limit)
    .map((item) => item.airport);
}

export function load_airports(fetcher = globalThis.fetch) {
  if (airports_cache) return Promise.resolve(airports_cache);
  if (!airports_promise) {
    airports_promise = fetcher(AIRPORT_URL).then((response) => {
      if (!response?.ok) throw new Error('Airport data unavailable');
      return response.json();
    }).then((data) => {
      airports_cache = Array.isArray(data) ? data : [];
      return airports_cache;
    }).catch((error) => {
      airports_promise = null;
      throw error;
    });
  }
  return airports_promise;
}

export function attach_airport_autocomplete(input, options = {}) {
  if (!input || typeof document === 'undefined') return { destroy() {} };
  if (input.dataset.airportAutocompleteInitialized === 'true') return { destroy() {} };
  input.dataset.airportAutocompleteInitialized = 'true';
  const limit = options.limit || 10;
  const status = options.status || null;
  let airports = [];
  let results = [];
  let active = -1;
  const wrap = document.createElement('div');
  wrap.className = 'airport-autocomplete';
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const list = document.createElement('div');
  list.className = 'airport-autocomplete__list';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  wrap.appendChild(list);
  const select = (airport) => {
    input.value = airport_label(airport);
    input.dataset.airportCode = String(airport.code || '').toUpperCase();
    list.hidden = true;
  };
  const render = () => {
    list.innerHTML = '';
    results.forEach((airport, index) => {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'airport-autocomplete__option';
      if (index === active) option.classList.add('is-active');
      option.setAttribute('role', 'option');
      option.textContent = airport_label(airport);
      option.addEventListener('pointerdown', (event) => { event.preventDefault(); select(airport); });
      list.appendChild(option);
    });
    list.hidden = results.length === 0;
  };
  const refresh = () => { input.dataset.airportCode = airport_code_from_label(input.value, airports) || ''; results = search_airports(airports, input.value, limit); active = -1; render(); };
  input.addEventListener('input', refresh);
  input.addEventListener('focus', refresh);
  input.addEventListener('keydown', (event) => {
    if (list.hidden || !results.length) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); active = (active + 1) % results.length; render(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); active = (active - 1 + results.length) % results.length; render(); }
    else if (event.key === 'Enter') { if (active >= 0) { event.preventDefault(); select(results[active]); } }
    else if (event.key === 'Escape' || event.key === 'Tab') list.hidden = true;
  });
  input.addEventListener('blur', () => { setTimeout(() => { list.hidden = true; }, 120); });
  load_airports(options.fetcher).then((data) => { airports = data; refresh(); }).catch(() => { if (status) status.textContent = 'Airport suggestions unavailable; enter the airport manually.'; });
  return { destroy() { wrap.replaceWith(input); } };
}
