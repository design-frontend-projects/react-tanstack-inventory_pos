'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createGlobalLookupTypeServerFn,
  deleteGlobalLookupValueServerFn,
  getPlatformLookupSummaryServerFn,
  importGeographyServerFn,
  listGlobalCountriesServerFn,
  listGlobalCurrenciesServerFn,
  listGlobalLanguagesServerFn,
  listGlobalLookupTypesServerFn,
  listGlobalLookupValuesServerFn,
  listGlobalTimezonesServerFn,
  updateGlobalCountryServerFn,
  updateGlobalCurrencyServerFn,
  updateGlobalLanguageServerFn,
  updateGlobalLookupTypeServerFn,
  updateGlobalTimezoneServerFn,
  upsertGlobalLookupValueServerFn,
} from '#/features/platform/lookup-server-functions'
import { platformPayload } from '#/features/platform/use-platform-base'

// Platform-side reference-data hooks. No tenantId in the payload — platform
// access is resolved server-side from the caller's plat_users row.

export type PlatLookupTypeRow = Awaited<
  ReturnType<typeof listGlobalLookupTypesServerFn>
>[number]
export type PlatLookupValueRow = Awaited<
  ReturnType<typeof listGlobalLookupValuesServerFn>
>[number]
export type PlatCountryRow = Awaited<
  ReturnType<typeof listGlobalCountriesServerFn>
>[number]
export type PlatCurrencyRow = Awaited<
  ReturnType<typeof listGlobalCurrenciesServerFn>
>[number]
export type PlatTimezoneRow = Awaited<
  ReturnType<typeof listGlobalTimezonesServerFn>
>[number]
export type PlatLanguageRow = Awaited<
  ReturnType<typeof listGlobalLanguagesServerFn>
>[number]

export function usePlatLookupSummary() {
  return useQuery({
    queryKey: ['plat-lookup-summary'],
    queryFn: async () =>
      getPlatformLookupSummaryServerFn({ data: await platformPayload() }),
  })
}

export function usePlatLookupTypes(filters: { moduleKey?: string; search?: string } = {}) {
  return useQuery({
    queryKey: ['plat-lookup-types', filters.moduleKey ?? '', filters.search ?? ''],
    queryFn: async () =>
      listGlobalLookupTypesServerFn({
        data: {
          ...(await platformPayload()),
          moduleKey: filters.moduleKey as never,
          search: filters.search,
          includeInactive: true,
        },
      }),
  })
}

export function usePlatLookupValues(typeId: string | null) {
  return useQuery({
    queryKey: ['plat-lookup-values', typeId],
    enabled: Boolean(typeId),
    queryFn: async () =>
      listGlobalLookupValuesServerFn({
        data: {
          ...(await platformPayload()),
          typeId: typeId as string,
          includeInactive: true,
        },
      }),
  })
}

export function usePlatCountries(search?: string) {
  return useQuery({
    queryKey: ['plat-lkp-countries', search ?? ''],
    queryFn: async () =>
      listGlobalCountriesServerFn({ data: { ...(await platformPayload()), search } }),
  })
}

export function usePlatCurrencies(search?: string) {
  return useQuery({
    queryKey: ['plat-lkp-currencies', search ?? ''],
    queryFn: async () =>
      listGlobalCurrenciesServerFn({ data: { ...(await platformPayload()), search } }),
  })
}

export function usePlatTimezones(search?: string) {
  return useQuery({
    queryKey: ['plat-lkp-timezones', search ?? ''],
    queryFn: async () =>
      listGlobalTimezonesServerFn({ data: { ...(await platformPayload()), search } }),
  })
}

export function usePlatLanguages() {
  return useQuery({
    queryKey: ['plat-lkp-languages'],
    queryFn: async () =>
      listGlobalLanguagesServerFn({ data: await platformPayload() }),
  })
}

export function usePlatLookupMutations() {
  const queryClient = useQueryClient()

  // A global edit changes what every tenant sees, so the tenant-side cache is
  // invalidated too — a platform user viewing a workspace should not keep the
  // pre-edit labels.
  const invalidate = () => {
    for (const key of [
      'plat-lookup-types',
      'plat-lookup-values',
      'plat-lookup-summary',
      'plat-lkp-countries',
      'plat-lkp-currencies',
      'plat-lkp-timezones',
      'plat-lkp-languages',
      'lookups',
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }

  const createType = useMutation({
    mutationFn: async (input: Parameters<typeof createGlobalLookupTypeServerFn>[0]['data']['input']) =>
      createGlobalLookupTypeServerFn({ data: { ...(await platformPayload()), input } }),
    onSuccess: invalidate,
  })

  const updateType = useMutation({
    mutationFn: async (args: {
      id: string
      input: Parameters<typeof updateGlobalLookupTypeServerFn>[0]['data']['input']
    }) =>
      updateGlobalLookupTypeServerFn({ data: { ...(await platformPayload()), ...args } }),
    onSuccess: invalidate,
  })

  const upsertValue = useMutation({
    mutationFn: async (input: Parameters<typeof upsertGlobalLookupValueServerFn>[0]['data']['input']) =>
      upsertGlobalLookupValueServerFn({ data: { ...(await platformPayload()), input } }),
    onSuccess: invalidate,
  })

  const deleteValue = useMutation({
    mutationFn: async (id: string) =>
      deleteGlobalLookupValueServerFn({ data: { ...(await platformPayload()), id } }),
    onSuccess: invalidate,
  })

  const updateCountry = useMutation({
    mutationFn: async (args: {
      id: string
      input: Parameters<typeof updateGlobalCountryServerFn>[0]['data']['input']
    }) => updateGlobalCountryServerFn({ data: { ...(await platformPayload()), ...args } }),
    onSuccess: invalidate,
  })

  const updateCurrency = useMutation({
    mutationFn: async (args: {
      id: string
      input: Parameters<typeof updateGlobalCurrencyServerFn>[0]['data']['input']
    }) => updateGlobalCurrencyServerFn({ data: { ...(await platformPayload()), ...args } }),
    onSuccess: invalidate,
  })

  const updateTimezone = useMutation({
    mutationFn: async (args: {
      id: string
      input: Parameters<typeof updateGlobalTimezoneServerFn>[0]['data']['input']
    }) => updateGlobalTimezoneServerFn({ data: { ...(await platformPayload()), ...args } }),
    onSuccess: invalidate,
  })

  const updateLanguage = useMutation({
    mutationFn: async (args: {
      id: string
      input: Parameters<typeof updateGlobalLanguageServerFn>[0]['data']['input']
    }) => updateGlobalLanguageServerFn({ data: { ...(await platformPayload()), ...args } }),
    onSuccess: invalidate,
  })

  const importGeography = useMutation({
    mutationFn: async (args: { csv: string; dryRun?: boolean }) =>
      importGeographyServerFn({ data: { ...(await platformPayload()), ...args } }),
    // A dry run writes nothing, so only a committed import busts the cache.
    onSuccess: (result) => {
      if (result.committed) invalidate()
    },
  })

  return {
    createType,
    updateType,
    upsertValue,
    deleteValue,
    updateCountry,
    updateCurrency,
    updateTimezone,
    updateLanguage,
    importGeography,
  }
}
