import { LOOKUP_MODULE_KEYS } from '#/features/lookups/lookup-catalog'
import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { assertFound, lookupAudit, normalizeCode } from '#/server/lookups/lookup-guards'
import { parseGeoCsv } from '#/server/lookups/lookup-import'
import * as geoRepo from '#/server/repos/lkp-geo-repo'
import * as referenceRepo from '#/server/repos/lkp-reference-repo'
import * as typeRepo from '#/server/repos/lkp-type-repo'
import * as valueRepo from '#/server/repos/lkp-value-repo'
import type { ImportIssue } from '#/server/lookups/lookup-import'
import type { CurrentUserContext } from '#/types/auth'

// Platform-owner operations on the GLOBAL reference catalog: the shared lookup
// types and their system values, the ISO catalogs, and bulk geography import.
//
// Every function here writes rows with `tenantId: null`, i.e. rows every tenant
// sees. Callers MUST be guarded with `requirePlatformPermission` — these queries
// intentionally span all tenants.

const SYSTEM_SCOPE = null

export async function listGlobalLookupTypes(
  _context: CurrentUserContext,
  filters: { moduleKey?: string; search?: string; includeInactive?: boolean } = {},
) {
  const [rows, counts] = await Promise.all([
    typeRepo.listLookupTypes(SYSTEM_SCOPE, { ...filters, scope: 'system' }),
    typeRepo.countValuesByType(SYSTEM_SCOPE),
  ])

  const countByType = new Map(counts.map((row) => [row.typeId, row._count._all]))

  return rows.map((row) => ({ ...row, valueCount: countByType.get(row.id) ?? 0 }))
}

export function listLookupModuleKeys(): ReadonlyArray<string> {
  return LOOKUP_MODULE_KEYS
}

export async function listGlobalLookupValues(
  _context: CurrentUserContext,
  input: { typeId: string; includeInactive?: boolean },
) {
  return valueRepo.listValuesForType(SYSTEM_SCOPE, input.typeId, {
    includeInactive: input.includeInactive ?? true,
  })
}

export interface GlobalLookupTypeInput {
  code: string
  name: string
  nameAr?: string | null
  description?: string | null
  moduleKey: string
  isHierarchical?: boolean
  allowTenantValues?: boolean
  allowHide?: boolean
  allowRename?: boolean
  icon?: string | null
  sortOrder?: number
  isActive?: boolean
}

export async function createGlobalLookupType(
  context: CurrentUserContext,
  input: GlobalLookupTypeInput,
) {
  if (!LOOKUP_MODULE_KEYS.includes(input.moduleKey as (typeof LOOKUP_MODULE_KEYS)[number])) {
    throw new ValidationError(`Unknown module "${input.moduleKey}".`)
  }

  const code = input.code.trim().toLowerCase()
  if (!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/.test(code)) {
    throw new ValidationError('Type code must look like "module.name", e.g. "sales.channel".')
  }

  const existing = await typeRepo.findLookupTypeByCode(SYSTEM_SCOPE, code)
  if (existing) {
    throw new ConflictError(`Lookup type "${code}" already exists.`)
  }

  // Platform-created types are always 'generic': an enum-backed or aliased type
  // needs matching application code, so it can only come from the catalog.
  const created = await typeRepo.createLookupType(
    SYSTEM_SCOPE,
    { ...input, code, sourceKind: 'generic', sourceRef: null, isLocked: false },
    context.profileId,
  )

  await lookupAudit(context, null, 'platform.lookup_manage', 'lkp_lookup_type', created.id, {
    code,
  })

  return created
}

