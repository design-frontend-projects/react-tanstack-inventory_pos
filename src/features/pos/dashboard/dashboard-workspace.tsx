'use client'

import * as React from 'react'
import { usePermissions } from '#/features/auth/use-permissions'
import { getPosDashboardServerFn } from '#/features/pos/report-server-functions'
import { POS_KEYS, usePosQuery } from '#/features/pos/shared/use-pos-query'
import { usePosRealtime } from '#/features/pos/shared/use-pos-realtime'
import { formatMoney, formatVariance } from '#/features/pos/shared/format'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import { SimpleLineChart } from '#/components/charts/simple-line-chart'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'

// The shift-floor view: what has been sold today, on which till, by whom, and
// which drawers are still open. Refreshed live off the POS realtime channel so a
// manager watching this screen sees a sale land within a second of it ringing.

interface TopProduct {
  productId: string
  name: string
  quantity: string
  amount: string
}

interface StockAlert {
  productId: string
  warehouseId: string
  available: string
  reorderPoint: string
  shortBy: string
}

export function PosDashboardWorkspace() {
  const { can } = usePermissions()
  usePosRealtime(['sales', 'sessions', 'cash'])

  const dashboard = usePosQuery(
    [POS_KEYS.dashboard],
    getPosDashboardServerFn,
    undefined,
    // Realtime carries the load; the interval is a safety net for a dropped
    // socket rather than the primary refresh.
    { staleTimeMs: 15_000, refetchIntervalMs: 60_000 },
  )

  const data = dashboard.data
  const currency = 'EGP'
  const canSeeMargin = can(['pos.view_margin'])

  const metrics = React.useMemo(() => {
    const totals = data?.totals
    return [
      {
        label: 'Net sales',
        value: formatMoney(totals?.netSales ?? 0, currency),
        hint: 'Takings after refunds',
        tone: 'red' as const,
      },
      {
        label: 'Transactions',
        value: String(totals?.txnCount ?? 0),
        hint: `${totals?.refundCount ?? 0} refunds`,
      },
      {
        label: 'Average basket',
        value: formatMoney(totals?.averageBasket ?? 0, currency),
        hint: 'Per completed sale',
      },
      canSeeMargin
        ? {
            label: 'Margin',
            value: formatMoney(totals?.marginTotal ?? 0, currency),
            hint: 'Net of tax and cost',
            tone: 'accent' as const,
          }
        : {
            label: 'Tax collected',
            value: formatMoney(totals?.taxTotal ?? 0, currency),
            hint: 'Today',
          },
    ]
  }, [data, canSeeMargin])

  const productColumns: Array<DataTableColumn<TopProduct>> = [
    { id: 'name', header: 'Product', cell: (row) => row.name },
    { id: 'quantity', header: 'Qty', cell: (row) => row.quantity },
    {
      id: 'amount',
      header: 'Value',
      cell: (row) => formatMoney(row.amount, currency),
    },
  ]

  const alertColumns: Array<DataTableColumn<StockAlert>> = [
    { id: 'productId', header: 'Product', cell: (row) => row.productId },
    { id: 'available', header: 'Available', cell: (row) => row.available },
    {
      id: 'reorderPoint',
      header: 'Reorder at',
      cell: (row) => row.reorderPoint,
    },
    { id: 'shortBy', header: 'Short by', cell: (row) => row.shortBy },
  ]

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Today at the tills"
      description="Live takings, tender mix and open drawers across every register."
      metrics={metrics}
      variant="hero"
    >
      <WorkspacePanel
        eyebrow="Trading"
        title="Sales by hour"
        description="When the store is actually busy."
      >
        {dashboard.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <SimpleLineChart
            data={(data?.hourly ?? []).map((bucket) => ({
              hour: `${String(bucket.hour).padStart(2, '0')}:00`,
              takings: Number(bucket.amount),
            }))}
            xKey="hour"
            series={[{ key: 'takings', label: 'Takings' }]}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Payment"
        title="Tender mix"
        description="How customers paid."
      >
        {(data?.tenders ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="Nothing taken yet"
            description="Tender mix appears once the first sale is settled."
          />
        ) : (
          <SimpleBarChart
            data={(data?.tenders ?? []).map((tender) => ({
              method: tender.method,
              amount: Number(tender.amount),
            }))}
            xKey="method"
            series={[{ key: 'amount', label: 'Amount' }]}
            horizontal
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Drawers"
        title="Open shifts"
        description="Every till currently accountable for cash."
      >
        {(data?.openSessions ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No open drawers"
            description="Cashiers open a shift from the till before selling."
          />
        ) : (
          <ul className="space-y-2">
            {(data?.openSessions ?? []).map((session) => (
              <li
                key={session.id}
                className="flex items-center justify-between rounded-lg border border-border px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium">{session.registerName}</p>
                  <p className="text-xs text-muted-foreground">
                    Open {session.openedForMinutes} min · float{' '}
                    {formatMoney(session.openingFloat, currency)}
                  </p>
                </div>
                {session.variance !== null && session.variance !== undefined ? (
                  <span className="text-sm font-medium">
                    {formatVariance(session.variance)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Movers"
        title="Top products"
        description="Best sellers by value today."
      >
        <DataTable
          rows={(data?.topProducts ?? []) as Array<TopProduct>}
          columns={productColumns}
          rowKey={(row) => row.productId}
          isLoading={dashboard.isLoading}
          emptyTitle="No sales yet"
          emptyDescription="Top sellers appear once the first sale is rung up."
        />
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Inventory"
        title="Reorder alerts"
        description="Stock at or below its reorder point in this store."
      >
        <DataTable
          rows={(data?.stockAlerts ?? []) as Array<StockAlert>}
          columns={alertColumns}
          rowKey={(row) => `${row.productId}:${row.warehouseId}`}
          isLoading={dashboard.isLoading}
          emptyTitle="Stock is healthy"
          emptyDescription="Nothing has breached its reorder point."
        />
      </WorkspacePanel>
    </WorkspacePage>
  )
}
