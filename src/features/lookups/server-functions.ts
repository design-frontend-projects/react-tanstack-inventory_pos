import { createServerFn } from '@tanstack/react-start'
import {
  LOOKUP_IMPORT,
  LOOKUP_MANAGE,
  LOOKUP_OVERRIDE,
  LOOKUP_VIEW,
  lookupBase,
  lookupWithId,
  resolveLookupContext,
} from '#/features/lookups/server-context'
import {
  lookupBundleQuerySchema,
  lookupCatalogFilterSchema,
  lookupImportSchema,
  lookupOverrideClearSchema,
  lookupOverrideSchema,
  lookupReorderSchema,
  lookupValueUpdateSchema,
  lookupValueWriteSchema,
  lookupValuesQuerySchema,
} from '#/features/lookups/validation'
import * as lookupService from '#/server/lookups/lookup-service'

// Tenant-facing lookup endpoints. Every handler resolves its context through
// `resolveLookupContext` first — that chain (token → tenant → permission) is
// the only tenant-isolation boundary in this codebase.

export const listLookupCatalogServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ filters: lookupCatalogFilterSchema.optional() }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return lookupService.listLookupCatalog(context, data.tenantId, data.filters ?? {})
  })

export const listLookupModulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase)
  .handler(async ({ data }) => {
    await resolveLookupContext(data, LOOKUP_VIEW)
    return lookupService.listLookupModules()
  })

export const listLookupValuesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: lookupValuesQuerySchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return lookupService.listLookupValues(context, data.tenantId, data.input)
  })

// One round-trip for a screen with many selects — the alternative is N requests
// on mount, each re-resolving the same tenant context.
export const listLookupBundleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: lookupBundleQuerySchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return lookupService.listLookupBundle(context, data.tenantId, data.input)
  })

export const createLookupValueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: lookupValueWriteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_MANAGE)
    return lookupService.createLookupValue(context, data.tenantId, data.input)
  })

export const updateLookupValueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupWithId.extend({ input: lookupValueUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_MANAGE)
    return lookupService.updateLookupValue(context, data.tenantId, data.id, data.input)
  })

export const deleteLookupValueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupWithId)
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_MANAGE)
    return lookupService.deleteLookupValue(context, data.tenantId, data.id)
  })

export const setLookupOverrideServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: lookupOverrideSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_OVERRIDE)
    return lookupService.setLookupOverride(context, data.tenantId, data.input)
  })

export const clearLookupOverrideServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: lookupOverrideClearSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_OVERRIDE)
    return lookupService.clearLookupOverride(context, data.tenantId, data.input)
  })

export const reorderLookupValuesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: lookupReorderSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_OVERRIDE)
    return lookupService.reorderLookupValues(context, data.tenantId, data.input)
  })

export const importLookupValuesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: lookupImportSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_IMPORT)
    return lookupService.importLookupValues(context, data.tenantId, data.input)
  })
