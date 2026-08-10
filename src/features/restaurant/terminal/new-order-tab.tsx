'use client'

import * as React from 'react'
import { ArrowLeft, Bike, ShoppingBag, UtensilsCrossed } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  ItemConfigDialog,
  PaymentDialog,
  ReasonDialog,
} from '#/features/restaurant/orders/order-dialogs'
import {
  useOrder,
  useOrderMutations,
} from '#/features/restaurant/orders/use-orders'
import { DineInTablePicker } from '#/features/restaurant/terminal/dine-in-table-picker'
import {
  DeliveryForm,
  TakeawayForm,
} from '#/features/restaurant/terminal/fulfillment-forms'
import { InvoiceDialog } from '#/features/restaurant/terminal/invoice-dialog'
import { MenuBrowser } from '#/features/restaurant/terminal/menu-browser'
import { OrderCartPanel } from '#/features/restaurant/terminal/order-cart-panel'
import { useTerminalMutations } from '#/features/restaurant/terminal/use-terminal'
import { errorMessage } from '#/features/restaurant/shared/format'
import { cn } from '#/lib/utils'

// The order-taking flow. Pre-flight first (dine-in: floor → table → guests;
// takeaway/delivery: guest capture), then the split menu + live order view.
// Payment hands off to the shared PaymentDialog and finishes on the invoice.

type ServiceMode = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'

const MODES: Array<{ key: ServiceMode; label: string; icon: React.ReactNode }> =
  [
    {
      key: 'DINE_IN',
      label: 'Dine-in',
      icon: <UtensilsCrossed className="size-4" />,
    },
    {
      key: 'TAKEAWAY',
      label: 'Takeaway',
      icon: <ShoppingBag className="size-4" />,
    },
    { key: 'DELIVERY', label: 'Delivery', icon: <Bike className="size-4" /> },
  ]

export function NewOrderTab({
  branchId,
  currencyCode,
  activeOrderId,
  onOrderChange,
  searchRef,
  payOpen,
  onPayOpenChange,
}: {
  branchId: string | null
  currencyCode?: string
  activeOrderId: string | null
  onOrderChange: (orderId: string | null) => void
  searchRef: React.RefObject<HTMLInputElement | null>
  payOpen: boolean
  onPayOpenChange: (open: boolean) => void
}) {
  const [mode, setMode] = React.useState<ServiceMode>('DINE_IN')
  const [configItemId, setConfigItemId] = React.useState<string | null>(null)
  const [voidLineId, setVoidLineId] = React.useState<string | null>(null)
  const [invoiceOrderId, setInvoiceOrderId] = React.useState<string | null>(
    null,
  )
  const [error, setError] = React.useState<string | null>(null)

  const { openOrder } = useTerminalMutations()
  const { voidItem } = useOrderMutations()
  const orderQuery = useOrder(activeOrderId)
  const order = orderQuery.data

  const seatTable = async (tableId: string, guestCount: number) => {
    if (!branchId) {
      return
    }
    setError(null)
    try {
      const created = await openOrder.mutateAsync({
        branchId,
        orderType: 'DINE_IN',
        tableId,
        guestCount,
      })
      onOrderChange(created.id)
    } catch (seatError: unknown) {
      setError(errorMessage(seatError))
    }
  }

  // The invoice dialog must survive the flow reset after payment (the active
  // order is cleared, which swaps back to the pre-flight branch), so it
  // renders outside both branches.
  const invoiceDialog = (
    <InvoiceDialog
      open={invoiceOrderId !== null}
      onOpenChange={(open) => !open && setInvoiceOrderId(null)}
      orderId={invoiceOrderId}
    />
  )

  // --- Pre-flight -----------------------------------------------------------
  if (!activeOrderId) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          {MODES.map((candidate) => (
            <button
              key={candidate.key}
              type="button"
              onClick={() => setMode(candidate.key)}
              className={cn(
                'pin-pill flex items-center gap-2 border px-4 py-2 text-sm font-semibold',
                mode === candidate.key
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-border bg-card',
              )}
            >
              {candidate.icon}
              {candidate.label}
            </button>
          ))}
        </div>

        {error ? (
          <p className="mx-4 mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex-1 overflow-y-auto p-4">
          {mode === 'DINE_IN' ? (
            <DineInTablePicker
              branchId={branchId}
              onSeat={seatTable}
              onResume={(orderId) => onOrderChange(orderId)}
            />
          ) : mode === 'TAKEAWAY' && branchId ? (
            <TakeawayForm branchId={branchId} onCreated={onOrderChange} />
          ) : mode === 'DELIVERY' && branchId ? (
            <DeliveryForm
              branchId={branchId}
              currencyCode={currencyCode}
              onCreated={onOrderChange}
            />
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Pick a branch first.
            </p>
          )}
        </div>
        {invoiceDialog}
      </div>
    )
  }

  // --- Live order: menu + cart ---------------------------------------------
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <Button size="sm" variant="ghost" onClick={() => onOrderChange(null)}>
          <ArrowLeft data-icon="inline-start" /> New order
        </Button>
        <span className="text-sm text-muted-foreground">
          Adding items to #{order?.orderNumber ?? '…'}
        </span>
      </div>

      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1.6fr_1fr]">
        <div className="overflow-hidden border-e border-border">
          <MenuBrowser
            branchId={branchId}
            currencyCode={order?.currencyCode ?? currencyCode}
            onPick={setConfigItemId}
            searchRef={searchRef}
          />
        </div>
        <div className="overflow-hidden">
          <OrderCartPanel
            orderId={activeOrderId}
            onPay={() => onPayOpenChange(true)}
            onVoidLine={setVoidLineId}
          />
        </div>
      </div>

      <ItemConfigDialog
        open={configItemId !== null}
        onOpenChange={(open) => !open && setConfigItemId(null)}
        orderId={activeOrderId}
        menuItemId={configItemId}
        currencyCode={order?.currencyCode ?? currencyCode}
      />

      {order ? (
        <PaymentDialog
          open={payOpen}
          onOpenChange={onPayOpenChange}
          order={{
            id: order.id,
            orderNumber: order.orderNumber,
            grandTotal: order.grandTotal,
            amountPaid: order.amountPaid,
            currencyCode: order.currencyCode,
          }}
          onCompleted={() => {
            setInvoiceOrderId(order.id)
            onOrderChange(null)
          }}
        />
      ) : null}

      <ReasonDialog
        open={voidLineId !== null}
        onOpenChange={(open) => !open && setVoidLineId(null)}
        title="Void line"
        description="The kitchen is told to stop this item. Voided lines stay on the audit trail."
        confirmLabel="Void line"
        isPending={voidItem.isPending}
        onConfirm={async (reason) => {
          if (voidLineId && activeOrderId) {
            await voidItem.mutateAsync({
              orderId: activeOrderId,
              itemId: voidLineId,
              reason,
            })
          }
          setVoidLineId(null)
        }}
      />

      {invoiceDialog}
    </div>
  )
}
