const US_TIMEZONE_OPTIONS = [
  { key: 'eastern', label: 'Eastern', timezone: 'America/New_York', aliases: ['eastern', 'et', 'est', 'edt'] },
  { key: 'central', label: 'Central', timezone: 'America/Chicago', aliases: ['central', 'ct', 'cst', 'cdt'] },
  { key: 'mountain', label: 'Mountain', timezone: 'America/Denver', aliases: ['mountain', 'mt', 'mst', 'mdt'] },
  { key: 'arizona', label: 'Arizona', timezone: 'America/Phoenix', aliases: ['arizona', 'az', 'phoenix'] },
  { key: 'pacific', label: 'Pacific', timezone: 'America/Los_Angeles', aliases: ['pacific', 'pt', 'pst', 'pdt'] },
  { key: 'alaska', label: 'Alaska', timezone: 'America/Anchorage', aliases: ['alaska', 'ak', 'akst', 'akdt', 'anchorage'] },
  { key: 'hawaii', label: 'Hawaii', timezone: 'Pacific/Honolulu', aliases: ['hawaii', 'hi', 'hst', 'honolulu'] },
  { key: 'atlantic', label: 'Atlantic / Puerto Rico', timezone: 'America/Puerto_Rico', aliases: ['atlantic', 'ast', 'puerto rico', 'pr'] },
];

const AMBIGUOUS_REGION_OPTIONS = {
  us: US_TIMEZONE_OPTIONS,
  canada: [
    { key: 'newfoundland', label: 'Newfoundland', timezone: 'America/St_Johns', aliases: ['newfoundland', 'nt'] },
    { key: 'atlantic', label: 'Atlantic', timezone: 'America/Halifax', aliases: ['atlantic', 'at'] },
    { key: 'eastern', label: 'Eastern', timezone: 'America/Toronto', aliases: ['eastern', 'et'] },
    { key: 'central', label: 'Central', timezone: 'America/Winnipeg', aliases: ['central', 'ct'] },
    { key: 'mountain', label: 'Mountain', timezone: 'America/Edmonton', aliases: ['mountain', 'mt'] },
    { key: 'pacific', label: 'Pacific', timezone: 'America/Vancouver', aliases: ['pacific', 'pt'] },
  ],
  australia: [
    { key: 'western', label: 'Western', timezone: 'Australia/Perth', aliases: ['western', 'perth', 'awst'] },
    { key: 'central', label: 'Central', timezone: 'Australia/Adelaide', aliases: ['central', 'adelaide', 'acst', 'acdt'] },
    { key: 'eastern', label: 'Eastern', timezone: 'Australia/Sydney', aliases: ['eastern', 'sydney', 'melbourne', 'aest', 'aedt'] },
  ],
  brazil: [
    { key: 'acre', label: 'Acre', timezone: 'America/Rio_Branco', aliases: ['acre'] },
    { key: 'amazon', label: 'Amazon', timezone: 'America/Manaus', aliases: ['amazon', 'manaus'] },
    { key: 'brasilia', label: 'Brasilia', timezone: 'America/Sao_Paulo', aliases: ['brasilia', 'sao paulo', 'rio'] },
  ],
  mexico: [
    { key: 'pacific', label: 'Pacific', timezone: 'America/Mazatlan', aliases: ['pacific', 'mazatlan'] },
    { key: 'central', label: 'Central', timezone: 'America/Mexico_City', aliases: ['central', 'mexico city'] },
    { key: 'eastern', label: 'Eastern', timezone: 'America/Cancun', aliases: ['eastern', 'cancun'] },
  ],
  russia: [
    { key: 'moscow', label: 'Moscow', timezone: 'Europe/Moscow', aliases: ['moscow'] },
    { key: 'yekaterinburg', label: 'Yekaterinburg', timezone: 'Asia/Yekaterinburg', aliases: ['yekaterinburg'] },
    { key: 'novosibirsk', label: 'Novosibirsk', timezone: 'Asia/Novosibirsk', aliases: ['novosibirsk'] },
    { key: 'vladivostok', label: 'Vladivostok', timezone: 'Asia/Vladivostok', aliases: ['vladivostok'] },
  ],
  indonesia: [
    { key: 'western', label: 'Western Indonesia', timezone: 'Asia/Jakarta', aliases: ['western', 'jakarta'] },
    { key: 'central', label: 'Central Indonesia', timezone: 'Asia/Makassar', aliases: ['central', 'bali', 'makassar'] },
    { key: 'eastern', label: 'Eastern Indonesia', timezone: 'Asia/Jayapura', aliases: ['eastern', 'jayapura'] },
  ],
  greenland: [
    { key: 'nuuk', label: 'Nuuk', timezone: 'America/Nuuk', aliases: ['nuuk'] },
    { key: 'danmarkshavn', label: 'Danmarkshavn', timezone: 'America/Danmarkshavn', aliases: ['danmarkshavn'] },
    { key: 'scoresbysund', label: 'Scoresbysund', timezone: 'America/Scoresbysund', aliases: ['scoresbysund'] },
  ],
};

