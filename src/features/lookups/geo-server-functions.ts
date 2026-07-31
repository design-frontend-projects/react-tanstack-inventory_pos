import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import {
  LOOKUP_GEO_MANAGE,
  LOOKUP_VIEW,
  lookupBase,
  lookupWithId,
  resolveLookupContext,
} from '#/features/lookups/server-context'
import {
  areaWriteSchema,
  cityWriteSchema,
  countryCodeSchema,
  geoAreaQuerySchema,
  geoCityQuerySchema,
  geoStateQuerySchema,
  localeSchema,
  stateWriteSchema,
} from '#/features/lookups/validation'
import * as geoService from '#/server/lookups/geo-service'

// Geography endpoints: read the shared catalog with this workspace's overrides
// applied, and manage the workspace's own states, cities and delivery areas.
//
// Reads need only `lookup.view` because every address form in the app depends
// on them; writes need `lookup.geo_manage`.

export const listCountriesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    lookupBase.extend({
      locale: localeSchema.optional(),
      search: z.string().trim().max(120).optional(),
      includeHidden: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return geoService.listCountries(context, data.tenantId, {
      locale: data.locale,
      search: data.search,
      includeHidden: data.includeHidden,
    })
  })

export const listStatesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: geoStateQuerySchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return geoService.listStates(context, data.tenantId, data.input)
  })

export const listCitiesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: geoCityQuerySchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return geoService.listCities(context, data.tenantId, data.input)
  })

export const listAreasServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: geoAreaQuerySchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return geoService.listAreas(context, data.tenantId, data.input)
  })

export const listCurrenciesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    lookupBase.extend({
      locale: localeSchema.optional(),
      includeHidden: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return geoService.listCurrencies(context, data.tenantId, {
      locale: data.locale,
      includeHidden: data.includeHidden,
    })
  })

export const listTimezonesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    lookupBase.extend({
      countryCode: countryCodeSchema.optional(),
      search: z.string().trim().max(120).optional(),
      includeHidden: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return geoService.listTimezones(context, data.tenantId, {
      countryCode: data.countryCode,
      search: data.search,
      includeHidden: data.includeHidden,
    })
  })

export const listLanguagesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    lookupBase.extend({
      appLocalesOnly: z.boolean().optional(),
      includeHidden: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return geoService.listLanguages(context, data.tenantId, {
      appLocalesOnly: data.appLocalesOnly,
      includeHidden: data.includeHidden,
    })
  })

export const getGeoSummaryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase)
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_VIEW)
    return geoService.getGeoSummary(context, data.tenantId)
  })

// --- writes ------------------------------------------------------------------

export const createStateServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: stateWriteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.createState(context, data.tenantId, data.input)
  })

export const updateStateServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupWithId.extend({ input: stateWriteSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.updateState(context, data.tenantId, data.id, data.input)
  })

export const deleteStateServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupWithId)
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.deleteState(context, data.tenantId, data.id)
  })

export const createCityServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: cityWriteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.createCity(context, data.tenantId, data.input)
  })

export const updateCityServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupWithId.extend({ input: cityWriteSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.updateCity(context, data.tenantId, data.id, data.input)
  })

export const deleteCityServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupWithId)
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.deleteCity(context, data.tenantId, data.id)
  })

export const createAreaServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupBase.extend({ input: areaWriteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.createArea(context, data.tenantId, data.input)
  })

export const updateAreaServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupWithId.extend({ input: areaWriteSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.updateArea(context, data.tenantId, data.id, data.input)
  })

export const deleteAreaServerFn = createServerFn({ method: 'POST' })
  .inputValidator(lookupWithId)
  .handler(async ({ data }) => {
    const context = await resolveLookupContext(data, LOOKUP_GEO_MANAGE)
    return geoService.deleteArea(context, data.tenantId, data.id)
  })
