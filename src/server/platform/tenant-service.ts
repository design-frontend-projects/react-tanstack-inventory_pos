import type {
  TenantCreateInput,
  TenantLifecycleInput,
  TenantListInput,
  TenantUpdateInput,
} from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import type { Prisma } from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'
import {
  createAuditLog,
  listRecentAuditLogs,
} from '#/server/repos/audit-log-repo'
import {
  findTenantBySlug,
  findTenantDetail,
  listTenants,
  updateTenant,
} from '#/server/repos/plat-tenant-repo'
import {
  serializeTenantDetail,
  serializeTenantListRow,
} from '#/server/platform/platform-dto'

// Tenant lifecycle management for the platform tier. Every mutation writes an
// AuditLog row (tenantId = the target tenant) inside the same transaction.

export async function listPlatformTenants(input: TenantListInput) {
  const orderBy =
    input.sortBy === 'name'
      ? { name: input.sortDir }
      : input.sortBy === 'status'
        ? { status: input.sortDir }
        : { createdAt: input.sortDir }

  const { rows, total } = await listTenants({
    search: input.search,
    status:
      input.status && input.status !== 'all'
        ? (input.status.toUpperCase() as 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED')
        : undefined,
    planId: input.planId,
    skip: (input.page - 1) * input.pageSize,
    take: input.pageSize,
    orderBy,
  })

  return {
    rows: rows.map(serializeTenantListRow),
    total,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function getPlatformTenantDetail(tenantId: string) {
  const tenant = await findTenantDetail(tenantId)

  if (!tenant) {
    throw new NotFoundError('Tenant not found.')
  }

  return serializeTenantDetail(tenant)
}

export async function getTenantActivity(tenantId: string) {
  const entries = await listRecentAuditLogs(tenantId, 50)

  return entries.map((entry) => ({
    id: entry.id,
    actionKey: entry.actionKey,
    entityType: entry.entityType,
    entityId: entry.entityId,
    actorEmail: entry.actorEmail,
    createdAt: entry.createdAt.toISOString(),
  }))
}

async function assignOwnerMembership(
  tx: PrismaClientLike,
  tenantId: string,
  profileId: string,
) {
  const superAdminRole = await tx.role.findFirst({
    where: { tenantId: null, code: 'super_admin' },
    select: { id: true },
  })

  if (!superAdminRole) {
    throw new ValidationError('System role super_admin is missing.')
  }

  const tenantUser = await tx.tenantUser.upsert({
    where: {
      tenantId_profileId: { tenantId, profileId },
    },
    update: {
      isOwner: true,
      status: 'ACTIVE',
      joinedAt: new Date(),
    },
    create: {
      tenantId,
      profileId,
      isOwner: true,
      status: 'ACTIVE',
      joinedAt: new Date(),
    },
  })

  await tx.tenantUserRole.upsert({
    where: {
      tenantUserId_roleId: {
        tenantUserId: tenantUser.id,
        roleId: superAdminRole.id,
      },
    },
    update: { isPrimary: true },
    create: {
      tenantUserId: tenantUser.id,
      roleId: superAdminRole.id,
      isPrimary: true,
    },
  })

  return tenantUser
}

export async function createPlatformTenant(
  context: PlatformUserContext,
  input: TenantCreateInput,
) {
  const existingSlug = await findTenantBySlug(input.slug)
  if (existingSlug) {
    throw new ConflictError('A tenant with this slug already exists.')
  }

  const ownerProfile = await prisma.profile.findFirst({
    where: { email: { equals: input.ownerEmail, mode: 'insensitive' } },
    select: { id: true, email: true },
  })

  const plan = input.planId
    ? await prisma.ownerSubscriptionPlan.findFirst({
        where: { id: input.planId, deletedAt: null },
      })
    : await prisma.ownerSubscriptionPlan.findFirst({
        where: { isDefault: true, isActive: true, deletedAt: null },
      })

  const tenant = await prisma.$transaction(async (tx) => {
    const createdTenant = await tx.tenantAccount.create({
      data: {
        name: input.name,
        slug: input.slug,
        activityOptionId: input.activityOptionId ?? null,
        timezone: input.timezone ?? null,
        country: input.country ?? null,
        defaultCurrency: input.defaultCurrency ?? null,
        defaultLocale: input.defaultLocale ?? null,
        industry: input.industry ?? null,
        contactEmail: input.contactEmail ?? null,
        contactPhone: input.contactPhone ?? null,
        website: input.website ?? null,
        taxNumber: input.taxNumber ?? null,
        registrationNumber: input.registrationNumber ?? null,
        notes: ownerProfile
          ? (input.notes ?? null)
          : [
              input.notes,
              `Owner ${input.ownerEmail} has no profile yet — ownership will attach after their first sign-in.`,
            ]
              .filter(Boolean)
              .join('\n'),
        ownerProfileId: ownerProfile?.id ?? null,
      },
    })

    if (ownerProfile) {
      await assignOwnerMembership(tx, createdTenant.id, ownerProfile.id)
    }

    if (plan) {
      const trialEndsAt =
        plan.trialDays > 0
          ? new Date(Date.now() + plan.trialDays * 24 * 60 * 60 * 1000)
          : null

      const subscription = await tx.ownerTenantSubscription.create({
        data: {
          tenantId: createdTenant.id,
          planId: plan.id,
          status: 'TRIALING',
          billingCycle: 'MONTHLY',
          trialEndsAt,
        },
      })
      await tx.platSubscriptionEvent.create({
        data: {
          subscriptionId: subscription.id,
          eventType: 'TRIAL_STARTED',
          toPlanId: plan.id,
          notes: 'Provisioned at tenant creation.',
          actorProfileId: context.profileId,
        },
      })
    }

    await createAuditLog(
      {
        tenantId: createdTenant.id,
        actorProfileId: context.profileId,
        actionKey: 'platform.tenant_created',
        entityType: 'tenant_account',
        entityId: createdTenant.id,
        newValues: {
          name: input.name,
          slug: input.slug,
          ownerEmail: input.ownerEmail,
          planCode: plan?.code ?? null,
        },
      },
      tx,
    )

    return createdTenant
  })

  return getPlatformTenantDetail(tenant.id)
}

export async function updatePlatformTenant(
  context: PlatformUserContext,
  input: TenantUpdateInput,
) {
  const existing = await findTenantDetail(input.tenantId)
  if (!existing) {
    throw new NotFoundError('Tenant not found.')
  }

  const { tenantId, ...changes } = input
  const data = Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  ) as Prisma.TenantAccountUpdateInput

  await prisma.$transaction(async (tx) => {
    await updateTenant(tenantId, data, tx)
    await createAuditLog(
      {
        tenantId,
        actorProfileId: context.profileId,
        actionKey: 'platform.tenant_updated',
        entityType: 'tenant_account',
        entityId: tenantId,
        oldValues: Object.fromEntries(
          Object.keys(data).map((key) => [
            key,
            (existing as Record<string, unknown>)[key] ?? null,
          ]),
        ),
        newValues: data,
      },
      tx,
    )
  })

  return getPlatformTenantDetail(tenantId)
}

const LIFECYCLE_TRANSITIONS: Record<
  TenantLifecycleInput['action'],
  {
    fromStatuses: Array<'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'>
    actionKey: string
  }
> = {
  suspend: {
    fromStatuses: ['ACTIVE'],
    actionKey: 'platform.tenant_suspended',
  },
  activate: {
    fromStatuses: ['SUSPENDED', 'ARCHIVED'],
    actionKey: 'platform.tenant_activated',
  },
  archive: {
    fromStatuses: ['ACTIVE', 'SUSPENDED'],
    actionKey: 'platform.tenant_archived',
  },
  restore: {
    fromStatuses: ['ARCHIVED'],
    actionKey: 'platform.tenant_restored',
  },
  delete: {
    fromStatuses: ['ACTIVE', 'SUSPENDED', 'ARCHIVED'],
    actionKey: 'platform.tenant_deleted',
  },
}

export async function applyTenantLifecycleAction(
  context: PlatformUserContext,
  input: TenantLifecycleInput,
) {
  const tenant = await prisma.tenantAccount.findFirst({
    where: { id: input.tenantId, deletedAt: null },
    select: { id: true, name: true, status: true },
  })

  if (!tenant) {
    throw new NotFoundError('Tenant not found.')
  }

  const transition = LIFECYCLE_TRANSITIONS[input.action]
  if (!transition.fromStatuses.includes(tenant.status)) {
    throw new ConflictError(
      `Cannot ${input.action} a tenant in status "${tenant.status.toLowerCase()}".`,
    )
  }

  const now = new Date()
  const data =
    input.action === 'suspend'
      ? {
          status: 'SUSPENDED' as const,
          suspendedAt: now,
          suspendReason: input.reason ?? null,
        }
      : input.action === 'activate'
        ? {
            status: 'ACTIVE' as const,
            suspendedAt: null,
            suspendReason: null,
            archivedAt: null,
          }
        : input.action === 'archive'
          ? { status: 'ARCHIVED' as const, archivedAt: now }
          : input.action === 'restore'
            ? { status: 'ACTIVE' as const, archivedAt: null }
            : {
                status: 'ARCHIVED' as const,
                deletedAt: now,
              }

  await prisma.$transaction(async (tx) => {
    await tx.tenantAccount.update({ where: { id: tenant.id }, data })
    await createAuditLog(
      {
        tenantId: tenant.id,
        actorProfileId: context.profileId,
        actionKey: transition.actionKey,
        entityType: 'tenant_account',
        entityId: tenant.id,
        oldValues: { status: tenant.status.toLowerCase() },
        newValues: {
          action: input.action,
          reason: input.reason ?? null,
        },
      },
      tx,
    )

    if (input.action === 'suspend' || input.action === 'delete') {
      await tx.platSecurityEvent.create({
        data: {
          severity: 'WARNING',
          category: 'ACCESS',
          title: `Tenant ${input.action === 'suspend' ? 'suspended' : 'deleted'}: ${tenant.name}`,
          description: input.reason ?? null,
          profileId: context.profileId,
          tenantId: tenant.id,
        },
      })
    }
  })

  return { tenantId: tenant.id, action: input.action }
}

export async function transferTenantOwnership(
  context: PlatformUserContext,
  input: { tenantId: string; newOwnerEmail: string },
) {
  const tenant = await prisma.tenantAccount.findFirst({
    where: { id: input.tenantId, deletedAt: null },
    select: { id: true, ownerProfileId: true },
  })
  if (!tenant) {
    throw new NotFoundError('Tenant not found.')
  }

  const newOwner = await prisma.profile.findFirst({
    where: { email: { equals: input.newOwnerEmail, mode: 'insensitive' } },
    select: { id: true, email: true },
  })
  if (!newOwner) {
    throw new ValidationError(
      'No profile exists for that email. The new owner must sign in at least once first.',
    )
  }
  if (newOwner.id === tenant.ownerProfileId) {
    throw new ConflictError('That profile already owns this tenant.')
  }

  await prisma.$transaction(async (tx) => {
    await assignOwnerMembership(tx, tenant.id, newOwner.id)

    if (tenant.ownerProfileId) {
      await tx.tenantUser.updateMany({
        where: { tenantId: tenant.id, profileId: tenant.ownerProfileId },
        data: { isOwner: false },
      })
    }

    await tx.tenantAccount.update({
      where: { id: tenant.id },
      data: { ownerProfileId: newOwner.id },
    })

    await createAuditLog(
      {
        tenantId: tenant.id,
        actorProfileId: context.profileId,
        actionKey: 'platform.tenant_ownership_transferred',
        entityType: 'tenant_account',
        entityId: tenant.id,
        oldValues: { ownerProfileId: tenant.ownerProfileId },
        newValues: {
          ownerProfileId: newOwner.id,
          ownerEmail: newOwner.email,
        },
      },
      tx,
    )
  })

  return getPlatformTenantDetail(tenant.id)
}

export async function setTenantLimitOverride(
  context: PlatformUserContext,
  input: {
    tenantId: string
    limitCode: string
    limitValue: number | null
    note?: string | null
  },
) {
  const tenant = await prisma.tenantAccount.findFirst({
    where: { id: input.tenantId, deletedAt: null },
    select: { id: true },
  })
  if (!tenant) {
    throw new NotFoundError('Tenant not found.')
  }

  await prisma.$transaction(async (tx) => {
    if (input.limitValue === null) {
      await tx.platTenantLimitOverride.deleteMany({
        where: { tenantId: input.tenantId, limitCode: input.limitCode },
      })
    } else {
      await tx.platTenantLimitOverride.upsert({
        where: {
          tenantId_limitCode: {
            tenantId: input.tenantId,
            limitCode: input.limitCode,
          },
        },
        update: {
          limitValue: input.limitValue,
          note: input.note ?? null,
          updatedBy: context.profileId,
        },
        create: {
          tenantId: input.tenantId,
          limitCode: input.limitCode,
          limitValue: input.limitValue,
          note: input.note ?? null,
          updatedBy: context.profileId,
        },
      })
    }

    await createAuditLog(
      {
        tenantId: input.tenantId,
        actorProfileId: context.profileId,
        actionKey: 'platform.tenant_limit_changed',
        entityType: 'plat_tenant_limit_override',
        newValues: {
          limitCode: input.limitCode,
          limitValue: input.limitValue,
        },
      },
      tx,
    )
  })

  return getPlatformTenantDetail(input.tenantId)
}

export async function manageTenantDomain(
  context: PlatformUserContext,
  input:
    | { kind: 'create'; tenantId: string; domain: string; isPrimary: boolean }
    | {
        kind: 'update'
        domainId: string
        action: 'verify' | 'disable' | 'make_primary' | 'delete'
      },
) {
  if (input.kind === 'create') {
    const tenant = await prisma.tenantAccount.findFirst({
      where: { id: input.tenantId, deletedAt: null },
      select: { id: true },
    })
    if (!tenant) {
      throw new NotFoundError('Tenant not found.')
    }

    const domain = input.domain.toLowerCase()
    const existing = await prisma.platTenantDomain.findUnique({
      where: { domain },
      select: { id: true, deletedAt: true },
    })
    if (existing && !existing.deletedAt) {
      throw new ConflictError('That domain is already registered.')
    }

    await prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.platTenantDomain.updateMany({
          where: { tenantId: input.tenantId },
          data: { isPrimary: false },
        })
      }

      if (existing) {
        await tx.platTenantDomain.update({
          where: { id: existing.id },
          data: {
            tenantId: input.tenantId,
            isPrimary: input.isPrimary,
            status: 'PENDING',
            deletedAt: null,
            createdBy: context.profileId,
          },
        })
      } else {
        await tx.platTenantDomain.create({
          data: {
            tenantId: input.tenantId,
            domain,
            isPrimary: input.isPrimary,
            createdBy: context.profileId,
          },
        })
      }

      await createAuditLog(
        {
          tenantId: input.tenantId,
          actorProfileId: context.profileId,
          actionKey: 'platform.tenant_domain_added',
          entityType: 'plat_tenant_domain',
          newValues: { domain, isPrimary: input.isPrimary },
        },
        tx,
      )
    })

    return getPlatformTenantDetail(input.tenantId)
  }

  const domainRow = await prisma.platTenantDomain.findFirst({
    where: { id: input.domainId, deletedAt: null },
  })
  if (!domainRow) {
    throw new NotFoundError('Domain not found.')
  }

  await prisma.$transaction(async (tx) => {
    if (input.action === 'make_primary') {
      await tx.platTenantDomain.updateMany({
        where: { tenantId: domainRow.tenantId },
        data: { isPrimary: false },
      })
    }

    await tx.platTenantDomain.update({
      where: { id: domainRow.id },
      data:
        input.action === 'verify'
          ? { status: 'VERIFIED', verifiedAt: new Date() }
          : input.action === 'disable'
            ? { status: 'DISABLED' }
            : input.action === 'make_primary'
              ? { isPrimary: true }
              : { deletedAt: new Date(), isPrimary: false },
    })

    await createAuditLog(
      {
        tenantId: domainRow.tenantId,
        actorProfileId: context.profileId,
        actionKey: `platform.tenant_domain_${input.action}`,
        entityType: 'plat_tenant_domain',
        entityId: domainRow.id,
        newValues: { domain: domainRow.domain, action: input.action },
      },
      tx,
    )
  })

  return getPlatformTenantDetail(domainRow.tenantId)
}