const DIRECT_ENTRIES = [
  {
    label: 'Eastern',
    timezone: 'America/New_York',
    aliases: ['eastern', 'et', 'est', 'edt', 'new york', 'ny', 'nyc', 'washington dc', 'district of columbia', 'dc'],
  },
  {
    label: 'Central',
    timezone: 'America/Chicago',
    aliases: ['central', 'ct', 'cst', 'cdt', 'chicago', 'houston', 'dallas', 'austin', 'san antonio', 'new orleans'],
  },
  {
    label: 'Mountain',
    timezone: 'America/Denver',
    aliases: ['mountain', 'mt', 'mst', 'mdt', 'denver', 'salt lake city', 'boise', 'albuquerque'],
  },
  {
    label: 'Arizona',
    timezone: 'America/Phoenix',
    aliases: ['arizona', 'az', 'phoenix', 'scottsdale', 'tucson', 'mesa'],
  },
  {
    label: 'Pacific',
    timezone: 'America/Los_Angeles',
    aliases: ['pacific', 'pt', 'pst', 'pdt', 'los angeles', 'la', 'san francisco', 'san diego', 'san jose', 'seattle', 'portland', 'las vegas'],
  },
  {
    label: 'Alaska',
    timezone: 'America/Anchorage',
    aliases: ['alaska', 'ak', 'akst', 'akdt', 'anchorage', 'juneau', 'fairbanks'],
  },
  {
    label: 'Hawaii',
    timezone: 'Pacific/Honolulu',
    aliases: ['hawaii', 'hi', 'hst', 'honolulu'],
  },
  {
    label: 'Atlantic / Puerto Rico',
    timezone: 'America/Puerto_Rico',
    aliases: ['atlantic', 'ast', 'puerto rico', 'pr', 'san juan'],
  },
  {
    label: 'UTC',
    timezone: 'UTC',
    aliases: ['utc', 'gmt', 'zulu'],
  },
  {
    label: 'UK',
    timezone: 'Europe/London',
    aliases: ['uk', 'united kingdom', 'britain', 'great britain', 'england', 'london', 'edinburgh', 'cardiff', 'belfast'],
  },
  {
    label: 'UAE',
    timezone: 'Asia/Dubai',
    aliases: ['uae', 'united arab emirates', 'dubai', 'abu dhabi'],
  },
  {
    label: 'Japan',
    timezone: 'Asia/Tokyo',
    aliases: ['japan', 'jp', 'tokyo', 'osaka', 'kyoto'],
  },
  {
    label: 'South Korea',
    timezone: 'Asia/Seoul',
    aliases: ['south korea', 'korea', 'kr', 'seoul'],
  },
  {
    label: 'Thailand',
    timezone: 'Asia/Bangkok',
    aliases: ['thailand', 'thai', 'th', 'bangkok'],
  },
  {
    label: 'Vietnam',
    timezone: 'Asia/Ho_Chi_Minh',
    aliases: ['vietnam', 'vn', 'hanoi', 'ho chi minh city', 'saigon'],
  },
  {
    label: 'China',
    timezone: 'Asia/Shanghai',
    aliases: ['china', 'cn', 'beijing', 'shanghai', 'shenzhen', 'guangzhou'],
  },
  {
    label: 'Hong Kong',
    timezone: 'Asia/Hong_Kong',
    aliases: ['hong kong', 'hk'],
  },
  {
    label: 'Singapore',
    timezone: 'Asia/Singapore',
    aliases: ['singapore', 'sg'],
  },
  {
    label: 'New Zealand',
    timezone: 'Pacific/Auckland',
    aliases: ['new zealand', 'nz', 'auckland', 'wellington'],
  },
  {
    label: 'France',
    timezone: 'Europe/Paris',
    aliases: ['france', 'paris'],
  },
  {
    label: 'Germany',
    timezone: 'Europe/Berlin',
    aliases: ['germany', 'berlin', 'munich'],
  },
  {
    label: 'Italy',
    timezone: 'Europe/Rome',
    aliases: ['italy', 'rome', 'milan'],
  },
  {
    label: 'Spain',
    timezone: 'Europe/Madrid',
    aliases: ['spain', 'madrid', 'barcelona'],
  },
  {
    label: 'Netherlands',
    timezone: 'Europe/Amsterdam',
    aliases: ['netherlands', 'holland', 'amsterdam'],
  },
  {
    label: 'Turkey',
    timezone: 'Europe/Istanbul',
    aliases: ['turkey', 'turkiye', 'istanbul', 'ankara'],
  },
  {
    label: 'Egypt',
    timezone: 'Africa/Cairo',
    aliases: ['egypt', 'cairo'],
  },
  {
    label: 'South Africa',
    timezone: 'Africa/Johannesburg',
    aliases: ['south africa', 'johannesburg', 'cape town', 'pretoria'],
  },
  {
    label: 'Nigeria',
    timezone: 'Africa/Lagos',
    aliases: ['nigeria', 'lagos', 'abuja'],
  },
  {
    label: 'Kenya',
    timezone: 'Africa/Nairobi',
    aliases: ['kenya', 'nairobi'],
  },
  {
    label: 'Argentina',
    timezone: 'America/Argentina/Buenos_Aires',
    aliases: ['argentina', 'buenos aires'],
  },
  {
    label: 'Toronto',
    timezone: 'America/Toronto',
    aliases: ['toronto', 'ottawa', 'montreal'],
  },
  {
    label: 'Vancouver',
    timezone: 'America/Vancouver',
    aliases: ['vancouver'],
  },
  {
    label: 'Sydney',
    timezone: 'Australia/Sydney',
    aliases: ['sydney', 'melbourne', 'canberra'],
  },
  {
    label: 'Perth',
    timezone: 'Australia/Perth',
    aliases: ['perth'],
  },
  {
    label: 'Adelaide',
    timezone: 'Australia/Adelaide',
    aliases: ['adelaide'],
  },
  {
    label: 'Mexico City',
    timezone: 'America/Mexico_City',
    aliases: ['mexico city'],
  },
  {
    label: 'Sao Paulo',
    timezone: 'America/Sao_Paulo',
    aliases: ['sao paulo', 'rio de janeiro', 'brasilia'],
  },
];

