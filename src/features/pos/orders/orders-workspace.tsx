'use client'

import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getAccessToken } from '#/features/auth/browser-auth'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  getPosSaleDetailServerFn,
  listPosSalesDetailedServerFn,
  voidPosSaleEnterpriseServerFn,
} from '#/features/pos/sale-ops-server-functions'
import {
  POS_KEYS,
  usePosQuery,
  usePosTenantId,
} from '#/features/pos/shared/use-pos-query'
import { usePosRealtime } from '#/features/pos/shared/use-pos-realtime'
import {
  errorMessage,
  formatMoney,
  formatQty,
  formatReceiptNumber,
} from '#/features/pos/shared/format'
import { printReceipt } from '#/features/pos/sell/receipt-print'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { DataTable } from '#/components/data/data-table'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import type { DataTableColumn } from '#/components/data/data-table'

// Every transaction the tills have rung, and the actions a supervisor takes
// against one: reprint, void, or start a refund.
//
// This reads the enterprise sale path only. The original spec-001 POS document
// service still exists but is superseded; wiring this screen to it would split
// the truth about a sale across two shapes.

type SaleStatus =
  | 'OPEN'
  | 'PARKED'
  | 'COMPLETED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | 'VOIDED'

interface SaleRow {
  id: string
  documentNumber: string
  receiptNumber: string | null
  saleKind: string
  status: SaleStatus
  saleDate: string | Date
  customerName: string | null
  grandTotal: string
  currencyCode: string
}

const STATUS_FILTERS: Array<{ label: string; value: SaleStatus | 'ALL' }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Refunded', value: 'REFUNDED' },
  { label: 'Parked', value: 'PARKED' },
  { label: 'Voided', value: 'VOIDED' },
]

