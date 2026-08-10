import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { broadcastRestaurantEvent } from '#/server/realtime/broadcast'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import * as orders from '#/server/restaurant/orders/order-service'
import * as orderItems from '#/server/restaurant/orders/order-item-service'
import * as orderSearch from '#/server/restaurant/orders/order-search'
import * as refunds from '#/server/restaurant/orders/refund-service'
import * as invoices from '#/server/restaurant/orders/invoice-service'
import * as partners from '#/server/restaurant/delivery/partner-service'
import * as deliveryService from '#/server/restaurant/delivery/delivery-service'
import * as floorRevenue from '#/server/restaurant/reporting/floor-revenue'
import * as taxConfigRepo from '#/server/repos/res-tax-config-repo'
import type { CurrentUserContext } from '#/types/auth'
import {
  deliveryPartnerCreateSchema,
  deliveryPartnerUpdateSchema,
  floorRevenueSchema,
  orderInvoiceSchema,
  orderItemQuantitySchema,
  orderPaperlessSchema,
  orderRefundSchema,
  orderSearchSchema,
  terminalDeliveryCreateSchema,
  terminalOrderOpenSchema,
} from '#/features/restaurant/terminal/validation'

// Server surface for the captain order terminal. Every function chains the
// guard triple (auth → tenant → permission); the only permission new to this
// surface is res.orders.refund — refunds are the classic till-fraud vector, so
// cashiers deliberately do not get it.

const accessTokenSchema = z.string().min(1)
const tenantIdSchema = z.string().uuid()
const idSchema = z.string().uuid()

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

const base = z.object({
  accessToken: accessTokenSchema,
  tenantId: tenantIdSchema,
})

// --- Order lifecycle --------------------------------------------------------

export const openTerminalOrderServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: terminalOrderOpenSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'res.orders.create',
      'res.cashier.access',
    ])
    const result = await orders.createOrder(context, data.tenantId, {
      branchId: data.input.branchId,
      tableId: data.input.tableId ?? null,
      customerId: data.input.customerId ?? null,
      orderType: data.input.orderType,
      channel: data.input.channel ?? 'POS',
      guestCount: data.input.guestCount,
      notes: data.input.notes ?? null,
    })
    broadcastRestaurantEvent(data.tenantId, ['orders', 'floor', 'kitchen'])
    return result
  })

export const updateOrderItemQuantityServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ input: orderItemQuantitySchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'res.orders.update',
      'res.orders.create',
    ])
    const result = await orderItems.updateItemQuantity(
      context,
      data.tenantId,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['orders', 'kitchen'])
    return result
  })

export const searchOrdersServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: orderSearchSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'res.orders.view')
    return orderSearch.searchOrders(context, data.tenantId, data.input)
  })

// --- Refunds ----------------------------------------------------------------

export const getOrderForRefundServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ orderId: idSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'res.orders.refund')
    return refunds.getOrderForRefund(context, data.tenantId, data.orderId)
  })

export const createOrderRefundServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: orderRefundSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'res.orders.refund')
    const result = await refunds.createOrderRefund(
      context,
      data.tenantId,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['orders', 'floor'])
    return result
  })

// --- Invoice / paperless ----------------------------------------------------

export const getOrderInvoiceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: orderInvoiceSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'res.cashier.access',
      'res.orders.view',
    ])
    return invoices.getOrderInvoice(context, data.tenantId, data.input)
  })

export const recordInvoicePrintServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: orderPaperlessSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'res.cashier.access',
      'res.orders.view',
    ])
    return invoices.recordInvoicePrint(
      context,
      data.tenantId,
      data.input.orderId,
    )
  })

export const markOrderPaperlessServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: orderPaperlessSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'res.cashier.access',
      'res.orders.update',
    ])
    return invoices.markOrderPaperless(
      context,
      data.tenantId,
      data.input.orderId,
    )
  })

// --- Delivery partners + terminal dispatch ----------------------------------

export const listDeliveryPartnersServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      branchId: idSchema.nullish(),
      includeInactive: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'res.delivery.view',
      'res.orders.create',
    ])
    return partners.listPartners(context, data.tenantId, {
      branchId: data.branchId ?? null,
      includeInactive: data.includeInactive,
    })
  })

export const createDeliveryPartnerServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: deliveryPartnerCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'res.delivery.manage')
    const result = await partners.createPartner(
      context,
      data.tenantId,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['delivery'])
    return result
  })

export const updateDeliveryPartnerServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: deliveryPartnerUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'res.delivery.manage')
    const result = await partners.updatePartner(
      context,
      data.tenantId,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['delivery'])
    return result
  })

// Creates the dispatch record (and its DELIVERY_FEE charge) for a terminal
// delivery order, then assigns the own-fleet driver when one was picked.
export const createTerminalDeliveryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: terminalDeliveryCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'res.orders.create',
      'res.delivery.manage',
    ])
    const { driverId, ...deliveryInput } = data.input
    const delivery = await deliveryService.createDelivery(
      context,
      data.tenantId,
      deliveryInput,
    )
    let result = delivery
    if (driverId && delivery) {
      result = await deliveryService.assignDriver(context, data.tenantId, {
        deliveryId: delivery.id,
        driverId,
      })
    }
    broadcastRestaurantEvent(data.tenantId, ['delivery', 'orders'])
    return result
  })

// --- Tax + analytics --------------------------------------------------------

export const listEffectiveTaxConfigsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ branchId: idSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'res.orders.view')
    const rows = await taxConfigRepo.listEffectiveTaxConfigs(
      data.tenantId,
      data.branchId,
    )
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      rate: row.rate.toString(),
      isInclusive: row.isInclusive,
      appliesTo: row.appliesTo,
      branchId: row.branchId,
    }))
  })

export const getFloorRevenueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: floorRevenueSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'res.analytics.view',
      'res.reports.view',
    ])
    const [byArea, trend] = await Promise.all([
      floorRevenue.getFloorRevenueBreakdown(context, data.tenantId, data.input),
      floorRevenue.getRevenueBuckets(context, data.tenantId, {
        ...data.input,
        bucket: data.input.bucket ?? 'day',
      }),
    ])
    return { byArea, trend }
  })
