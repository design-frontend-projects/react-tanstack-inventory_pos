import { prisma } from '#/server/db/client'
import type { Prisma } from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'

// Cross-tenant TenantAccount access for the Platform Administration tier.
// These queries intentionally span all tenants — callers MUST be guarded with
// `requirePlatformPermission` before reaching this repo.

const tenantListInclude = {
  ownerProfile: {
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
    },
  },
  subscription: {
    include: {
      plan: {
        select: {
          id: true,
          code: true,
          name: true,
        },
      },
    },
  },
  _count: {
    select: {
      memberships: true,
    },
  },
} satisfies Prisma.TenantAccountInclude

export type PlatTenantListRow = Prisma.TenantAccountGetPayload<{
  include: typeof tenantListInclude
}>

export type PlatTenantListFilters = {
  search?: string
  status?: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'
  planId?: string
  skip?: number
  take?: number
  orderBy?: Prisma.TenantAccountOrderByWithRelationInput
}

function tenantListWhere(
  filters: PlatTenantListFilters,
): Prisma.TenantAccountWhereInput {
  return {
    deletedAt: null,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.planId
      ? { subscription: { planId: filters.planId } }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { name: { contains: filters.search, mode: 'insensitive' } },
            { slug: { contains: filters.search, mode: 'insensitive' } },
            {
              ownerProfile: {
                email: { contains: filters.search, mode: 'insensitive' },
              },
            },
          ],
        }
      : {}),
  }
}

export async function listTenants(
  filters: PlatTenantListFilters = {},
  client: PrismaClientLike = prisma,
): Promise<{ rows: Array<PlatTenantListRow>; total: number }> {
  const where = tenantListWhere(filters)
  const [rows, total] = await Promise.all([
    client.tenantAccount.findMany({
      where,
      include: tenantListInclude,
      orderBy: filters.orderBy ?? { createdAt: 'desc' },
      skip: filters.skip ?? 0,
      take: filters.take ?? 25,
    }),
    client.tenantAccount.count({ where }),
  ])

  return { rows, total }
}

const tenantDetailInclude = {
  ownerProfile: {
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
    },
  },
  activityOption: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
  subscription: {
    include: {
      plan: true,
    },
  },
  platDomains: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' as const },
  },
  platLimitOverrides: {
    orderBy: { limitCode: 'asc' as const },
  },
  platUsageSnapshots: {
    orderBy: { snapshotDate: 'desc' as const },
    take: 1,
  },
  _count: {
    select: {
      memberships: true,
      products: true,
      warehouses: true,
      salesOrders: true,
      resOrders: true,
      hrEmployees: true,
      customers: true,
      suppliers: true,
    },
  },
} satisfies Prisma.TenantAccountInclude

export type PlatTenantDetailRow = Prisma.TenantAccountGetPayload<{
  include: typeof tenantDetailInclude
}>

export function findTenantDetail(
  tenantId: string,
  client: PrismaClientLike = prisma,
): Promise<PlatTenantDetailRow | null> {
  return client.tenantAccount.findFirst({
    where: { id: tenantId, deletedAt: null },
    include: tenantDetailInclude,
  })
}

export function findTenantBySlug(
  slug: string,
  client: PrismaClientLike = prisma,
) {
  return client.tenantAccount.findFirst({
    where: { slug },
    select: { id: true, slug: true, deletedAt: true },
  })
}

export function updateTenant(
  tenantId: string,
  data: Prisma.TenantAccountUpdateInput,
  client: PrismaClientLike = prisma,
) {
  return client.tenantAccount.update({
    where: { id: tenantId },
    data,
    include: tenantListInclude,
  })
}

export function countTenantsByStatus(client: PrismaClientLike = prisma) {
  return client.tenantAccount.groupBy({
    by: ['status'],
    where: { deletedAt: null },
    _count: { _all: true },
  })
}

export function countTenantsCreatedSince(
  since: Date,
  client: PrismaClientLike = prisma,
) {
  return client.tenantAccount.count({
    where: { deletedAt: null, createdAt: { gte: since } },
  })
}

export function listRecentTenants(
  take: number,
  client: PrismaClientLike = prisma,
): Promise<Array<PlatTenantListRow>> {
  return client.tenantAccount.findMany({
    where: { deletedAt: null },
    include: tenantListInclude,
    orderBy: { createdAt: 'desc' },
    take,
  })
}

// Monthly creation buckets for the tenant-growth chart, computed in SQL so the
// dashboard never loads every tenant row.
export async function tenantGrowthByMonth(
  months: number,
  client: PrismaClientLike = prisma,
): Promise<Array<{ month: string; count: number }>> {
  const rows = await client.$queryRaw<
    Array<{ month: Date; count: bigint }>
  >`SELECT date_trunc('month', created_at) AS month, count(*)::bigint AS count
    FROM tenant_accounts
    WHERE deleted_at IS NULL
      AND created_at >= date_trunc('month', now()) - make_interval(months => ${months - 1})
    GROUP BY 1
    ORDER BY 1`

  return rows.map((row) => ({
    month: row.month.toISOString().slice(0, 7),
    count: Number(row.count),
  }))
}
