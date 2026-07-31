'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getAccessToken } from '#/features/auth/browser-auth'
import { useLayoutStore } from '#/features/layout/layout-store'
import { usePreferencesStore } from '#/features/preferences/preferences-store'
import type { LookupLocale } from '#/features/lookups/lookup-types'

// Shared TanStack Query plumbing for the Lookup module — same shape as
// `features/school/use-school-query.ts`, so the `{ accessToken, tenantId }`
// envelope stays out of every hook and cache keys stay tenant-scoped.
//
// Reference lists are near-static, so the default staleTime here is measured in
// minutes rather than seconds; see LOOKUP_STALE_MS.

export interface LookupAuth {
  accessToken: string
  tenantId: string
}

export type LookupServerFn<TInput, TResult> = (opts: {
  data: TInput
}) => Promise<TResult>

export type LookupInput<TData> = Omit<TData, keyof LookupAuth>

// Reference data changes on the order of weeks, not seconds. A long staleTime
// is the difference between one request per session and one per screen.
export const LOOKUP_STALE_MS = {
  values: 30 * 60 * 1000,
  types: 5 * 60 * 1000,
  // Countries / currencies / timezones / languages are ISO catalogs.
  globalGeo: 24 * 60 * 60 * 1000,
  // States / cities / areas — a tenant can add its own, so refresh sooner.
  tenantGeo: 60 * 60 * 1000,
} as const

async function requireAccessToken(): Promise<string> {
  const accessToken = await getAccessToken()
  if (!accessToken) {
    throw new Error('You must be signed in to load reference data.')
  }

  return accessToken
}

export function useLookupTenantId(): string | null {
  return usePreferencesStore((state) => state.activeTenantId)
}

// The server pre-resolves labels for the active locale, so the locale MUST be
// part of every cache key — otherwise switching language serves English labels
// out of cache.
export function useLookupLocale(): LookupLocale {
  return useLayoutStore((state) => (state.locale === 'ar' ? 'ar' : 'en'))
}

export function useLookupQuery<TData extends LookupAuth, TResult>(
  keyParts: ReadonlyArray<unknown>,
  serverFn: LookupServerFn<TData, TResult>,
  input?: LookupInput<TData>,
  options: { enabled?: boolean; staleTimeMs?: number; gcTimeMs?: number } = {},
) {
  const tenantId = useLookupTenantId()

  return useQuery({
    queryKey: ['lookups', ...keyParts, tenantId, input ?? null],
    enabled: Boolean(tenantId) && options.enabled !== false,
    staleTime: options.staleTimeMs ?? LOOKUP_STALE_MS.values,
    gcTime: options.gcTimeMs,
    // These lists do not change while the user tabs away, and refetching them
    // on every focus would be pure noise.
    refetchOnWindowFocus: false,
    queryFn: async () =>
      serverFn({
        data: {
          ...(input ?? {}),
          accessToken: await requireAccessToken(),
          tenantId: tenantId as string,
        } as TData,
      }),
  })
}

export function useLookupMutation<TData extends LookupAuth, TResult>(
  serverFn: LookupServerFn<TData, TResult>,
  invalidatePrefixes: ReadonlyArray<string>,
) {
  const queryClient = useQueryClient()
  const tenantId = useLookupTenantId()

  return useMutation({
    mutationFn: async (input: LookupInput<TData>) => {
      if (!tenantId) {
        throw new Error('Select a workspace before changing reference data.')
      }

      return serverFn({
        data: {
          ...input,
          accessToken: await requireAccessToken(),
          tenantId,
        } as TData,
      })
    },
    onSuccess: () => {
      for (const prefix of invalidatePrefixes) {
        queryClient.invalidateQueries({ queryKey: ['lookups', prefix] })
      }
    },
  })
}

// Cache-key prefixes in one place, so a mutation cannot invalidate a mistyped
// key that then silently never refreshes.
export const LOOKUP_KEYS = {
  catalog: 'catalog',
  modules: 'modules',
  values: 'values',
  bundle: 'bundle',
  countries: 'countries',
  states: 'states',
  cities: 'cities',
  areas: 'areas',
  currencies: 'currencies',
  timezones: 'timezones',
  languages: 'languages',
  geoSummary: 'geo-summary',
  organization: 'organization',
} as const

// Every write touches the resolved option lists, so a mutation invalidates the
// read surfaces as a set rather than guessing which one it changed.
export const LOOKUP_READ_PREFIXES: ReadonlyArray<string> = [
  LOOKUP_KEYS.catalog,
  LOOKUP_KEYS.values,
  LOOKUP_KEYS.bundle,
]

export const GEO_READ_PREFIXES: ReadonlyArray<string> = [
  LOOKUP_KEYS.states,
  LOOKUP_KEYS.cities,
  LOOKUP_KEYS.areas,
  LOOKUP_KEYS.geoSummary,
  LOOKUP_KEYS.values,
  LOOKUP_KEYS.bundle,
]
