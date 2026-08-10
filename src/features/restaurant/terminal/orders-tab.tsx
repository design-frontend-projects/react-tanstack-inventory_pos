'use client'

import * as React from 'react'
import { Ban, Printer, RotateCcw } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import {
  FilterBar,
  FilterSearch,
  FilterSelect,
} from '#/components/data/filter-bar'
import { ReasonDialog } from '#/features/restaurant/orders/order-dialogs'
import { useOrderMutations } from '#/features/restaurant/orders/use-orders'
import {
  formatMoney,
  StatusPill,
  titleCase,
} from '#/features/restaurant/shared/format'
import { InvoiceDialog } from '#/features/restaurant/terminal/invoice-dialog'
import { RefundDialog } from '#/features/restaurant/terminal/refund-dialog'
import { useOrderSearch } from '#/features/restaurant/terminal/use-terminal'
import { usePermissions } from '#/features/auth/use-permissions'

// Orders tab: search every order rung at the branch, then act — resume an open
// one, cancel it, refund a settled one, or reprint its invoice. Refund and
// cancel are permission-gated per button, not per screen.

const STATUS_OPTIONS = [
  'DRAFT',
  'OPEN',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'SERVED',
  'COMPLETED',
  'CANCELLED',
  'REFUNDED',
  'VOIDED',
].map((value) => ({ value, label: titleCase(value) }))

const TYPE_OPTIONS = [
  'DINE_IN',
  'TAKEAWAY',
  'PICKUP',
  'DELIVERY',
  'DRIVE_THRU',
].map((value) => ({ value, label: titleCase(value) }))

type OrderRow = {
  id: string
  orderNumber: string
  invoiceNumber?: string | null
  orderType: string
  channel: string
  status: string
  grandTotal: string
  amountPaid: string
  currencyCode: string
  guestCount: number
  createdAt: string | Date
  items?: Array<unknown>
}

const OPEN_STATUSES = new Set([
  'DRAFT',
  'OPEN',
  'CONFIRMED',
  'PREPARING',
  'COOKING',
  'READY',
  'SERVED',
])

