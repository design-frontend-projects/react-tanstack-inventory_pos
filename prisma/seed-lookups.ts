import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { LOOKUP_TYPE_DEFINITIONS } from '#/features/lookups/lookup-catalog'
import { ENUM_LABEL_MIRRORS } from '#/features/lookups/lookup-enum-mirrors'
import { LOOKUP_VALUE_DEFINITIONS } from '#/features/lookups/lookup-values'
import { prisma } from '#/server/db/client'
import * as typeRepo from '#/server/repos/lkp-type-repo'
import * as valueRepo from '#/server/repos/lkp-value-repo'

// Seeds the global reference catalog (spec 011): ISO currencies / countries /
// timezones / languages, the EG/SA/AE geography set, and every lookup type with
// its system values.
//
// Idempotent throughout: re-running refreshes labels and adds anything new
// without duplicating a row, which is what makes `pnpm db:seed` safe to run
// twice in the verification pass.
//
// The JSON lives under prisma/data/** and is read with node:fs rather than
// imported — tsconfig has no `resolveJsonModule`, and keeping the data outside
// src/** guarantees it can never reach the client bundle.

const DATA_DIR = new URL('./data/', import.meta.url)

function loadJson<T>(file: string): T {
  return JSON.parse(readFileSync(fileURLToPath(new URL(file, DATA_DIR)), 'utf8')) as T
}

// Only writes rows whose presentation fields actually changed.
//
// The naive version issued one updateMany per row — ~800 sequential round-trips
// that the Supabase pooler reaps mid-run (P2028). Diffing first means a re-seed
// on unchanged data performs zero writes, which is what makes the idempotency
// check both fast and safe.
//
// Deliberately untyped over the Prisma row shape: a generic inferred from a
// nested `select` result is enough extra inference to blow tsc's heap on this
// project. Callers reduce both sides to a `key -> fingerprint` map instead.
type Fingerprints = Map<string, string>

function fingerprintsOf(
  // `object` rather than `Record<string, unknown>`: the seed interfaces have no
  // index signature, and widening them just to satisfy one helper would weaken
  // every field they describe.
  rows: ReadonlyArray<object>,
  key: string,
  fields: ReadonlyArray<string>,
): Fingerprints {
  return new Map(
    rows.map((row) => {
      const record = row as Record<string, unknown>
      return [
        String(record[key]),
        fields.map((field) => JSON.stringify(record[field] ?? null)).join(''),
      ]
    }),
  )
}

// Keys present in `next` whose fingerprint differs from `current`.
function changedKeys(next: Fingerprints, current: Fingerprints): Array<string> {
  return [...next.entries()]
    .filter(([key, value]) => current.has(key) && current.get(key) !== value)
    .map(([key]) => key)
}

interface CurrencySeed {
  code: string
  numericCode: string | null
  name: string
  nameAr: string | null
  symbol: string | null
  symbolNative: string | null
  decimalPlaces: number
  isCrypto: boolean
  sortOrder: number
}

interface CountrySeed {
  code: string
  alpha3Code: string
  numericCode: string | null
  name: string
  nameAr: string | null
  officialName: string | null
  callingCode: string | null
  defaultCurrency: string | null
  defaultTimezone: string | null
  defaultLocale: string | null
  region: string | null
  subregion: string | null
  flagEmoji: string | null
  sortOrder: number
}

interface TimezoneSeed {
  ianaName: string
  name: string
  nameAr: string | null
  abbreviation: string | null
  countryCode: string | null
  utcOffsetMinutes: number
  dstOffsetMinutes: number | null
  isDeprecated: boolean
  sortOrder: number
}

interface LanguageSeed {
  code: string
  code3: string | null
  name: string
  nameAr: string | null
  nativeName: string | null
  direction: string
  isAppLocale: boolean
  sortOrder: number
}

interface GeoSeed {
  countryCode: string
  stateType: string
  states: Array<{
    code: string
    name: string
    nameAr: string | null
    cities: Array<{
      code: string
      name: string
      nameAr: string | null
      isCapital?: boolean
      areas: Array<{ code: string; name: string; nameAr: string | null }>
    }>
  }>
}