const STATE_TIMEZONES = [
  ['alabama', 'al', 'America/Chicago'], ['alaska', 'ak', 'America/Anchorage'],
  ['arizona', 'az', 'America/Phoenix'], ['arkansas', 'ar', 'America/Chicago'],
  ['california', 'ca', 'America/Los_Angeles'], ['colorado', 'co', 'America/Denver'],
  ['connecticut', 'ct', 'America/New_York'], ['delaware', 'de', 'America/New_York'],
  ['florida', 'fl', 'America/New_York'], ['georgia', 'ga', 'America/New_York'],
  ['hawaii', 'hi', 'Pacific/Honolulu'], ['idaho', 'id', 'America/Boise'],
  ['illinois', 'il', 'America/Chicago'], ['indiana', 'in', 'America/Indiana/Indianapolis'],
  ['iowa', 'ia', 'America/Chicago'], ['kansas', 'ks', 'America/Chicago'],
  ['kentucky', 'ky', 'America/New_York'], ['louisiana', 'la', 'America/Chicago'],
  ['maine', 'me', 'America/New_York'], ['maryland', 'md', 'America/New_York'],
  ['massachusetts', 'ma', 'America/New_York'], ['michigan', 'mi', 'America/Detroit'],
  ['minnesota', 'mn', 'America/Chicago'], ['mississippi', 'ms', 'America/Chicago'],
  ['missouri', 'mo', 'America/Chicago'], ['montana', 'mt', 'America/Denver'],
  ['nebraska', 'ne', 'America/Chicago'], ['nevada', 'nv', 'America/Los_Angeles'],
  ['new hampshire', 'nh', 'America/New_York'], ['new jersey', 'nj', 'America/New_York'],
  ['new mexico', 'nm', 'America/Denver'], ['new york', 'ny', 'America/New_York'],
  ['north carolina', 'nc', 'America/New_York'], ['north dakota', 'nd', 'America/Chicago'],
  ['ohio', 'oh', 'America/New_York'], ['oklahoma', 'ok', 'America/Chicago'],
  ['oregon', 'or', 'America/Los_Angeles'], ['pennsylvania', 'pa', 'America/New_York'],
  ['rhode island', 'ri', 'America/New_York'], ['south carolina', 'sc', 'America/New_York'],
  ['south dakota', 'sd', 'America/Chicago'], ['tennessee', 'tn', 'America/Chicago'],
  ['texas', 'tx', 'America/Chicago'], ['utah', 'ut', 'America/Denver'],
  ['vermont', 'vt', 'America/New_York'], ['virginia', 'va', 'America/New_York'],
  ['washington', 'wa', 'America/Los_Angeles'], ['west virginia', 'wv', 'America/New_York'],
  ['wisconsin', 'wi', 'America/Chicago'], ['wyoming', 'wy', 'America/Denver'],
  ['district of columbia', 'dc', 'America/New_York'],
  ['puerto rico', 'pr', 'America/Puerto_Rico'],
  ['us virgin islands', 'vi', 'America/St_Thomas'],
  ['virgin islands', 'vi', 'America/St_Thomas'],
  ['guam', 'gu', 'Pacific/Guam'],
  ['american samoa', 'as', 'Pacific/Pago_Pago'],
  ['northern mariana islands', 'mp', 'Pacific/Saipan'],
];

