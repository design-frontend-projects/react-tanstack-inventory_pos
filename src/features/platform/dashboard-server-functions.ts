import { createServerFn } from '@tanstack/react-start'
import { platformBaseSchema } from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import { getPlatformDashboard } from '#/server/platform/dashboard-service'

export const getPlatformDashboardServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    requirePlatformPermission(
      await getCurrentUserContext({ accessToken: data.accessToken }),
      'platform.dashboard_view',
    )
    return getPlatformDashboard()
  })
