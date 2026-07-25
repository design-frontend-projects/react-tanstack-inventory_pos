import { createServerFn } from '@tanstack/react-start'
import {
  invoiceActionSchema,
  invoiceCreateSchema,
  paymentRecordSchema,
  platformBaseSchema,
  subscriptionActionSchema,
  subscriptionChangePlanSchema,
  subscriptionExtendSchema,
  subscriptionIdSchema,
  subscriptionListSchema,
  subscriptionRefundSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  applyInvoiceAction,
  applySubscriptionAction,
  changeSubscriptionPlan,
  createSubscriptionInvoice,
  extendSubscription,
  getPlatformSubscriptionDetail,
  listPlatformSubscriptions,
  recordInvoicePayment,
  refundSubscription,
} from '#/server/platform/subscription-service'

async function resolveContext(
  data: { accessToken: string },
  permission: string | Array<string>,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listPlatformSubscriptionsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema.extend({ input: subscriptionListSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.subscription_view')
    return listPlatformSubscriptions(data.input)
  })

export const getPlatformSubscriptionDetailServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema.extend({ input: subscriptionIdSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.subscription_view')
    return getPlatformSubscriptionDetail(data.input.subscriptionId)
  })

export const subscriptionActionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: subscriptionActionSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.subscription_manage')
    return applySubscriptionAction(context, data.input)
  })

export const changeSubscriptionPlanServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: subscriptionChangePlanSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.subscription_manage')
    return changeSubscriptionPlan(context, data.input)
  })

export const extendSubscriptionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: subscriptionExtendSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.subscription_manage')
    return extendSubscription(context, data.input)
  })

export const refundSubscriptionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: subscriptionRefundSchema }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.subscription_refund')
    return refundSubscription(context, data.input)
  })

export const createSubscriptionInvoiceServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema.extend({ input: invoiceCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.subscription_manage')
    return createSubscriptionInvoice(context, data.input)
  })

export const invoiceActionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: invoiceActionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.subscription_manage')
    return applyInvoiceAction(context, data.input)
  })

export const recordInvoicePaymentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: paymentRecordSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.subscription_manage')
    return recordInvoicePayment(context, data.input)
  })
