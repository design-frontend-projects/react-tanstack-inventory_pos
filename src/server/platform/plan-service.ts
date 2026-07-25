import type {
  PlanUpsertInput,
} from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import {
  ConflictError,
  NotFoundError,
} from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'

// Subscription plan builder: pricing, features/limits, and module bundles.

const planInclude = {
  features: { orderBy: { displayOrder: 'asc' as const } },
  planModules: { include: { platModule: true } },
  _count: { select: { subscriptions: true } },
}

function serializePlan(
  plan: NonNullable<
    Awaited<ReturnType<typeof findPlanRow>>
  >,
) {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    priceMonthly: plan.priceMonthly.toString(),
    priceYearly: plan.priceYearly?.toString() ?? null,
    currency: plan.currency,
    trialDays: plan.trialDays,
    isActive: plan.isActive,
    isDefault: plan.isDefault,
    isArchived: plan.isArchived,
    isPublic: plan.isPublic,
    badge: plan.badge,
    displayOrder: plan.displayOrder,
    subscriberCount: plan._count.subscriptions,
    features: plan.features.map((feature) => ({
      id: feature.id,
      code: feature.code,
      name: feature.name,
      description: feature.description,
      isIncluded: feature.isIncluded,
      limitValue: feature.limitValue,
      displayOrder: feature.displayOrder,
    })),
    modules: plan.planModules
      .filter((entry) => entry.isIncluded)
      .map((entry) => ({
        platModuleId: entry.platModuleId,
        code: entry.platModule.code,
        name: entry.platModule.name,
        status: entry.platModule.status.toLowerCase(),
        tier: entry.platModule.tier.toLowerCase(),
      })),
  }
}

export type PlatPlanItem = ReturnType<typeof serializePlan>

function findPlanRow(planId: string) {
  return prisma.ownerSubscriptionPlan.findFirst({
    where: { id: planId, deletedAt: null },
    include: planInclude,
  })
}

export async function listPlatformPlans() {
  const plans = await prisma.ownerSubscriptionPlan.findMany({
    where: { deletedAt: null },
    include: planInclude,
    orderBy: [{ isArchived: 'asc' }, { displayOrder: 'asc' }],
  })

  return plans.map(serializePlan)
}

export async function getPlatformPlan(planId: string) {
  const plan = await findPlanRow(planId)
  if (!plan) {
    throw new NotFoundError('Plan not found.')
  }
  return serializePlan(plan)
}

export async function upsertPlatformPlan(
  context: PlatformUserContext,
  input: PlanUpsertInput,
) {
  const duplicate = await prisma.ownerSubscriptionPlan.findFirst({
    where: {
      code: input.code,
      ...(input.planId ? { id: { not: input.planId } } : {}),
    },
    select: { id: true },
  })
  if (duplicate) {
    throw new ConflictError('A plan with this code already exists.')
  }

  const data = {
    code: input.code,
    name: input.name,
    description: input.description ?? null,
    priceMonthly: Number(input.priceMonthly),
    priceYearly:
      input.priceYearly === null || input.priceYearly === undefined
        ? null
        : Number(input.priceYearly),
    currency: input.currency.toUpperCase(),
    trialDays: input.trialDays,
    isDefault: input.isDefault,
    isPublic: input.isPublic,
    badge: input.badge ?? null,
    displayOrder: input.displayOrder,
  }

  const planId = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.ownerSubscriptionPlan.updateMany({
        where: { isDefault: true, ...(input.planId ? { id: { not: input.planId } } : {}) },
        data: { isDefault: false },
      })
    }

    const plan = input.planId
      ? await tx.ownerSubscriptionPlan.update({
          where: { id: input.planId },
          data,
        })
      : await tx.ownerSubscriptionPlan.create({
          data: { ...data, isActive: true },
        })

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: input.planId
          ? 'platform.plan_updated'
          : 'platform.plan_created',
        entityType: 'owner_subscription_plan',
        entityId: plan.id,
        newValues: { code: input.code, name: input.name },
      },
      tx,
    )

    return plan.id
  })

  return getPlatformPlan(planId)
}

