import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AIRPORT_LOCATION_ALIASES, airport_code_from_label, airport_label, resolve_airport_search_query, search_airports } from '../public/js/airport_autocomplete.js';

const airports = JSON.parse(await readFile(new URL('../public/data/airports.json', import.meta.url), 'utf8'));

test('airport dataset is broad, sorted, unique, and labeled', () => {
  assert.equal(Array.isArray(airports), true);
  assert.ok(airports.length > 100);
  const codes = airports.map((a) => a.code);
  assert.deepEqual(codes, [...codes].sort());
  assert.equal(new Set(codes).size, codes.length);
  for (const airport of airports) {
    assert.match(airport.code, /^[A-Z]{3}$/);
    assert.equal(typeof airport.display_location, 'string');
    assert.equal(airport_label(airport).startsWith(`${airport.code} - `), true);
  }
  for (const code of ['ANC', 'ORD', 'LGA']) assert.ok(codes.includes(code));
});

test('airport search matches code city name accents and prioritizes code', () => {
  assert.equal(search_airports(airports, 'ANC')[0].code, 'ANC');
  assert.equal(search_airports(airports, 'anc')[0].code, 'ANC');
  assert.equal(search_airports(airports, 'OR')[0].code, 'ORD');
  assert.equal(search_airports(airports, 'Chicago')[0].code, 'ORD');
  assert.equal(search_airports(airports, "O'Hare")[0].code, 'ORD');
  assert.equal(search_airports(airports, 'LaGuardia')[0].code, 'LGA');
  assert.equal(search_airports(airports, 'Dusseldorf')[0].code, 'DUS');
  assert.ok(search_airports(airports, 'a', 8).length <= 8);
  assert.equal(airport_code_from_label('LGA - New York LaGuardia', airports), 'LGA');
  assert.equal(airport_code_from_label('Manual Airport', airports), null);
});


test('airport search supports conservative exact city aliases', () => {
  assert.equal(AIRPORT_LOCATION_ALIASES.nyc, 'New York');
  assert.equal(resolve_airport_search_query(' NYC '), 'New York');
  assert.equal(resolve_airport_search_query('nyc'), 'New York');
  assert.equal(resolve_airport_search_query('n y c'), 'n y c');

  const codes = (query, limit) => search_airports(airports, query, limit).map((airport) => airport.code);
  const unique = (list) => new Set(list).size === list.length;

  const nyc = codes('NYC');
  const nyc_lower = codes('nyc');
  const nyc_spaced = codes(' NYC ');
  const new_york = codes('New York');
  assert.deepEqual(nyc.slice(0, new_york.length), new_york);
  assert.deepEqual(nyc_lower.slice(0, new_york.length), new_york);
  assert.deepEqual(nyc_spaced.slice(0, new_york.length), new_york);
  for (const code of ['JFK', 'LGA', 'EWR']) assert.ok(nyc.includes(code), code);
  assert.equal(unique(nyc), true);

  const la = codes('LA');
  assert.deepEqual(la.slice(0, 5), codes('Los Angeles').slice(0, 5));
  assert.ok(la.includes('LAX'));

  const nola = codes('NOLA');
  assert.deepEqual(nola.slice(0, 5), codes('New Orleans').slice(0, 5));
  assert.ok(nola.includes('MSY'));

  assert.ok(codes('NYC', 2).length <= 2);
  assert.equal(codes('LAX')[0], 'LAX');
  assert.notDeepEqual(codes('nol').slice(0, 3), codes('New Orleans').slice(0, 3));
});