// Recomputes real usage counters for a tenant and stores today's snapshot.
// Storage/API metrics stay at their last known values — they have no tracked
// source yet and are never fabricated.
export async function recomputeTenantUsage(
  context: PlatformUserContext,
  tenantId: string,
) {
  const tenant = await prisma.tenantAccount.findFirst({
    where: { id: tenantId, deletedAt: null },
    select: { id: true },
  })
  if (!tenant) {
    throw new NotFoundError('Tenant not found.')
  }

  const [usersCount, productsCount, salesOrders, resOrders, employeesCount] =
    await Promise.all([
      prisma.tenantUser.count({ where: { tenantId, status: 'ACTIVE' } }),
      prisma.product.count({ where: { tenantId } }),
      prisma.salesOrder.count({ where: { tenantId } }),
      prisma.resOrder.count({ where: { tenantId } }),
      prisma.hrEmployee.count({ where: { tenantId } }),
    ])

  const today = new Date()
  const snapshotDate = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  )
  const previous = await prisma.platTenantUsageSnapshot.findFirst({
    where: { tenantId },
    orderBy: { snapshotDate: 'desc' },
  })

  await prisma.platTenantUsageSnapshot.upsert({
    where: {
      tenantId_snapshotDate: { tenantId, snapshotDate },
    },
    update: {
      usersCount,
      productsCount,
      ordersCount: salesOrders + resOrders,
      employeesCount,
    },
    create: {
      tenantId,
      snapshotDate,
      usersCount,
      productsCount,
      ordersCount: salesOrders + resOrders,
      employeesCount,
      storageBytes: previous?.storageBytes ?? 0,
      apiCalls: 0,
    },
  })

  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actionKey: 'platform.tenant_usage_recomputed',
    entityType: 'plat_tenant_usage_snapshot',
    newValues: { usersCount, productsCount, employeesCount },
  })

  return getPlatformTenantDetail(tenantId)
}
