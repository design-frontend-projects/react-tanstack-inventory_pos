import { mergeLookupValues } from '#/features/lookups/lookup-merge'
import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { toRawStates } from '#/server/lookups/lookup-adapters'
import { decimalToString } from '#/server/lookups/lookup-dto'
import { assertFound, lookupAudit, normalizeCode } from '#/server/lookups/lookup-guards'
import * as geoRepo from '#/server/repos/lkp-geo-repo'
import * as referenceRepo from '#/server/repos/lkp-reference-repo'
import * as stateRepo from '#/server/repos/lkp-tenant-state-repo'
import type {
  CurrencyOption,
  GeoOption,
  LanguageOption,
  LookupLocale,
  RawLookupValue,
  TimezoneOption,
} from '#/features/lookups/lookup-types'
import type { CurrentUserContext } from '#/types/auth'

// Tenant-facing geography: read the shared ISO/seeded catalog with this
// workspace's hide/rename overrides applied, and manage the workspace's own
// states, cities and delivery areas.
//
// Countries, currencies, timezones and languages are read-only here — they are
// platform-owned. A tenant tailors them through overrides, never by inserting.

const CITY_SEARCH_LIMIT = 50

function applyOverrides<TRow extends { id: string; tenantId?: string | null }>(
  rows: ReadonlyArray<TRow>,
  states: ReadonlyArray<Parameters<typeof toRawStates>[0][number]>,
  toRaw: (row: TRow) => RawLookupValue,
  locale: LookupLocale,
  includeHidden: boolean,
) {
  return mergeLookupValues(rows.map(toRaw), toRawStates(states), { locale, includeHidden })
}

// --- countries ---------------------------------------------------------------

export async function listCountries(
  _context: CurrentUserContext,
  tenantId: string,
  input: { locale?: LookupLocale; search?: string; includeHidden?: boolean } = {},
): Promise<Array<GeoOption>> {
  const rows = await geoRepo.listCountries({ search: input.search })
  const states = await stateRepo.listStatesForScope(tenantId, 'country')
  const byId = new Map(rows.map((row) => [row.id, row]))

  const merged = applyOverrides(
    rows,
    states,
    (row) => ({
      id: row.id,
      tenantId: null,
      code: row.code,
      label: row.name,
      labelAr: row.nameAr,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    }),
    input.locale ?? 'en',
    input.includeHidden ?? false,
  )

  return merged.map((option) => {
    const source = byId.get(option.id)
    return {
      id: option.id,
      code: option.code,
      label: option.label,
      labelAr: option.labelAr,
      isSystem: true,
      isHidden: option.isHidden,
      sortOrder: option.sortOrder,
      flagEmoji: source?.flagEmoji ?? null,
      callingCode: source?.callingCode ?? null,
      defaultCurrency: source?.defaultCurrency ?? null,
      defaultTimezone: source?.defaultTimezone ?? null,
      defaultLocale: source?.defaultLocale ?? null,
    }
  })
}

// --- states ------------------------------------------------------------------

export async function listStates(
  _context: CurrentUserContext,
  tenantId: string,
  input: { countryCode: string; locale?: LookupLocale; includeHidden?: boolean },
): Promise<Array<GeoOption>> {
  const rows = await geoRepo.listStates(tenantId, { countryCode: input.countryCode })
  const overrides = await stateRepo.listStatesForScope(tenantId, 'state')
  const byId = new Map(rows.map((row) => [row.id, row]))

  const merged = applyOverrides(
    rows,
    overrides,
    (row) => ({
      id: row.id,
      tenantId: row.tenantId,
      code: row.code,
      label: row.name,
      labelAr: row.nameAr,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
      deletedAt: row.deletedAt,
    }),
    input.locale ?? 'en',
    input.includeHidden ?? false,
  )

  return merged.map((option) => ({
    id: option.id,
    code: option.code,
    label: option.label,
    labelAr: option.labelAr,
    isSystem: option.isSystem,
    isHidden: option.isHidden,
    sortOrder: option.sortOrder,
    type: byId.get(option.id)?.type ?? null,
  }))
}

// --- cities ------------------------------------------------------------------

