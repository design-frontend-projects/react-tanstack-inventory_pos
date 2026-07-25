'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { platformPayload } from '#/features/platform/use-platform-base'
import type { PlatUserCreateInput } from '#/features/platform/platform-validation'
import {
  createPlatformUserServerFn,
  listPlatformUserOverridesServerFn,
  listPlatformUsersServerFn,
  platformUserActionServerFn,
  setPlatformUserOverrideServerFn,
  updatePlatformUserServerFn,
} from '#/features/platform/user-server-functions'

export type PlatUserRow = Awaited<
  ReturnType<typeof listPlatformUsersServerFn>
>[number]

export function usePlatUsers(filters: {
  search?: string
  status?: 'active' | 'suspended' | 'disabled'
}) {
  return useQuery({
    queryKey: ['plat-users', filters],
    queryFn: async () =>
      listPlatformUsersServerFn({
        data: { ...(await platformPayload()), input: filters },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatUserOverrides(platUserId: string | null) {
  return useQuery({
    queryKey: ['plat-user-overrides', platUserId],
    queryFn: async () =>
      listPlatformUserOverridesServerFn({
        data: {
          ...(await platformPayload()),
          input: { platUserId: platUserId! },
        },
      }),
    enabled: Boolean(platUserId),
  })
}

export function usePlatUserMutations() {
  const queryClient = useQueryClient()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['plat-users'] })
  }

  const createUser = useMutation({
    mutationFn: async (input: PlatUserCreateInput) =>
      createPlatformUserServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const updateUser = useMutation({
    mutationFn: async (input: {
      platUserId: string
      roleCode?: PlatUserCreateInput['roleCode']
      status?: 'active' | 'suspended' | 'disabled'
      notes?: string | null
    }) =>
      updatePlatformUserServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const applyAction = useMutation({
    mutationFn: async (input: {
      platUserId: string
      action: 'reset_password' | 'force_logout' | 'delete'
    }) =>
      platformUserActionServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const setOverride = useMutation({
    mutationFn: async (input: {
      platUserId: string
      permissionCode: string
      isAllowed: boolean | null
    }) =>
      setPlatformUserOverrideServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (_result, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ['plat-user-overrides', variables.platUserId],
      })
    },
  })

  return { createUser, updateUser, applyAction, setOverride }
}
