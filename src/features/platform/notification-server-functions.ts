import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  campaignActionSchema,
  campaignUpsertSchema,
  platformBaseSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePlatformPermission,
  requirePlatformUser,
} from '#/server/auth/platform-guard'
import {
  applyCampaignAction,
  listCampaignDeliveries,
  listCampaigns,
  listMyPlatformNotifications,
  listNotificationTemplates,
  markPlatformNotificationRead,
  upsertCampaign,
} from '#/server/platform/notification-service'

async function resolveContext(
  data: { accessToken: string },
  permission: string,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listNotificationTemplatesServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.notification_view')
    return listNotificationTemplates()
  })

export const listCampaignsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.notification_view')
    return listCampaigns()
  })

export const upsertCampaignServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: campaignUpsertSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.notification_send')
    return upsertCampaign(context, data.input)
  })

export const campaignActionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: campaignActionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.notification_send')
    return applyCampaignAction(context, data.input)
  })

export const listCampaignDeliveriesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      input: z.object({ campaignId: z.string().uuid() }),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.notification_view')
    return listCampaignDeliveries(data.input.campaignId)
  })

// The in-app inbox is self-scoped: any platform user can read their own feed.
export const listMyPlatformNotificationsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    const context = requirePlatformUser(
      await getCurrentUserContext({ accessToken: data.accessToken }),
    )
    return listMyPlatformNotifications(context.profileId)
  })

export const markPlatformNotificationReadServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    platformBaseSchema.extend({
      input: z.object({ deliveryId: z.string().uuid() }),
    }),
  )
  .handler(async ({ data }) => {
    const context = requirePlatformUser(
      await getCurrentUserContext({ accessToken: data.accessToken }),
    )
    return markPlatformNotificationRead(context.profileId, data.input.deliveryId)
  })
