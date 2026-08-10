import { z } from 'zod'
import {
  orderChannelSchema,
  orderStatusSchema,
  orderTypeSchema,
  paymentMethodSchema,
} from '#/features/restaurant/orders/validation'

// Zod schemas for the captain terminal server functions.

const decimalString = z
  .union([z.string(), z.number()])
  .transform((value) =>
    typeof value === 'number' ? value.toString() : value.trim(),
  )
  .refine(
    (value) => value.length > 0 && !Number.isNaN(Number(value)),
    'Must be a numeric value',
  )

// Opening an order from the terminal. DINE_IN requires a table — the flow is
// floor → table → menu, never a floating dine-in check.
export const terminalOrderOpenSchema = z
  .object({
    branchId: z.string().uuid(),
    orderType: orderTypeSchema,
    channel: orderChannelSchema.optional(),
    tableId: z.string().uuid().nullish(),
    guestCount: z.number().int().min(1).max(200).optional(),
    customerId: z.string().uuid().nullish(),
    notes: z.string().trim().max(1000).nullish(),
  })
  .refine(
    (value) => value.orderType !== 'DINE_IN' || Boolean(value.tableId),
    'Dine-in orders require a table — pick one from the floor first',
  )

export const orderItemQuantitySchema = z.object({
  orderId: z.string().uuid(),
  itemId: z.string().uuid(),
  quantity: z.number().min(0.001).max(999),
})

export const orderRefundSchema = z.object({
  orderId: z.string().uuid(),
  lines: z
    .array(
      z.object({
        orderItemId: z.string().uuid(),
        quantity: decimalString,
        restock: z.boolean().nullish(),
      }),
    )
    .min(1),
  reason: z.string().trim().max(500).nullish(),
  reasonId: z.string().uuid().nullish(),
  refundTenders: z
    .array(
      z.object({
        method: paymentMethodSchema,
        amount: decimalString,
        reference: z.string().trim().max(200).nullish(),
      }),
    )
    .nullish(),
})

export const orderInvoiceSchema = z.object({
  orderId: z.string().uuid(),
  isReprint: z.boolean().optional(),
})

export const orderPaperlessSchema = z.object({
  orderId: z.string().uuid(),
})

export const orderSearchSchema = z.object({
  branchId: z.string().uuid().optional(),
  query: z.string().trim().max(120).optional(),
  status: orderStatusSchema.optional(),
  orderType: orderTypeSchema.optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.number().int().min(1).max(200).optional(),
})

export const deliveryPartnerCreateSchema = z.object({
  branchId: z.string().uuid().nullish(),
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(40).nullish(),
  contactEmail: z.string().trim().email().max(200).nullish(),
  commissionRate: decimalString.optional(),
})

export const deliveryPartnerUpdateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(200).optional(),
  phone: z.string().trim().max(40).nullish(),
  contactEmail: z.string().trim().email().max(200).nullish(),
  commissionRate: decimalString.optional(),
  isActive: z.boolean().optional(),
})

// Terminal delivery dispatch: own driver OR third-party partner, never both.
export const terminalDeliveryCreateSchema = z
  .object({
    branchId: z.string().uuid(),
    orderId: z.string().uuid(),
    zoneId: z.string().uuid().nullish(),
    partnerId: z.string().uuid().nullish(),
    driverId: z.string().uuid().nullish(),
    contactName: z.string().trim().min(1).max(200),
    contactPhone: z.string().trim().min(3).max(40),
    feeAmount: decimalString.nullish(),
    addressLine: z.string().trim().min(1).max(500),
    addressNotes: z.string().trim().max(500).nullish(),
  })
  .refine(
    (value) => !(value.partnerId && value.driverId),
    'Choose an own driver OR a third-party partner, not both',
  )

export const floorRevenueSchema = z.object({
  branchId: z.string().uuid().optional(),
  from: z.string().datetime(),
  to: z.string().datetime(),
  bucket: z.enum(['day', 'week']).optional(),
})

export type TerminalOrderOpenInput = z.infer<typeof terminalOrderOpenSchema>
export type OrderItemQuantityInput = z.infer<typeof orderItemQuantitySchema>
export type OrderRefundInput = z.infer<typeof orderRefundSchema>
export type OrderSearchInput = z.infer<typeof orderSearchSchema>
export type DeliveryPartnerCreateInput = z.infer<
  typeof deliveryPartnerCreateSchema
>
export type DeliveryPartnerUpdateInput = z.infer<
  typeof deliveryPartnerUpdateSchema
>
export type TerminalDeliveryCreateInput = z.infer<
  typeof terminalDeliveryCreateSchema
>
export type FloorRevenueInput = z.infer<typeof floorRevenueSchema>
