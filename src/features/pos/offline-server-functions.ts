import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import * as syncService from '#/server/pos/sync-service'
import * as opsRepo from '#/server/repos/pos-ops-repo'
import { offlineBatchSchema } from '#/features/pos/config-validation'
import type { CurrentUserContext } from '#/types/auth'

// Offline replay surface. These are the first consumers of `offlineBatchSchema`,
// which was defined alongside the `PosSyncLog` model but had no endpoint until
// now.

const base = z.object({
  accessToken: z.string().min(1),
  tenantId: z.string().uuid(),
})

async function resolveContext(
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

export const syncOfflinePosSalesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: offlineBatchSchema }))
  .handler(async ({ data }) => {
    // Replaying a sale IS selling, so it needs the same right to sell plus the
    // offline permission — not a weaker one.
    const context = await resolveContext(data, 'pos.sell')
    return syncService.syncOfflineBatch(context, data.tenantId, {
      registerId: data.input.registerId,
      deviceId: data.input.deviceId,
      items: data.input.items as never,
    })
  })

export const listPosSyncLogServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      status: z
        .enum(['RECEIVED', 'APPLIED', 'DUPLICATE', 'VARIANCE', 'REJECTED'])
        .optional(),
      posRegisterId: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.offline_sync_manage', 'pos.sessions_view'])
    return syncService.listSyncLog(data.tenantId, {
      status: data.status,
      posRegisterId: data.posRegisterId,
    })
  })

// A supervisor accepting (or rejecting) a variance the replay could not settle
// on its own.
export const resolvePosSyncAttemptServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      idempotencyKey: z.string().uuid(),
      status: z.enum(['APPLIED', 'REJECTED']),
      note: z.string().max(400).nullish(),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.offline_sync_manage')
    await opsRepo.resolveSyncAttempt(data.tenantId, data.idempotencyKey, {
      status: data.status,
      errorMessage: data.note ?? null,
    })
    return { success: true }
  })
