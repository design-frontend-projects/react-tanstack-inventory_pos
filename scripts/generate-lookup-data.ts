/*
 * Generates the global ISO reference datasets consumed by `prisma/seed.ts`.
 *
 *   pnpm tsx scripts/generate-lookup-data.ts
 *
 * Run MANUALLY, never from the build or `pnpm smoke`. The generated JSON is
 * committed; the `world-countries` / `currency-codes` / `@vvo/tzdb` packages
 * stay devDependencies and are never imported from `src/**`. Committing the
 * output rather than the dependency keeps the seed hermetic — a package bump
 * cannot silently change 250 country names between environments — and makes
 * the data reviewable in a PR diff.
 *
 * Emits (all deterministic — nothing here reads the clock):
 *   prisma/data/countries.json
 *   prisma/data/currencies.json
 *   prisma/data/timezones.json
 *
 * `prisma/data/languages.json` and `prisma/data/geo-*.json` are hand-curated
 * and committed directly; they have no upstream package to derive from.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import countryCodes from 'currency-codes'
import worldCountries from 'world-countries'
import { getTimeZones } from '@vvo/tzdb'

const DATA_DIR = fileURLToPath(new URL('../prisma/data/', import.meta.url))

// --- curated overlays --------------------------------------------------------

// ISO 639-3 (as world-countries reports) -> ISO 639-1, for `defaultLocale`.
// Only the languages we can actually name; anything else leaves the column null
// rather than inventing a locale tag.
const LOCALE_BY_ISO3: Record<string, string> = {
  afr: 'af', amh: 'am', ara: 'ar', aze: 'az', bel: 'be', ben: 'bn', bos: 'bs',
  bul: 'bg', cat: 'ca', ces: 'cs', dan: 'da', deu: 'de', div: 'dv', dzo: 'dz',
  ell: 'el', eng: 'en', est: 'et', fao: 'fo', fas: 'fa', fij: 'fj', fin: 'fi',
  fra: 'fr', gle: 'ga', glv: 'gv', grn: 'gn', hat: 'ht', heb: 'he', hin: 'hi',
  hrv: 'hr', hun: 'hu', hye: 'hy', ind: 'id', isl: 'is', ita: 'it', jpn: 'ja',
  kal: 'kl', kat: 'ka', kaz: 'kk', khm: 'km', kin: 'rw', kir: 'ky', kon: 'kg',
  kor: 'ko', lao: 'lo', lat: 'la', lav: 'lv', lin: 'ln', lit: 'lt', ltz: 'lb',
  mah: 'mh', mkd: 'mk', mlg: 'mg', mlt: 'mt', mon: 'mn', mri: 'mi', msa: 'ms',
  mya: 'my', nau: 'na', nep: 'ne', nld: 'nl', nno: 'nn', nob: 'nb', nor: 'no',
  nya: 'ny', pol: 'pl', por: 'pt', pus: 'ps', que: 'qu', roh: 'rm', ron: 'ro',
  run: 'rn', rus: 'ru', sag: 'sg', sin: 'si', slk: 'sk', slv: 'sl', smo: 'sm',
  sna: 'sn', som: 'so', sot: 'st', spa: 'es', sqi: 'sq', srp: 'sr', ssw: 'ss',
  swa: 'sw', swe: 'sv', tam: 'ta', tet: 'tet', tgk: 'tg', tha: 'th', tir: 'ti',
  ton: 'to', tsn: 'tn', tso: 'ts', tuk: 'tk', tur: 'tr', ukr: 'uk', urd: 'ur',
  uzb: 'uz', ven: 've', vie: 'vi', xho: 'xh', zho: 'zh', zul: 'zu',
}

// Arabic currency names. Curated for the currencies an Arabic-locale tenant is
// realistically going to see; the rest fall back to the English name at render
// time (see mergeLookupValues rule 6).
const CURRENCY_NAME_AR: Record<string, string> = {
  AED: 'درهم إماراتي', BHD: 'دينار بحريني', CAD: 'دولار كندي', CHF: 'فرنك سويسري',
  CNY: 'يوان صيني', DZD: 'دينار جزائري', EGP: 'جنيه مصري', EUR: 'يورو',
  GBP: 'جنيه إسترليني', IQD: 'دينار عراقي', JOD: 'دينار أردني', JPY: 'ين ياباني',
  KWD: 'دينار كويتي', LBP: 'ليرة لبنانية', LYD: 'دينار ليبي', MAD: 'درهم مغربي',
  MRU: 'أوقية موريتانية', OMR: 'ريال عماني', QAR: 'ريال قطري', SAR: 'ريال سعودي',
  SDG: 'جنيه سوداني', SOS: 'شلن صومالي', SYP: 'ليرة سورية', TND: 'دينار تونسي',
  TRY: 'ليرة تركية', USD: 'دولار أمريكي', YER: 'ريال يمني',
}

// Native symbols where the ISO/world-countries symbol is ambiguous or ASCII.
const CURRENCY_SYMBOL_NATIVE: Record<string, string> = {
  AED: 'د.إ', BHD: 'ب.د', DZD: 'د.ج', EGP: 'ج.م', IQD: 'ع.د', JOD: 'د.ا',
  KWD: 'د.ك', LBP: 'ل.ل', LYD: 'ل.د', MAD: 'د.م.', OMR: 'ر.ع.', QAR: 'ر.ق',
  SAR: 'ر.س', SDG: 'ج.س', SYP: 'ل.س', TND: 'د.ت', YER: 'ر.ي',
}

// Currencies pinned to the top of every picker.
const CURRENCY_PRIORITY = [
  'USD', 'EUR', 'SAR', 'AED', 'EGP', 'GBP', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD',
]

// Countries pinned to the top of every picker (the app ships en + ar).
const COUNTRY_PRIORITY = [
  'EG', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'LB', 'IQ', 'US', 'GB',
]

// --- helpers -----------------------------------------------------------------

function priorityOrder(codes: ReadonlyArray<string>, code: string): number {
  const index = codes.indexOf(code)
  return index === -1 ? 1000 + index : index
}

function callingCode(idd: { root?: string; suffixes?: Array<string> }): string | null {
  if (!idd.root) return null
  const suffixes = idd.suffixes ?? []
  // Countries like the US have dozens of area-code suffixes; the root alone is
  // the dial prefix a phone input actually needs.
  return suffixes.length === 1 ? `${idd.root}${suffixes[0]}` : idd.root
}

function writeJson(file: string, rows: ReadonlyArray<unknown>): void {
  writeFileSync(`${DATA_DIR}${file}`, `${JSON.stringify(rows, null, 2)}\n`, 'utf8')
  process.stdout.write(`${file.padEnd(20)} ${String(rows.length).padStart(4)} rows\n`)
}

// --- timezones ---------------------------------------------------------------

// `includeUtc` adds the plain "UTC" zone, which is the app-wide default.
// `currentTimeOffsetInMinutes` is deliberately NOT recorded: it depends on when
// the generator runs, which would make the committed file non-deterministic.
const zones = getTimeZones({ includeUtc: true })

const timezones = zones
  .map((zone) => ({
    ianaName: zone.name,
    name: zone.alternativeName || zone.name,
    nameAr: null,
    abbreviation: zone.abbreviation || null,
    countryCode: zone.countryCode || null,
    utcOffsetMinutes: zone.rawOffsetInMinutes,
    dstOffsetMinutes: null,
    isDeprecated: false,
    sortOrder: 0,
  }))
  .sort((a, b) =>
    a.utcOffsetMinutes - b.utcOffsetMinutes || a.ianaName.localeCompare(b.ianaName),
  )
  .map((zone, index) => ({ ...zone, sortOrder: index }))

// Primary zone per country, for `LkpCountry.defaultTimezone`. Prefer the zone
// whose mainCities list the capital; otherwise the first zone by raw offset.
const timezoneByCountry = new Map<string, string>()
for (const zone of zones) {
  if (!zone.countryCode || timezoneByCountry.has(zone.countryCode)) continue
  timezoneByCountry.set(zone.countryCode, zone.name)
}
for (const country of worldCountries) {
  const capital = country.capital[0]
  if (!capital) continue
  const match = zones.find(
    (zone) => zone.countryCode === country.cca2 && zone.mainCities.includes(capital),
  )
  if (match) timezoneByCountry.set(country.cca2, match.name)
}

// --- currencies --------------------------------------------------------------

// world-countries carries a symbol per currency; currency-codes carries the
// official name and the ISO minor-unit count. Neither alone is enough.
const symbolByCurrency = new Map<string, string>()
for (const country of worldCountries) {
  for (const [code, meta] of Object.entries(country.currencies)) {
    if (meta.symbol && !symbolByCurrency.has(code)) symbolByCurrency.set(code, meta.symbol)
  }
}

const currencies = countryCodes
  .codes()
  .map((code) => {
    const entry = countryCodes.code(code)
    return {
      code,
      numericCode: entry?.number ?? null,
      name: entry?.currency ?? code,
      nameAr: CURRENCY_NAME_AR[code] ?? null,
      symbol: symbolByCurrency.get(code) ?? null,
      symbolNative: CURRENCY_SYMBOL_NATIVE[code] ?? null,
      // ISO 4217 "digits" is the minor-unit count. JPY/KWD are why this is not
      // hardcoded to 2 anywhere in the app.
      decimalPlaces: entry?.digits ?? 2,
      isCrypto: false,
      sortOrder: 0,
    }
  })
  .sort(
    (a, b) =>
      priorityOrder(CURRENCY_PRIORITY, a.code) - priorityOrder(CURRENCY_PRIORITY, b.code) ||
      a.code.localeCompare(b.code),
  )
  .map((currency, index) => ({ ...currency, sortOrder: index }))

const currencyCodeSet = new Set(currencies.map((currency) => currency.code))

// --- countries ---------------------------------------------------------------

const countries = worldCountries
  .map((country) => {
    const currency = Object.keys(country.currencies).find((code) =>
      currencyCodeSet.has(code),
    )
    const language = Object.keys(country.languages)[0]

    return {
      code: country.cca2,
      alpha3Code: country.cca3,
      numericCode: country.ccn3 || null,
      name: country.name.common,
      nameAr: country.translations.ara.common,
      officialName: country.name.official,
      callingCode: callingCode(country.idd),
      defaultCurrency: currency ?? null,
      defaultTimezone: timezoneByCountry.get(country.cca2) ?? null,
      defaultLocale: language ? (LOCALE_BY_ISO3[language] as string | undefined) ?? null : null,
      region: country.region || null,
      subregion: country.subregion || null,
      flagEmoji: country.flag || null,
      sortOrder: 0,
    }
  })
  .sort(
    (a, b) =>
      priorityOrder(COUNTRY_PRIORITY, a.code) - priorityOrder(COUNTRY_PRIORITY, b.code) ||
      a.name.localeCompare(b.name),
  )
  .map((country, index) => ({ ...country, sortOrder: index }))

// --- emit --------------------------------------------------------------------

mkdirSync(DATA_DIR, { recursive: true })
writeJson('currencies.json', currencies)
writeJson('countries.json', countries)
writeJson('timezones.json', timezones)
