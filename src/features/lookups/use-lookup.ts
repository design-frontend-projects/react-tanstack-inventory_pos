'use client'

import * as React from 'react'
import {
  listLookupBundleServerFn,
  listLookupValuesServerFn,
} from '#/features/lookups/server-functions'
import { findDefaultCode, indexByCode } from '#/features/lookups/lookup-merge'
import {
  LOOKUP_KEYS,
  LOOKUP_STALE_MS,
  useLookupLocale,
  useLookupQuery,
} from '#/features/lookups/use-lookup-query'
import type { LookupOption } from '#/features/lookups/lookup-types'
import type { LookupTypeCode } from '#/features/lookups/lookup-catalog'

// The read side of the lookup API — what every picker in the app calls instead
// of declaring `const X_OPTIONS = [...]`.

export interface UseLookupOptions {
  // Hierarchical types (parent → child) and aliased geo reads both use this.
  parentCode?: string | null
  includeInactive?: boolean
  // Needs `lookup.override`; admin screens only, so a hidden value can be shown
  // with a badge and un-hidden.
  includeHidden?: boolean
  enabled?: boolean
}

export interface UseLookupResult {
  options: Array<LookupOption>
  byCode: Map<string, LookupOption>
  defaultCode: string | null
  typeName: string
  isLocked: boolean
  allowTenantValues: boolean
  isLoading: boolean
  isError: boolean
}

const EMPTY_OPTIONS: Array<LookupOption> = []

export function useLookup(
  typeCode: LookupTypeCode | string,
  options: UseLookupOptions = {},
): UseLookupResult {
  const locale = useLookupLocale()

  const query = useLookupQuery(
    [LOOKUP_KEYS.values, typeCode, locale],
    listLookupValuesServerFn,
    {
      input: {
        typeCode,
        locale,
        includeInactive: options.includeInactive,
        includeHidden: options.includeHidden,
        discriminator: options.parentCode ?? null,
      },
    },
    { enabled: options.enabled, staleTimeMs: LOOKUP_STALE_MS.values },
  )

  const resolvedOptions = query.data?.options ?? EMPTY_OPTIONS

  // Memoized so a select re-render does not rebuild the index on every keystroke.
  const byCode = React.useMemo(() => indexByCode(resolvedOptions), [resolvedOptions])
  const defaultCode = React.useMemo(() => findDefaultCode(resolvedOptions), [resolvedOptions])

  return {
    options: resolvedOptions,
    byCode,
    defaultCode,
    typeName: query.data?.typeName ?? typeCode,
    isLocked: query.data?.isLocked ?? false,
    allowTenantValues: query.data?.allowTenantValues ?? false,
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

// One request for a screen with many selects. Six <LookupSelect>s on a form
// would otherwise be six round-trips on mount, each re-resolving the same
// tenant context server-side.
export function useLookupBundle(typeCodes: ReadonlyArray<LookupTypeCode | string>): {
  bundles: Record<string, UseLookupResult>
  isLoading: boolean
  isError: boolean
} {
  const locale = useLookupLocale()
  // Sorted so ['a','b'] and ['b','a'] share one cache entry.
  const sorted = React.useMemo(() => [...typeCodes].sort(), [typeCodes])

  const query = useLookupQuery(
    [LOOKUP_KEYS.bundle, sorted.join(','), locale],
    listLookupBundleServerFn,
    { input: { typeCodes: sorted, locale } },
    { enabled: sorted.length > 0, staleTimeMs: LOOKUP_STALE_MS.values },
  )

  const bundles = React.useMemo(() => {
    const map: Record<string, UseLookupResult> = {}

    for (const typeCode of sorted) {
      const found = query.data?.find((entry) => entry.typeCode === typeCode)
      const resolvedOptions = found?.options ?? EMPTY_OPTIONS
      map[typeCode] = {
        options: resolvedOptions,
        byCode: indexByCode(resolvedOptions),
        defaultCode: findDefaultCode(resolvedOptions),
        typeName: found?.typeName ?? typeCode,
        isLocked: found?.isLocked ?? false,
        allowTenantValues: found?.allowTenantValues ?? false,
        isLoading: query.isLoading,
        isError: query.isError,
      }
    }

    return map
  }, [sorted, query.data, query.isLoading, query.isError])

  return { bundles, isLoading: query.isLoading, isError: query.isError }
}

// `{ value, label }` for the many existing screens that feed a plain option
// array into `FormFieldSpec` / `SelectFilter` rather than rendering a select
// themselves. This is the adapter that lets those screens drop their
// `const X_OPTIONS = [...]` without changing their field plumbing.
//
// `extraCodes` keeps codes that already exist in stored rows selectable even if
// the catalog no longer lists them — swapping a hardcoded array must never make
// existing data unrepresentable.
export function useLookupOptions(
  typeCode: LookupTypeCode | string,
  extraCodes: ReadonlyArray<string> = [],
): Array<{ value: string; label: string }> {
  const { options, byCode } = useLookup(typeCode)

  return React.useMemo(() => {
    const mapped = options.map((option) => ({
      value: option.code,
      label: option.label,
    }))
    const missing = extraCodes
      .filter((code) => !byCode.has(code))
      .map((code) => ({ value: code, label: code }))

    return [...mapped, ...missing]
    // Keyed on the contents of `extraCodes`, not its identity: every call site
    // passes a literal, so the array reference changes on each render.
  }, [options, byCode, extraCodes.join(',')])
}

export function useLookupMap(
  typeCode: LookupTypeCode | string,
): Map<string, LookupOption> {
  return useLookup(typeCode, { includeInactive: true, includeHidden: true }).byCode
}

// Renders a stored code as its label. Falls back to the raw code rather than an
// empty cell — a value with no label row is still information.
export function useLookupLabel(
  typeCode: LookupTypeCode | string,
  code: string | null | undefined,
): string {
  const { byCode } = useLookup(typeCode, { includeInactive: true, includeHidden: true })

  if (!code) return '—'
  return byCode.get(code)?.label ?? code
}
