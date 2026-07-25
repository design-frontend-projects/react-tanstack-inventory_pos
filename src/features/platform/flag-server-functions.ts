import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  flagAssignmentsSchema,
  flagDeleteSchema,
  flagUpsertSchema,
  platformBaseSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  deletePlatformFlag,
  getPlatformFlagHistory,
  listPlatformFlags,
  setPlatformFlagAssignments,
  upsertPlatformFlag,
} from '#/server/platform/flag-service'

async function resolveContext(
  data: { accessToken: string },
  permission: string,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listPlatformFlagsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.flag_view')
    return listPlatformFlags()
  })

export const upsertPlatformFlagServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: flagUpsertSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.flag_manage')
    return upsertPlatformFlag(context, data.input)
  })

export const setPlatformFlagAssignmentsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema.extend({ input: flagAssignmentsSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.flag_manage')
    return setPlatformFlagAssignments(context, data.input)
  })

export const deletePlatformFlagServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: flagDeleteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.flag_manage')
    return deletePlatformFlag(context, data.input)
  })

export const getPlatformFlagHistoryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      input: z.object({ flagId: z.string().uuid() }),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.flag_view')
    return getPlatformFlagHistory(data.input.flagId)
  })
