import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  platUserActionSchema,
  platUserCreateSchema,
  platUserOverrideSchema,
  platUserUpdateSchema,
  platformBaseSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  applyPlatformUserAction,
  createPlatformUser,
  listPlatformUserOverrides,
  listPlatformUsers,
  setPlatformUserOverride,
  updatePlatformUser,
} from '#/server/platform/user-service'

async function resolveContext(
  data: { accessToken: string },
  permission: string,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listPlatformUsersServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({
      input: z.object({
        search: z.string().trim().max(120).optional(),
        status: z.enum(['active', 'suspended', 'disabled']).optional(),
      }),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.user_view')
    return listPlatformUsers(data.input)
  })

export const createPlatformUserServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: platUserCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.user_manage')
    return createPlatformUser(context, data.input)
  })

export const updatePlatformUserServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: platUserUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.user_manage')
    return updatePlatformUser(context, data.input)
  })

export const platformUserActionServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: platUserActionSchema }))
  .handler(async ({ data }) => {
    const permission =
      data.input.action === 'reset_password'
        ? 'platform.user_reset_password'
        : data.input.action === 'force_logout'
          ? 'platform.user_force_logout'
          : 'platform.user_manage'
    const context = await resolveContext(data, permission)
    return applyPlatformUserAction(context, data.input)
  })

export const listPlatformUserOverridesServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    platformBaseSchema.extend({
      input: z.object({ platUserId: z.string().uuid() }),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.user_view')
    return listPlatformUserOverrides(data.input.platUserId)
  })

export const setPlatformUserOverrideServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(platformBaseSchema.extend({ input: platUserOverrideSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.user_manage')
    return setPlatformUserOverride(context, data.input)
  })
