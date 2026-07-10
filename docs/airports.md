# Airport autocomplete dataset

LifeBuddy stores a committed airport autocomplete dataset at `public/data/airports.json` so the Calendar travel form can suggest airports without calling an external service at runtime.

## Source and license

- Source: OurAirports `airports.csv`
- Retrieved: 2026-07-10
- URL: https://davidmegginson.github.io/ourairports-data/airports.csv
- License: Public domain, as documented by OurAirports at https://ourairports.com/data/

## Filtering rules

The committed JSON is derived from the source CSV by keeping airports where:

- `type` is `medium_airport` or `large_airport`
- `iata_code` is a valid uppercase three-letter IATA code

The generated records keep only fields needed by the UI: `code`, `display_location`, `city`, `name`, `region`, and `country`. Records are de-duplicated by IATA code and sorted by `code`. A few display labels are shortened for clarity, while preserving the source airport identity, including `ANC - Anchorage`, `ORD - Chicago O'Hare`, and `LGA - New York LaGuardia`.

## Refresh process

To refresh the dataset, download the latest OurAirports `airports.csv`, apply the filtering rules above, verify the resulting JSON remains sorted with unique three-letter codes, and run `npm test`.

## Location aliases

Airport autocomplete supports a small, centralized list of exact location aliases in `public/js/airport_autocomplete.js`. Current aliases are `NYC` for New York-area searches, `LA` for Los Angeles, and `NOLA` for New Orleans. Alias matching is case-insensitive and whitespace-normalized, and exact real IATA-code matches still take priority over alias expansion.
