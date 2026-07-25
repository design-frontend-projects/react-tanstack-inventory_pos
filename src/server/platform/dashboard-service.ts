import {
  activeSubscriptionsWithPlan,
  expiringSubscriptions,
  listPlatformAuditLogs,
  listRecentPayments,
  moduleUsageTop,
  openSupportTicketCount,
  paymentTotals,
  paymentsByMonth,
  subscriptionCountsByStatus,
  subscriptionsByMonth,
  supportTicketsByWeek,
} from '#/server/repos/plat-dashboard-repo'
import {
  countTenantsByStatus,
  countTenantsCreatedSince,
  listRecentTenants,
  tenantGrowthByMonth,
} from '#/server/repos/plat-tenant-repo'
import { serializeTenantListRow } from '#/server/platform/platform-dto'

// Assembles the platform dashboard payload from real aggregates. Metrics with
// no tracked source yet (storage, API calls, online users) are reported as
// null so the UI can label them honestly instead of showing fabricated data.

function monthlyEquivalent(subscription: {
  billingCycle: 'MONTHLY' | 'YEARLY'
  plan: {
    priceMonthly: { toString(): string }
    priceYearly: { toString(): string } | null
  }
}): number {
  if (subscription.billingCycle === 'YEARLY' && subscription.plan.priceYearly) {
    return Number(subscription.plan.priceYearly.toString()) / 12
  }

  return Number(subscription.plan.priceMonthly.toString())
}

export async function getPlatformDashboard() {
  const monthStart = new Date()
  monthStart.setUTCDate(1)
  monthStart.setUTCHours(0, 0, 0, 0)

  const [
    tenantStatusCounts,
    newTenantsThisMonth,
    subscriptionCounts,
    activeSubscriptions,
    revenue,
    revenueTrend,
    tenantGrowth,
    subscriptionGrowth,
    expiring,
    recentTenants,
    recentPayments,
    topModules,
    openTickets,
    ticketsByWeek,
    recentActivity,
  ] = await Promise.all([
    countTenantsByStatus(),
    countTenantsCreatedSince(monthStart),
    subscriptionCountsByStatus(),
    activeSubscriptionsWithPlan(),
    paymentTotals(),
    paymentsByMonth(12),
    tenantGrowthByMonth(12),
    subscriptionsByMonth(12),
    expiringSubscriptions(30, 8),
    listRecentTenants(6),
    listRecentPayments(6),
    moduleUsageTop(8),
    openSupportTicketCount(),
    supportTicketsByWeek(8),
    listPlatformAuditLogs(10),
  ])

  const tenantsByStatus = Object.fromEntries(
    tenantStatusCounts.map((row) => [row.status.toLowerCase(), row._count._all]),
  ) as Record<string, number>
  const subscriptionsByStatus = Object.fromEntries(
    subscriptionCounts.map((row) => [row.status.toLowerCase(), row._count._all]),
  ) as Record<string, number>

  const paidSubscriptions = activeSubscriptions.filter(
    (subscription) => subscription.status === 'ACTIVE',
  )
  const mrr = paidSubscriptions.reduce(
    (total, subscription) => total + monthlyEquivalent(subscription),
    0,
  )

  return {
    tenants: {
      total: Object.values(tenantsByStatus).reduce(
        (total, count) => total + count,
        0,
      ),
      active: tenantsByStatus.active ?? 0,
      suspended: tenantsByStatus.suspended ?? 0,
      archived: tenantsByStatus.archived ?? 0,
      trialing: subscriptionsByStatus.trialing ?? 0,
      expired: subscriptionsByStatus.expired ?? 0,
      newThisMonth: newTenantsThisMonth,
    },
    revenue: {
      monthToDate: revenue.monthToDate,
      yearToDate: revenue.yearToDate,
      mrr: mrr.toFixed(2),
      arr: (mrr * 12).toFixed(2),
    },
    operations: {
      openSupportTickets: openTickets,
      // Not tracked yet — surfaced as null so tiles can say "Not tracked".
      onlineUsers: null as number | null,
      storageBytes: null as string | null,
      apiCallsToday: null as number | null,
      failedJobs: null as number | null,
    },
    charts: {
      revenueTrend: revenueTrend.map((row) => ({
        month: row.month,
        total: row.total,
      })),
      tenantGrowth,
      subscriptionGrowth,
      moduleUsage: topModules.map((module) => ({
        name: module.name,
        code: module.code,
        tenantCount: module.tenantCount,
      })),
      supportRequests: ticketsByWeek.map((row) => ({
        week: row.week.toISOString().slice(0, 10),
        count: Number(row.count),
      })),
    },
    expiringSubscriptions: expiring.map((subscription) => ({
      subscriptionId: subscription.id,
      tenantId: subscription.tenant.id,
      tenantName: subscription.tenant.name,
      planName: subscription.plan.name,
      status: subscription.status.toLowerCase(),
      trialEndsAt: subscription.trialEndsAt?.toISOString() ?? null,
      currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
    })),
    latestTenants: recentTenants.map(serializeTenantListRow),
    recentPayments: recentPayments.map((payment) => ({
      id: payment.id,
      tenantId: payment.tenant.id,
      tenantName: payment.tenant.name,
      amount: payment.amount.toString(),
      currency: payment.currency,
      method: payment.method.toLowerCase(),
      status: payment.status.toLowerCase(),
      paidAt: payment.paidAt.toISOString(),
    })),
    recentActivity: recentActivity.map((entry) => ({
      id: entry.id,
      actionKey: entry.actionKey,
      entityType: entry.entityType,
      tenantName: entry.tenant?.name ?? null,
      actorEmail:
        entry.actorProfile?.email ?? entry.actorEmail ?? 'system',
      createdAt: entry.createdAt.toISOString(),
    })),
  }
}

export type PlatformDashboardPayload = Awaited<
  ReturnType<typeof getPlatformDashboard>
>
