'use client'

import * as React from 'react'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { errorMessage, formatMoney } from '#/features/restaurant/shared/format'
import {
  useOrderForRefund,
  useTerminalMutations,
} from '#/features/restaurant/terminal/use-terminal'

// Line-level refund flow: pick quantities (capped at what remains
// refundable), choose restock, give a reason. The proportional money math and
// the tender reversal run server-side — this dialog only shows an estimate.

export function RefundDialog({
  open,
  onOpenChange,
  orderId,
  onRefunded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderId: string | null
  onRefunded?: () => void
}) {
  const refundQuery = useOrderForRefund(open ? orderId : null)
  const { createRefund } = useTerminalMutations()
  const [quantities, setQuantities] = React.useState<Record<string, string>>({})
  const [restock, setRestock] = React.useState(true)
  const [reason, setReason] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (open) {
      setQuantities({})
      setRestock(true)
      setReason('')
      setError(null)
    }
  }, [open])

  const data = refundQuery.data
  const currency = data?.currencyCode

  const selectedLines = (data?.lines ?? [])
    .map((line) => ({
      line,
      quantity: Number(quantities[line.orderItemId] ?? 0),
    }))
    .filter((entry) => entry.quantity > 0)

  // On-screen estimate only — proportional share of what was actually paid.
  const estimated = selectedLines.reduce((sum, entry) => {
    const soldQty = Number(entry.line.quantity)
    const ratio = soldQty > 0 ? entry.quantity / soldQty : 0
    return sum + Number(entry.line.lineTotal) * ratio
  }, 0)

  const setAllRemaining = () => {
    if (!data) {
      return
    }
    setQuantities(
      Object.fromEntries(
        data.lines
          .filter((line) => Number(line.refundableQty) > 0)
          .map((line) => [line.orderItemId, line.refundableQty]),
      ),
    )
  }

  const submit = async () => {
    if (!orderId || selectedLines.length === 0) {
      return
    }
    setError(null)
    try {
      await createRefund.mutateAsync({
        orderId,
        lines: selectedLines.map((entry) => ({
          orderItemId: entry.line.orderItemId,
          quantity: String(entry.quantity),
          restock,
        })),
        reason: reason.trim() === '' ? null : reason.trim(),
      })
      onOpenChange(false)
      onRefunded?.()
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Refund {data ? `— #${data.orderNumber}` : ''}
          </DialogTitle>
          <DialogDescription>
            A partial refund returns the same proportion of what the guest paid
            — including discounts and tax. Money goes back the way it came.
          </DialogDescription>
        </DialogHeader>

        {refundQuery.isLoading || !data ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Loading order…
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Paid {formatMoney(data.amountPaid, currency)}
                {data.previousRefunds.length > 0
                  ? ` · ${data.previousRefunds.length} prior refund${data.previousRefunds.length > 1 ? 's' : ''}`
                  : ''}
              </span>
              <Button size="xs" variant="outline" onClick={setAllRemaining}>
                Refund everything
              </Button>
            </div>

            <ul className="space-y-2">
              {data.lines.map((line) => {
                const refundable = Number(line.refundableQty)
                return (
                  <li
                    key={line.orderItemId}
                    className="flex items-center gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="flex-1">
                      <p className="text-sm font-medium">{line.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatMoney(line.lineTotal, currency)} ·{' '}
                        {refundable > 0
                          ? `${line.refundableQty} of ${Number(line.quantity)} refundable`
                          : 'fully refunded'}
                      </p>
                    </div>
                    <Input
                      type="number"
                      min={0}
                      max={refundable}
                      step="1"
                      disabled={refundable <= 0}
                      value={quantities[line.orderItemId] ?? ''}
                      onChange={(event) => {
                        const raw = Number(event.target.value)
                        const clamped = Math.max(0, Math.min(refundable, raw))
                        setQuantities((previous) => ({
                          ...previous,
                          [line.orderItemId]:
                            event.target.value === '' ? '' : String(clamped),
                        }))
                      }}
                      placeholder="0"
                      className="w-20 text-center"
                    />
                  </li>
                )
              })}
            </ul>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={restock}
                onChange={(event) => setRestock(event.target.checked)}
                className="size-4 accent-[var(--primary)]"
              />
              Return ingredients to stock (untick for spoiled/served food)
            </label>

            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={2}
              placeholder="Reason (wrong order, quality complaint…)"
            />

            <div className="flex justify-between rounded-xl border border-border bg-muted/40 p-3 text-sm">
              <span className="text-muted-foreground">Estimated refund</span>
              <span className="font-semibold">
                {formatMoney(estimated, currency)}
              </span>
            </div>

            {error ? <p className="text-sm text-destructive">{error}</p> : null}

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={submit}
                disabled={selectedLines.length === 0 || createRefund.isPending}
              >
                Refund{' '}
                {selectedLines.length > 0
                  ? formatMoney(estimated, currency)
                  : ''}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
