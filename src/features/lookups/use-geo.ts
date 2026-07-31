'use client'

import * as React from 'react'
import { geoQueryEnabled, resetGeoSelection } from '#/features/lookups/geo-cascade'
import {
  getGeoSummaryServerFn,
  listAreasServerFn,
  listCitiesServerFn,
  listCountriesServerFn,
  listCurrenciesServerFn,
  listLanguagesServerFn,
  listStatesServerFn,
  listTimezonesServerFn,
} from '#/features/lookups/geo-server-functions'
import {
  LOOKUP_KEYS,
  LOOKUP_STALE_MS,
  useLookupLocale,
  useLookupQuery,
} from '#/features/lookups/use-lookup-query'
import type {
  CurrencyOption,
  GeoSelection,
  GeoOption,
  LanguageOption,
  TimezoneOption,
} from '#/features/lookups/lookup-types'

// Geography hooks. Child levels stay disabled until their parent is chosen,
// which is what stops a country picker from loading every city on mount.

const EMPTY: Array<never> = []

export function useCountries(options: { search?: string; enabled?: boolean } = {}) {
  const locale = useLookupLocale()
  const query = useLookupQuery(
    [LOOKUP_KEYS.countries, locale],
    listCountriesServerFn,
    { locale, search: options.search },
    { enabled: options.enabled, staleTimeMs: LOOKUP_STALE_MS.globalGeo },
  )

  return {
    options: (query.data ?? EMPTY),
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export function useStates(countryCode: string | null, options: { enabled?: boolean } = {}) {
  const locale = useLookupLocale()
  const query = useLookupQuery(
    [LOOKUP_KEYS.states, countryCode ?? '', locale],
    listStatesServerFn,
    { input: { countryCode: countryCode ?? 'XX', locale } },
    {
      enabled: Boolean(countryCode) && options.enabled !== false,
      staleTimeMs: LOOKUP_STALE_MS.tenantGeo,
    },
  )

  return {
    options: (query.data ?? EMPTY),
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export function useCities(
  stateId: string | null,
  options: {
    countryCode?: string | null
    search?: string
    limit?: number
    enabled?: boolean
  } = {},
) {
  const locale = useLookupLocale()
  // `search` + `limit` always travel, even though the seeded EG/SA/AE set would
  // fit client-side: the contract has to stay paging-safe for a tenant that
  // CSV-imports a country with thousands of cities.
  const query = useLookupQuery(
    [
      LOOKUP_KEYS.cities,
      stateId ?? '',
      options.countryCode ?? '',
      options.search ?? '',
      locale,
    ],
    listCitiesServerFn,
    {
      input: {
        stateId: stateId ?? null,
        countryCode: options.countryCode ?? undefined,
        search: options.search,
        limit: options.limit ?? 50,
        locale,
      },
    },
    {
      enabled:
        (Boolean(stateId) || Boolean(options.countryCode)) && options.enabled !== false,
      staleTimeMs: LOOKUP_STALE_MS.tenantGeo,
    },
  )

  return {
    options: (query.data ?? EMPTY),
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export function useAreas(
  cityId: string | null,
  options: { deliverableOnly?: boolean; enabled?: boolean } = {},
) {
  const locale = useLookupLocale()
  const query = useLookupQuery(
    [LOOKUP_KEYS.areas, cityId ?? '', options.deliverableOnly ? 'deliverable' : '', locale],
    listAreasServerFn,
    {
      input: {
        cityId: cityId ?? '00000000-0000-0000-0000-000000000000',
        deliverableOnly: options.deliverableOnly,
        locale,
      },
    },
    {
      enabled: Boolean(cityId) && options.enabled !== false,
      staleTimeMs: LOOKUP_STALE_MS.tenantGeo,
    },
  )

  return {
    options: (query.data ?? EMPTY),
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export interface UseGeoCascadeResult {
  countries: Array<GeoOption>
  states: Array<GeoOption>
  cities: Array<GeoOption>
  areas: Array<GeoOption>
  setCountry: (code: string | null) => void
  setState: (id: string | null) => void
  setCity: (id: string | null) => void
  setArea: (id: string | null) => void
  isLoading: boolean
}

// Drives a country → state → city → area picker. The reset rules live in the
// pure `resetGeoSelection`, so "changing the country clears the city" is
// unit-tested without rendering anything.
export function useGeoCascade(
  value: GeoSelection,
  onChange: (next: GeoSelection) => void,
  options: { citySearch?: string } = {},
): UseGeoCascadeResult {
  const enabled = geoQueryEnabled(value)

  const countries = useCountries()
  const states = useStates(value.countryCode, { enabled: enabled.state })
  const cities = useCities(value.stateId, {
    countryCode: value.countryCode,
    search: options.citySearch,
    enabled: enabled.city,
  })
  const areas = useAreas(value.cityId, { enabled: enabled.area })

  const set = React.useCallback(
    (level: Parameters<typeof resetGeoSelection>[1]) => (next: string | null) => {
      onChange(resetGeoSelection(value, level, next))
    },
    [value, onChange],
  )

  return {
    countries: countries.options,
    states: states.options,
    cities: cities.options,
    areas: areas.options,
    setCountry: set('country'),
    setState: set('state'),
    setCity: set('city'),
    setArea: set('area'),
    isLoading:
      countries.isLoading || states.isLoading || cities.isLoading || areas.isLoading,
  }
}

// --- reference catalogs ------------------------------------------------------

export function useCurrencies(options: { enabled?: boolean } = {}) {
  const locale = useLookupLocale()
  const query = useLookupQuery(
    [LOOKUP_KEYS.currencies, locale],
    listCurrenciesServerFn,
    { locale },
    { enabled: options.enabled, staleTimeMs: LOOKUP_STALE_MS.globalGeo },
  )

  return {
    options: (query.data ?? EMPTY),
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export function useTimezones(
  options: { countryCode?: string | null; search?: string; enabled?: boolean } = {},
) {
  const query = useLookupQuery(
    [LOOKUP_KEYS.timezones, options.countryCode ?? '', options.search ?? ''],
    listTimezonesServerFn,
    { countryCode: options.countryCode ?? undefined, search: options.search },
    { enabled: options.enabled, staleTimeMs: LOOKUP_STALE_MS.globalGeo },
  )

  return {
    options: (query.data ?? EMPTY),
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export function useLanguages(options: { appLocalesOnly?: boolean; enabled?: boolean } = {}) {
  const query = useLookupQuery(
    [LOOKUP_KEYS.languages, options.appLocalesOnly ? 'app' : 'all'],
    listLanguagesServerFn,
    { appLocalesOnly: options.appLocalesOnly },
    { enabled: options.enabled, staleTimeMs: LOOKUP_STALE_MS.globalGeo },
  )

  return {
    options: (query.data ?? EMPTY),
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export function useGeoSummary() {
  return useLookupQuery([LOOKUP_KEYS.geoSummary], getGeoSummaryServerFn, undefined, {
    staleTimeMs: LOOKUP_STALE_MS.tenantGeo,
  })
}