const COUNTRY_DIRECT_TIMEZONES = [
  ['afghanistan', 'Asia/Kabul'], ['albania', 'Europe/Tirane'], ['algeria', 'Africa/Algiers'],
  ['andorra', 'Europe/Andorra'], ['angola', 'Africa/Luanda'], ['antigua and barbuda', 'America/Antigua'],
  ['armenia', 'Asia/Yerevan'], ['austria', 'Europe/Vienna'], ['azerbaijan', 'Asia/Baku'],
  ['bahamas', 'America/Nassau'], ['bahrain', 'Asia/Bahrain'], ['bangladesh', 'Asia/Dhaka'],
  ['barbados', 'America/Barbados'], ['belarus', 'Europe/Minsk'], ['belgium', 'Europe/Brussels'],
  ['belize', 'America/Belize'], ['benin', 'Africa/Porto-Novo'], ['bhutan', 'Asia/Thimphu'],
  ['bolivia', 'America/La_Paz'], ['bosnia and herzegovina', 'Europe/Sarajevo'], ['botswana', 'Africa/Gaborone'],
  ['brunei', 'Asia/Brunei'], ['bulgaria', 'Europe/Sofia'], ['burkina faso', 'Africa/Ouagadougou'],
  ['burundi', 'Africa/Bujumbura'], ['cambodia', 'Asia/Phnom_Penh'], ['cameroon', 'Africa/Douala'],
  ['cape verde', 'Atlantic/Cape_Verde'], ['central african republic', 'Africa/Bangui'], ['chad', 'Africa/Ndjamena'],
  ['colombia', 'America/Bogota'], ['comoros', 'Indian/Comoro'], ['costa rica', 'America/Costa_Rica'],
  ['croatia', 'Europe/Zagreb'], ['cuba', 'America/Havana'], ['cyprus', 'Asia/Nicosia'],
  ['czech republic', 'Europe/Prague'], ['czechia', 'Europe/Prague'], ['denmark', 'Europe/Copenhagen'],
  ['djibouti', 'Africa/Djibouti'], ['dominica', 'America/Dominica'], ['dominican republic', 'America/Santo_Domingo'],
  ['ecuador', 'America/Guayaquil'], ['el salvador', 'America/El_Salvador'], ['equatorial guinea', 'Africa/Malabo'],
  ['eritrea', 'Africa/Asmara'], ['estonia', 'Europe/Tallinn'], ['eswatini', 'Africa/Mbabane'],
  ['ethiopia', 'Africa/Addis_Ababa'], ['fiji', 'Pacific/Fiji'], ['finland', 'Europe/Helsinki'],
  ['gabon', 'Africa/Libreville'], ['gambia', 'Africa/Banjul'], ['georgia country', 'Asia/Tbilisi'],
  ['ghana', 'Africa/Accra'], ['greece', 'Europe/Athens'], ['grenada', 'America/Grenada'],
  ['guatemala', 'America/Guatemala'], ['guinea', 'Africa/Conakry'], ['guinea-bissau', 'Africa/Bissau'],
  ['guyana', 'America/Guyana'], ['haiti', 'America/Port-au-Prince'], ['honduras', 'America/Tegucigalpa'],
  ['hungary', 'Europe/Budapest'], ['iceland', 'Atlantic/Reykjavik'], ['india', 'Asia/Kolkata'],
  ['iran', 'Asia/Tehran'], ['iraq', 'Asia/Baghdad'], ['ireland', 'Europe/Dublin'],
  ['israel', 'Asia/Jerusalem'], ['jamaica', 'America/Jamaica'], ['jordan', 'Asia/Amman'],
  ['kazakhstan', 'Asia/Almaty'], ['kiribati', 'Pacific/Tarawa'], ['kuwait', 'Asia/Kuwait'],
  ['kyrgyzstan', 'Asia/Bishkek'], ['laos', 'Asia/Vientiane'], ['latvia', 'Europe/Riga'],
  ['lebanon', 'Asia/Beirut'], ['lesotho', 'Africa/Maseru'], ['liberia', 'Africa/Monrovia'],
  ['libya', 'Africa/Tripoli'], ['liechtenstein', 'Europe/Vaduz'], ['lithuania', 'Europe/Vilnius'],
  ['luxembourg', 'Europe/Luxembourg'], ['madagascar', 'Indian/Antananarivo'], ['malawi', 'Africa/Blantyre'],
  ['malaysia', 'Asia/Kuala_Lumpur'], ['maldives', 'Indian/Maldives'], ['mali', 'Africa/Bamako'],
  ['malta', 'Europe/Malta'], ['mauritania', 'Africa/Nouakchott'], ['mauritius', 'Indian/Mauritius'],
  ['moldova', 'Europe/Chisinau'], ['monaco', 'Europe/Monaco'], ['mongolia', 'Asia/Ulaanbaatar'],
  ['montenegro', 'Europe/Podgorica'], ['morocco', 'Africa/Casablanca'], ['mozambique', 'Africa/Maputo'],
  ['myanmar', 'Asia/Yangon'], ['namibia', 'Africa/Windhoek'], ['nepal', 'Asia/Kathmandu'],
  ['nicaragua', 'America/Managua'], ['niger', 'Africa/Niamey'], ['north korea', 'Asia/Pyongyang'],
  ['north macedonia', 'Europe/Skopje'], ['norway', 'Europe/Oslo'], ['oman', 'Asia/Muscat'],
  ['pakistan', 'Asia/Karachi'], ['palestine', 'Asia/Gaza'], ['panama', 'America/Panama'],
  ['papua new guinea', 'Pacific/Port_Moresby'], ['paraguay', 'America/Asuncion'], ['peru', 'America/Lima'],
  ['philippines', 'Asia/Manila'], ['poland', 'Europe/Warsaw'], ['portugal', 'Europe/Lisbon'],
  ['qatar', 'Asia/Qatar'], ['romania', 'Europe/Bucharest'], ['rwanda', 'Africa/Kigali'],
  ['saudi arabia', 'Asia/Riyadh'], ['senegal', 'Africa/Dakar'], ['serbia', 'Europe/Belgrade'],
  ['seychelles', 'Indian/Mahe'], ['sierra leone', 'Africa/Freetown'], ['slovakia', 'Europe/Bratislava'],
  ['slovenia', 'Europe/Ljubljana'], ['somalia', 'Africa/Mogadishu'], ['sri lanka', 'Asia/Colombo'],
  ['sudan', 'Africa/Khartoum'], ['suriname', 'America/Paramaribo'], ['sweden', 'Europe/Stockholm'],
  ['switzerland', 'Europe/Zurich'], ['syria', 'Asia/Damascus'], ['taiwan', 'Asia/Taipei'],
  ['tajikistan', 'Asia/Dushanbe'], ['tanzania', 'Africa/Dar_es_Salaam'], ['togo', 'Africa/Lome'],
  ['trinidad and tobago', 'America/Port_of_Spain'], ['tunisia', 'Africa/Tunis'], ['turkmenistan', 'Asia/Ashgabat'],
  ['uganda', 'Africa/Kampala'], ['ukraine', 'Europe/Kyiv'], ['uruguay', 'America/Montevideo'],
  ['uzbekistan', 'Asia/Tashkent'], ['vatican city', 'Europe/Vatican'], ['venezuela', 'America/Caracas'],
  ['yemen', 'Asia/Aden'], ['zambia', 'Africa/Lusaka'], ['zimbabwe', 'Africa/Harare'],
];

