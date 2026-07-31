import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import * as catalogService from '#/server/pos/catalog-service'
import { catalogSyncSchema } from '#/features/pos/config-validation'
import type { CurrentUserContext } from '#/types/auth'

// Catalog and customer reads for the sell screen, gated on POS permissions
// rather than the catalogue-management ones a cashier has no business holding.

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

export const getPosCatalogServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      warehouseId: z.string().uuid().nullish(),
      registerId: z.string().uuid().nullish(),
      search: z.string().max(120).nullish(),
      categoryId: z.string().uuid().nullish(),
      take: z.number().int().min(1).max(2000).optional(),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.access')
    return catalogService.getPosCatalog(data.tenantId, {
      warehouseId: data.warehouseId,
      registerId: data.registerId,
      search: data.search,
      categoryId: data.categoryId,
      take: data.take,
    })
  })

// Delta pull for the offline catalog cache: the device sends the version stamp
// it already holds and receives only what changed since.
export const syncPosCatalogServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: catalogSyncSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.offline_sell', 'pos.access'])
    return catalogService.getPosCatalog(data.tenantId, {
      warehouseId: data.input.warehouseId,
      registerId: data.input.registerId,
      since: data.input.since,
    })
  })

export const resolvePosBarcodeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ barcode: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.access')
    return catalogService.resolveBarcode(data.tenantId, data.barcode)
  })

export const searchPosCustomersServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      search: z.string().max(120).default(''),
      take: z.number().int().min(1).max(50).optional(),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.assign_customer', 'pos.access'])
    return catalogService.searchPosCustomers(
      data.tenantId,
      data.search,
      data.take,
    )
  })
