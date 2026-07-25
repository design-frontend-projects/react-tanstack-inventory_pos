import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  planArchiveSchema,
  planCloneSchema,
  planFeaturesSetSchema,
  planModulesSetSchema,
  planUpsertSchema,
  platformBaseSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  archivePlatformPlan,
  clonePlatformPlan,
  getPlatformPlan,
  listPlatformPlans,
  setPlanFeatures,
  setPlanModules,
  upsertPlatformPlan,
} from '#/server/platform/plan-service'

async function resolveContext(
  data: { accessToken: string },
  permission: string,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listPlatformPlansServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema)
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.plan_view')
    return listPlatformPlans()
  })

export const getPlatformPlanServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    platformBaseSchema.extend({ input: z.object({ planId: z.string().uuid() }) }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.plan_view')
    return getPlatformPlan(data.input.planId)
  })

export const upsertPlatformPlanServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: planUpsertSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.plan_manage')
    return upsertPlatformPlan(context, data.input)
  })

export const setPlanFeaturesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: planFeaturesSetSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.plan_manage')
    return setPlanFeatures(context, data.input)
  })

export const setPlanModulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: planModulesSetSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.plan_manage')
    return setPlanModules(context, data.input)
  })

export const clonePlatformPlanServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: planCloneSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.plan_manage')
    return clonePlatformPlan(context, data.input)
  })

export const archivePlatformPlanServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: planArchiveSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.plan_manage')
    return archivePlatformPlan(context, data.input)
  })