const AMBIGUOUS_ENTRIES = [
  { label: 'United States', aliases: ['us', 'usa', 'u.s.', 'u.s.a.', 'united states', 'united states of america', 'america'], options: AMBIGUOUS_REGION_OPTIONS.us },
  { label: 'Canada', aliases: ['canada'], options: AMBIGUOUS_REGION_OPTIONS.canada },
  { label: 'Australia', aliases: ['australia', 'au'], options: AMBIGUOUS_REGION_OPTIONS.australia },
  { label: 'Brazil', aliases: ['brazil'], options: AMBIGUOUS_REGION_OPTIONS.brazil },
  { label: 'Mexico', aliases: ['mexico'], options: AMBIGUOUS_REGION_OPTIONS.mexico },
  { label: 'Russia', aliases: ['russia'], options: AMBIGUOUS_REGION_OPTIONS.russia },
  { label: 'Indonesia', aliases: ['indonesia'], options: AMBIGUOUS_REGION_OPTIONS.indonesia },
  { label: 'Greenland', aliases: ['greenland'], options: AMBIGUOUS_REGION_OPTIONS.greenland },
];

function normalize_lookup_key(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+time$/i, '')
    .trim();
}

function entry(label, timezone, aliases) {
  return { label, timezone, aliases };
}

