import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { airport_code_from_label, airport_label, search_airports } from '../public/js/airport_autocomplete.js';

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
