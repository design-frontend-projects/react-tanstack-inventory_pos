import { z } from 'zod'
import { priceCartSchema } from '#/features/pos/config-validation'

// Quotes and layaway both start from a priced cart, so they extend the same
// cart schema the sell screen already validates against.

const positiveMoney = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Enter a valid amount')
  .max(24)

export const quoteCreateSchema = priceCartSchema.extend({
  posSessionId: z.string().uuid().nullish(),
  customerName: z.string().max(160).nullish(),
  notes: z.string().max(400).nullish(),
  validUntil: z.string().datetime().nullish(),
})

export const quoteConvertSchema = z.object({
  quoteId: z.string().uuid(),
})

export const quoteMarkConvertedSchema = z.object({
  quoteId: z.string().uuid(),
  saleId: z.string().uuid(),
})

export const layawayCreateSchema = priceCartSchema.extend({
  posSessionId: z.string().uuid().nullish(),
  customerName: z.string().max(160).nullish(),
  notes: z.string().max(400).nullish(),
  depositAmount: positiveMoney,
  depositMethodCode: z.string().min(1).max(40),
  installmentCount: z.number().int().min(1).max(60).optional(),
  firstDueDate: z.string().datetime().nullish(),
  dueEveryDays: z.number().int().min(1).max(365).optional(),
  expiresAt: z.string().datetime().nullish(),
})

export const layawayPaymentSchema = z.object({
  planId: z.string().uuid(),
  amount: positiveMoney,
  methodCode: z.string().min(1).max(40),
  reference: z.string().max(120).nullish(),
  nextDueDate: z.string().datetime().nullish(),
})

export const layawayCancelSchema = z.object({
  planId: z.string().uuid(),
  cancellationFee: positiveMoney.nullish(),
  refundToStoreCredit: z.boolean().optional(),
  reasonCodeId: z.string().uuid().nullish(),
  approverProfileId: z.string().uuid().nullish(),
  note: z.string().max(400).nullish(),
})

export type QuoteCreateValues = z.infer<typeof quoteCreateSchema>
export type LayawayCreateValues = z.infer<typeof layawayCreateSchema>
export type LayawayPaymentValues = z.infer<typeof layawayPaymentSchema>
export type LayawayCancelValues = z.infer<typeof layawayCancelSchema>
