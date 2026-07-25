'use client'

import { useQuery } from '@tanstack/react-query'
import { getPlatformDashboardServerFn } from '#/features/platform/dashboard-server-functions'
import { platformPayload } from '#/features/platform/use-platform-base'

export type PlatDashboardPayload = Awaited<
  ReturnType<typeof getPlatformDashboardServerFn>
>

export function usePlatDashboard(enabled = true) {
  return useQuery({
    queryKey: ['plat-dashboard'],
    queryFn: async () =>
      getPlatformDashboardServerFn({ data: await platformPayload() }),
    enabled,
    refetchInterval: 60_000,
  })
}
