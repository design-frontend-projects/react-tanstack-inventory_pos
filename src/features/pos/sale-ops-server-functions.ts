import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import * as returnService from '#/server/pos/return-service'
import * as saleQueryService from '#/server/pos/sale-query-service'
import {
  exchangeLinkSchema,
  refundSchema,
  saleListFilterSchema,
  saleLookupSchema,
  voidSaleSchema,
} from '#/features/pos/sale-ops-validation'
import type { CurrentUserContext } from '#/types/auth'

// Returns, refunds, voids, exchanges, and the enterprise sale reads that the
// orders/returns screens use. The legacy `server-functions.ts` sale surface is
// superseded by this file and must not be used by new screens.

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

// --- Reads -------------------------------------------------------------------

export const listPosSalesDetailedServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ filters: saleListFilterSchema.optional() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.orders_view',
      'pos.access',
    ])
    const filters = data.filters ?? {}
    return saleQueryService.listSales(context, data.tenantId, {
      status: filters.status,
      saleKind: filters.saleKind,
      posSessionId: filters.posSessionId,
      posRegisterId: filters.posRegisterId,
      customerId: filters.customerId,
      search: filters.search,
      from: filters.from ? new Date(filters.from) : undefined,
      to: filters.to ? new Date(filters.to) : undefined,
      take: filters.take,
    })
  })

export const getPosSaleDetailServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ saleId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.orders_view',
      'pos.access',
    ])
    return saleQueryService.getSaleDetail(context, data.tenantId, data.saleId)
  })

// Receipt lookup for the return flow — resolves by id or printed receipt number
// and reports what is still returnable on each line.
export const getPosSaleForReturnServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ lookup: saleLookupSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.refund',
      'pos.returns_view',
    ])
    return returnService.getSaleForReturn(context, data.tenantId, data.lookup)
  })

// --- Writes ------------------------------------------------------------------

export const createPosRefundServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: refundSchema }))
  .handler(async ({ data }) => {
    // A no-receipt refund carries its own extra permission check inside the
    // service, where the tenant policy is also known.
    const context = await resolveContext(data, 'pos.refund')
    return returnService.createRefund(context, data.tenantId, data.input)
  })

export const voidPosSaleEnterpriseServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: voidSaleSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, ['pos.void', 'pos.approve_void'])
    return returnService.voidSale(context, data.tenantId, data.input)
  })

export const linkPosExchangeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: exchangeLinkSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.exchange')
    return returnService.linkExchange(context, data.tenantId, data.input)
  })

export const refundPosToGiftCardServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      input: z.object({
        code: z.string().min(1).max(60),
        amount: z.string().regex(/^\d+(\.\d{1,6})?$/),
        reference: z.string().max(120).nullish(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.refund',
      'pos.tender_gift_card',
    ])
    return returnService.refundToGiftCard(context, data.tenantId, data.input)
  })
