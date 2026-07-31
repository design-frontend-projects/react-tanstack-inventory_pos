'use client'

import {
  createAreaServerFn,
  createCityServerFn,
  createStateServerFn,
  deleteAreaServerFn,
  deleteCityServerFn,
  deleteStateServerFn,
  updateAreaServerFn,
  updateCityServerFn,
  updateStateServerFn,
} from '#/features/lookups/geo-server-functions'
import {
  clearLookupOverrideServerFn,
  createLookupValueServerFn,
  deleteLookupValueServerFn,
  importLookupValuesServerFn,
  listLookupCatalogServerFn,
  listLookupModulesServerFn,
  reorderLookupValuesServerFn,
  setLookupOverrideServerFn,
  updateLookupValueServerFn,
} from '#/features/lookups/server-functions'
import {
  GEO_READ_PREFIXES,
  LOOKUP_KEYS,
  LOOKUP_READ_PREFIXES,
  LOOKUP_STALE_MS,
  useLookupMutation,
  useLookupQuery,
} from '#/features/lookups/use-lookup-query'
import type { LookupModuleKey } from '#/features/lookups/lookup-catalog'

// Write-side hooks for the tenant lookup + geography admin screens. Read hooks
// for pickers live in use-lookup.ts / use-geo.ts.

export function useLookupCatalog(
  filters: { moduleKey?: LookupModuleKey; search?: string; includeInactive?: boolean } = {},
) {
  return useLookupQuery(
    [LOOKUP_KEYS.catalog, filters.moduleKey ?? '', filters.search ?? ''],
    listLookupCatalogServerFn,
    { filters },
    { staleTimeMs: LOOKUP_STALE_MS.types },
  )
}

export function useLookupModules() {
  return useLookupQuery([LOOKUP_KEYS.modules], listLookupModulesServerFn, undefined, {
    staleTimeMs: LOOKUP_STALE_MS.types,
  })
}

export function useLookupAdminMutations() {
  return {
    createValue: useLookupMutation(createLookupValueServerFn, LOOKUP_READ_PREFIXES),
    updateValue: useLookupMutation(updateLookupValueServerFn, LOOKUP_READ_PREFIXES),
    deleteValue: useLookupMutation(deleteLookupValueServerFn, LOOKUP_READ_PREFIXES),
    setOverride: useLookupMutation(setLookupOverrideServerFn, LOOKUP_READ_PREFIXES),
    clearOverride: useLookupMutation(clearLookupOverrideServerFn, LOOKUP_READ_PREFIXES),
    reorder: useLookupMutation(reorderLookupValuesServerFn, LOOKUP_READ_PREFIXES),
    importValues: useLookupMutation(importLookupValuesServerFn, LOOKUP_READ_PREFIXES),
  }
}

export function useGeoAdminMutations() {
  return {
    createState: useLookupMutation(createStateServerFn, GEO_READ_PREFIXES),
    updateState: useLookupMutation(updateStateServerFn, GEO_READ_PREFIXES),
    deleteState: useLookupMutation(deleteStateServerFn, GEO_READ_PREFIXES),
    createCity: useLookupMutation(createCityServerFn, GEO_READ_PREFIXES),
    updateCity: useLookupMutation(updateCityServerFn, GEO_READ_PREFIXES),
    deleteCity: useLookupMutation(deleteCityServerFn, GEO_READ_PREFIXES),
    createArea: useLookupMutation(createAreaServerFn, GEO_READ_PREFIXES),
    updateArea: useLookupMutation(updateAreaServerFn, GEO_READ_PREFIXES),
    deleteArea: useLookupMutation(deleteAreaServerFn, GEO_READ_PREFIXES),
  }
}
