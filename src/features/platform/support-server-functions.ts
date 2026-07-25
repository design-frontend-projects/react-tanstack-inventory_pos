import { createServerFn } from '@tanstack/react-start'
import {
  kbArticleUpsertSchema,
  platformBaseSchema,
  ticketCreateSchema,
  ticketIdSchema,
  ticketListSchema,
  ticketReplySchema,
  ticketUpdateSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  createSupportTicket,
  getSupportTicketDetail,
  listKbArticles,
  listSupportTickets,
  replyToSupportTicket,
  updateSupportTicket,
  upsertKbArticle,
} from '#/server/platform/support-service'

async function resolveContext(
  data: { accessToken: string },
  permission: string,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listSupportTicketsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: ticketListSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.support_view')
    return listSupportTickets(data.input)
  })

export const getSupportTicketDetailServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: ticketIdSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.support_view')
    return getSupportTicketDetail(data.input.ticketId)
  })

export const createSupportTicketServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: ticketCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.support_manage')
    return createSupportTicket(context, data.input)
  })

export const replyToSupportTicketServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: ticketReplySchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.support_manage')
    return replyToSupportTicket(context, data.input)
  })

export const updateSupportTicketServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: ticketUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.support_manage')
    return updateSupportTicket(context, data.input)
  })

export const listKbArticlesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.support_view')
    return listKbArticles()
  })

export const upsertKbArticleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: kbArticleUpsertSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.support_manage')
    return upsertKbArticle(context, data.input)
  })