export async function listCities(
  _context: CurrentUserContext,
  tenantId: string,
  input: {
    stateId?: string | null
    countryCode?: string
    search?: string
    limit?: number
    locale?: LookupLocale
    includeHidden?: boolean
  },
): Promise<Array<GeoOption>> {
  const rows = await geoRepo.listCities(tenantId, {
    stateId: input.stateId ?? undefined,
    countryCode: input.countryCode,
    search: input.search,
    limit: input.limit ?? CITY_SEARCH_LIMIT,
  })
  const overrides = await stateRepo.listStatesForScope(
    tenantId,
    'city',
    rows.map((row) => row.id),
  )
  const byId = new Map(rows.map((row) => [row.id, row]))

  const merged = applyOverrides(
    rows,
    overrides,
    (row) => ({
      id: row.id,
      tenantId: row.tenantId,
      code: row.code,
      label: row.name,
      labelAr: row.nameAr,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
      deletedAt: row.deletedAt,
    }),
    input.locale ?? 'en',
    input.includeHidden ?? false,
  )

  return merged.map((option) => ({
    id: option.id,
    code: option.code,
    label: option.label,
    labelAr: option.labelAr,
    isSystem: option.isSystem,
    isHidden: option.isHidden,
    sortOrder: option.sortOrder,
    parentId: byId.get(option.id)?.stateId ?? null,
  }))
}

// --- areas (delivery zones) --------------------------------------------------

export async function listAreas(
  _context: CurrentUserContext,
  tenantId: string,
  input: {
    cityId: string
    deliverableOnly?: boolean
    locale?: LookupLocale
    includeHidden?: boolean
  },
): Promise<Array<GeoOption>> {
  const rows = await geoRepo.listAreas(tenantId, {
    cityId: input.cityId,
    deliverableOnly: input.deliverableOnly,
  })
  const overrides = await stateRepo.listStatesForScope(
    tenantId,
    'area',
    rows.map((row) => row.id),
  )
  const byId = new Map(rows.map((row) => [row.id, row]))

  const merged = applyOverrides(
    rows,
    overrides,
    (row) => ({
      id: row.id,
      tenantId: row.tenantId,
      code: row.code,
      label: row.name,
      labelAr: row.nameAr,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
      deletedAt: row.deletedAt,
    }),
    input.locale ?? 'en',
    input.includeHidden ?? false,
  )

  return merged.map((option) => {
    const source = byId.get(option.id)
    return {
      id: option.id,
      code: option.code,
      label: option.label,
      labelAr: option.labelAr,
      isSystem: option.isSystem,
      isHidden: option.isHidden,
      sortOrder: option.sortOrder,
      parentId: source?.cityId ?? null,
      deliveryFee: decimalToString(source?.deliveryFee),
      minOrderAmount: decimalToString(source?.minOrderAmount),
      etaMinutes: source?.etaMinutes ?? null,
      isDeliverable: source?.isDeliverable ?? true,
    }
  })
}

// --- tenant writes -----------------------------------------------------------

export interface StateInput {
  countryCode: string
  code: string
  name: string
  nameAr?: string | null
  type?: string | null
  sortOrder?: number
  isActive?: boolean
}

// Writes return this rather than the raw row: a Prisma `Decimal` (lat/lng,
// delivery fee) is not serializable across the server-function boundary, and
// the client only ever needs the identity — the list query refetches.
export interface GeoWriteResult {
  id: string
  code: string
  name: string
}

function toWriteResult(row: { id: string; code: string; name: string }): GeoWriteResult {
  return { id: row.id, code: row.code, name: row.name }
}

export async function createState(
  context: CurrentUserContext,
  tenantId: string,
  input: StateInput,
) {
  const country = assertFound(
    await geoRepo.findCountryByCode(input.countryCode),
    `Unknown country "${input.countryCode}".`,
  )
  const code = normalizeCode(input.code, 'state')

  const created = await geoRepo.createState(
    tenantId,
    {
      countryId: country.id,
      countryCode: country.code,
      code,
      name: input.name,
      nameAr: input.nameAr,
      type: input.type,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
    context.profileId,
  )

  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_state', created.id, {
    countryCode: country.code,
    code,
  })

  return toWriteResult(created)
}