export function OrdersTab({
  branchId,
  onResumeOrder,
}: {
  branchId: string | null
  onResumeOrder: (orderId: string) => void
}) {
  const { can } = usePermissions()
  const { voidOrder, transition } = useOrderMutations()
  const [query, setQuery] = React.useState('')
  const [status, setStatus] = React.useState('')
  const [orderType, setOrderType] = React.useState('')
  const [refundOrderId, setRefundOrderId] = React.useState<string | null>(null)
  const [invoiceOrderId, setInvoiceOrderId] = React.useState<string | null>(
    null,
  )
  const [cancelOrder, setCancelOrder] = React.useState<OrderRow | null>(null)

  const searchQuery = useOrderSearch(
    {
      branchId: branchId ?? undefined,
      query: query.trim() || undefined,
      status: (status || undefined) as never,
      orderType: (orderType || undefined) as never,
    },
    Boolean(branchId),
  )

  const rows = (searchQuery.data ?? []) as Array<OrderRow>
  const canRefund = can(['res.orders.refund'])
  const canCancel = can(['res.orders.cancel'])

  const columns: Array<DataTableColumn<OrderRow>> = [
    {
      id: 'number',
      header: 'Order',
      cell: (row) => (
        <div>
          <span className="font-medium">#{row.orderNumber}</span>
          {row.invoiceNumber ? (
            <span className="ms-2 text-xs text-muted-foreground">
              {row.invoiceNumber}
            </span>
          ) : null}
        </div>
      ),
      sortValue: (row) => row.orderNumber,
      alwaysVisible: true,
    },
    {
      id: 'type',
      header: 'Type',
      cell: (row) => (
        <span className="capitalize">{titleCase(row.orderType)}</span>
      ),
      sortValue: (row) => row.orderType,
    },
    {
      id: 'channel',
      header: 'Channel',
      cell: (row) => (
        <span className="capitalize">{titleCase(row.channel)}</span>
      ),
      sortValue: (row) => row.channel,
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusPill status={row.status} />,
      sortValue: (row) => row.status,
    },
    {
      id: 'total',
      header: 'Total',
      align: 'end',
      cell: (row) => (
        <span className="font-semibold">
          {formatMoney(row.grandTotal, row.currencyCode)}
        </span>
      ),
      sortValue: (row) => Number(row.grandTotal),
    },
    {
      id: 'time',
      header: 'Opened',
      cell: (row) => new Date(row.createdAt).toLocaleString(),
      sortValue: (row) => new Date(row.createdAt).getTime(),
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) => (
        <div
          className="flex justify-end gap-1"
          onClick={(event) => event.stopPropagation()}
        >
          {['COMPLETED', 'REFUNDED'].includes(row.status) ? (
            <>
              <Button
                size="icon-sm"
                variant="ghost"
                title="Reprint invoice"
                onClick={() => setInvoiceOrderId(row.id)}
              >
                <Printer />
              </Button>
              {canRefund && row.status === 'COMPLETED' ? (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  title="Refund"
                  onClick={() => setRefundOrderId(row.id)}
                >
                  <RotateCcw />
                </Button>
              ) : null}
            </>
          ) : null}
          {canCancel && OPEN_STATUSES.has(row.status) ? (
            <Button
              size="icon-sm"
              variant="ghost"
              className="text-destructive"
              title="Cancel order"
              onClick={() => setCancelOrder(row)}
            >
              <Ban />
            </Button>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden p-4">
      <FilterBar>
        <FilterSearch
          value={query}
          onChange={setQuery}
          placeholder="Search order #, invoice #, notes…"
        />
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={STATUS_OPTIONS}
          allLabel="All statuses"
        />
        <FilterSelect
          label="Type"
          value={orderType}
          onChange={setOrderType}
          options={TYPE_OPTIONS}
          allLabel="All types"
        />
      </FilterBar>

      <div className="flex-1 overflow-y-auto">
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          isLoading={searchQuery.isLoading}
          isError={searchQuery.isError}
          emptyTitle="No orders found"
          emptyDescription="Adjust the filters or take the first order of the day."
          onRowClick={(row) => {
            if (OPEN_STATUSES.has(row.status)) {
              onResumeOrder(row.id)
            } else {
              setInvoiceOrderId(row.id)
            }
          }}
          pageSize={25}
          stickyHeader
          exportFileName="restaurant-orders.csv"
        />
      </div>

      <RefundDialog
        open={refundOrderId !== null}
        onOpenChange={(open) => !open && setRefundOrderId(null)}
        orderId={refundOrderId}
      />
      <InvoiceDialog
        open={invoiceOrderId !== null}
        onOpenChange={(open) => !open && setInvoiceOrderId(null)}
        orderId={invoiceOrderId}
        isReprint
      />
      <ReasonDialog
        open={cancelOrder !== null}
        onOpenChange={(open) => !open && setCancelOrder(null)}
        title={`Cancel order ${cancelOrder ? `#${cancelOrder.orderNumber}` : ''}`}
        description="Cancelling releases the table and tells the kitchen to stop. This cannot be undone."
        confirmLabel="Cancel order"
        isPending={voidOrder.isPending || transition.isPending}
        onConfirm={async (reason) => {
          if (!cancelOrder) {
            return
          }
          // DRAFT/OPEN orders cancel cleanly; later stages void instead
          // (kitchen may already have fired the items).
          if (['DRAFT', 'OPEN'].includes(cancelOrder.status)) {
            await transition.mutateAsync({
              id: cancelOrder.id,
              toStatus: 'CANCELLED',
              reason,
            })
          } else {
            await voidOrder.mutateAsync({ id: cancelOrder.id, reason })
          }
          setCancelOrder(null)
        }}
      />
    </div>
  )
}
