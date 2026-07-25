import type { FlagUpsertInput } from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import { ConflictError, NotFoundError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'

// Enterprise feature flags: switch + percentage rollout + scoped assignments
// (tenant / plan / country) + scheduling. Evaluation logic lives in
// features/platform/flag-evaluation.ts (pure, unit-tested).

const flagInclude = {
  assignments: {
    orderBy: [{ scopeType: 'asc' as const }, { scopeValue: 'asc' as const }],
  },
}

function serializeFlag(
  flag: NonNullable<Awaited<ReturnType<typeof findFlagRow>>>,
) {
  return {
    id: flag.id,
    key: flag.key,
    name: flag.name,
    description: flag.description,
    isEnabled: flag.isEnabled,
    rolloutPercentage: flag.rolloutPercentage,
    environment: flag.environment.toLowerCase() as
      | 'all'
      | 'production'
      | 'staging'
      | 'development',
    minVersion: flag.minVersion,
    scheduledEnableAt: flag.scheduledEnableAt?.toISOString() ?? null,
    scheduledDisableAt: flag.scheduledDisableAt?.toISOString() ?? null,
    updatedAt: flag.updatedAt.toISOString(),
    assignments: flag.assignments.map((assignment) => ({
      id: assignment.id,
      scopeType: assignment.scopeType.toLowerCase() as
        | 'tenant'
        | 'plan'
        | 'country',
      scopeValue: assignment.scopeValue,
      isEnabled: assignment.isEnabled,
    })),
  }
}

export type PlatFlagItem = ReturnType<typeof serializeFlag>

function findFlagRow(flagId: string) {
  return prisma.platFeatureFlag.findFirst({
    where: { id: flagId, deletedAt: null },
    include: flagInclude,
  })
}

export async function listPlatformFlags() {
  const flags = await prisma.platFeatureFlag.findMany({
    where: { deletedAt: null },
    include: flagInclude,
    orderBy: { key: 'asc' },
  })

  return flags.map(serializeFlag)
}

export async function upsertPlatformFlag(
  context: PlatformUserContext,
  input: FlagUpsertInput,
) {
  const duplicate = await prisma.platFeatureFlag.findFirst({
    where: {
      key: input.key,
      deletedAt: null,
      ...(input.flagId ? { id: { not: input.flagId } } : {}),
    },
    select: { id: true },
  })
  if (duplicate) {
    throw new ConflictError('A flag with this key already exists.')
  }

  const environmentMap = {
    all: 'ALL',
    production: 'PRODUCTION',
    staging: 'STAGING',
    development: 'DEVELOPMENT',
  } as const

  const data = {
    key: input.key,
    name: input.name,
    description: input.description ?? null,
    isEnabled: input.isEnabled,
    rolloutPercentage: input.rolloutPercentage,
    environment: environmentMap[input.environment],
    minVersion: input.minVersion ?? null,
    scheduledEnableAt: input.scheduledEnableAt ?? null,
    scheduledDisableAt: input.scheduledDisableAt ?? null,
    updatedBy: context.profileId,
  }

  const flagId = await prisma.$transaction(async (tx) => {
    const existing = input.flagId
      ? await tx.platFeatureFlag.findFirst({
          where: { id: input.flagId, deletedAt: null },
        })
      : null

    const flag = existing
      ? await tx.platFeatureFlag.update({
          where: { id: existing.id },
          data,
        })
      : await tx.platFeatureFlag.create({ data })

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: existing
          ? 'platform.flag_updated'
          : 'platform.flag_created',
        entityType: 'plat_feature_flag',
        entityId: flag.id,
        oldValues: existing
          ? {
              isEnabled: existing.isEnabled,
              rolloutPercentage: existing.rolloutPercentage,
            }
          : undefined,
        newValues: {
          key: input.key,
          isEnabled: input.isEnabled,
          rolloutPercentage: input.rolloutPercentage,
        },
      },
      tx,
    )

    return flag.id
  })

  const refreshed = await findFlagRow(flagId)
  return serializeFlag(refreshed!)
}

export async function setPlatformFlagAssignments(
  context: PlatformUserContext,
  input: {
    flagId: string
    assignments: Array<{
      scopeType: 'tenant' | 'plan' | 'country'
      scopeValue: string
      isEnabled: boolean
    }>
  },
) {
  const flag = await findFlagRow(input.flagId)
  if (!flag) {
    throw new NotFoundError('Feature flag not found.')
  }

  const scopeMap = {
    tenant: 'TENANT',
    plan: 'PLAN',
    country: 'COUNTRY',
  } as const

  await prisma.$transaction(async (tx) => {
    await tx.platFeatureFlagAssignment.deleteMany({
      where: { flagId: flag.id },
    })
    if (input.assignments.length > 0) {
      await tx.platFeatureFlagAssignment.createMany({
        data: input.assignments.map((assignment) => ({
          flagId: flag.id,
          scopeType: scopeMap[assignment.scopeType],
          scopeValue: assignment.scopeValue,
          isEnabled: assignment.isEnabled,
        })),
        skipDuplicates: true,
      })
    }

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.flag_assignments_updated',
        entityType: 'plat_feature_flag',
        entityId: flag.id,
        newValues: { assignmentCount: input.assignments.length },
      },
      tx,
    )
  })

  const refreshed = await findFlagRow(flag.id)
  return serializeFlag(refreshed!)
}

export async function deletePlatformFlag(
  context: PlatformUserContext,
  input: { flagId: string },
) {
  const flag = await findFlagRow(input.flagId)
  if (!flag) {
    throw new NotFoundError('Feature flag not found.')
  }

  await prisma.$transaction(async (tx) => {
    await tx.platFeatureFlag.update({
      where: { id: flag.id },
      data: { deletedAt: new Date(), updatedBy: context.profileId },
    })
    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.flag_deleted',
        entityType: 'plat_feature_flag',
        entityId: flag.id,
        newValues: { key: flag.key },
      },
      tx,
    )
  })

  return listPlatformFlags()
}

export async function getPlatformFlagHistory(flagId: string) {
  const entries = await prisma.auditLog.findMany({
    where: { entityType: 'plat_feature_flag', entityId: flagId },
    orderBy: { createdAt: 'desc' },
    take: 30,
    select: {
      id: true,
      actionKey: true,
      actorEmail: true,
      actorProfile: { select: { email: true } },
      oldValues: true,
      newValues: true,
      createdAt: true,
    },
  })

  return entries.map((entry) => ({
    id: entry.id,
    actionKey: entry.actionKey,
    actorEmail: entry.actorProfile?.email ?? entry.actorEmail ?? 'system',
    oldValues: entry.oldValues,
    newValues: entry.newValues,
    createdAt: entry.createdAt.toISOString(),
  }))
}