export async function seedLookupCurrencies(): Promise<void> {
  const rows = loadJson<Array<CurrencySeed>>('currencies.json')

  await prisma.lkpCurrency.createMany({
    data: rows.map((row) => ({ ...row })),
    skipDuplicates: true,
  })

  // Refresh presentation fields so a translation or symbol fix lands on re-seed.
  const current = await prisma.lkpCurrency.findMany({
    select: {
      code: true,
      name: true,
      nameAr: true,
      symbol: true,
      symbolNative: true,
      decimalPlaces: true,
      sortOrder: true,
    },
  })

  const changed = new Set(
    changedKeys(
      fingerprintsOf(rows, 'code', ['name', 'nameAr', 'symbol', 'symbolNative', 'decimalPlaces', 'sortOrder']),
      fingerprintsOf(current, 'code', ['name', 'nameAr', 'symbol', 'symbolNative', 'decimalPlaces', 'sortOrder']),
    ),
  )

  for (const row of rows.filter((seed) => changed.has(seed.code))) {
    await prisma.lkpCurrency.updateMany({
      where: { code: row.code },
      data: {
        name: row.name,
        nameAr: row.nameAr,
        symbol: row.symbol,
        symbolNative: row.symbolNative,
        decimalPlaces: row.decimalPlaces,
        sortOrder: row.sortOrder,
      },
    })
  }
}

export async function seedLookupCountries(): Promise<void> {
  const rows = loadJson<Array<CountrySeed>>('countries.json')

  await prisma.lkpCountry.createMany({
    data: rows.map((row) => ({ ...row })),
    skipDuplicates: true,
  })

  // Link each country to its currency row once both catalogs exist.
  const currencies = await prisma.lkpCurrency.findMany({ select: { id: true, code: true } })
  const currencyIdByCode = new Map(currencies.map((row) => [row.code, row.id]))

  const current = await prisma.lkpCountry.findMany({
    select: {
      code: true,
      name: true,
      nameAr: true,
      officialName: true,
      callingCode: true,
      currencyId: true,
      defaultCurrency: true,
      defaultTimezone: true,
      defaultLocale: true,
      region: true,
      subregion: true,
      flagEmoji: true,
      sortOrder: true,
    },
  })

  const currencyIdFor = (code: string | null) =>
    code ? (currencyIdByCode.get(code) ?? null) : null

  const FIELDS = [
    'name',
    'nameAr',
    'officialName',
    'callingCode',
    'currencyId',
    'defaultCurrency',
    'defaultTimezone',
    'defaultLocale',
    'region',
    'subregion',
    'flagEmoji',
    'sortOrder',
  ]

  const changed = new Set(
    changedKeys(
      // `currencyId` is derived from the currency catalog, so it is projected
      // onto the seed rows before fingerprinting.
      fingerprintsOf(
        rows.map((row) => ({ ...row, currencyId: currencyIdFor(row.defaultCurrency) })),
        'code',
        FIELDS,
      ),
      fingerprintsOf(current, 'code', FIELDS),
    ),
  )

  for (const row of rows.filter((seed) => changed.has(seed.code))) {
    await prisma.lkpCountry.updateMany({
      where: { code: row.code },
      data: {
        name: row.name,
        nameAr: row.nameAr,
        officialName: row.officialName,
        callingCode: row.callingCode,
        currencyId: currencyIdFor(row.defaultCurrency),
        defaultCurrency: row.defaultCurrency,
        defaultTimezone: row.defaultTimezone,
        defaultLocale: row.defaultLocale,
        region: row.region,
        subregion: row.subregion,
        flagEmoji: row.flagEmoji,
        sortOrder: row.sortOrder,
      },
    })
  }
}

export async function seedLookupTimezones(): Promise<void> {
  const rows = loadJson<Array<TimezoneSeed>>('timezones.json')

  await prisma.lkpTimezone.createMany({
    data: rows.map((row) => ({ ...row })),
    skipDuplicates: true,
  })

  const current = await prisma.lkpTimezone.findMany({
    select: {
      ianaName: true,
      name: true,
      abbreviation: true,
      countryCode: true,
      utcOffsetMinutes: true,
      sortOrder: true,
    },
  })

  const changed = new Set(
    changedKeys(
      fingerprintsOf(rows, 'ianaName', ['name', 'abbreviation', 'countryCode', 'utcOffsetMinutes', 'sortOrder']),
      fingerprintsOf(current, 'ianaName', ['name', 'abbreviation', 'countryCode', 'utcOffsetMinutes', 'sortOrder']),
    ),
  )

  for (const row of rows.filter((seed) => changed.has(seed.ianaName))) {
    await prisma.lkpTimezone.updateMany({
      where: { ianaName: row.ianaName },
      data: {
        name: row.name,
        abbreviation: row.abbreviation,
        countryCode: row.countryCode,
        utcOffsetMinutes: row.utcOffsetMinutes,
        sortOrder: row.sortOrder,
      },
    })
  }
}