const direct_entries = [
  ...DIRECT_ENTRIES,
  ...STATE_TIMEZONES.map(([name, abbreviation, timezone]) => entry(name, timezone, [name, abbreviation])),
  ...COUNTRY_DIRECT_TIMEZONES.map(([name, timezone]) => entry(name, timezone, [name])),
];

const lookup_map = new Map();
const ambiguous_map = new Map();

for (const item of direct_entries) {
  for (const alias of item.aliases) {
    lookup_map.set(normalize_lookup_key(alias), {
      status: 'resolved',
      label: item.label,
      timezone: item.timezone,
      alias: normalize_lookup_key(alias),
    });
  }
}

for (const item of AMBIGUOUS_ENTRIES) {
  for (const alias of item.aliases) {
    ambiguous_map.set(normalize_lookup_key(alias), {
      status: 'ambiguous',
      label: item.label,
      alias: normalize_lookup_key(alias),
      options: item.options,
    });
  }
}

const all_aliases = [...new Set([...lookup_map.keys(), ...ambiguous_map.keys()])]
  .sort((left, right) => right.length - left.length);

const unsafe_short_aliases = new Set(['as', 'hi', 'in', 'me', 'ok', 'or']);

function escape_regex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalize_time_zone_alias(input) {
  const key = normalize_lookup_key(input);
  const resolved = lookup_map.get(key);
  return resolved?.timezone || null;
}