export async function updateState(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<StateInput>,
) {
  const updated = assertFound(
    await geoRepo.updateState(
      tenantId,
      id,
      { ...input, ...(input.code ? { code: normalizeCode(input.code, 'state') } : {}) },
      context.profileId,
    ),
    'This state belongs to the shared catalog and cannot be edited here — hide or rename it instead.',
  )

  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_state', id, {
    code: updated.code,
  })

  return toWriteResult(updated)
}

export async function deleteState(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const cities = await geoRepo.listCities(tenantId, { includeInactive: true })
  if (cities.some((city) => city.stateId === id && city.tenantId !== null)) {
    throw new ConflictError('Remove this state’s cities before deleting it.')
  }

  const removed = await geoRepo.softDeleteState(tenantId, id, context.profileId)
  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_state', id, { removed })
  return { removed }
}

export interface CityInput {
  countryCode: string
  stateId?: string | null
  code: string
  name: string
  nameAr?: string | null
  postalCode?: string | null
  timezone?: string | null
  isCapital?: boolean
  sortOrder?: number
  isActive?: boolean
}

export async function createCity(
  context: CurrentUserContext,
  tenantId: string,
  input: CityInput,
) {
  const country = assertFound(
    await geoRepo.findCountryByCode(input.countryCode),
    `Unknown country "${input.countryCode}".`,
  )

  // A state from a different country would produce a city that never appears in
  // any cascade — reject it here rather than letting it rot in the table.
  if (input.stateId) {
    const state = assertFound(
      await geoRepo.findStateById(tenantId, input.stateId),
      'Selected state not found.',
    )
    if (state.countryId !== country.id) {
      throw new ValidationError('The selected state belongs to a different country.')
    }
  }

  const created = await geoRepo.createCity(
    tenantId,
    {
      countryId: country.id,
      countryCode: country.code,
      stateId: input.stateId ?? null,
      code: normalizeCode(input.code, 'city'),
      name: input.name,
      nameAr: input.nameAr,
      postalCode: input.postalCode,
      timezone: input.timezone,
      isCapital: input.isCapital,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
    context.profileId,
  )

  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_city', created.id, {
    countryCode: country.code,
    code: created.code,
  })

  return toWriteResult(created)
}

export async function updateCity(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<CityInput>,
) {
  const updated = assertFound(
    await geoRepo.updateCity(
      tenantId,
      id,
      {
        stateId: input.stateId,
        code: input.code ? normalizeCode(input.code, 'city') : undefined,
        name: input.name,
        nameAr: input.nameAr,
        postalCode: input.postalCode,
        timezone: input.timezone,
        isCapital: input.isCapital,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
      context.profileId,
    ),
    'This city belongs to the shared catalog and cannot be edited here — hide or rename it instead.',
  )

  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_city', id, {
    code: updated.code,
  })

  return toWriteResult(updated)
}

export async function deleteCity(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await geoRepo.softDeleteCity(tenantId, id, context.profileId)
  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_city', id, { removed })
  return { removed }
}

export interface AreaInput {
  cityId: string
  code: string
  name: string
  nameAr?: string | null
  postalCode?: string | null
  deliveryFee?: number | null
  minOrderAmount?: number | null
  etaMinutes?: number | null
  isDeliverable?: boolean
  sortOrder?: number
  isActive?: boolean
}

export async function createArea(
  context: CurrentUserContext,
  tenantId: string,
  input: AreaInput,
) {
  assertFound(await geoRepo.findCityById(tenantId, input.cityId), 'Selected city not found.')

  const created = await geoRepo.createArea(
    tenantId,
    { ...input, code: normalizeCode(input.code, 'area') },
    context.profileId,
  )

  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_area', created.id, {
    cityId: input.cityId,
    code: created.code,
  })

  return toWriteResult(created)
}

export async function updateArea(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<AreaInput>,
) {
  const updated = assertFound(
    await geoRepo.updateArea(
      tenantId,
      id,
      { ...input, ...(input.code ? { code: normalizeCode(input.code, 'area') } : {}) },
      context.profileId,
    ),
    'This area belongs to the shared catalog and cannot be edited here — hide or rename it instead.',
  )

  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_area', id, {
    code: updated.code,
  })

  return toWriteResult(updated)
}

