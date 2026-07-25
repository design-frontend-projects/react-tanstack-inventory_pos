'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { platformPayload } from '#/features/platform/use-platform-base'
import type { SettingUpdateInput } from '#/features/platform/platform-validation'
import {
  listPlatformSettingsServerFn,
  updatePlatformSettingServerFn,
} from '#/features/platform/settings-server-functions'

export type PlatSettingsGroups = Awaited<
  ReturnType<typeof listPlatformSettingsServerFn>
>

export function usePlatSettings() {
  return useQuery({
    queryKey: ['plat-settings'],
    queryFn: async () =>
      listPlatformSettingsServerFn({ data: await platformPayload() }),
  })
}

export function usePlatSettingMutations() {
  const queryClient = useQueryClient()

  const updateSetting = useMutation({
    mutationFn: async (input: SettingUpdateInput) =>
      updatePlatformSettingServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (groups) => {
      queryClient.setQueryData(['plat-settings'], groups)
    },
  })

  return { updateSetting }
}
