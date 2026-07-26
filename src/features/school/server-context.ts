import { z } from 'zod'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import type { CurrentUserContext } from '#/types/auth'

// Shared input envelope and guard chain for every School server function.
// `resolveSchoolContext` is the module's single security boundary: token →
// tenant membership → permission. A school server function that skips it would
// leak cross-tenant data, so every handler in features/school/*-server-functions
// starts with this call.

export const schoolBase = z.object({
  accessToken: z.string().min(1),
  tenantId: z.string().uuid(),
})

export const schoolWithId = schoolBase.extend({ id: z.string().uuid() })

export async function resolveSchoolContext(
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