export async function deleteArea(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await geoRepo.softDeleteArea(tenantId, id, context.profileId)
  await lookupAudit(context, tenantId, 'lookup.geo_manage', 'lkp_area', id, { removed })
  return { removed }
}

// --- reference catalogs (read-only for tenants) ------------------------------

export async function listCurrencies(
  _context: CurrentUserContext,
  tenantId: string,
  input: { locale?: LookupLocale; includeHidden?: boolean } = {},
): Promise<Array<CurrencyOption>> {
  const rows = await referenceRepo.listCurrencies()
  const overrides = await stateRepo.listStatesForScope(tenantId, 'currency')
  const hiddenIds = new Set(
    overrides.filter((state) => state.isHidden).map((state) => state.targetId),
  )
  const labelById = new Map(
    overrides.map((state) => [
      state.targetId,
      input.locale === 'ar'
        ? (state.labelArOverride ?? state.labelOverride)
        : state.labelOverride,
    ]),
  )

  return rows
    .filter((row) => input.includeHidden || !hiddenIds.has(row.id))
    .map((row) => ({
      id: row.id,
      code: row.code,
      label: labelById.get(row.id) ?? (input.locale === 'ar' ? (row.nameAr ?? row.name) : row.name),
      labelAr: row.nameAr,
      symbol: row.symbol,
      symbolNative: row.symbolNative,
      decimalPlaces: row.decimalPlaces,
      isHidden: hiddenIds.has(row.id),
      sortOrder: row.sortOrder,
    }))
}

export async function listTimezones(
  _context: CurrentUserContext,
  tenantId: string,
  input: { countryCode?: string; search?: string; includeHidden?: boolean } = {},
): Promise<Array<TimezoneOption>> {
  const rows = await referenceRepo.listTimezones({
    countryCode: input.countryCode,
    search: input.search,
  })
  const overrides = await stateRepo.listStatesForScope(tenantId, 'timezone')
  const hiddenIds = new Set(
    overrides.filter((state) => state.isHidden).map((state) => state.targetId),
  )

  return rows
    .filter((row) => input.includeHidden || !hiddenIds.has(row.id))
    .map((row) => ({
      id: row.id,
      ianaName: row.ianaName,
      label: row.name,
      labelAr: row.nameAr,
      abbreviation: row.abbreviation,
      countryCode: row.countryCode,
      utcOffsetMinutes: row.utcOffsetMinutes,
      isHidden: hiddenIds.has(row.id),
      sortOrder: row.sortOrder,
    }))
}

export async function listLanguages(
  _context: CurrentUserContext,
  tenantId: string,
  input: { appLocalesOnly?: boolean; includeHidden?: boolean } = {},
): Promise<Array<LanguageOption>> {
  const rows = await referenceRepo.listLanguages({ appLocalesOnly: input.appLocalesOnly })
  const overrides = await stateRepo.listStatesForScope(tenantId, 'language')
  const hiddenIds = new Set(
    overrides.filter((state) => state.isHidden).map((state) => state.targetId),
  )

  return rows
    .filter((row) => input.includeHidden || !hiddenIds.has(row.id))
    .map((row) => ({
      id: row.id,
      code: row.code,
      label: row.name,
      labelAr: row.nameAr,
      nativeName: row.nativeName,
      direction: row.direction === 'rtl' ? 'rtl' : 'ltr',
      isAppLocale: row.isAppLocale,
      isHidden: hiddenIds.has(row.id),
      sortOrder: row.sortOrder,
    }))
}

// Counts for the geography screen header.
export async function getGeoSummary(_context: CurrentUserContext, tenantId: string) {
  const [global, reference, tenantStates, tenantCities, tenantAreas] = await Promise.all([
    geoRepo.countGeoRows(),
    referenceRepo.countReferenceRows(),
    prisma.lkpState.count({ where: { tenantId, deletedAt: null } }),
    prisma.lkpCity.count({ where: { tenantId, deletedAt: null } }),
    prisma.lkpArea.count({ where: { tenantId, deletedAt: null } }),
  ])

  return {
    ...global,
    ...reference,
    tenantStates,
    tenantCities,
    tenantAreas,
  }
}
