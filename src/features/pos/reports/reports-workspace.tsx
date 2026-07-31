'use client'

import * as React from 'react'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  runPosOverrideReportServerFn,
  runPosReportServerFn,
} from '#/features/pos/report-server-functions'
import { POS_KEYS, usePosQuery } from '#/features/pos/shared/use-pos-query'
import { formatMoney } from '#/features/pos/shared/format'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { DataTable } from '#/components/data/data-table'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/features/pos/shared/field-label'
import type { DataTableColumn } from '#/components/data/data-table'

// Sales analysis over a chosen period.
//
// Grouping is a server concern — the same fold that powers the dashboard runs
// here with a different key, so a figure never disagrees between two screens.

type GroupBy = 'day' | 'hour' | 'register' | 'cashier'

interface GroupRow {
  key: string
  label: string
  amount: string
  txnCount: number
}

interface OverrideRow {
  id: string
  kind: string
  method: string
  requestedByProfileId: string
  approvedByProfileId: string | null
  oldValue: string | null
  newValue: string | null
  note: string | null
  occurredAt: string | Date
}

function isoDaysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(0, 0, 0, 0)
  return date.toISOString()
}

export function PosReportsWorkspace() {
  const { can } = usePermissions()
  const [groupBy, setGroupBy] = React.useState<GroupBy>('day')
  const [from, setFrom] = React.useState(() => isoDaysAgo(30).slice(0, 10))
  const [to, setTo] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  )

  const filters = React.useMemo(
    () => ({
      from: new Date(`${from}T00:00:00.000Z`).toISOString(),
      to: new Date(`${to}T23:59:59.999Z`).toISOString(),
    }),
    [from, to],
  )

  const report = usePosQuery(
    [POS_KEYS.reports, groupBy, filters.from, filters.to],
    runPosReportServerFn,
    { filters, groupBy },
    { staleTimeMs: 60_000 },
  )

  const overrides = usePosQuery(
    [POS_KEYS.overrides, filters.from, filters.to],
    runPosOverrideReportServerFn,
    { filters },
    { staleTimeMs: 60_000, enabled: can(['pos.approve_override']) },
  )

  const groups = (report.data?.series ?? []) as Array<GroupRow>
  const totals = report.data?.totals
  const overrideRows = (overrides.data ?? []) as unknown as Array<OverrideRow>

  const groupColumns: Array<DataTableColumn<GroupRow>> = [
    { id: 'label', header: 'Group', cell: (row) => row.label },
    {
      id: 'txns',
      header: 'Transactions',
      align: 'end',
      cell: (row) => String(row.txnCount),
      sortValue: (row) => row.txnCount,
    },
    {
      id: 'amount',
      header: 'Takings',
      align: 'end',
      cell: (row) => formatMoney(row.amount, 'EGP'),
      sortValue: (row) => Number(row.amount),
    },
  ]

  const overrideColumns: Array<DataTableColumn<OverrideRow>> = [
    { id: 'kind', header: 'Exception', cell: (row) => row.kind },
    { id: 'method', header: 'Authorised by', cell: (row) => row.method },
    {
      id: 'change',
      header: 'Change',
      cell: (row) => `${row.oldValue ?? '—'} → ${row.newValue ?? '—'}`,
    },
    { id: 'note', header: 'Note', cell: (row) => row.note ?? '—' },
    {
      id: 'when',
      header: 'When',
      cell: (row) => new Date(row.occurredAt).toLocaleString(),
      sortValue: (row) => new Date(row.occurredAt).getTime(),
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Reports"
      description="Takings by day, till or cashier, and every exception granted in the period."
      metrics={[
        {
          label: 'Net sales',
          value: formatMoney(totals?.netSales ?? 0, 'EGP'),
          hint: 'After refunds',
          tone: 'red' as const,
        },
        {
          label: 'Transactions',
          value: String(totals?.txnCount ?? 0),
          hint: `${totals?.refundCount ?? 0} refunds`,
        },
        {
          label: 'Average basket',
          value: formatMoney(totals?.averageBasket ?? 0, 'EGP'),
          hint: 'Per completed sale',
        },
        {
          label: 'Tax collected',
          value: formatMoney(totals?.taxTotal ?? 0, 'EGP'),
          hint: 'In the period',
        },
      ]}
      actions={
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="report-from" className="text-xs">
              From
            </Label>
            <Input
              id="report-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="h-10"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-to" className="text-xs">
              To
            </Label>
            <Input
              id="report-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="h-10"
            />
          </div>
          {(['day', 'hour', 'register', 'cashier'] as const).map((option) => (
            <Button
              key={option}
              size="sm"
              variant={groupBy === option ? 'default' : 'outline'}
              onClick={() => setGroupBy(option)}
            >
              By {option}
            </Button>
          ))}
        </div>
      }
    >
      <WorkspacePanel
        eyebrow="Trend"
        title={`Takings by ${groupBy}`}
        description="Where the money came from over the selected period."
      >
        {report.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : groups.length === 0 ? (
          <WorkspaceEmptyState
            title="Nothing in this period"
            description="Widen the date range or check that sales were rung up."
          />
        ) : (
          <SimpleBarChart
            data={groups.slice(0, 30).map((group) => ({
              label: group.label,
              takings: Number(group.amount),
            }))}
            xKey="label"
            series={[{ key: 'takings', label: 'Takings' }]}
            horizontal={groupBy === 'register' || groupBy === 'cashier'}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Detail"
        title="Breakdown"
        description="Exportable figures behind the chart."
      >
        <DataTable
          rows={groups}
          columns={groupColumns}
          rowKey={(row) => row.key}
          isLoading={report.isLoading}
          emptyTitle="No data"
          emptyDescription="No sales in the selected period."
          exportFileName={`pos-report-${groupBy}`}
          pageSize={25}
        />
      </WorkspacePanel>

      {can(['pos.approve_override']) && (
        <WorkspacePanel
          eyebrow="Loss prevention"
          title="Exceptions granted"
          description="Every discount, price override and void authorised in the period."
        >
          <DataTable
            rows={overrideRows}
            columns={overrideColumns}
            rowKey={(row) => row.id}
            isLoading={overrides.isLoading}
            emptyTitle="No exceptions"
            emptyDescription="Nothing needed a supervisor in this period."
            exportFileName="pos-overrides"
            pageSize={25}
          />
        </WorkspacePanel>
      )}
    </WorkspacePage>
  )
}
