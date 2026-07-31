import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  countryCodeSchema,
  lookupTypeCodeSchema,
  lookupValueCodeSchema,
  moduleKeySchema,
} from '#/features/lookups/validation'
import { platformBaseSchema } from '#/features/platform/platform-validation'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import { getCurrentUserContext } from '#/server/auth/session'
import * as platformLookupService from '#/server/lookups/platform-lookup-service'

// Platform-owner endpoints for the GLOBAL reference catalog. Note the payload
// carries no tenantId — platform access is resolved server-side from the
// caller's plat_users row, exactly like the other platform modules.

async function resolveContext(data: { accessToken: string }, permission: string) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

const shortText = z.string().trim().max(200).nullish()

// --- lookup types & values ---------------------------------------------------

export const listGlobalLookupTypesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      moduleKey: moduleKeySchema.optional(),
      search: z.string().trim().max(120).optional(),
      includeInactive: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.lookup_view')
    return platformLookupService.listGlobalLookupTypes(context, {
      moduleKey: data.moduleKey,
      search: data.search,
      includeInactive: data.includeInactive,
    })
  })

export const listGlobalLookupValuesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      typeId: z.string().uuid(),
      includeInactive: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.lookup_view')
    return platformLookupService.listGlobalLookupValues(context, {
      typeId: data.typeId,
      includeInactive: data.includeInactive,
    })
  })

const globalTypeSchema = z.object({
  code: lookupTypeCodeSchema,
  name: z.string().trim().min(1).max(200),
  nameAr: shortText,
  description: z.string().trim().max(2000).nullish(),
  moduleKey: moduleKeySchema,
  isHierarchical: z.boolean().optional(),
  allowTenantValues: z.boolean().optional(),
  allowHide: z.boolean().optional(),
  allowRename: z.boolean().optional(),
  icon: shortText,
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
})

export const createGlobalLookupTypeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: globalTypeSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.lookup_manage')
    return platformLookupService.createGlobalLookupType(context, data.input)
  })

export const updateGlobalLookupTypeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      id: z.string().uuid(),
      input: globalTypeSchema.partial(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.lookup_manage')
    return platformLookupService.updateGlobalLookupType(context, data.id, data.input)
  })

export const upsertGlobalLookupValueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      input: z.object({
        id: z.string().uuid().optional(),
        typeId: z.string().uuid(),
        code: lookupValueCodeSchema,
        label: z.string().trim().min(1).max(200),
        labelAr: shortText,
        description: z.string().trim().max(2000).nullish(),
        color: z
          .string()
          .trim()
          .regex(/^#[0-9a-f]{3,8}$/i)
          .nullish(),
        isDefault: z.boolean().optional(),
        sortOrder: z.number().int().min(0).max(9999).optional(),
        isActive: z.boolean().optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.lookup_manage')
    return platformLookupService.upsertGlobalLookupValue(context, data.input)
  })

export const deleteGlobalLookupValueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.lookup_manage')
    return platformLookupService.deleteGlobalLookupValue(context, data.id)
  })

// --- global reference catalogs ----------------------------------------------

const searchInput = platformBaseSchema.extend({
  search: z.string().trim().max(120).optional(),
})

export const listGlobalCountriesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(searchInput)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.geo_view')
    return platformLookupService.listGlobalCountries(context, data.search)
  })

export const listGlobalCurrenciesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(searchInput)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.geo_view')
    return platformLookupService.listGlobalCurrencies(context, data.search)
  })

export const listGlobalTimezonesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(searchInput)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.geo_view')
    return platformLookupService.listGlobalTimezones(context, data.search)
  })

export const listGlobalLanguagesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.geo_view')
    return platformLookupService.listGlobalLanguages(context)
  })

export const updateGlobalCountryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      id: z.string().uuid(),
      input: z.object({
        nameAr: shortText,
        callingCode: z.string().trim().max(10).nullish(),
        defaultCurrency: z.string().trim().length(3).nullish(),
        defaultTimezone: z.string().trim().max(100).nullish(),
        defaultLocale: z.string().trim().max(10).nullish(),
        postalCodeRegex: z.string().trim().max(200).nullish(),
        sortOrder: z.number().int().min(0).max(9999).optional(),
        isActive: z.boolean().optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.geo_manage')
    return platformLookupService.updateGlobalCountry(context, data.id, data.input)
  })

export const updateGlobalCurrencyServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      id: z.string().uuid(),
      input: z.object({
        nameAr: shortText,
        symbol: z.string().trim().max(10).nullish(),
        symbolNative: z.string().trim().max(10).nullish(),
        decimalPlaces: z.number().int().min(0).max(6).optional(),
        sortOrder: z.number().int().min(0).max(9999).optional(),
        isActive: z.boolean().optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.geo_manage')
    return platformLookupService.updateGlobalCurrency(context, data.id, data.input)
  })

export const updateGlobalTimezoneServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      id: z.string().uuid(),
      input: z.object({
        nameAr: shortText,
        countryCode: countryCodeSchema.nullish(),
        isDeprecated: z.boolean().optional(),
        sortOrder: z.number().int().min(0).max(9999).optional(),
        isActive: z.boolean().optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.geo_manage')
    return platformLookupService.updateGlobalTimezone(context, data.id, data.input)
  })

export const updateGlobalLanguageServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      id: z.string().uuid(),
      input: z.object({
        nameAr: shortText,
        nativeName: shortText,
        direction: z.enum(['ltr', 'rtl']).optional(),
        isAppLocale: z.boolean().optional(),
        sortOrder: z.number().int().min(0).max(9999).optional(),
        isActive: z.boolean().optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.geo_manage')
    return platformLookupService.updateGlobalLanguage(context, data.id, data.input)
  })

// --- bulk import + summary ---------------------------------------------------

export const importGeographyServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      csv: z.string().min(1).max(5_000_000),
      dryRun: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.lookup_import')
    return platformLookupService.importGeography(context, {
      csv: data.csv,
      dryRun: data.dryRun,
    })
  })

export const getPlatformLookupSummaryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.lookup_view')
    return platformLookupService.getPlatformLookupSummary(context)
  })
