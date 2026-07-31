import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/lookups/lookup-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Data access for the geography catalogs.
//
// Countries are global (no tenant_id): a tenant inventing a country is a data
// quality bug, so those rows are platform-owned. States, cities and areas are
// nullable-tenant — the seeded EG/SA/AE set is shared, and every workspace can
// add its own subdivisions and delivery zones on top.

const alive = { deletedAt: null }

function tenantScope(tenantId: string | null) {
  return tenantId === null ? { tenantId: null } : { OR: [{ tenantId: null }, { tenantId }] }
}

// --- countries (global) ------------------------------------------------------

export function listCountries(
  options: { includeInactive?: boolean; search?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpCountry.findMany({
    where: {
      ...(options.includeInactive ? {} : { isActive: true }),
      ...(options.search
        ? {
            OR: [
              { name: { contains: options.search, mode: 'insensitive' as const } },
              { nameAr: { contains: options.search } },
              { code: { contains: options.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  })
}

export function findCountryByCode(code: string, client: PrismaClientLike = prisma) {
  return client.lkpCountry.findUnique({ where: { code: code.toUpperCase() } })
}

export interface CountryWriteInput {
  code: string
  alpha3Code: string
  numericCode?: string | null
  name: string
  nameAr?: string | null
  officialName?: string | null
  callingCode?: string | null
  currencyId?: string | null
  defaultCurrency?: string | null
  defaultTimezone?: string | null
  defaultLocale?: string | null
  region?: string | null
  subregion?: string | null
  flagEmoji?: string | null
  postalCodeRegex?: string | null
  sortOrder?: number
  isActive?: boolean
}

export function createCountry(input: CountryWriteInput, client: PrismaClientLike = prisma) {
  return client.lkpCountry.create({
    data: { ...input, code: input.code.toUpperCase(), alpha3Code: input.alpha3Code.toUpperCase() },
  })
}

export async function updateCountry(
  id: string,
  input: Partial<CountryWriteInput>,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpCountry.updateMany({ where: { id }, data: definedOnly(input) })
  if (result.count === 0) return null
  return client.lkpCountry.findUnique({ where: { id } })
}

// --- states ------------------------------------------------------------------

export interface StateWriteInput {
  countryId: string
  countryCode: string
  code: string
  name: string
  nameAr?: string | null
  type?: string | null
  latitude?: number | null
  longitude?: number | null
  sortOrder?: number
  isActive?: boolean
}

export function listStates(
  tenantId: string | null,
  filters: { countryCode?: string; countryId?: string; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpState.findMany({
    where: {
      ...alive,
      ...tenantScope(tenantId),
      ...(filters.countryCode ? { countryCode: filters.countryCode.toUpperCase() } : {}),
      ...(filters.countryId ? { countryId: filters.countryId } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  })
}

export function findStateById(
  tenantId: string | null,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.lkpState.findFirst({ where: { id, ...alive, ...tenantScope(tenantId) } })
}

export function createState(
  tenantId: string | null,
  input: StateWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.lkpState.create({
    data: {
      tenantId,
      ...input,
      countryCode: input.countryCode.toUpperCase(),
      createdBy: actorId,
      updatedBy: actorId,
    },
  })
}

export async function updateState(
  tenantId: string | null,
  id: string,
  input: Partial<StateWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpState.updateMany({
    where: { id, tenantId, ...alive },
    data: { ...definedOnly(input), updatedBy: actorId },
  })

  if (result.count === 0) return null
  return findStateById(tenantId, id, client)
}

export async function softDeleteState(
  tenantId: string | null,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpState.updateMany({
    where: { id, tenantId, ...alive },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })

  return result.count > 0
}

// --- cities ------------------------------------------------------------------

export interface CityWriteInput {
  countryId: string
  countryCode: string
  stateId?: string | null
  code: string
  name: string
  nameAr?: string | null
  postalCode?: string | null
  timezone?: string | null
  latitude?: number | null
  longitude?: number | null
  isCapital?: boolean
  sortOrder?: number
  isActive?: boolean
}

export interface ListCityFilters {
  stateId?: string | null
  countryCode?: string
  countryId?: string
  search?: string
  includeInactive?: boolean
  limit?: number
}

// `search` + `limit` are always honoured, even though the seeded EG/SA/AE set
// would fit client-side today: the contract has to stay paging-safe for a
// tenant that CSV-imports a country with thousands of cities.
export function listCities(
  tenantId: string | null,
  filters: ListCityFilters = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpCity.findMany({
    where: {
      ...alive,
      ...tenantScope(tenantId),
      ...(filters.stateId ? { stateId: filters.stateId } : {}),
      ...(filters.countryCode ? { countryCode: filters.countryCode.toUpperCase() } : {}),
      ...(filters.countryId ? { countryId: filters.countryId } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' as const } },
              { nameAr: { contains: filters.search } },
            ],
          }
        : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    take: filters.limit ?? 200,
  })
}

export function findCityById(
  tenantId: string | null,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.lkpCity.findFirst({ where: { id, ...alive, ...tenantScope(tenantId) } })
}

export function createCity(
  tenantId: string | null,
  input: CityWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.lkpCity.create({
    data: {
      tenantId,
      ...input,
      countryCode: input.countryCode.toUpperCase(),
      createdBy: actorId,
      updatedBy: actorId,
    },
  })
}

export async function updateCity(
  tenantId: string | null,
  id: string,
  input: Partial<CityWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpCity.updateMany({
    where: { id, tenantId, ...alive },
    data: { ...definedOnly(input), updatedBy: actorId },
  })

  if (result.count === 0) return null
  return findCityById(tenantId, id, client)
}

export async function softDeleteCity(
  tenantId: string | null,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpCity.updateMany({
    where: { id, tenantId, ...alive },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })

  return result.count > 0
}

// --- areas (delivery zones) --------------------------------------------------

export interface AreaWriteInput {
  cityId: string
  code: string
  name: string
  nameAr?: string | null
  postalCode?: string | null
  deliveryFee?: number | null
  minOrderAmount?: number | null
  etaMinutes?: number | null
  isDeliverable?: boolean
  latitude?: number | null
  longitude?: number | null
  sortOrder?: number
  isActive?: boolean
}

export function listAreas(
  tenantId: string | null,
  filters: { cityId?: string; deliverableOnly?: boolean; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpArea.findMany({
    where: {
      ...alive,
      ...tenantScope(tenantId),
      ...(filters.cityId ? { cityId: filters.cityId } : {}),
      ...(filters.deliverableOnly ? { isDeliverable: true } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  })
}

export function findAreaById(
  tenantId: string | null,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.lkpArea.findFirst({ where: { id, ...alive, ...tenantScope(tenantId) } })
}

export function createArea(
  tenantId: string | null,
  input: AreaWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.lkpArea.create({
    data: { tenantId, ...input, createdBy: actorId, updatedBy: actorId },
  })
}

export async function updateArea(
  tenantId: string | null,
  id: string,
  input: Partial<AreaWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpArea.updateMany({
    where: { id, tenantId, ...alive },
    data: { ...definedOnly(input), updatedBy: actorId },
  })

  if (result.count === 0) return null
  return findAreaById(tenantId, id, client)
}

export async function softDeleteArea(
  tenantId: string | null,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpArea.updateMany({
    where: { id, tenantId, ...alive },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })

  return result.count > 0
}

export async function countGeoRows(client: PrismaClientLike = prisma) {
  const [countries, states, cities, areas] = await Promise.all([
    client.lkpCountry.count(),
    client.lkpState.count({ where: alive }),
    client.lkpCity.count({ where: alive }),
    client.lkpArea.count({ where: alive }),
  ])

  return { countries, states, cities, areas }
}
