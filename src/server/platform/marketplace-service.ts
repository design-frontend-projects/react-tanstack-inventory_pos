import type { PlatformUserContext } from '#/server/auth/platform-guard'
import {
  ConflictError,
  NotFoundError,
} from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import type { PrismaClientLike } from '#/server/db/types'
import { createAuditLog } from '#/server/repos/audit-log-repo'

// Module Marketplace: the platform-level registry (plat_modules) that drives
// the tenant navigation substrate (Module/TenantModule). Enabling/disabling a
// module here syncs `TenantModule.isEnabled`, which the tenant nav honors.

const marketplaceInclude = {
  _count: {
    select: { tenantModules: true, planModules: true },
  },
}

function serializeModule(
  module: NonNullable<Awaited<ReturnType<typeof findModuleRow>>>,
  enabledCounts: Map<string, number>,
) {
  return {
    id: module.id,
    code: module.code,
    name: module.name,
    nameAr: module.nameAr,
    description: module.description,
    category: module.category,
    icon: module.icon,
    status: module.status.toLowerCase(),
    tier: module.tier.toLowerCase(),
    isMandatory: module.isMandatory,
    isGloballyEnabled: module.isGloballyEnabled,
    sortOrder: module.sortOrder,
    tenantAssignments: module._count.tenantModules,
    planAssignments: module._count.planModules,
    enabledTenants: enabledCounts.get(module.id) ?? 0,
  }
}

export type PlatMarketplaceModule = ReturnType<typeof serializeModule>

function findModuleRow(platModuleId: string) {
  return prisma.platModule.findFirst({
    where: { id: platModuleId, deletedAt: null },
    include: marketplaceInclude,
  })
}

async function enabledCountsByModule() {
  const grouped = await prisma.platTenantModule.groupBy({
    by: ['platModuleId'],
    where: { state: { in: ['ENABLED', 'TRIAL'] } },
    _count: { _all: true },
  })

  return new Map(grouped.map((row) => [row.platModuleId, row._count._all]))
}

export async function listMarketplaceModules() {
  const [modules, enabledCounts, totalTenants] = await Promise.all([
    prisma.platModule.findMany({
      where: { deletedAt: null },
      include: marketplaceInclude,
      orderBy: { sortOrder: 'asc' },
    }),
    enabledCountsByModule(),
    prisma.tenantAccount.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
  ])

  return {
    totalActiveTenants: totalTenants,
    modules: modules.map((module) => serializeModule(module, enabledCounts)),
  }
}

// Maps a marketplace module to its tenant-navigation Module row (system row,
// tenantId null). Future modules (coming soon) have no nav row — sync no-ops.
async function findNavModuleId(
  code: string,
  client: PrismaClientLike = prisma,
) {
  const navModule = await client.module.findFirst({
    where: { tenantId: null, code },
    select: { id: true },
  })

  return navModule?.id ?? null
}

async function syncTenantNavModule(
  client: PrismaClientLike,
  tenantId: string,
  navModuleId: string,
  isEnabled: boolean,
) {
  await client.tenantModule.upsert({
    where: {
      tenantId_moduleId: { tenantId, moduleId: navModuleId },
    },
    update: { isEnabled },
    create: { tenantId, moduleId: navModuleId, isEnabled },
  })
}

export async function updateMarketplaceModule(
  context: PlatformUserContext,
  input: {
    platModuleId: string
    status?: 'active' | 'beta' | 'coming_soon' | 'deprecated'
    tier?: 'standard' | 'premium'
    isMandatory?: boolean
    isGloballyEnabled?: boolean
    description?: string | null
    sortOrder?: number
  },
) {
  const module = await findModuleRow(input.platModuleId)
  if (!module) {
    throw new NotFoundError('Marketplace module not found.')
  }

  const statusMap = {
    active: 'ACTIVE',
    beta: 'BETA',
    coming_soon: 'COMING_SOON',
    deprecated: 'DEPRECATED',
  } as const

  await prisma.$transaction(async (tx) => {
    await tx.platModule.update({
      where: { id: module.id },
      data: {
        ...(input.status ? { status: statusMap[input.status] } : {}),
        ...(input.tier
          ? { tier: input.tier === 'premium' ? 'PREMIUM' : 'STANDARD' }
          : {}),
        ...(input.isMandatory !== undefined
          ? { isMandatory: input.isMandatory }
          : {}),
        ...(input.isGloballyEnabled !== undefined
          ? { isGloballyEnabled: input.isGloballyEnabled }
          : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
      },
    })

    // A global toggle syncs every ACTIVE tenant's navigation row so the change
    // is effective immediately (per-tenant overrides can re-adjust afterwards).
    if (
      input.isGloballyEnabled !== undefined &&
      input.isGloballyEnabled !== module.isGloballyEnabled
    ) {
      const navModuleId = await findNavModuleId(module.code, tx)

      if (navModuleId) {
        const tenants = await tx.tenantAccount.findMany({
          where: { deletedAt: null },
          select: { id: true },
        })

        for (const tenant of tenants) {
          await syncTenantNavModule(
            tx,
            tenant.id,
            navModuleId,
            input.isGloballyEnabled,
          )
        }
      }
    }

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.module_updated',
        entityType: 'plat_module',
        entityId: module.id,
        oldValues: {
          status: module.status.toLowerCase(),
          isGloballyEnabled: module.isGloballyEnabled,
        },
        newValues: { ...input, platModuleId: undefined },
      },
      tx,
    )
  })

  const refreshed = await findModuleRow(module.id)
  const enabledCounts = await enabledCountsByModule()
  return serializeModule(refreshed!, enabledCounts)
}

