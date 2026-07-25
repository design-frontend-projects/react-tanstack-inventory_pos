'use client'

import { Link } from '@tanstack/react-router'
import {
  Activity,
  Building2,
  CreditCard,
  LifeBuoy,
  TrendingUp,
  Users,
} from 'lucide-react'
import { KpiGrid, StatCard } from '#/components/data/stat-card'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import { SimpleLineChart } from '#/components/charts/simple-line-chart'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
  WorkspaceTimelineItem,
} from '#/components/layout/workspace-page'
import { StatusChip } from '#/components/board/status-chip'
import type { StatusTone } from '#/components/board/status-chip'
import { Button } from '#/components/ui/button'
import { usePlatDashboard } from '#/features/platform/use-plat-dashboard'
import { usePlatformAccess } from '#/features/platform/use-platform-access'

const subscriptionTone: Record<string, StatusTone> = {
  active: 'success',
  trialing: 'info',
  past_due: 'warning',
  canceled: 'danger',
  expired: 'danger',
}

function formatMoney(value: string | number, currency = 'USD') {
  const amount = typeof value === 'string' ? Number(value) : value
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0)
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString() : '—'
}

export function PlatformDashboardWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const dashboardQuery = usePlatDashboard(canPlatform('platform.dashboard_view'))
  const dashboard = dashboardQuery.data
  const isLoading = dashboardQuery.isPending

  if (!canPlatform('platform.dashboard_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view the platform dashboard."
      />
    )
  }

  if (dashboardQuery.isError) {
    return (
      <WorkspaceEmptyState
        title="Dashboard unavailable"
        description="The platform dashboard could not be loaded. Try again shortly."
      >
        <Button variant="outline" onClick={() => dashboardQuery.refetch()}>
          Retry
        </Button>
      </WorkspaceEmptyState>
    )
  }

  return (
    <WorkspacePage
      variant="hero"
      eyebrow="Platform Administration"
      title="Platform Dashboard"
      description="A live control room for the whole SaaS: tenants, revenue, subscriptions, module adoption, and operations."
      metrics={[
        {
          label: 'Total tenants',
          value: String(dashboard?.tenants.total ?? '—'),
          hint: `${dashboard?.tenants.newThisMonth ?? 0} new this month`,
          tone: 'red',
        },
        {
          label: 'MRR',
          value: dashboard ? formatMoney(dashboard.revenue.mrr) : '—',
          hint: `ARR ${dashboard ? formatMoney(dashboard.revenue.arr) : '—'}`,
          tone: 'accent',
        },
        {
          label: 'Open tickets',
          value: String(dashboard?.operations.openSupportTickets ?? '—'),
          hint: 'Support workload right now',
          tone: 'neutral',
        },
      ]}
      actions={
        canPlatform('platform.tenant_view') ? (
          <Button asChild>
            <Link to="/platform/tenants">Manage tenants</Link>
          </Button>
        ) : undefined
      }
    >
      <WorkspacePanel
        eyebrow="Customers"
        title="Tenant estate"
        description="Workspace counts by lifecycle state, plus subscription health."
      >
        <KpiGrid columns={4}>
          <StatCard
            label="Active tenants"
            value={dashboard?.tenants.active ?? 0}
            tone="success"
            icon={<Building2 />}
            isLoading={isLoading}
          />
          <StatCard
            label="Trial tenants"
            value={dashboard?.tenants.trialing ?? 0}
            tone="primary"
            icon={<Users />}
            isLoading={isLoading}
            hint="Subscriptions in trial"
          />
          <StatCard
            label="Suspended"
            value={dashboard?.tenants.suspended ?? 0}
            tone="warning"
            isLoading={isLoading}
          />
          <StatCard
            label="Expired subscriptions"
            value={dashboard?.tenants.expired ?? 0}
            tone="danger"
            isLoading={isLoading}
          />
        </KpiGrid>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Revenue"
        title="Billing performance"
        description="Completed payments and recurring revenue from active subscriptions."
      >
        <KpiGrid columns={4}>
          <StatCard
            label="Revenue (month)"
            value={dashboard ? formatMoney(dashboard.revenue.monthToDate) : '—'}
            tone="primary"
            icon={<CreditCard />}
            isLoading={isLoading}
          />
          <StatCard
            label="Revenue (year)"
            value={dashboard ? formatMoney(dashboard.revenue.yearToDate) : '—'}
            icon={<TrendingUp />}
            isLoading={isLoading}
          />
          <StatCard
            label="MRR"
            value={dashboard ? formatMoney(dashboard.revenue.mrr) : '—'}
            tone="success"
            isLoading={isLoading}
          />
          <StatCard
            label="ARR"
            value={dashboard ? formatMoney(dashboard.revenue.arr) : '—'}
            tone="success"
            isLoading={isLoading}
          />
        </KpiGrid>
        <div className="mt-5">
          {dashboard && dashboard.charts.revenueTrend.length > 0 ? (
            <SimpleLineChart
              data={dashboard.charts.revenueTrend}
              xKey="month"
              series={[{ key: 'total', label: 'Revenue' }]}
              height={240}
            />
          ) : (
            <WorkspaceEmptyState
              title="No payments recorded yet"
              description="The revenue trend will populate as subscription payments are recorded."
            />
          )}
        </div>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Growth"
        title="Tenant & subscription growth"
        description="New tenants and subscriptions per month over the last year."
      >
        <div className="grid gap-6 xl:grid-cols-2">
          {dashboard && dashboard.charts.tenantGrowth.length > 0 ? (
            <SimpleBarChart
              data={dashboard.charts.tenantGrowth}
              xKey="month"
              series={[{ key: 'count', label: 'New tenants' }]}
              height={220}
            />
          ) : (
            <WorkspaceEmptyState
              title="No tenant history yet"
              description="Tenant growth appears once workspaces are created."
            />
          )}
          {dashboard && dashboard.charts.subscriptionGrowth.length > 0 ? (
            <SimpleBarChart
              data={dashboard.charts.subscriptionGrowth}
              xKey="month"
              series={[{ key: 'count', label: 'New subscriptions' }]}
              height={220}
            />
          ) : (
            <WorkspaceEmptyState
              title="No subscription history yet"
              description="Subscription growth appears once plans are assigned."
            />
          )}
        </div>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Adoption"
        title="Top modules"
        description="Modules ranked by the number of tenants with the module enabled."
      >
        {dashboard && dashboard.charts.moduleUsage.length > 0 ? (
          <SimpleBarChart
            data={dashboard.charts.moduleUsage}
            xKey="name"
            series={[{ key: 'tenantCount', label: 'Tenants' }]}
            height={Math.max(180, dashboard.charts.moduleUsage.length * 36)}
            horizontal
          />
        ) : (
          <WorkspaceEmptyState
            title="No module adoption data"
            description="Module usage appears once tenant module assignments exist."
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Operations"
        title="Operational signals"
        description="Untracked metrics are labeled honestly instead of showing zeros."
      >
        <KpiGrid columns={4}>
          <StatCard
            label="Online users"
            value={dashboard?.operations.onlineUsers ?? 'Not tracked'}
            icon={<Activity />}
            isLoading={isLoading}
            hint="Presence tracking not configured"
          />
          <StatCard
            label="Storage usage"
            value={
              dashboard?.operations.storageBytes != null
                ? `${(Number(dashboard.operations.storageBytes) / 1024 / 1024).toFixed(0)} MB`
                : 'Not tracked'
            }
            isLoading={isLoading}
            hint="Object storage metering not configured"
          />
          <StatCard
            label="API calls today"
            value={dashboard?.operations.apiCallsToday ?? 'Not tracked'}
            isLoading={isLoading}
            hint="Public API not enabled"
          />
          <StatCard
            label="Failed jobs"
            value={dashboard?.operations.failedJobs ?? 'Not tracked'}
            isLoading={isLoading}
            hint="No background job runner"
          />
        </KpiGrid>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Renewals"
        title="Subscriptions expiring soon"
        description="Trials and billing periods ending within the next 30 days."
      >
        {dashboard && dashboard.expiringSubscriptions.length > 0 ? (
          <div className="flex flex-col gap-2">
            {dashboard.expiringSubscriptions.map((subscription) => (
              <div
                key={subscription.subscriptionId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {subscription.tenantName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {subscription.planName} · ends{' '}
                    {formatDate(
                      subscription.currentPeriodEnd ?? subscription.trialEndsAt,
                    )}
                  </p>
                </div>
                <StatusChip
                  tone={subscriptionTone[subscription.status] ?? 'neutral'}
                  dot
                >
                  {subscription.status}
                </StatusChip>
              </div>
            ))}
          </div>
        ) : (
          <WorkspaceEmptyState
            title="Nothing expiring soon"
            description="No trials or billing periods end within 30 days."
          />
        )}
      </WorkspacePanel>

      <div className="grid gap-6 xl:grid-cols-2">
        <WorkspacePanel
          eyebrow="Latest"
          title="Newest tenants"
          description="Most recently created workspaces."
        >
          {dashboard && dashboard.latestTenants.length > 0 ? (
            <div className="flex flex-col gap-2">
              {dashboard.latestTenants.map((tenant) => (
                <Link
                  key={tenant.id}
                  to="/platform/tenants/$tenantId"
                  params={{ tenantId: tenant.id }}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-primary/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{tenant.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {tenant.owner?.email ?? 'No owner'} ·{' '}
                      {formatDate(tenant.createdAt)}
                    </p>
                  </div>
                  <StatusChip
                    tone={
                      tenant.status === 'active'
                        ? 'success'
                        : tenant.status === 'suspended'
                          ? 'warning'
                          : 'neutral'
                    }
                    dot
                  >
                    {tenant.status}
                  </StatusChip>
                </Link>
              ))}
            </div>
          ) : (
            <WorkspaceEmptyState
              title="No tenants yet"
              description="Newly created workspaces will appear here."
            />
          )}
        </WorkspacePanel>

        <WorkspacePanel
          eyebrow="Billing"
          title="Recent payments"
          description="Latest completed and pending subscription payments."
        >
          {dashboard && dashboard.recentPayments.length > 0 ? (
            <div className="flex flex-col gap-2">
              {dashboard.recentPayments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {payment.tenantName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {payment.method} · {formatDate(payment.paidAt)}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatMoney(payment.amount, payment.currency)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <WorkspaceEmptyState
              title="No payments yet"
              description="Recorded subscription payments will appear here."
            />
          )}
        </WorkspacePanel>
      </div>

      <WorkspacePanel
        eyebrow="Audit"
        title="Recent platform activity"
        description="Latest audited platform administration actions."
      >
        {dashboard && dashboard.recentActivity.length > 0 ? (
          <div className="flex flex-col gap-2">
            {dashboard.recentActivity.map((entry) => (
              <WorkspaceTimelineItem
                key={entry.id}
                leading={new Date(entry.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                title={entry.actionKey.replace('platform.', '').replaceAll('_', ' ')}
                description={`${entry.actorEmail}${entry.tenantName ? ` · ${entry.tenantName}` : ''} · ${formatDate(entry.createdAt)}`}
              />
            ))}
          </div>
        ) : (
          <WorkspaceEmptyState
            title="No platform activity yet"
            description="Audited platform actions will appear here as they happen."
          >
            <LifeBuoy className="size-4 text-muted-foreground" />
          </WorkspaceEmptyState>
        )}
      </WorkspacePanel>
    </WorkspacePage>
  )
}
