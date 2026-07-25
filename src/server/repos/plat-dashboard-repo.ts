import { prisma } from '#/server/db/client'
import type { PrismaClientLike } from '#/server/db/types'

// Aggregate queries powering the platform dashboard and reports. All numbers
// are computed in SQL/aggregations — no per-tenant row scans in the app layer.

export function subscriptionCountsByStatus(client: PrismaClientLike = prisma) {
  return client.ownerTenantSubscription.groupBy({
    by: ['status'],
    _count: { _all: true },
  })
}

export function activeSubscriptionsWithPlan(
  client: PrismaClientLike = prisma,
) {
  return client.ownerTenantSubscription.findMany({
    where: { status: { in: ['ACTIVE', 'TRIALING'] } },
    select: {
      status: true,
      billingCycle: true,
      plan: {
        select: {
          priceMonthly: true,
          priceYearly: true,
          currency: true,
        },
      },
    },
  })
}

export function expiringSubscriptions(
  withinDays: number,
  take: number,
  client: PrismaClientLike = prisma,
) {
  const now = new Date()
  const cutoff = new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000)

  return client.ownerTenantSubscription.findMany({
    where: {
      status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] },
      OR: [
        { currentPeriodEnd: { gte: now, lte: cutoff } },
        { trialEndsAt: { gte: now, lte: cutoff } },
      ],
    },
    include: {
      plan: { select: { code: true, name: true } },
      tenant: { select: { id: true, name: true, slug: true } },
    },
    orderBy: { currentPeriodEnd: 'asc' },
    take,
  })
}

export async function paymentTotals(client: PrismaClientLike = prisma) {
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1))

  const [month, year] = await Promise.all([
    client.platPayment.aggregate({
      where: {
        status: 'COMPLETED',
        deletedAt: null,
        paidAt: { gte: monthStart },
      },
      _sum: { amount: true },
    }),
    client.platPayment.aggregate({
      where: {
        status: 'COMPLETED',
        deletedAt: null,
        paidAt: { gte: yearStart },
      },
      _sum: { amount: true },
    }),
  ])

  return {
    monthToDate: month._sum.amount?.toString() ?? '0',
    yearToDate: year._sum.amount?.toString() ?? '0',
  }
}

export async function paymentsByMonth(
  months: number,
  client: PrismaClientLike = prisma,
): Promise<Array<{ month: string; total: number }>> {
  const rows = await client.$queryRaw<
    Array<{ month: Date; total: number | null }>
  >`SELECT date_trunc('month', paid_at) AS month, sum(amount)::float AS total
    FROM plat_payments
    WHERE status = 'completed' AND deleted_at IS NULL
      AND paid_at >= date_trunc('month', now()) - make_interval(months => ${months - 1})
    GROUP BY 1
    ORDER BY 1`

  return rows.map((row) => ({
    month: row.month.toISOString().slice(0, 7),
    total: row.total ?? 0,
  }))
}

export async function subscriptionsByMonth(
  months: number,
  client: PrismaClientLike = prisma,
): Promise<Array<{ month: string; count: number }>> {
  const rows = await client.$queryRaw<
    Array<{ month: Date; count: bigint }>
  >`SELECT date_trunc('month', started_at) AS month, count(*)::bigint AS count
    FROM owner_tenant_subscriptions
    WHERE started_at >= date_trunc('month', now()) - make_interval(months => ${months - 1})
    GROUP BY 1
    ORDER BY 1`

  return rows.map((row) => ({
    month: row.month.toISOString().slice(0, 7),
    count: Number(row.count),
  }))
}

export function listRecentPayments(
  take: number,
  client: PrismaClientLike = prisma,
) {
  return client.platPayment.findMany({
    where: { deletedAt: null },
    include: {
      tenant: { select: { id: true, name: true } },
    },
    orderBy: { paidAt: 'desc' },
    take,
  })
}

// Top modules by enabled-tenant count, joined against the tenant nav registry
// (TenantModule drives what tenants actually see).
export async function moduleUsageTop(
  take: number,
  client: PrismaClientLike = prisma,
) {
  const grouped = await client.tenantModule.groupBy({
    by: ['moduleId'],
    where: { isEnabled: true },
    _count: { _all: true },
    orderBy: { _count: { moduleId: 'desc' } },
    take,
  })

  if (grouped.length === 0) {
    return []
  }

  const modules = await client.module.findMany({
    where: { id: { in: grouped.map((row) => row.moduleId) } },
    select: { id: true, code: true, name: true },
  })
  const moduleById = new Map(modules.map((module) => [module.id, module]))

  return grouped.map((row) => ({
    moduleId: row.moduleId,
    code: moduleById.get(row.moduleId)?.code ?? 'unknown',
    name: moduleById.get(row.moduleId)?.name ?? 'Unknown module',
    tenantCount: row._count._all,
  }))
}

export function openSupportTicketCount(client: PrismaClientLike = prisma) {
  return client.platSupportTicket.count({
    where: {
      deletedAt: null,
      status: { in: ['OPEN', 'IN_PROGRESS', 'PENDING_CUSTOMER', 'ESCALATED'] },
    },
  })
}

export function supportTicketsByWeek(
  weeks: number,
  client: PrismaClientLike = prisma,
): Promise<Array<{ week: Date; count: bigint }>> {
  return client.$queryRaw<Array<{ week: Date; count: bigint }>>`
    SELECT date_trunc('week', created_at) AS week, count(*)::bigint AS count
    FROM plat_support_tickets
    WHERE deleted_at IS NULL
      AND created_at >= date_trunc('week', now()) - make_interval(weeks => ${weeks - 1})
    GROUP BY 1
    ORDER BY 1`
}

export function listPlatformAuditLogs(
  take: number,
  client: PrismaClientLike = prisma,
) {
  return client.auditLog.findMany({
    where: { actionKey: { startsWith: 'platform.' } },
    include: {
      actorProfile: {
        select: { email: true, firstName: true, lastName: true },
      },
      tenant: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take,
  })
}
