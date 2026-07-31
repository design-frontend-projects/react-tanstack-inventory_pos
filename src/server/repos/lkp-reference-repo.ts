import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/lookups/lookup-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Data access for the three global ISO catalogs: currencies, timezones and
// languages. All are platform-owned — there is no tenant_id, because ISO 4217
// / IANA tzdb / ISO 639 are not a tenant opinion. A workspace tailors them by
// hiding, renaming and re-sorting via `lkp_tenant_value_states`.

// --- currencies --------------------------------------------------------------

export interface CurrencyWriteInput {
  code: string
  numericCode?: string | null
  name: string
  nameAr?: string | null
  symbol?: string | null
  symbolNative?: string | null
  decimalPlaces?: number
  isCrypto?: boolean
  sortOrder?: number
  isActive?: boolean
}

export function listCurrencies(
  options: { includeInactive?: boolean; search?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpCurrency.findMany({
    where: {
      ...(options.includeInactive ? {} : { isActive: true }),
      ...(options.search
        ? {
            OR: [
              { code: { contains: options.search, mode: 'insensitive' as const } },
              { name: { contains: options.search, mode: 'insensitive' as const } },
              { nameAr: { contains: options.search } },
            ],
          }
        : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
  })
}

export function findCurrencyByCode(code: string, client: PrismaClientLike = prisma) {
  return client.lkpCurrency.findUnique({ where: { code: code.toUpperCase() } })
}

export function createCurrency(input: CurrencyWriteInput, client: PrismaClientLike = prisma) {
  return client.lkpCurrency.create({ data: { ...input, code: input.code.toUpperCase() } })
}

export async function updateCurrency(
  id: string,
  input: Partial<CurrencyWriteInput>,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpCurrency.updateMany({ where: { id }, data: definedOnly(input) })
  if (result.count === 0) return null
  return client.lkpCurrency.findUnique({ where: { id } })
}

// --- timezones ---------------------------------------------------------------

export interface TimezoneWriteInput {
  ianaName: string
  name: string
  nameAr?: string | null
  abbreviation?: string | null
  countryCode?: string | null
  utcOffsetMinutes: number
  dstOffsetMinutes?: number | null
  isDeprecated?: boolean
  sortOrder?: number
  isActive?: boolean
}

export function listTimezones(
  options: { includeInactive?: boolean; countryCode?: string; search?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpTimezone.findMany({
    where: {
      ...(options.includeInactive ? {} : { isActive: true }),
      ...(options.countryCode ? { countryCode: options.countryCode.toUpperCase() } : {}),
      ...(options.search
        ? {
            OR: [
              { ianaName: { contains: options.search, mode: 'insensitive' as const } },
              { name: { contains: options.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { ianaName: 'asc' }],
  })
}

export function findTimezoneByName(ianaName: string, client: PrismaClientLike = prisma) {
  return client.lkpTimezone.findUnique({ where: { ianaName } })
}

export async function updateTimezone(
  id: string,
  input: Partial<TimezoneWriteInput>,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpTimezone.updateMany({ where: { id }, data: definedOnly(input) })
  if (result.count === 0) return null
  return client.lkpTimezone.findUnique({ where: { id } })
}

// --- languages ---------------------------------------------------------------

export interface LanguageWriteInput {
  code: string
  code3?: string | null
  name: string
  nameAr?: string | null
  nativeName?: string | null
  direction?: string
  isAppLocale?: boolean
  sortOrder?: number
  isActive?: boolean
}

export function listLanguages(
  options: { includeInactive?: boolean; appLocalesOnly?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpLanguage.findMany({
    where: {
      ...(options.includeInactive ? {} : { isActive: true }),
      ...(options.appLocalesOnly ? { isAppLocale: true } : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  })
}

export function findLanguageByCode(code: string, client: PrismaClientLike = prisma) {
  return client.lkpLanguage.findUnique({ where: { code: code.toLowerCase() } })
}

export async function updateLanguage(
  id: string,
  input: Partial<LanguageWriteInput>,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpLanguage.updateMany({ where: { id }, data: definedOnly(input) })
  if (result.count === 0) return null
  return client.lkpLanguage.findUnique({ where: { id } })
}

export async function countReferenceRows(client: PrismaClientLike = prisma) {
  const [currencies, timezones, languages] = await Promise.all([
    client.lkpCurrency.count(),
    client.lkpTimezone.count(),
    client.lkpLanguage.count(),
  ])

  return { currencies, timezones, languages }
}