export function PosOrdersWorkspace() {
  const tenantId = usePosTenantId()
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  usePosRealtime(['sales'])

  const [status, setStatus] = React.useState<SaleStatus | 'ALL'>('ALL')
  const [search, setSearch] = React.useState('')
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [banner, setBanner] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const sales = usePosQuery(
    [POS_KEYS.sales, status, search],
    listPosSalesDetailedServerFn,
    {
      filters: {
        status: status === 'ALL' ? undefined : status,
        search: search || undefined,
      },
    },
    { staleTimeMs: 15_000 },
  )

  const detail = usePosQuery(
    [POS_KEYS.sale, selectedId],
    getPosSaleDetailServerFn,
    { saleId: selectedId as string },
    { enabled: Boolean(selectedId) },
  )

  const rows = (sales.data ?? []) as Array<SaleRow>
  const selected = detail.data

  const columns: Array<DataTableColumn<SaleRow>> = [
    {
      id: 'receipt',
      header: 'Receipt',
      cell: (row) => formatReceiptNumber(row.receiptNumber, row.id),
      exportValue: (row) => row.receiptNumber ?? row.id,
    },
    {
      id: 'date',
      header: 'When',
      cell: (row) => new Date(row.saleDate).toLocaleString(),
      // Sorted on the timestamp rather than the rendered string, so the order is
      // chronological rather than alphabetical.
      sortValue: (row) => new Date(row.saleDate).getTime(),
    },
    {
      id: 'kind',
      header: 'Type',
      cell: (row) => (row.saleKind === 'RETURN' ? 'Refund' : 'Sale'),
    },
    {
      id: 'customer',
      header: 'Customer',
      cell: (row) => row.customerName ?? 'Walk-in',
    },
    { id: 'status', header: 'Status', cell: (row) => row.status },
    {
      id: 'total',
      header: 'Total',
      align: 'end',
      cell: (row) => formatMoney(row.grandTotal, row.currencyCode),
      sortValue: (row) => Number(row.grandTotal),
    },
  ]

  async function withToken<T>(run: (token: string) => Promise<T>) {
    const accessToken = await getAccessToken()
    if (!accessToken || !tenantId) {
      setBanner('Your session has expired. Sign in again.')
      return
    }
    setBusy(true)
    setBanner(null)
    try {
      await run(accessToken)
    } catch (cause) {
      setBanner(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const metrics = React.useMemo(() => {
    const takings = rows
      .filter((row) => row.saleKind !== 'RETURN' && row.status !== 'VOIDED')
      .reduce((total, row) => total + Number(row.grandTotal), 0)
    const refunds = rows
      .filter((row) => row.saleKind === 'RETURN')
      .reduce((total, row) => total + Number(row.grandTotal), 0)

    return [
      {
        label: 'Transactions',
        value: String(rows.length),
        hint: status === 'ALL' ? 'All statuses' : status.toLowerCase(),
        tone: 'red' as const,
      },
      {
        label: 'Takings',
        value: formatMoney(takings, 'EGP'),
        hint: 'Excludes voids and refunds',
      },
      {
        label: 'Refunded',
        value: formatMoney(refunds, 'EGP'),
        hint: 'Returned to customers',
      },
    ]
  }, [rows, status])

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Orders"
      description="Every sale, refund and parked basket across the tills."
      metrics={metrics}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Receipt or document number"
            className="h-10 w-64"
          />
          {STATUS_FILTERS.map((filter) => (
            <Button
              key={filter.value}
              size="sm"
              variant={status === filter.value ? 'default' : 'outline'}
              onClick={() => setStatus(filter.value)}
            >
              {filter.label}
            </Button>
          ))}
        </div>
      }
    >
      {banner && (
        <div className="ops-panel rounded-xl px-4 py-3 text-sm">{banner}</div>
      )}

      <WorkspacePanel
        eyebrow="Ledger"
        title="Transactions"
        description="Select a row to inspect the receipt."
      >
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(row) => row.id}
          isLoading={sales.isLoading}
          onRowClick={(row) => setSelectedId(row.id)}
          emptyTitle="Nothing to show"
          emptyDescription="No transactions match this filter."
          exportFileName="pos-orders"
          pageSize={25}
        />
      </WorkspacePanel>

      {selected && (
        <WorkspacePanel
          eyebrow="Receipt"
          title={formatReceiptNumber(
            selected.sale.receiptNumber,
            selected.sale.id,
          )}
          description={`${selected.sale.status} · ${new Date(
            selected.sale.saleDate,
          ).toLocaleString()}`}
        >
          <ul className="space-y-2 text-sm">
            {(selected.sale.lines ?? []).map((line) => (
              <li
                key={line.id}
                className="flex items-center justify-between rounded-lg border border-border px-4 py-2"
              >
                <div>
                  <p className="font-medium">
                    {line.itemNameSnapshot ?? line.productId}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatQty(line.quantity)} ×{' '}
                    {formatMoney(line.unitPrice, selected.sale.currencyCode)}
                    {Number(line.refundedQty) > 0
                      ? ` · ${formatQty(line.refundedQty)} returned`
                      : ''}
                  </p>
                </div>
                <span className="font-semibold">
                  {formatMoney(line.lineTotal, selected.sale.currencyCode)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd>
                {formatMoney(
                  selected.sale.subtotal,
                  selected.sale.currencyCode,
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Tax</dt>
              <dd>
                {formatMoney(
                  selected.sale.taxTotal,
                  selected.sale.currencyCode,
                )}
              </dd>
            </div>
            <div className="flex justify-between text-base font-semibold">
              <dt>Total</dt>
              <dd>
                {formatMoney(
                  selected.sale.grandTotal,
                  selected.sale.currencyCode,
                )}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-wrap gap-2">
            {can(['pos.reprint_receipt']) && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void withToken(async () => {
                    await printReceipt({
                      tenantId: tenantId as string,
                      saleId: selected.sale.id,
                      isReprint: true,
                    })
                  })
                }
              >
                Reprint receipt
              </Button>
            )}

            {can(['pos.void']) &&
              selected.sale.status === 'COMPLETED' &&
              selected.sale.saleKind !== 'RETURN' && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void withToken(async (token) => {
                      await voidPosSaleEnterpriseServerFn({
                        data: {
                          accessToken: token,
                          tenantId: tenantId as string,
                          input: { posSaleId: selected.sale.id },
                        },
                      })
                      setBanner('Sale voided and stock returned.')
                      void queryClient.invalidateQueries({
                        queryKey: ['pos', POS_KEYS.sales],
                      })
                      void queryClient.invalidateQueries({
                        queryKey: ['pos', POS_KEYS.sale],
                      })
                    })
                  }
                >
                  Void sale
                </Button>
              )}
          </div>

          {selected.overrides.length > 0 && (
            <div className="mt-6">
              <p className="ops-panel-label">Exceptions on this sale</p>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {selected.overrides.map((entry) => (
                  <li key={entry.id}>
                    {entry.kind} approved via {entry.method}
                    {entry.note ? ` — ${entry.note}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </WorkspacePanel>
      )}

      {!selected && (
        <WorkspacePanel
          eyebrow="Receipt"
          title="No transaction selected"
          description="Pick a row to see its lines, tenders and any exceptions."
        >
          <WorkspaceEmptyState
            title="Nothing selected"
            description="Select a transaction from the list."
          />
        </WorkspacePanel>
      )}
    </WorkspacePage>
  )
}
