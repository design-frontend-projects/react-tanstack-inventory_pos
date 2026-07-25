import { createServerFn } from '@tanstack/react-start'
import {
  platformBaseSchema,
  settingUpdateSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  listPlatformSettings,
  updatePlatformSetting,
} from '#/server/platform/settings-service'

export const listPlatformSettingsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    requirePlatformPermission(
      await getCurrentUserContext({ accessToken: data.accessToken }),
      'platform.settings_view',
    )
    return listPlatformSettings()
  })

export const updatePlatformSettingServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: settingUpdateSchema }))
  .handler(async ({ data }) => {
    const context = requirePlatformPermission(
      await getCurrentUserContext({ accessToken: data.accessToken }),
      'platform.settings_manage',
    )
    return updatePlatformSetting(context, data.input)
  })