export async function listTenantModuleStates(input: {
  platModuleId: string
  search?: string
}) {
  const module = await findModuleRow(input.platModuleId)
  if (!module) {
    throw new NotFoundError('Marketplace module not found.')
  }

  const tenants = await prisma.tenantAccount.findMany({
    where: {
      deletedAt: null,
      ...(input.search
        ? { name: { contains: input.search, mode: 'insensitive' } }
        : {}),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      platTenantModules: {
        where: { platModuleId: module.id },
        take: 1,
      },
    },
    orderBy: { name: 'asc' },
    take: 100,
  })

  return tenants.map((tenant) => {
    const assignment = tenant.platTenantModules.at(0) ?? null

    return {
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      tenantStatus: tenant.status.toLowerCase(),
      state: assignment
        ? assignment.state.toLowerCase()
        : module.isGloballyEnabled
          ? 'enabled'
          : 'disabled',
      hasOverride: assignment !== null,
      trialEndsAt: assignment?.trialEndsAt?.toISOString() ?? null,
      scheduledEnableAt: assignment?.scheduledEnableAt?.toISOString() ?? null,
      scheduledDisableAt: assignment?.scheduledDisableAt?.toISOString() ?? null,
      note: assignment?.note ?? null,
    }
  })
}

export async function setTenantModuleState(
  context: PlatformUserContext,
  input: {
    tenantId: string
    platModuleId: string
    state: 'enabled' | 'disabled' | 'trial'
    trialEndsAt?: Date | null
    scheduledEnableAt?: Date | null
    scheduledDisableAt?: Date | null
    note?: string | null
  },
) {
  const module = await findModuleRow(input.platModuleId)
  if (!module) {
    throw new NotFoundError('Marketplace module not found.')
  }
  if (module.isMandatory && input.state === 'disabled') {
    throw new ConflictError('Mandatory modules cannot be disabled.')
  }

  const tenant = await prisma.tenantAccount.findFirst({
    where: { id: input.tenantId, deletedAt: null },
    select: { id: true, name: true },
  })
  if (!tenant) {
    throw new NotFoundError('Tenant not found.')
  }

  const stateMap = {
    enabled: 'ENABLED',
    disabled: 'DISABLED',
    trial: 'TRIAL',
  } as const

  await prisma.$transaction(async (tx) => {
    await tx.platTenantModule.upsert({
      where: {
        tenantId_platModuleId: {
          tenantId: tenant.id,
          platModuleId: module.id,
        },
      },
      update: {
        state: stateMap[input.state],
        trialEndsAt: input.trialEndsAt ?? null,
        scheduledEnableAt: input.scheduledEnableAt ?? null,
        scheduledDisableAt: input.scheduledDisableAt ?? null,
        note: input.note ?? null,
        updatedBy: context.profileId,
      },
      create: {
        tenantId: tenant.id,
        platModuleId: module.id,
        state: stateMap[input.state],
        trialEndsAt: input.trialEndsAt ?? null,
        scheduledEnableAt: input.scheduledEnableAt ?? null,
        scheduledDisableAt: input.scheduledDisableAt ?? null,
        note: input.note ?? null,
        updatedBy: context.profileId,
      },
    })

    const navModuleId = await findNavModuleId(module.code, tx)
    if (navModuleId) {
      const effectiveEnabled =
        module.isGloballyEnabled && input.state !== 'disabled'
      await syncTenantNavModule(tx, tenant.id, navModuleId, effectiveEnabled)
    }

    await createAuditLog(
      {
        tenantId: tenant.id,
        actorProfileId: context.profileId,
        actionKey:
          input.state === 'disabled'
            ? 'platform.module_disabled_for_tenant'
            : 'platform.module_enabled_for_tenant',
        entityType: 'plat_tenant_module',
        newValues: {
          moduleCode: module.code,
          state: input.state,
          trialEndsAt: input.trialEndsAt?.toISOString() ?? null,
        },
      },
      tx,
    )
  })

  return listTenantModuleStates({ platModuleId: module.id })
}