export async function seedLookupLanguages(): Promise<void> {
  const rows = loadJson<Array<LanguageSeed>>('languages.json')

  await prisma.lkpLanguage.createMany({
    data: rows.map((row) => ({ ...row })),
    skipDuplicates: true,
  })

  const current = await prisma.lkpLanguage.findMany({
    select: {
      code: true,
      name: true,
      nameAr: true,
      nativeName: true,
      direction: true,
      isAppLocale: true,
      sortOrder: true,
    },
  })

  const changed = new Set(
    changedKeys(
      fingerprintsOf(rows, 'code', ['name', 'nameAr', 'nativeName', 'direction', 'isAppLocale', 'sortOrder']),
      fingerprintsOf(current, 'code', ['name', 'nameAr', 'nativeName', 'direction', 'isAppLocale', 'sortOrder']),
    ),
  )

  for (const row of rows.filter((seed) => changed.has(seed.code))) {
    await prisma.lkpLanguage.updateMany({
      where: { code: row.code },
      data: {
        name: row.name,
        nameAr: row.nameAr,
        nativeName: row.nativeName,
        direction: row.direction,
        isAppLocale: row.isAppLocale,
        sortOrder: row.sortOrder,
      },
    })
  }
}

// EG / SA / AE only. The rest of the world is added by the platform owner
// through the CSV import on /platform/geography — shipping 150k cities would
// bloat the repo for data almost no tenant needs.
export async function seedLookupGeography(): Promise<void> {
  for (const file of ['geo-eg.json', 'geo-sa.json', 'geo-ae.json']) {
    const seed = loadJson<GeoSeed>(file)
    const country = await prisma.lkpCountry.findUnique({
      where: { code: seed.countryCode },
      select: { id: true, code: true },
    })

    if (!country) {
      throw new Error(`Country ${seed.countryCode} missing — seed countries first.`)
    }

    for (const [stateIndex, state] of seed.states.entries()) {
      const existingState = await prisma.lkpState.findFirst({
        where: { tenantId: null, countryId: country.id, code: state.code },
        select: { id: true },
      })

      const stateId =
        existingState?.id ??
        (
          await prisma.lkpState.create({
            data: {
              tenantId: null,
              countryId: country.id,
              countryCode: country.code,
              code: state.code,
              name: state.name,
              nameAr: state.nameAr,
              type: seed.stateType,
              sortOrder: stateIndex,
            },
            select: { id: true },
          })
        ).id

      if (existingState) {
        await prisma.lkpState.update({
          where: { id: stateId },
          data: { name: state.name, nameAr: state.nameAr, sortOrder: stateIndex },
        })
      }

      for (const [cityIndex, city] of state.cities.entries()) {
        const existingCity = await prisma.lkpCity.findFirst({
          where: { tenantId: null, countryId: country.id, code: city.code },
          select: { id: true },
        })

        const cityId =
          existingCity?.id ??
          (
            await prisma.lkpCity.create({
              data: {
                tenantId: null,
                countryId: country.id,
                countryCode: country.code,
                stateId,
                code: city.code,
                name: city.name,
                nameAr: city.nameAr,
                isCapital: city.isCapital ?? false,
                sortOrder: cityIndex,
              },
              select: { id: true },
            })
          ).id

        if (existingCity) {
          await prisma.lkpCity.update({
            where: { id: cityId },
            data: {
              stateId,
              name: city.name,
              nameAr: city.nameAr,
              isCapital: city.isCapital ?? false,
              sortOrder: cityIndex,
            },
          })
        }

        if (city.areas.length === 0) continue

        const existingAreas = await prisma.lkpArea.findMany({
          where: { tenantId: null, cityId, deletedAt: null },
          select: { id: true, code: true },
        })
        const areaIdByCode = new Map(existingAreas.map((row) => [row.code, row.id]))

        const missing = city.areas.filter((area) => !areaIdByCode.has(area.code))
        if (missing.length > 0) {
          await prisma.lkpArea.createMany({
            data: missing.map((area, index) => ({
              tenantId: null,
              cityId,
              code: area.code,
              name: area.name,
              nameAr: area.nameAr,
              sortOrder: city.areas.findIndex((row) => row.code === area.code) || index,
            })),
            skipDuplicates: true,
          })
        }

        for (const [areaIndex, area] of city.areas.entries()) {
          const areaId = areaIdByCode.get(area.code)
          if (!areaId) continue
          await prisma.lkpArea.update({
            where: { id: areaId },
            data: { name: area.name, nameAr: area.nameAr, sortOrder: areaIndex },
          })
        }
      }
    }
  }
}

