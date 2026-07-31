import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import * as layawayService from '#/server/pos/layaway-service'
import * as quoteService from '#/server/pos/quote-service'
import {
  layawayCancelSchema,
  layawayCreateSchema,
  layawayPaymentSchema,
  quoteConvertSchema,
  quoteCreateSchema,
  quoteMarkConvertedSchema,
} from '#/features/pos/layaway-validation'
import type { CurrentUserContext } from '#/types/auth'

// Quotes and layaway plans.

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

// --- Quotes ------------------------------------------------------------------

export const createPosQuoteServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: quoteCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.quote_create')
    return quoteService.createQuote(context, data.tenantId, data.input)
  })

export const listPosQuotesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      customerId: z.string().uuid().optional(),
      includeExpired: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.quote_create',
      'pos.access',
    ])
    // Lapsed quotes are swept here rather than by a scheduled job.
    await quoteService.expireQuotes(data.tenantId)
    return quoteService.listQuotes(context, data.tenantId, {
      customerId: data.customerId,
      includeExpired: data.includeExpired,
    })
  })

// Re-prices the quote and reports drift; the caller loads the result into the
// cart and checks out normally.
export const preparePosQuoteConversionServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ input: quoteConvertSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.quote_create')
    return quoteService.prepareQuoteConversion(
      context,
      data.tenantId,
      data.input.quoteId,
    )
  })

export const markPosQuoteConvertedServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: quoteMarkConvertedSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.quote_create')
    return quoteService.markQuoteConverted(
      context,
      data.tenantId,
      data.input.quoteId,
      data.input.saleId,
    )
  })

// --- Layaway -----------------------------------------------------------------

export const createPosLayawayServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: layawayCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.layaway_manage')
    return layawayService.createLayaway(context, data.tenantId, data.input)
  })

export const recordPosLayawayPaymentServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ input: layawayPaymentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.layaway_manage')
    return layawayService.recordInstallment(context, data.tenantId, data.input)
  })

export const completePosLayawayServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ planId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.layaway_manage')
    return layawayService.completeLayaway(context, data.tenantId, data.planId)
  })

export const cancelPosLayawayServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: layawayCancelSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.layaway_manage')
    return layawayService.cancelLayaway(context, data.tenantId, data.input)
  })

export const listPosLayawaysServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      status: z
        .enum(['ACTIVE', 'COMPLETED', 'CANCELLED', 'DEFAULTED'])
        .optional(),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.layaway_manage', 'pos.access'])
    return layawayService.listLayaways(data.tenantId, { status: data.status })
  })

export const getPosLayawayServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ planId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.layaway_manage',
      'pos.access',
    ])
    return layawayService.getLayaway(context, data.tenantId, data.planId)
  })
