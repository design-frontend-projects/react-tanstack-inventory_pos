'use client'

import {
  getTenantOrganizationServerFn,
  updateTenantOrganizationServerFn,
} from '#/features/lookups/organization-server-functions'
import {
  LOOKUP_KEYS,
  useLookupMutation,
  useLookupQuery,
} from '#/features/lookups/use-lookup-query'

// The tenant organization profile. Kept in the lookups module because every
// field it edits is backed by a reference catalog.

export function useTenantOrganization() {
  return useLookupQuery(
    [LOOKUP_KEYS.organization],
    getTenantOrganizationServerFn,
    undefined,
    { staleTimeMs: 5 * 60 * 1000 },
  )
}

export function useOrganizationMutations() {
  return {
    // Country / currency / locale changes ripple into every picker on screen,
    // so the whole lookup read surface is invalidated, not just the profile.
    update: useLookupMutation(updateTenantOrganizationServerFn, [
      LOOKUP_KEYS.organization,
      LOOKUP_KEYS.values,
      LOOKUP_KEYS.bundle,
    ]),
  }
}
