'use client'

import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import {
  FilterBar,
  FilterSearch,
  FilterTabs,
} from '#/components/data/filter-bar'
import { StatusChip } from '#/components/board/status-chip'
import type { StatusTone } from '#/components/board/status-chip'
import {
  WorkspaceEmptyState,
  WorkspacePage,
} from '#/components/layout/workspace-page'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import { usePlatSubscriptions } from '#/features/platform/use-plat-subscriptions'
import type { PlatSubscriptionRow } from '#/features/platform/use-plat-subscriptions'

export const subscriptionStatusTone: Record<string, StatusTone> = {
  active: 'success',
  trialing: 'info',
  past_due: 'warning',
  canceled: 'danger',
  expired: 'danger',
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString() : '—'
}

export function PlatformSubscriptionsWorkspace() {
  const navigate = useNavigate()
  const { canPlatform } = usePlatformAccess()
  const [statusTab, setStatusTab] = React.useState('all')
  const [search, setSearch] = React.useState('')
  const [debouncedSearch, setDebouncedSearch] = React.useState('')
  const [page, setPage] = React.useState(1)

  React.useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(handle)
  }, [search])

  const filters = React.useMemo(
    () => ({
      search: debouncedSearch.length > 0 ? debouncedSearch : undefined,
      status: statusTab as
        | 'all'
        | 'trialing'
        | 'active'
        | 'past_due'
        | 'canceled'
        | 'expired',
      page,
      pageSize: 25,
    }),
    [debouncedSearch, statusTab, page],
  )
  const subscriptionsQuery = usePlatSubscriptions(filters)
  const payload = subscriptionsQuery.data

  if (!canPlatform('platform.subscription_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view subscriptions."
      />
    )
  }

  const columns: Array<DataTableColumn<PlatSubscriptionRow>> = [
    {
      id: 'tenant',
      header: 'Tenant',
      alwaysVisible: true,
      cell: (row) => (
        <div className="min-w-0">
          <Link
            to="/platform/subscriptions/$subscriptionId"
            params={{ subscriptionId: row.id }}
            className="font-medium text-foreground hover:text-primary"
          >
            {row.tenantName}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            {row.tenantSlug}
          </p>
        </div>
      ),
      sortValue: (row) => row.tenantName,
      exportValue: (row) => row.tenantName,
    },
    {
      id: 'plan',
      header: 'Plan',
      cell: (row) => (
        <div className="min-w-0">
          <p className="text-sm">{row.planName}</p>
          <p className="text-xs text-muted-foreground">
            {row.priceMonthly} {row.currency}/{row.billingCycle === 'yearly' ? 'yr' : 'mo'}
          </p>
        </div>
      ),
      sortValue: (row) => row.planName,
      exportValue: (row) => row.planCode,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusChip
            tone={subscriptionStatusTone[row.status] ?? 'neutral'}
            dot
          >
            {row.status}
          </StatusChip>
          {row.isPaused ? (
            <StatusChip tone="warning">paused</StatusChip>
          ) : null}
        </div>
      ),
      sortValue: (row) => row.status,
      exportValue: (row) => row.status,
    },
    {
      id: 'started',
      header: 'Started',
      cell: (row) => formatDate(row.startedAt),
      sortValue: (row) => row.startedAt,
      exportValue: (row) => row.startedAt.slice(0, 10),
    },
    {
      id: 'trialEnds',
      header: 'Trial ends',
      defaultHidden: true,
      cell: (row) => formatDate(row.trialEndsAt),
      sortValue: (row) => row.trialEndsAt ?? '',
      exportValue: (row) => row.trialEndsAt?.slice(0, 10) ?? '',
    },
    {
      id: 'periodEnd',
      header: 'Period ends',
      cell: (row) => formatDate(row.currentPeriodEnd),
      sortValue: (row) => row.currentPeriodEnd ?? '',
      exportValue: (row) => row.currentPeriodEnd?.slice(0, 10) ?? '',
    },
    {
      id: 'autoRenew',
      header: 'Auto-renew',
      align: 'center',
      cell: (row) => (row.autoRenew ? 'Yes' : 'No'),
      sortValue: (row) => (row.autoRenew ? 1 : 0),
      exportValue: (row) => (row.autoRenew ? 'yes' : 'no'),
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Billing"
      title="Subscriptions"
      description="Every tenant subscription: status, plan, billing period, and lifecycle."
      metrics={[
        {
          label: 'Subscriptions',
          value: String(payload?.total ?? '—'),
          hint: 'Matching current filters',
          tone: 'red',
        },
        {
          label: 'View',
          value: statusTab === 'all' ? 'All' : statusTab,
          hint: 'Status filter',
          tone: 'accent',
        },
        {
          label: 'Page',
          value: `${payload?.page ?? 1}`,
          hint: `${payload?.pageSize ?? 25} per page`,
          tone: 'neutral',
        },
      ]}
    >
      <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <FilterBar>
          <FilterTabs
            value={statusTab}
            onChange={(value) => {
              setStatusTab(value)
              setPage(1)
            }}
            tabs={[
              { value: 'all', label: 'All' },
              { value: 'trialing', label: 'Trial' },
              { value: 'active', label: 'Active' },
              { value: 'past_due', label: 'Past due' },
              { value: 'canceled', label: 'Canceled' },
              { value: 'expired', label: 'Expired' },
            ]}
          />
          <FilterSearch
            value={search}
            onChange={setSearch}
            placeholder="Search tenant name or slug…"
          />
        </FilterBar>

        <DataTable
          columns={columns}
          rows={payload?.rows ?? []}
          rowKey={(row) => row.id}
          isLoading={subscriptionsQuery.isPending}
          isError={subscriptionsQuery.isError}
          errorMessage="Subscriptions could not be loaded."
          emptyTitle="No subscriptions"
          emptyDescription="No subscriptions match the current filters."
          enableColumnVisibility
          exportFileName="platform-subscriptions"
          onRowClick={(row) =>
            void navigate({
              to: '/platform/subscriptions/$subscriptionId',
              params: { subscriptionId: row.id },
            })
          }
          pagination={{
            mode: 'server',
            page: payload?.page ?? 1,
            pageSize: payload?.pageSize ?? 25,
            total: payload?.total ?? 0,
            onPageChange: setPage,
          }}
        />
      </div>
    </WorkspacePage>
  )
}
