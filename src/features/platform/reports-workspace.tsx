'use client'

import * as React from 'react'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import { FilterSelect } from '#/components/data/filter-bar'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import { SimpleLineChart } from '#/components/charts/simple-line-chart'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import { usePlatReports } from '#/features/platform/use-plat-insight'

type RetentionRow = {
  month: string
  netTenants: number
  created: number
  archived: number
}

type PlanRow = {
  planCode: string
  planName: string
  total: number
  active: number
  trialing: number
}

export function PlatformReportsWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const [months, setMonths] = React.useState('12')
  const reportsQuery = usePlatReports(Number(months))
  const reports = reportsQuery.data

  if (!canPlatform('platform.report_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view platform reports."
      />
    )
  }

  const canExport = canPlatform('platform.report_export')

  const retentionColumns: Array<DataTableColumn<RetentionRow>> = [
    {
      id: 'month',
      header: 'Month',
      cell: (row) => row.month,
      sortValue: (row) => row.month,
      exportValue: (row) => row.month,
    },
    {
      id: 'created',
      header: 'New tenants',
      align: 'end',
      cell: (row) => <span className="tabular-nums">{row.created}</span>,
      sortValue: (row) => row.created,
      exportValue: (row) => row.created,
    },
    {
      id: 'archived',
      header: 'Churned',
      align: 'end',
      cell: (row) => <span className="tabular-nums">{row.archived}</span>,
      sortValue: (row) => row.archived,
      exportValue: (row) => row.archived,
    },
    {
      id: 'net',
      header: 'Net tenants',
      align: 'end',
      cell: (row) => <span className="tabular-nums">{row.netTenants}</span>,
      sortValue: (row) => row.netTenants,
      exportValue: (row) => row.netTenants,
    },
  ]

  const planColumns: Array<DataTableColumn<PlanRow>> = [
    {
      id: 'plan',
      header: 'Plan',
      cell: (row) => row.planName,
      sortValue: (row) => row.planName,
      exportValue: (row) => row.planCode,
    },
    {
      id: 'total',
      header: 'Subscriptions',
      align: 'end',
      cell: (row) => <span className="tabular-nums">{row.total}</span>,
      sortValue: (row) => row.total,
      exportValue: (row) => row.total,
    },
    {
      id: 'active',
      header: 'Active',
      align: 'end',
      cell: (row) => <span className="tabular-nums">{row.active}</span>,
      sortValue: (row) => row.active,
      exportValue: (row) => row.active,
    },
    {
      id: 'trialing',
      header: 'Trialing',
      align: 'end',
      cell: (row) => <span className="tabular-nums">{row.trialing}</span>,
      sortValue: (row) => row.trialing,
      exportValue: (row) => row.trialing,
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Insight"
      title="Reports"
      description="Revenue, growth, retention, churn, plan mix, and module adoption. Tables export to CSV."
      metrics={[
        {
          label: 'Range',
          value: `${months} months`,
          hint: 'Reporting window',
          tone: 'red',
        },
        {
          label: 'Revenue rows',
          value: String(reports?.revenueByMonth.length ?? '—'),
          hint: 'Months with payments',
          tone: 'neutral',
        },
        {
          label: 'Plans tracked',
          value: String(reports?.subscriptionsByPlan.length ?? '—'),
          hint: 'With subscriptions',
          tone: 'accent',
        },
      ]}
      actions={
        <FilterSelect
          label="Range"
          value={months}
          onChange={(value) => setMonths(value || '12')}
          includeAll={false}
          options={[
            { value: '6', label: 'Last 6 months' },
            { value: '12', label: 'Last 12 months' },
            { value: '24', label: 'Last 24 months' },
          ]}
        />
      }
    >
      <WorkspacePanel
        eyebrow="Revenue"
        title="Revenue trend"
        description="Completed subscription payments per month."
      >
        {reports && reports.revenueByMonth.length > 0 ? (
          <SimpleLineChart
            data={reports.revenueByMonth}
            xKey="month"
            series={[{ key: 'total', label: 'Revenue' }]}
            height={240}
          />
        ) : (
          <WorkspaceEmptyState
            title="No revenue data"
            description="Recorded payments will populate this trend."
          />
        )}
      </WorkspacePanel>

      <div className="grid gap-6 xl:grid-cols-2">
        <WorkspacePanel
          eyebrow="Growth"
          title="Tenant growth"
          description="New workspaces per month."
        >
          {reports && reports.tenantGrowth.length > 0 ? (
            <SimpleBarChart
              data={reports.tenantGrowth}
              xKey="month"
              series={[{ key: 'count', label: 'New tenants' }]}
              height={220}
            />
          ) : (
            <WorkspaceEmptyState
              title="No growth data"
              description="Tenant creation will populate this chart."
            />
          )}
        </WorkspacePanel>

        <WorkspacePanel
          eyebrow="Churn"
          title="Churned tenants"
          description="Workspaces archived per month."
        >
          {reports && reports.tenantChurn.length > 0 ? (
            <SimpleBarChart
              data={reports.tenantChurn}
              xKey="month"
              series={[{ key: 'count', label: 'Archived' }]}
              height={220}
            />
          ) : (
            <WorkspaceEmptyState
              title="No churn recorded"
              description="No workspaces were archived in this window."
            />
          )}
        </WorkspacePanel>
      </div>

      <WorkspacePanel
        eyebrow="Retention"
        title="Net tenant retention"
        description="Created minus churned, accumulated across the window."
      >
        <DataTable
          columns={retentionColumns}
          rows={reports?.retention ?? []}
          rowKey={(row) => row.month}
          isLoading={reportsQuery.isPending}
          emptyTitle="No retention data"
          emptyDescription="Retention appears once tenants exist."
          exportFileName={canExport ? 'platform-retention' : undefined}
        />
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Billing"
        title="Subscriptions by plan"
        description="Where the subscription base sits across plans."
      >
        <DataTable
          columns={planColumns}
          rows={reports?.subscriptionsByPlan ?? []}
          rowKey={(row) => row.planCode}
          isLoading={reportsQuery.isPending}
          emptyTitle="No subscriptions"
          emptyDescription="Plan mix appears once subscriptions exist."
          exportFileName={canExport ? 'platform-plan-mix' : undefined}
        />
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Adoption"
        title="Module usage"
        description="Tenants with each module enabled."
      >
        {reports && reports.moduleUsage.length > 0 ? (
          <SimpleBarChart
            data={reports.moduleUsage.map((module) => ({
              name: module.name,
              tenantCount: module.tenantCount,
            }))}
            xKey="name"
            series={[{ key: 'tenantCount', label: 'Tenants' }]}
            height={Math.max(200, reports.moduleUsage.length * 32)}
            horizontal
          />
        ) : (
          <WorkspaceEmptyState
            title="No module data"
            description="Module adoption appears once tenants enable modules."
          />
        )}
      </WorkspacePanel>
    </WorkspacePage>
  )
}
