import { z } from 'zod'

// Returns, refunds, voids and exchanges.

const money = z
  .string()
  .regex(/^-?\d+(\.\d{1,6})?$/, 'Enter a valid amount')
  .max(24)

const positiveMoney = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Enter a valid amount')
  .max(24)

const quantity = z
  .string()
  .regex(/^\d+(\.\d{1,4})?$/, 'Enter a valid quantity')
  .max(20)

// A sale is found by id (from a list) or by the number printed on the receipt.
export const saleLookupSchema = z
  .object({
    saleId: z.string().uuid().nullish(),
    receiptNumber: z.string().max(60).nullish(),
  })
  .refine((value) => Boolean(value.saleId || value.receiptNumber), {
    message: 'Provide a sale id or a receipt number',
  })

export const refundLineSchema = z.object({
  posSaleLineId: z.string().uuid().nullish(),
  productId: z.string().uuid().nullish(),
  variantId: z.string().uuid().nullish(),
  uomId: z.string().uuid().nullish(),
  quantity,
  unitPrice: positiveMoney.nullish(),
  restock: z.boolean().nullish(),
  reasonCodeId: z.string().uuid().nullish(),
  lotId: z.string().uuid().nullish(),
  serialId: z.string().uuid().nullish(),
})

export const refundTenderSchema = z.object({
  methodCode: z.string().min(1).max(40),
  amount: positiveMoney,
  reference: z.string().max(120).nullish(),
})

export const refundSchema = z.object({
  originalSaleId: z.string().uuid().nullish(),
  idempotencyKey: z.string().uuid().nullish(),
  posSessionId: z.string().uuid().nullish(),
  registerId: z.string().uuid().nullish(),
  customerId: z.string().uuid().nullish(),
  reasonCodeId: z.string().uuid().nullish(),
  notes: z.string().max(400).nullish(),
  lines: z.array(refundLineSchema).min(1).max(200),
  refundTenders: z.array(refundTenderSchema).max(10).optional(),
  refundToStoreCredit: z.boolean().optional(),
  approverProfileId: z.string().uuid().nullish(),
  overrideNote: z.string().max(400).nullish(),
})

export const voidSaleSchema = z.object({
  posSaleId: z.string().uuid(),
  reasonCodeId: z.string().uuid().nullish(),
  approverProfileId: z.string().uuid().nullish(),
  note: z.string().max(400).nullish(),
})

export const exchangeLinkSchema = z.object({
  originalSaleId: z.string().uuid(),
  returnSaleId: z.string().uuid(),
  replacementSaleId: z.string().uuid(),
  netDifference: money,
})

export const saleListFilterSchema = z.object({
  status: z
    .enum([
      'OPEN',
      'PARKED',
      'COMPLETED',
      'REFUNDED',
      'PARTIALLY_REFUNDED',
      'VOIDED',
    ])
    .optional(),
  saleKind: z
    .enum(['SALE', 'RETURN', 'EXCHANGE', 'LAYAWAY', 'QUOTE'])
    .optional(),
  posSessionId: z.string().uuid().optional(),
  posRegisterId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  search: z.string().max(120).optional(),
  from: z.string().datetime().nullish(),
  to: z.string().datetime().nullish(),
  take: z.number().int().min(1).max(200).optional(),
})

export type RefundValues = z.infer<typeof refundSchema>
export type RefundLineValues = z.infer<typeof refundLineSchema>
export type VoidSaleValues = z.infer<typeof voidSaleSchema>
export type SaleListFilterValues = z.infer<typeof saleListFilterSchema>