export async function setPlanFeatures(
  context: PlatformUserContext,
  input: {
    planId: string
    features: Array<{
      code: string
      name: string
      description?: string | null
      isIncluded: boolean
      limitValue: number | null
    }>
  },
) {
  const plan = await findPlanRow(input.planId)
  if (!plan) {
    throw new NotFoundError('Plan not found.')
  }

  await prisma.$transaction(async (tx) => {
    const keepCodes = input.features.map((feature) => feature.code)
    await tx.ownerSubscriptionPlanFeature.deleteMany({
      where: { planId: plan.id, code: { notIn: keepCodes } },
    })

    for (const [index, feature] of input.features.entries()) {
      await tx.ownerSubscriptionPlanFeature.upsert({
        where: { planId_code: { planId: plan.id, code: feature.code } },
        update: {
          name: feature.name,
          description: feature.description ?? null,
          isIncluded: feature.isIncluded,
          limitValue: feature.limitValue,
          displayOrder: index,
        },
        create: {
          planId: plan.id,
          code: feature.code,
          name: feature.name,
          description: feature.description ?? null,
          isIncluded: feature.isIncluded,
          limitValue: feature.limitValue,
          displayOrder: index,
        },
      })
    }

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.plan_features_updated',
        entityType: 'owner_subscription_plan',
        entityId: plan.id,
        newValues: { featureCount: input.features.length },
      },
      tx,
    )
  })

  return getPlatformPlan(plan.id)
}

export async function setPlanModules(
  context: PlatformUserContext,
  input: { planId: string; moduleCodes: Array<string> },
) {
  const plan = await findPlanRow(input.planId)
  if (!plan) {
    throw new NotFoundError('Plan not found.')
  }

  const modules = await prisma.platModule.findMany({
    where: { code: { in: input.moduleCodes }, deletedAt: null },
    select: { id: true, code: true },
  })

  await prisma.$transaction(async (tx) => {
    await tx.platPlanModule.deleteMany({
      where: {
        planId: plan.id,
        platModuleId: { notIn: modules.map((module) => module.id) },
      },
    })

    for (const module of modules) {
      await tx.platPlanModule.upsert({
        where: {
          planId_platModuleId: { planId: plan.id, platModuleId: module.id },
        },
        update: { isIncluded: true },
        create: {
          planId: plan.id,
          platModuleId: module.id,
          isIncluded: true,
        },
      })
    }

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.plan_modules_updated',
        entityType: 'owner_subscription_plan',
        entityId: plan.id,
        newValues: { moduleCodes: modules.map((module) => module.code) },
      },
      tx,
    )
  })

  return getPlatformPlan(plan.id)
}

export async function clonePlatformPlan(
  context: PlatformUserContext,
  input: { planId: string; code: string; name: string },
) {
  const source = await findPlanRow(input.planId)
  if (!source) {
    throw new NotFoundError('Plan not found.')
  }

  const duplicate = await prisma.ownerSubscriptionPlan.findFirst({
    where: { code: input.code },
    select: { id: true },
  })
  if (duplicate) {
    throw new ConflictError('A plan with this code already exists.')
  }

  const cloneId = await prisma.$transaction(async (tx) => {
    const clone = await tx.ownerSubscriptionPlan.create({
      data: {
        code: input.code,
        name: input.name,
        description: source.description,
        priceMonthly: source.priceMonthly,
        priceYearly: source.priceYearly,
        currency: source.currency,
        trialDays: source.trialDays,
        isActive: true,
        isDefault: false,
        isPublic: source.isPublic,
        badge: source.badge,
        displayOrder: source.displayOrder + 1,
        features: {
          create: source.features.map((feature) => ({
            code: feature.code,
            name: feature.name,
            description: feature.description,
            isIncluded: feature.isIncluded,
            limitValue: feature.limitValue,
            displayOrder: feature.displayOrder,
          })),
        },
        planModules: {
          create: source.planModules.map((entry) => ({
            platModuleId: entry.platModuleId,
            isIncluded: entry.isIncluded,
          })),
        },
      },
    })

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.plan_cloned',
        entityType: 'owner_subscription_plan',
        entityId: clone.id,
        newValues: { sourceCode: source.code, code: input.code },
      },
      tx,
    )

    return clone.id
  })

  return getPlatformPlan(cloneId)
}

export async function archivePlatformPlan(
  context: PlatformUserContext,
  input: { planId: string; archive: boolean },
) {
  const plan = await findPlanRow(input.planId)
  if (!plan) {
    throw new NotFoundError('Plan not found.')
  }
  if (input.archive && plan.isDefault) {
    throw new ConflictError(
      'The default plan cannot be archived. Set another default first.',
    )
  }

  await prisma.$transaction(async (tx) => {
    await tx.ownerSubscriptionPlan.update({
      where: { id: plan.id },
      data: {
        isArchived: input.archive,
        isActive: !input.archive,
      },
    })
    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: input.archive
          ? 'platform.plan_archived'
          : 'platform.plan_restored',
        entityType: 'owner_subscription_plan',
        entityId: plan.id,
        newValues: { code: plan.code },
      },
      tx,
    )
  })

  return getPlatformPlan(plan.id)
}