export function lookup_time_zone_phrase(raw_phrase) {
  const key = normalize_lookup_key(raw_phrase);
  if (lookup_map.has(key)) return lookup_map.get(key);
  if (ambiguous_map.has(key)) return ambiguous_map.get(key);
  return null;
}

function date_prefix_length(suffix) {
  const weekday = '(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)';
  const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const patterns = [
    new RegExp(`^[\\s,]*(?:(?:on|by)\\s+)?(?:(?:this|next)\\s+)?${weekday}(?:\\s+(?:morning|afternoon|evening|tonight))?[\\s,]*`, 'i'),
    /^[\s,]*(?:today|tomorrow|tonight)[\s,]*/i,
    new RegExp(`^[\\s,]*(?:(?:on|by)\\s+)?${month}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?[\\s,]*`, 'i'),
    /^[\s,]*(?:(?:on|by)\s+)?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?[\s,]*/i,
    /^[\s,]*(?:(?:on|by)\s+)?\d{4}-\d{2}-\d{2}[\s,]*/i,
  ];
  for (const pattern of patterns) {
    const match = suffix.match(pattern);
    if (match) return match[0].length;
  }
  return 0;
}

export function find_time_zone_suffix(input, start_index, options = {}) {
  const suffix = input.slice(start_index);
  const offset = date_prefix_length(suffix);
  const search = suffix.slice(offset);

  for (const alias of all_aliases) {
    const pattern = new RegExp(`^[\\s,]*(?:the\\s+)?(${escape_regex(alias)})(?:\\s+time)?\\b`, 'i');
    const match = search.match(pattern);
    if (!match) continue;

    const matched_alias = normalize_lookup_key(match[1]);
    if (unsafe_short_aliases.has(matched_alias) && !/\btime\b/i.test(match[0])) continue;

    const lookup = lookup_time_zone_phrase(match[1]);
    if (!lookup) continue;
    const raw = suffix.slice(0, offset + match[0].length);
    if (lookup.status === 'ambiguous' && options.resolved_time_zone) {
      return {
        timezone: options.resolved_time_zone,
        lookup: { ...lookup, status: 'resolved', timezone: options.resolved_time_zone, resolved_from_ambiguous: true },
        raw,
        alias: match[1],
        end_index: start_index + raw.length,
      };
    }

    return {
      timezone: lookup.status === 'resolved' ? lookup.timezone : null,
      lookup,
      raw,
      alias: match[1],
      end_index: start_index + raw.length,
    };
  }

  return null;
}

export function is_ambiguous_time_zone_phrase(input) {
  return lookup_time_zone_phrase(input)?.status === 'ambiguous';
}

export function format_time_zone_clarification(options = []) {
  const choices = options.map((option, index) => `${index + 1} - ${option.label} (${option.timezone})`);
  return ['Which time zone?', ...choices].join('\n');
}

export function select_time_zone_option_reply(text, options = []) {
  const normalized = normalize_lookup_key(text);
  if (!normalized) return null;

  const numeric = normalized.match(/^\d+/);
  if (numeric) {
    const selected = options[Number(numeric[0]) - 1];
    if (selected) return selected;
  }

  const exact = options.find((option) => normalize_lookup_key(option.label) === normalized || option.timezone.toLowerCase() === normalized);
  if (exact) return exact;

  const alias_match = options.find((option) => (option.aliases || []).some((alias) => normalize_lookup_key(alias) === normalized));
  if (alias_match) return alias_match;

  const first = normalized.charAt(0);
  const first_matches = options.filter((option) => normalize_lookup_key(option.label).startsWith(first));
  if (first_matches.length === 1) return first_matches[0];

  return null;
}
