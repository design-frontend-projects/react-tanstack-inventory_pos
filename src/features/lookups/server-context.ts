import { z } from 'zod'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePermission, requireTenantAccess } from '#/server/auth/tenant-guard'
import type { CurrentUserContext } from '#/types/auth'

// Shared input envelope and guard chain for every tenant-facing Lookup server
// function. `resolveLookupContext` is the module's single security boundary:
// token → tenant membership → permission. A handler that skips it would leak
// another workspace's reference data, so every handler in
// features/lookups/*-server-functions starts with this call.

export const lookupBase = z.object({
  accessToken: z.string().min(1),
  tenantId: z.string().uuid(),
})

export const lookupWithId = lookupBase.extend({ id: z.string().uuid() })

export async function resolveLookupContext(
  data: { accessToken: string; tenantId: string },
  permission: Array<string> | string,
): Promise<CurrentUserContext> {
  return requirePermission(
    requireTenantAccess(
      await getCurrentUserContext({
        accessToken: data.accessToken,
        tenantId: data.tenantId,
      }),
      data.tenantId,
    ),
    permission,
  )
}

// Permission codes, hoisted so a typo is a compile error at the call site
// rather than a silent 403 at runtime.
export const LOOKUP_VIEW = 'lookup.view'
export const LOOKUP_MANAGE = 'lookup.manage'
export const LOOKUP_OVERRIDE = 'lookup.override'
export const LOOKUP_TYPE_MANAGE = 'lookup.type_manage'
export const LOOKUP_GEO_MANAGE = 'lookup.geo_manage'
export const LOOKUP_IMPORT = 'lookup.import'
