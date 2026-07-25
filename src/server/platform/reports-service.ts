import { prisma } from '#/server/db/client'
import {
  moduleUsageTop,
  paymentsByMonth,
  subscriptionCountsByStatus,
} from '#/server/repos/plat-dashboard-repo'
import { tenantGrowthByMonth } from '#/server/repos/plat-tenant-repo'

// Platform reports computed from live data. Exports happen client-side through
// the DataTable CSV exporter (no XLSX/PDF library exists in this repo).

async function archivedTenantsByMonth(months: number) {
  const rows = await prisma.$queryRaw<
    Array<{ month: Date; count: bigint }>
  >`SELECT date_trunc('month', archived_at) AS month, count(*)::bigint AS count
    FROM tenant_accounts
    WHERE archived_at IS NOT NULL
      AND archived_at >= date_trunc('month', now()) - make_interval(months => ${months - 1})
    GROUP BY 1
    ORDER BY 1`

  return rows.map((row) => ({
    month: row.month.toISOString().slice(0, 7),
    count: Number(row.count),
  }))
}

async function subscriptionsByPlan() {
  const grouped = await prisma.ownerTenantSubscription.groupBy({
    by: ['planId', 'status'],
    _count: { _all: true },
  })
  const plans = await prisma.ownerSubscriptionPlan.findMany({
    where: { id: { in: grouped.map((row) => row.planId) } },
    select: { id: true, code: true, name: true },
  })
  const planById = new Map(plans.map((plan) => [plan.id, plan]))

  const byPlan = new Map<
    string,
    { planCode: string; planName: string; total: number; active: number; trialing: number }
  >()

  for (const row of grouped) {
    const plan = planById.get(row.planId)
    const key = plan?.code ?? row.planId
    const entry = byPlan.get(key) ?? {
      planCode: plan?.code ?? 'unknown',
      planName: plan?.name ?? 'Unknown plan',
      total: 0,
      active: 0,
      trialing: 0,
    }
    entry.total += row._count._all
    if (row.status === 'ACTIVE') {
      entry.active += row._count._all
    }
    if (row.status === 'TRIALING') {
      entry.trialing += row._count._all
    }
    byPlan.set(key, entry)
  }

  return Array.from(byPlan.values()).sort((left, right) => right.total - left.total)
}

export async function getPlatformReports(months: number) {
  const [
    revenueByMonth,
    growth,
    churn,
    subscriptionStatuses,
    planBreakdown,
    moduleUsage,
    ticketVolume,
  ] = await Promise.all([
    paymentsByMonth(months),
    tenantGrowthByMonth(months),
    archivedTenantsByMonth(months),
    subscriptionCountsByStatus(),
    subscriptionsByPlan(),
    moduleUsageTop(20),
    prisma.platSupportTicket.groupBy({
      by: ['status'],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
  ])

  // Retention approximation: cumulative created minus cumulative archived.
  const monthsSet = new Set([
    ...growth.map((row) => row.month),
    ...churn.map((row) => row.month),
  ])
  const orderedMonths = Array.from(monthsSet).sort()
  let cumulative = 0
  const retention = orderedMonths.map((month) => {
    const created = growth.find((row) => row.month === month)?.count ?? 0
    const archived = churn.find((row) => row.month === month)?.count ?? 0
    cumulative += created - archived
    return { month, netTenants: cumulative, created, archived }
  })

  return {
    months,
    revenueByMonth,
    tenantGrowth: growth,
    tenantChurn: churn,
    retention,
    subscriptionsByStatus: subscriptionStatuses.map((row) => ({
      status: row.status.toLowerCase(),
      count: row._count._all,
    })),
    subscriptionsByPlan: planBreakdown,
    moduleUsage,
    supportByStatus: ticketVolume.map((row) => ({
      status: row.status.toLowerCase(),
      count: row._count._all,
    })),
    generatedAt: new Date().toISOString(),
  }
}

export type PlatformReportsPayload = Awaited<
  ReturnType<typeof getPlatformReports>
>