export async function updateGlobalLookupType(
  context: CurrentUserContext,
  id: string,
  input: Partial<GlobalLookupTypeInput>,
) {
  const updated = assertFound(
    await typeRepo.updateLookupType(
      SYSTEM_SCOPE,
      id,
      // `code`, `sourceKind` and `sourceRef` are deliberately not updatable:
      // application code references the code, and the source kind is a contract
      // with the adapter layer.
      {
        name: input.name,
        nameAr: input.nameAr,
        description: input.description,
        moduleKey: input.moduleKey,
        isHierarchical: input.isHierarchical,
        allowTenantValues: input.allowTenantValues,
        allowHide: input.allowHide,
        allowRename: input.allowRename,
        icon: input.icon,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
      context.profileId,
    ),
    'Lookup type not found.',
  )

  await lookupAudit(context, null, 'platform.lookup_manage', 'lkp_lookup_type', id, {
    code: updated.code,
  })

  return updated
}

export interface GlobalLookupValueInput {
  typeId: string
  code: string
  label: string
  labelAr?: string | null
  description?: string | null
  color?: string | null
  isDefault?: boolean
  sortOrder?: number
  isActive?: boolean
}

export async function upsertGlobalLookupValue(
  context: CurrentUserContext,
  input: GlobalLookupValueInput & { id?: string },
) {
  const type = assertFound(
    await typeRepo.findLookupTypeById(SYSTEM_SCOPE, input.typeId),
    'Lookup type not found.',
  )

  // A LOCKED type mirrors a Prisma enum. Its labels are editable; its
  // membership is not, because the database column would reject a new member.
  if (input.id === undefined && type.sourceKind !== 'generic') {
    throw new ConflictError(
      `"${type.name}" mirrors a system enum — its members are fixed. Edit the labels instead.`,
    )
  }

  const code = normalizeCode(input.code, type.name)

  const saved = await prisma.$transaction(async (tx) => {
    const value = input.id
      ? await valueRepo.updateValue(
          SYSTEM_SCOPE,
          input.id,
          {
            label: input.label,
            labelAr: input.labelAr,
            description: input.description,
            color: input.color,
            isDefault: input.isDefault,
            sortOrder: input.sortOrder,
            isActive: input.isActive,
          },
          context.profileId,
          tx,
        )
      : await valueRepo.createValue(
          SYSTEM_SCOPE,
          { ...input, code, isSystem: true },
          context.profileId,
          tx,
        )

    if (value && input.isDefault) {
      await valueRepo.clearDefaultForType(SYSTEM_SCOPE, type.id, value.id, tx)
    }

    return value
  })

  const value = assertFound(saved, 'Lookup value not found.')
  await lookupAudit(context, null, 'platform.lookup_manage', 'lkp_lookup_value', value.id, {
    typeCode: type.code,
    code: value.code,
  })

  return value
}

export async function deleteGlobalLookupValue(context: CurrentUserContext, id: string) {
  const existing = assertFound(
    await valueRepo.findValueById(SYSTEM_SCOPE, id),
    'Lookup value not found.',
  )
  const type = assertFound(
    await typeRepo.findLookupTypeById(SYSTEM_SCOPE, existing.typeId),
    'Lookup type not found.',
  )

  if (type.sourceKind !== 'generic') {
    throw new ConflictError(
      'This value labels a system enum member and cannot be removed. Deactivate it instead.',
    )
  }

  const removed = await valueRepo.softDeleteValue(SYSTEM_SCOPE, id, context.profileId)
  await lookupAudit(context, null, 'platform.lookup_manage', 'lkp_lookup_value', id, {
    code: existing.code,
    removed,
  })

  return { removed }
}

// --- global reference catalogs ----------------------------------------------

export async function listGlobalCurrencies(_context: CurrentUserContext, search?: string) {
  return referenceRepo.listCurrencies({ includeInactive: true, search })
}

export async function listGlobalTimezones(_context: CurrentUserContext, search?: string) {
  return referenceRepo.listTimezones({ includeInactive: true, search })
}

export async function listGlobalLanguages(_context: CurrentUserContext) {
  return referenceRepo.listLanguages({ includeInactive: true })
}

export async function listGlobalCountries(_context: CurrentUserContext, search?: string) {
  return geoRepo.listCountries({ includeInactive: true, search })
}

export async function updateGlobalCurrency(
  context: CurrentUserContext,
  id: string,
  input: Partial<referenceRepo.CurrencyWriteInput>,
) {
  const updated = assertFound(await referenceRepo.updateCurrency(id, input), 'Currency not found.')
  await lookupAudit(context, null, 'platform.geo_manage', 'lkp_currency', id, {
    code: updated.code,
  })
  return updated
}

export async function updateGlobalTimezone(
  context: CurrentUserContext,
  id: string,
  input: Partial<referenceRepo.TimezoneWriteInput>,
) {
  const updated = assertFound(await referenceRepo.updateTimezone(id, input), 'Timezone not found.')
  await lookupAudit(context, null, 'platform.geo_manage', 'lkp_timezone', id, {
    ianaName: updated.ianaName,
  })
  return updated
}

export async function updateGlobalLanguage(
  context: CurrentUserContext,
  id: string,
  input: Partial<referenceRepo.LanguageWriteInput>,
) {
  const updated = assertFound(await referenceRepo.updateLanguage(id, input), 'Language not found.')
  await lookupAudit(context, null, 'platform.geo_manage', 'lkp_language', id, {
    code: updated.code,
  })
  return updated
}

export async function updateGlobalCountry(
  context: CurrentUserContext,
  id: string,
  input: Partial<geoRepo.CountryWriteInput>,
) {
  const updated = assertFound(await geoRepo.updateCountry(id, input), 'Country not found.')
  await lookupAudit(context, null, 'platform.geo_manage', 'lkp_country', id, {
    code: updated.code,
  })
  return updated
}

// --- geography CSV import ----------------------------------------------------

export interface GeoImportPreview {
  rows: number
  statesCreated: number
  citiesCreated: number
  areasCreated: number
  skipped: number
  issues: Array<ImportIssue>
  committed: boolean
}

// Imports states/cities/areas as SYSTEM rows (tenantId null) — this is how the
// rest of the world gets added beyond the seeded EG/SA/AE set. Runs as one
// transaction after a dry-run preview; any issue aborts the whole file.
export async function importGeography(
  context: CurrentUserContext,
  input: { csv: string; dryRun?: boolean },
): Promise<GeoImportPreview> {
  const parsed = parseGeoCsv(input.csv)
  const preview: GeoImportPreview = {
    rows: parsed.rows.length,
    statesCreated: 0,
    citiesCreated: 0,
    areasCreated: 0,
    skipped: parsed.skipped,
    issues: parsed.issues,
    committed: false,
  }

  if (parsed.rows.length === 0) return preview

  const countryCodes = [...new Set(parsed.rows.map((row) => row.countryCode))]
  const countries = await prisma.lkpCountry.findMany({
    where: { code: { in: countryCodes } },
    select: { id: true, code: true },
  })
  const countryByCode = new Map(countries.map((row) => [row.code, row.id]))

  for (const code of countryCodes) {
    if (!countryByCode.has(code)) {
      preview.issues.push({
        row: 1,
        column: 'country_code',
        message: `Country "${code}" is not in the catalog.`,
      })
    }
  }

  // Count what WOULD be written so the dry run reports the same numbers the
  // commit will produce.
  const [existingStates, existingCities, existingAreas] = await Promise.all([
    prisma.lkpState.findMany({
      where: { tenantId: null, countryCode: { in: countryCodes }, deletedAt: null },
      select: { id: true, countryId: true, code: true },
    }),
    prisma.lkpCity.findMany({
      where: { tenantId: null, countryCode: { in: countryCodes }, deletedAt: null },
      select: { id: true, countryId: true, code: true },
    }),
    prisma.lkpArea.findMany({
      where: { tenantId: null, deletedAt: null },
      select: { id: true, cityId: true, code: true },
    }),
  ])

  const stateIdByKey = new Map(
    existingStates.map((row) => [`${row.countryId}:${row.code}`, row.id]),
  )
  const cityIdByKey = new Map(existingCities.map((row) => [`${row.countryId}:${row.code}`, row.id]))
  const areaKeys = new Set(existingAreas.map((row) => `${row.cityId}:${row.code}`))

  for (const row of parsed.rows) {
    const countryId = countryByCode.get(row.countryCode)
    if (!countryId) continue
    if (row.stateCode && !stateIdByKey.has(`${countryId}:${row.stateCode}`)) {
      preview.statesCreated += 1
      stateIdByKey.set(`${countryId}:${row.stateCode}`, 'pending')
    }
    if (row.cityCode && !cityIdByKey.has(`${countryId}:${row.cityCode}`)) {
      preview.citiesCreated += 1
      cityIdByKey.set(`${countryId}:${row.cityCode}`, 'pending')
    }
  }

  if (input.dryRun || preview.issues.length > 0) return preview

  await prisma.$transaction(async (tx) => {
    // Re-read inside the transaction: the pre-count above was for the preview,
    // and ids created in this loop must be visible to the next row.
    const stateIds = new Map<string, string>()
    const cityIds = new Map<string, string>()

    for (const existing of existingStates) {
      stateIds.set(`${existing.countryId}:${existing.code}`, existing.id)
    }
    for (const existing of existingCities) {
      cityIds.set(`${existing.countryId}:${existing.code}`, existing.id)
    }

    for (const row of parsed.rows) {
      const countryId = countryByCode.get(row.countryCode)
      if (!countryId) continue

      let stateId: string | null = null
      if (row.stateCode && row.stateName) {
        const key = `${countryId}:${row.stateCode}`
        stateId = stateIds.get(key) ?? null
        if (!stateId) {
          const created = await geoRepo.createState(
            null,
            {
              countryId,
              countryCode: row.countryCode,
              code: row.stateCode,
              name: row.stateName,
              nameAr: row.stateNameAr,
              type: row.stateType,
            },
            context.profileId,
            tx,
          )
          stateId = created.id
          stateIds.set(key, created.id)
        }
      }

      let cityId: string | null = null
      if (row.cityCode && row.cityName) {
        const key = `${countryId}:${row.cityCode}`
        cityId = cityIds.get(key) ?? null
        if (!cityId) {
          const created = await geoRepo.createCity(
            null,
            {
              countryId,
              countryCode: row.countryCode,
              stateId,
              code: row.cityCode,
              name: row.cityName,
              nameAr: row.cityNameAr,
              postalCode: row.postalCode,
              latitude: row.latitude,
              longitude: row.longitude,
            },
            context.profileId,
            tx,
          )
          cityId = created.id
          cityIds.set(key, created.id)
        }
      }

      if (cityId && row.areaCode && row.areaName && !areaKeys.has(`${cityId}:${row.areaCode}`)) {
        await geoRepo.createArea(
          null,
          {
            cityId,
            code: row.areaCode,
            name: row.areaName,
            nameAr: row.areaNameAr,
            postalCode: row.postalCode,
          },
          context.profileId,
          tx,
        )
        areaKeys.add(`${cityId}:${row.areaCode}`)
        preview.areasCreated += 1
      }
    }
  })

  await lookupAudit(context, null, 'platform.lookup_import', 'lkp_geography', 'csv-import', {
    rows: parsed.rows.length,
    states: preview.statesCreated,
    cities: preview.citiesCreated,
    areas: preview.areasCreated,
  })

  return { ...preview, committed: true }
}

// Mirrors the ISO currency catalog into a tenant's `fin_currencies` so the
// finance module starts from real data instead of a hand-typed list. Additive
// only — an existing FinCurrency row is never overwritten.
export async function syncFinCurrenciesFromCatalog(
  context: CurrentUserContext,
  tenantId: string,
  codes: ReadonlyArray<string>,
) {
  const currencies = await prisma.lkpCurrency.findMany({
    where: { code: { in: codes.map((code) => code.toUpperCase()) } },
  })
  const existing = await prisma.finCurrency.findMany({
    where: { tenantId },
    select: { code: true },
  })
  const known = new Set(existing.map((row) => row.code))
  const missing = currencies.filter((row) => !known.has(row.code))

  if (missing.length > 0) {
    await prisma.finCurrency.createMany({
      data: missing.map((row) => ({
        tenantId,
        code: row.code,
        name: row.name,
        symbol: row.symbol,
        decimalPlaces: row.decimalPlaces,
      })),
      skipDuplicates: true,
    })
  }

  await lookupAudit(context, tenantId, 'platform.geo_manage', 'fin_currency', tenantId, {
    added: missing.map((row) => row.code),
  })

  return { added: missing.length }
}

export async function getPlatformLookupSummary(_context: CurrentUserContext) {
  const [geo, reference, types, values, tenantValues, overrides] = await Promise.all([
    geoRepo.countGeoRows(),
    referenceRepo.countReferenceRows(),
    prisma.lkpLookupType.count({ where: { tenantId: null, deletedAt: null } }),
    prisma.lkpLookupValue.count({ where: { tenantId: null, deletedAt: null } }),
    prisma.lkpLookupValue.count({ where: { tenantId: { not: null }, deletedAt: null } }),
    prisma.lkpTenantValueState.count(),
  ])

  return { ...geo, ...reference, types, values, tenantValues, overrides }
}