export async function seedLookupTypes(): Promise<void> {
  for (const [index, definition] of LOOKUP_TYPE_DEFINITIONS.entries()) {
    await typeRepo.upsertSystemLookupType({
      code: definition.code,
      name: definition.name,
      nameAr: definition.nameAr,
      description: definition.description,
      moduleKey: definition.moduleKey,
      sourceKind: definition.sourceKind,
      sourceRef: definition.sourceRef,
      isLocked: definition.isLocked,
      isHierarchical: definition.isHierarchical,
      allowTenantValues: definition.allowTenantValues,
      allowHide: definition.allowHide,
      allowRename: definition.allowRename,
      isSystem: true,
      icon: definition.icon,
      sortOrder: index,
      isActive: true,
    })
  }
}

async function loadSystemTypeIdByCode(): Promise<Map<string, string>> {
  const rows = await prisma.lkpLookupType.findMany({
    where: { tenantId: null, deletedAt: null },
    select: { id: true, code: true },
  })

  return new Map(rows.map((row) => [row.code, row.id]))
}

// OPEN types: the seeded starting set a tenant can extend or hide.
export async function seedLookupValues(): Promise<void> {
  const typeIdByCode = await loadSystemTypeIdByCode()
  const orderByType = new Map<string, number>()

  const rows = LOOKUP_VALUE_DEFINITIONS.flatMap((definition) => {
    const typeId = typeIdByCode.get(definition.typeCode)
    if (!typeId) return []

    const sortOrder = orderByType.get(definition.typeCode) ?? 0
    orderByType.set(definition.typeCode, sortOrder + 1)

    return [
      {
        typeId,
        code: definition.code,
        label: definition.label,
        labelAr: definition.labelAr ?? null,
        isDefault: definition.isDefault ?? false,
        sortOrder,
      },
    ]
  })

  await valueRepo.upsertSystemValues(rows)
  await pruneStaleSystemValues(rows)
}

// LOCKED types: one label row per Prisma enum member, so a tenant can translate
// and re-order the enum without the membership ever changing.
export async function seedLookupEnumMirrors(): Promise<void> {
  const typeIdByCode = await loadSystemTypeIdByCode()

  const rows = LOOKUP_TYPE_DEFINITIONS.filter(
    (definition) => definition.sourceKind === 'enum' && definition.sourceRef,
  ).flatMap((definition) => {
    const typeId = typeIdByCode.get(definition.code)
    if (!typeId) return []

    const mirror = ENUM_LABEL_MIRRORS[definition.sourceRef as string]

    return Object.entries(mirror).map(([member, label]) => ({
      typeId,
      // The stored column holds the enum member verbatim, so the lookup code
      // must match it exactly — this is the join between the two worlds.
      code: member,
      label: label.label,
      labelAr: label.labelAr,
      enumValue: member,
      sortOrder: label.sortOrder,
    }))
  })

  await valueRepo.upsertSystemValues(rows)
  await pruneStaleSystemValues(rows)
}

// Removes system values the catalog stopped declaring — renaming a code in
// lookup-values.ts must not leave the old one selectable forever.
async function pruneStaleSystemValues(
  rows: ReadonlyArray<{ typeId: string; code: string }>,
): Promise<void> {
  const keep = rows.reduce<Map<string, Set<string>>>((map, row) => {
    const codes = map.get(row.typeId) ?? new Set<string>()
    codes.add(row.code)
    map.set(row.typeId, codes)
    return map
  }, new Map())

  const removed = await valueRepo.softDeleteStaleSystemValues(keep)
  if (removed > 0) {
    console.log(`Retired ${removed} stale system lookup value(s).`)
  }
}

export async function reportLookupSeedCounts(): Promise<void> {
  const [currencies, countries, timezones, languages, states, cities, areas, types, values] =
    await Promise.all([
      prisma.lkpCurrency.count(),
      prisma.lkpCountry.count(),
      prisma.lkpTimezone.count(),
      prisma.lkpLanguage.count(),
      prisma.lkpState.count({ where: { tenantId: null, deletedAt: null } }),
      prisma.lkpCity.count({ where: { tenantId: null, deletedAt: null } }),
      prisma.lkpArea.count({ where: { tenantId: null, deletedAt: null } }),
      prisma.lkpLookupType.count({ where: { tenantId: null, deletedAt: null } }),
      prisma.lkpLookupValue.count({ where: { tenantId: null, deletedAt: null } }),
    ])

  console.log(
    `Lookups: ${currencies} currencies · ${countries} countries · ${timezones} timezones · ` +
      `${languages} languages · ${states} states · ${cities} cities · ${areas} areas · ` +
      `${types} types · ${values} values`,
  )
}
