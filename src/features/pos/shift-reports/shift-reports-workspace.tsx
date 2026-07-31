'use client'

import * as React from 'react'
import { listPosShiftReportsServerFn } from '#/features/pos/shift-server-functions'
import { POS_KEYS, usePosQuery } from '#/features/pos/shared/use-pos-query'
import {
  formatMoney,
  formatVariance,
  varianceTone,
} from '#/features/pos/shared/format'
import {
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { DataTable } from '#/components/data/data-table'
import { Button } from '#/components/ui/button'
import type { DataTableColumn } from '#/components/data/data-table'

// X and Z reports as filed.
//
// These are read-only by design. A Z report is a legal record in most
// jurisdictions, so it is a persisted snapshot rather than a query recomputed on
// demand — re-running the aggregation a week later would quietly produce a
// different number if any underlying row moved. Sales that arrive after a Z
// (a late offline replay) never rewrite it; they produce an AMENDMENT row.

type ReportKind = 'X_REPORT' | 'Z_REPORT' | 'AMENDMENT'

interface ReportRow {
  id: string
  posSessionId: string
  kind: ReportKind
  reportNumber: string
  periodStart: string | Date
  periodEnd: string | Date
  grossSales: string
  netSales: string
  discountTotal: string
  taxTotal: string
  refundTotal: string
  voidTotal: string
  cashExpected: string
  cashCounted: string
  variance: string
  txnCount: number
}

const KIND_LABEL: Record<ReportKind, string> = {
  X_REPORT: 'X (interim)',
  Z_REPORT: 'Z (final)',
  AMENDMENT: 'Amendment',
}

export function PosShiftReportsWorkspace() {
  const [kind, setKind] = React.useState<ReportKind | 'ALL'>('ALL')
  const [selected, setSelected] = React.useState<ReportRow | null>(null)

  const reports = usePosQuery(
    [POS_KEYS.shiftReports, kind],
    listPosShiftReportsServerFn,
    { filters: kind === 'ALL' ? {} : { kind } },
    { staleTimeMs: 30_000 },
  )

  const rows = (reports.data ?? []) as Array<ReportRow>

  const columns: Array<DataTableColumn<ReportRow>> = [
    { id: 'number', header: 'Report', cell: (row) => row.reportNumber },
    { id: 'kind', header: 'Type', cell: (row) => KIND_LABEL[row.kind] },
    {
      id: 'period',
      header: 'Period end',
      cell: (row) => new Date(row.periodEnd).toLocaleString(),
      sortValue: (row) => new Date(row.periodEnd).getTime(),
    },
    {
      id: 'net',
      header: 'Net sales',
      align: 'end',
      cell: (row) => formatMoney(row.netSales, 'EGP'),
      sortValue: (row) => Number(row.netSales),
    },
    {
      id: 'txns',
      header: 'Txns',
      align: 'end',
      cell: (row) => String(row.txnCount),
    },
    {
      id: 'variance',
      header: 'Variance',
      align: 'end',
      cell: (row) => (
        <span
          className={
            varianceTone(row.variance) === 'short'
              ? 'text-destructive'
              : varianceTone(row.variance) === 'over'
                ? 'text-amber-600 dark:text-amber-400'
                : ''
          }
        >
          {formatVariance(row.variance)}
        </span>
      ),
      sortValue: (row) => Number(row.variance),
      exportValue: (row) => row.variance,
    },
  ]

  const amendments = rows.filter((row) => row.kind === 'AMENDMENT').length

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Shift reports"
      description="Filed X and Z reports, and any amendments raised by late sales."
      metrics={[
        {
          label: 'Reports',
          value: String(rows.length),
          hint: kind === 'ALL' ? 'All types' : KIND_LABEL[kind],
          tone: 'red' as const,
        },
        {
          label: 'Amendments',
          value: String(amendments),
          hint: 'Raised by sales landing after a Z',
          tone: amendments > 0 ? ('accent' as const) : undefined,
        },
      ]}
      actions={
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'X_REPORT', 'Z_REPORT', 'AMENDMENT'] as const).map(
            (option) => (
              <Button
                key={option}
                size="sm"
                variant={kind === option ? 'default' : 'outline'}
                onClick={() => setKind(option)}
              >
                {option === 'ALL' ? 'All' : KIND_LABEL[option]}
              </Button>
            ),
          )}
        </div>
      }
    >
      <WorkspacePanel
        eyebrow="Filed"
        title="Reports"
        description="Select one to read the figures as they were recorded."
      >
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(row) => row.id}
          isLoading={reports.isLoading}
          onRowClick={(row) => setSelected(row)}
          emptyTitle="No reports yet"
          emptyDescription="An X report can be pulled from an open shift; the Z is issued at close."
          exportFileName="pos-shift-reports"
          pageSize={25}
        />
      </WorkspacePanel>

      {selected && (
        <WorkspacePanel
          eyebrow={KIND_LABEL[selected.kind]}
          title={selected.reportNumber}
          description={`${new Date(
            selected.periodStart,
          ).toLocaleString()} — ${new Date(selected.periodEnd).toLocaleString()}`}
        >
          <dl className="space-y-2 text-sm">
            <Line
              label="Gross sales"
              value={formatMoney(selected.grossSales, 'EGP')}
            />
            <Line
              label="Discounts"
              value={formatMoney(selected.discountTotal, 'EGP')}
            />
            <Line
              label="Net sales"
              value={formatMoney(selected.netSales, 'EGP')}
              emphasis
            />
            <Line label="Tax" value={formatMoney(selected.taxTotal, 'EGP')} />
            <Line
              label="Refunds"
              value={formatMoney(selected.refundTotal, 'EGP')}
            />
            <Line
              label="Voids"
              value={formatMoney(selected.voidTotal, 'EGP')}
            />
            <div className="ops-rule my-2" />
            <Line
              label="Cash expected"
              value={formatMoney(selected.cashExpected, 'EGP')}
            />
            <Line
              label="Cash counted"
              value={formatMoney(selected.cashCounted, 'EGP')}
            />
            <Line
              label="Variance"
              value={formatVariance(selected.variance)}
              emphasis
            />
            <div className="ops-rule my-2" />
            <Line label="Transactions" value={String(selected.txnCount)} />
          </dl>

          <div className="mt-4 flex gap-2">
            <Button variant="outline" onClick={() => window.print()}>
              Print
            </Button>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>

          {selected.kind === 'Z_REPORT' && (
            <p className="mt-4 text-xs text-muted-foreground">
              This report is final. Sales that arrive for this shift after it
              was issued appear as a separate amendment rather than changing
              these figures.
            </p>
          )}
        </WorkspacePanel>
      )}
    </WorkspacePage>
  )
}

function Line({
  label,
  value,
  emphasis,
}: {
  label: string
  value: string
  emphasis?: boolean
}) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={emphasis ? 'text-base font-semibold' : ''}>{value}</dd>
    </div>
  )
}
