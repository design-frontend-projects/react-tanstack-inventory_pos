'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { platformPayload } from '#/features/platform/use-platform-base'
import type { FlagUpsertInput } from '#/features/platform/platform-validation'
import {
  deletePlatformFlagServerFn,
  getPlatformFlagHistoryServerFn,
  listPlatformFlagsServerFn,
  setPlatformFlagAssignmentsServerFn,
  upsertPlatformFlagServerFn,
} from '#/features/platform/flag-server-functions'

export type PlatFlagRow = Awaited<
  ReturnType<typeof listPlatformFlagsServerFn>
>[number]

export function usePlatFlags() {
  return useQuery({
    queryKey: ['plat-flags'],
    queryFn: async () =>
      listPlatformFlagsServerFn({ data: await platformPayload() }),
  })
}

export function usePlatFlagHistory(flagId: string | null) {
  return useQuery({
    queryKey: ['plat-flag-history', flagId],
    queryFn: async () =>
      getPlatformFlagHistoryServerFn({
        data: { ...(await platformPayload()), input: { flagId: flagId! } },
      }),
    enabled: Boolean(flagId),
  })
}

export function usePlatFlagMutations() {
  const queryClient = useQueryClient()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['plat-flags'] })
    void queryClient.invalidateQueries({ queryKey: ['plat-flag-history'] })
  }

  const upsertFlag = useMutation({
    mutationFn: async (input: FlagUpsertInput) =>
      upsertPlatformFlagServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const setAssignments = useMutation({
    mutationFn: async (input: {
      flagId: string
      assignments: Array<{
        scopeType: 'tenant' | 'plan' | 'country'
        scopeValue: string
        isEnabled: boolean
      }>
    }) =>
      setPlatformFlagAssignmentsServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const deleteFlag = useMutation({
    mutationFn: async (input: { flagId: string }) =>
      deletePlatformFlagServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  return { upsertFlag, setAssignments, deleteFlag }
}
