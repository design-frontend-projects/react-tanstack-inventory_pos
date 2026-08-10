'use client'

import * as React from 'react'
import { Minus, Plus, TicketPercent, Trash2 } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  useOrder,
  useOrderMutations,
} from '#/features/restaurant/orders/use-orders'
import { usePromotionMutations } from '#/features/restaurant/promotions/use-promotions'
import {
  errorMessage,
  formatMoney,
  StatusPill,
} from '#/features/restaurant/shared/format'
import { useTerminalMutations } from '#/features/restaurant/terminal/use-terminal'

// The live order document: lines with kitchen status, qty steppers, line void,
// coupon entry, and the full monetary rollup INCLUDING the per-order tax,
// service charge, and delivery fee the engine computed server-side. All money
// shown here is server-derived — the terminal never does its own arithmetic.

const EDITABLE_LINE_STATUSES = new Set(['PENDING', 'FIRED'])

export function OrderCartPanel({
  orderId,
  onPay,
  onVoidLine,
}: {
  orderId: string
  onPay: () => void
  onVoidLine: (itemId: string) => void
}) {
  const orderQuery = useOrder(orderId)
  const { updateItemQuantity } = useTerminalMutations()
  const { applyPromotions } = usePromotionMutations()
  const [coupon, setCoupon] = React.useState('')
  const [promoMessage, setPromoMessage] = React.useState<string | null>(null)
  const [promoError, setPromoError] = React.useState<string | null>(null)

  const order = orderQuery.data
  if (orderQuery.isLoading || !order) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Loading order…
      </p>
    )
  }

  const lines = (order.items ?? []).filter((item) => item.status !== 'VOIDED')
  const currency = order.currencyCode
  const isSettled = ['COMPLETED', 'CANCELLED', 'REFUNDED', 'VOIDED'].includes(
    order.status,
  )

  const applyCoupon = async () => {
    setPromoError(null)
    setPromoMessage(null)
    try {
      const result = await applyPromotions.mutateAsync({
        orderId,
        couponCode: coupon.trim() === '' ? null : coupon.trim(),
      })
      setPromoMessage(
        result.applications.length > 0
          ? `${result.applications.length} promotion${result.applications.length > 1 ? 's' : ''} applied — saved ${formatMoney(result.totalDiscount, currency)}`
          : 'No active promotion matches this order.',
      )
    } catch (applyError: unknown) {
      setPromoError(errorMessage(applyError))
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-semibold">#{order.orderNumber}</span>
          <StatusPill status={order.status} />
        </div>
        <span className="text-xs text-muted-foreground">
          {order.guestCount} guest{order.guestCount === 1 ? '' : 's'}
        </span>
      </div>

      {/* Lines */}
      <div className="flex-1 overflow-y-auto p-3">
        {lines.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No items yet — tap the menu to start the order.
          </p>
        ) : (
          <ul className="space-y-2">
            {lines.map((line) => {
              const editable =
                !isSettled && EDITABLE_LINE_STATUSES.has(line.status)
              return (
                <li
                  key={line.id}
                  className="rounded-xl border border-border p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{line.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatMoney(line.unitPrice, currency)}
                        {(line.modifiers ?? []).length > 0
                          ? ` · ${(line.modifiers ?? []).map((m) => m.name).join(', ')}`
                          : ''}
                      </p>
                      {line.specialRequest ? (
                        <p className="text-xs italic text-muted-foreground">
                          {line.specialRequest}
                        </p>
                      ) : null}
                    </div>
                    <div className="text-end">
                      <p className="text-sm font-semibold">
                        {formatMoney(line.lineTotal, currency)}
                      </p>
                      <StatusPill status={line.status} className="mt-1" />
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Button
                      size="icon-sm"
                      variant="outline"
                      disabled={!editable || updateItemQuantity.isPending}
                      onClick={() =>
                        updateItemQuantity.mutate({
                          orderId,
                          itemId: line.id,
                          quantity: Math.max(1, Number(line.quantity) - 1),
                        })
                      }
                    >
                      <Minus />
                    </Button>
                    <span className="min-w-7 text-center font-semibold">
                      {Number(line.quantity)}
                    </span>
                    <Button
                      size="icon-sm"
                      variant="outline"
                      disabled={!editable || updateItemQuantity.isPending}
                      onClick={() =>
                        updateItemQuantity.mutate({
                          orderId,
                          itemId: line.id,
                          quantity: Number(line.quantity) + 1,
                        })
                      }
                    >
                      <Plus />
                    </Button>
                    {!isSettled ? (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="ms-auto text-destructive"
                        onClick={() => onVoidLine(line.id)}
                      >
                        <Trash2 />
                        <span className="sr-only">Void line</span>
                      </Button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Coupon + totals */}
      <footer className="border-t border-border p-3">
        {!isSettled ? (
          <div className="mb-2 flex gap-2">
            <Input
              value={coupon}
              onChange={(event) => setCoupon(event.target.value)}
              placeholder="Promo / coupon code"
              className="h-10"
            />
            <Button
              variant="outline"
              className="h-10"
              onClick={applyCoupon}
              disabled={applyPromotions.isPending}
            >
              <TicketPercent data-icon="inline-start" /> Apply
            </Button>
          </div>
        ) : null}
        {promoMessage ? (
          <p className="mb-2 text-xs text-emerald-600 dark:text-emerald-400">
            {promoMessage}
          </p>
        ) : null}
        {promoError ? (
          <p className="mb-2 text-xs text-destructive">{promoError}</p>
        ) : null}

        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd>{formatMoney(order.subtotal, currency)}</dd>
          </div>
          {Number(order.discountTotal) > 0 ? (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
              <dt>Discount</dt>
              <dd>-{formatMoney(order.discountTotal, currency)}</dd>
            </div>
          ) : null}
          {Number(order.serviceChargeTotal) > 0 ? (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Service charge</dt>
              <dd>{formatMoney(order.serviceChargeTotal, currency)}</dd>
            </div>
          ) : null}
          {Number(order.deliveryFee) > 0 ? (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Delivery fee</dt>
              <dd>{formatMoney(order.deliveryFee, currency)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Tax</dt>
            <dd>{formatMoney(order.taxTotal, currency)}</dd>
          </div>
          {Number(order.tipTotal) > 0 ? (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Tip</dt>
              <dd>{formatMoney(order.tipTotal, currency)}</dd>
            </div>
          ) : null}
          <div className="my-1 border-t border-border" />
          <div className="flex justify-between text-lg font-semibold">
            <dt>Total</dt>
            <dd>{formatMoney(order.grandTotal, currency)}</dd>
          </div>
        </dl>

        {!isSettled ? (
          <Button
            className="mt-3 h-14 w-full text-lg"
            disabled={lines.length === 0}
            onClick={onPay}
          >
            Pay {formatMoney(order.grandTotal, currency)} (F2)
          </Button>
        ) : null}
      </footer>
    </div>
  )
}

// Re-exported for the workspace shell to drive PaymentDialog + ReasonDialog
// without a second fetch.
export function useTerminalOrder(orderId: string | null) {
  return useOrder(orderId)
}

export function useTerminalOrderMutations() {
  return useOrderMutations()
}
