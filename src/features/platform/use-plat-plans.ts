'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { platformPayload } from '#/features/platform/use-platform-base'
import type { PlanUpsertInput } from '#/features/platform/platform-validation'
import {
  archivePlatformPlanServerFn,
  clonePlatformPlanServerFn,
  listPlatformPlansServerFn,
  setPlanFeaturesServerFn,
  setPlanModulesServerFn,
  upsertPlatformPlanServerFn,
} from '#/features/platform/plan-server-functions'

export type PlatPlanRow = Awaited<
  ReturnType<typeof listPlatformPlansServerFn>
>[number]

export function usePlatPlans() {
  return useQuery({
    queryKey: ['plat-plans'],
    queryFn: async () =>
      listPlatformPlansServerFn({ data: await platformPayload() }),
  })
}

export function usePlatPlanMutations() {
  const queryClient = useQueryClient()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['plat-plans'] })
    void queryClient.invalidateQueries({ queryKey: ['plat-subscriptions'] })
    void queryClient.invalidateQueries({ queryKey: ['plat-dashboard'] })
  }

  const upsertPlan = useMutation({
    mutationFn: async (input: PlanUpsertInput) =>
      upsertPlatformPlanServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const setFeatures = useMutation({
    mutationFn: async (input: {
      planId: string
      features: Array<{
        code: string
        name: string
        description?: string | null
        isIncluded: boolean
        limitValue: number | null
      }>
    }) =>
      setPlanFeaturesServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const setModules = useMutation({
    mutationFn: async (input: { planId: string; moduleCodes: Array<string> }) =>
      setPlanModulesServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const clonePlan = useMutation({
    mutationFn: async (input: { planId: string; code: string; name: string }) =>
      clonePlatformPlanServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const archivePlan = useMutation({
    mutationFn: async (input: { planId: string; archive: boolean }) =>
      archivePlatformPlanServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  return { upsertPlan, setFeatures, setModules, clonePlan, archivePlan }
}
