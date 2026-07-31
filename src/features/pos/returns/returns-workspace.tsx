'use client'

import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getAccessToken } from '#/features/auth/browser-auth'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  createPosRefundServerFn,
  getPosSaleForReturnServerFn,
  listPosSalesDetailedServerFn,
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
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { DataTable } from '#/components/data/data-table'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/features/pos/shared/field-label'
import type { DataTableColumn } from '#/components/data/data-table'

// Taking goods back.
//
// The lookup comes first on purpose: a refund against a receipt can be checked
// against what was actually sold, at the price actually paid, with a per-line cap
// on what is still returnable. A no-receipt refund is possible but is a
// deliberately narrower, permission-gated path — the server enforces that, this
// screen just makes the ordinary case the easy one.

interface ReturnableLine {
  id: string
  productId: string
  name: string | null
  sku: string | null
  quantity: string
  refundedQty: string
  returnableQty: string
  unitPrice: string
  lineTotal: string
}

interface RefundRow {
  id: string
  receiptNumber: string | null
  saleDate: string | Date
  customerName: string | null
  grandTotal: string
  currencyCode: string
  status: string
}

export function PosReturnsWorkspace() {
  const tenantId = usePosTenantId()
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  usePosRealtime(['sales'])

  const [receipt, setReceipt] = React.useState('')
  const [lookupTerm, setLookupTerm] = React.useState('')
  const [quantities, setQuantities] = React.useState<Record<string, string>>({})
  const [restock, setRestock] = React.useState<Record<string, boolean>>({})
  const [toStoreCredit, setToStoreCredit] = React.useState(false)
  const [banner, setBanner] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const refunds = usePosQuery(
    [POS_KEYS.sales, 'refunds'],
    listPosSalesDetailedServerFn,
    { filters: { saleKind: 'RETURN' as const } },
    { staleTimeMs: 15_000 },
  )

  const lookup = usePosQuery(
    [POS_KEYS.sale, 'return-lookup', lookupTerm],
    getPosSaleForReturnServerFn,
    { lookup: { receiptNumber: lookupTerm } },
    { enabled: lookupTerm.trim().length > 0 },
  )

  const found = lookup.data
  const lines = (found?.lines ?? []) as Array<ReturnableLine>
  const currency = found?.sale?.currencyCode ?? 'EGP'

  const refundTotal = lines.reduce((total, line) => {
    const qty = Number(quantities[line.id] || 0)
    if (qty <= 0) {
      return total
    }
    const soldQty = Number(line.quantity) || 1
    // Proportional share, mirroring the server so the figure on screen is the
    // figure that will be refunded.
    return total + (Number(line.lineTotal) * qty) / soldQty
  }, 0)

  const columns: Array<DataTableColumn<RefundRow>> = [
    {
      id: 'receipt',
      header: 'Refund',
      cell: (row) => formatReceiptNumber(row.receiptNumber, row.id),
    },
    {
      id: 'when',
      header: 'When',
      cell: (row) => new Date(row.saleDate).toLocaleString(),
      sortValue: (row) => new Date(row.saleDate).getTime(),
    },
    {
      id: 'customer',
      header: 'Customer',
      cell: (row) => row.customerName ?? 'Walk-in',
    },
    {
      id: 'amount',
      header: 'Refunded',
      align: 'end',
      cell: (row) => formatMoney(row.grandTotal, row.currencyCode),
      sortValue: (row) => Number(row.grandTotal),
    },
  ]

  async function submitRefund() {
    const selected = lines
      .filter((line) => Number(quantities[line.id] || 0) > 0)
      .map((line) => ({
        posSaleLineId: line.id,
        quantity: String(Number(quantities[line.id])),
        restock: restock[line.id] ?? true,
      }))

    if (selected.length === 0) {
      setBanner('Choose at least one line to return.')
      return
    }

    const accessToken = await getAccessToken()
    if (!accessToken || !tenantId) {
      setBanner('Your session has expired. Sign in again.')
      return
    }

    setBusy(true)
    setBanner(null)
    try {
      await createPosRefundServerFn({
        data: {
          accessToken,
          tenantId,
          input: {
            originalSaleId: found?.sale?.id ?? null,
            lines: selected,
            refundToStoreCredit: toStoreCredit,
            idempotencyKey: crypto.randomUUID(),
          },
        },
      })
      setBanner('Refund completed.')
      setQuantities({})
      setLookupTerm('')
      setReceipt('')
      void queryClient.invalidateQueries({ queryKey: ['pos', POS_KEYS.sales] })
      void queryClient.invalidateQueries({ queryKey: ['pos', POS_KEYS.sale] })
    } catch (cause) {
      setBanner(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const rows = (refunds.data ?? []) as Array<RefundRow>

  const metrics = [
    {
      label: 'Refunds',
      value: String(rows.length),
      hint: 'Recent returns',
      tone: 'red' as const,
    },
    {
      label: 'Value returned',
      value: formatMoney(
        rows.reduce((total, row) => total + Number(row.grandTotal), 0),
        'EGP',
      ),
      hint: 'Across the listed refunds',
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="Returns"
      description="Look a receipt up, choose what is coming back, and settle the refund."
      metrics={metrics}
    >
      {banner && (
        <div className="ops-panel rounded-xl px-4 py-3 text-sm">{banner}</div>
      )}

      <WorkspacePanel
        eyebrow="Lookup"
        title="Find the original sale"
        description="Search by receipt or document number."
      >
        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1">
            <Label htmlFor="return-receipt">Receipt number</Label>
            <Input
              id="return-receipt"
              value={receipt}
              onChange={(event) => setReceipt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  setLookupTerm(receipt.trim())
                }
              }}
              placeholder="POS-000123"
              className="h-11"
            />
          </div>
          <Button
            className="h-11"
            onClick={() => setLookupTerm(receipt.trim())}
            disabled={receipt.trim().length === 0}
          >
            Find
          </Button>
        </div>

        {lookupTerm && lookup.isLoading && (
          <p className="mt-4 text-sm text-muted-foreground">Searching…</p>
        )}

        {lookupTerm && lookup.isError && (
          <p className="mt-4 text-sm text-destructive">
            No sale matches “{lookupTerm}”.
          </p>
        )}

        {found && !found.withinWindow && (
          <p className="mt-4 text-sm text-amber-600 dark:text-amber-400">
            This sale is outside the {found.refundWindowDays}-day refund window
            — a supervisor will have to authorise the return.
          </p>
        )}
      </WorkspacePanel>

      {found && lines.length > 0 && (
        <WorkspacePanel
          eyebrow="Return"
          title="What is coming back"
          description="Only quantities not already refunded can be selected."
        >
          <ul className="space-y-2">
            {lines.map((line) => {
              const returnable = Number(line.returnableQty)
              return (
                <li
                  key={line.id}
                  className="rounded-xl border border-border p-3 text-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {line.name ?? line.productId}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Sold {formatQty(line.quantity)} ·{' '}
                        {formatMoney(line.unitPrice, currency)} · returnable{' '}
                        {formatQty(line.returnableQty)}
                      </p>
                    </div>
                    <span className="font-semibold">
                      {formatMoney(line.lineTotal, currency)}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <Label htmlFor={`qty-${line.id}`} className="text-xs">
                        Return qty
                      </Label>
                      <Input
                        id={`qty-${line.id}`}
                        inputMode="decimal"
                        value={quantities[line.id] ?? ''}
                        placeholder="0"
                        disabled={returnable <= 0}
                        onChange={(event) =>
                          setQuantities((current) => ({
                            ...current,
                            [line.id]: event.target.value,
                          }))
                        }
                        className="h-10 w-24"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={restock[line.id] ?? true}
                        onChange={(event) =>
                          setRestock((current) => ({
                            ...current,
                            [line.id]: event.target.checked,
                          }))
                        }
                      />
                      {/* Damaged goods are written off instead of going back on
                          the shelf — a judgement made at the counter. */}
                      Put back on the shelf
                    </label>

                    {returnable <= 0 && (
                      <span className="text-xs text-muted-foreground">
                        Fully refunded already
                      </span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={toStoreCredit}
                disabled={!can(['pos.refund_to_store_credit'])}
                onChange={(event) => setToStoreCredit(event.target.checked)}
              />
              Refund to store credit
            </label>

            <p className="text-sm">
              Refund total:{' '}
              <strong>{formatMoney(refundTotal, currency)}</strong>
            </p>

            <Button
              disabled={busy || refundTotal <= 0 || !can(['pos.refund'])}
              onClick={() => void submitRefund()}
            >
              {busy ? 'Refunding…' : 'Complete refund'}
            </Button>
          </div>
        </WorkspacePanel>
      )}

      <WorkspacePanel
        eyebrow="History"
        title="Recent refunds"
        description="Every return processed at the tills."
      >
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(row) => row.id}
          isLoading={refunds.isLoading}
          emptyTitle="No refunds yet"
          emptyDescription="Returns appear here once processed."
          exportFileName="pos-refunds"
          pageSize={25}
        />
      </WorkspacePanel>

      {!found && !lookupTerm && (
        <WorkspaceEmptyState
          title="Start with the receipt"
          description="Looking the sale up caps each line at what is still returnable and refunds the price actually paid."
        />
      )}
    </WorkspacePage>
  )
}
