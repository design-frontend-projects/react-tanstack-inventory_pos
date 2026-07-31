'use client'

import * as React from 'react'
import {
  errorMessage,
  formatMoney,
  formatTenderLabel,
} from '#/features/pos/shared/format'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/features/pos/shared/field-label'

// Taking the money.
//
// Split tender is the default shape rather than a special case: a customer
// paying 200 cash + the rest on card is ordinary retail, and modelling it as an
// afterthought is what makes most POS payment screens awkward. Each row is a
// tender; the dialog only enforces "enough has been taken", and the server
// re-derives change and surcharges through `allocateTenders` at checkout.

export interface TenderMethod {
  id: string
  code: string
  name: string
  kind: string
  allowChange: boolean
  allowOverTender: boolean
  requiresReference: boolean
  opensDrawer: boolean
}

export interface TenderRow {
  id: string
  methodCode: string
  kind: string
  amount: string
  reference: string
}

interface TenderDialogProps {
  open: boolean
  dueAmount: string
  currencyCode: string
  methods: ReadonlyArray<TenderMethod>
  busy?: boolean
  onCancel: () => void
  onConfirm: (tenders: Array<TenderRow>) => Promise<void> | void
}

function newRowId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : String(Math.random())
}

// Notes a cashier actually reaches for. Anything above the amount due is
// pointless, so the list is trimmed to what could plausibly be handed over.
function quickCashOptions(due: number): Array<number> {
  if (!Number.isFinite(due) || due <= 0) {
    return []
  }
  const denominations = [5, 10, 20, 50, 100, 200, 500]
  const exact = Math.ceil(due * 100) / 100
  const rounded = new Set<number>([exact])

  for (const note of denominations) {
    // The next whole note up, and that note on its own if it covers the sale.
    const upTo = Math.ceil(due / note) * note
    if (upTo >= due) {
      rounded.add(upTo)
    }
  }

  return Array.from(rounded)
    .filter((value) => value >= due)
    .sort((left, right) => left - right)
    .slice(0, 5)
}

export function TenderDialog({
  open,
  dueAmount,
  currencyCode,
  methods,
  busy,
  onCancel,
  onConfirm,
}: TenderDialogProps) {
  const due = Number(dueAmount)
  const [rows, setRows] = React.useState<Array<TenderRow>>([])
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  const defaultMethod = React.useMemo(
    () => methods.find((method) => method.kind === 'CASH') ?? methods[0],
    [methods],
  )

  React.useEffect(() => {
    if (!open) {
      return
    }
    setError(null)
    // Opening on a single full-amount cash row makes the common sale one tap.
    setRows(
      defaultMethod
        ? [
            {
              id: newRowId(),
              methodCode: defaultMethod.code,
              kind: defaultMethod.kind,
              amount: due > 0 ? due.toFixed(2) : '0.00',
              reference: '',
            },
          ]
        : [],
    )
  }, [open, defaultMethod, due])

  const taken = rows.reduce(
    (total, row) => total + (Number(row.amount) || 0),
    0,
  )
  const remaining = Math.max(0, due - taken)
  const change = Math.max(0, taken - due)
  const cashRow = rows.find((row) => row.kind === 'CASH')
  const canOverTender = rows.every((row) => {
    const method = methods.find((entry) => entry.code === row.methodCode)
    return (
      (Number(row.amount) || 0) <= due ||
      method?.allowOverTender ||
      method?.allowChange
    )
  })

  const settled = taken + 0.0001 >= due && due > 0

  function updateRow(id: string, patch: Partial<TenderRow>) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    )
  }

  function addRow() {
    const method =
      methods.find((entry) => entry.kind !== 'CASH') ?? defaultMethod
    if (!method) {
      return
    }
    setRows((current) => [
      ...current,
      {
        id: newRowId(),
        methodCode: method.code,
        kind: method.kind,
        amount: remaining > 0 ? remaining.toFixed(2) : '0.00',
        reference: '',
      },
    ])
  }

  async function confirm() {
    setError(null)

    const missingReference = rows.find((row) => {
      const method = methods.find((entry) => entry.code === row.methodCode)
      return (
        method?.requiresReference &&
        Number(row.amount) > 0 &&
        row.reference.trim().length === 0
      )
    })
    if (missingReference) {
      setError('One of the tenders needs a reference.')
      return
    }

    if (!settled) {
      setError(`${formatMoney(remaining, currencyCode)} is still outstanding.`)
      return
    }
    if (!canOverTender) {
      setError('That tender cannot be over-tendered — it gives no change.')
      return
    }

    setSubmitting(true)
    try {
      await onConfirm(rows.filter((row) => Number(row.amount) > 0))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  const working = submitting || busy

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !working && onCancel()}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Take payment</DialogTitle>
          <DialogDescription>
            Split across as many tenders as the customer needs.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="ops-shell grid grid-cols-3 gap-4 rounded-2xl p-5">
            <div>
              <p className="ops-kicker">Due</p>
              <p className="text-2xl font-semibold">
                {formatMoney(due, currencyCode)}
              </p>
            </div>
            <div>
              <p className="ops-kicker">Taken</p>
              <p className="text-2xl font-semibold">
                {formatMoney(taken, currencyCode)}
              </p>
            </div>
            <div>
              <p className="ops-kicker">
                {change > 0 ? 'Change' : 'Remaining'}
              </p>
              <p
                className={`text-2xl font-semibold ${
                  change > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''
                }`}
              >
                {formatMoney(change > 0 ? change : remaining, currencyCode)}
              </p>
            </div>
          </div>

          {cashRow && (
            <div className="flex flex-wrap gap-2">
              {quickCashOptions(due).map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant="outline"
                  className="h-12 min-w-24 text-base"
                  onClick={() =>
                    updateRow(cashRow.id, { amount: value.toFixed(2) })
                  }
                >
                  {formatMoney(value, currencyCode)}
                </Button>
              ))}
            </div>
          )}

          <div className="space-y-3">
            {rows.map((row) => {
              const method = methods.find(
                (entry) => entry.code === row.methodCode,
              )
              return (
                <div
                  key={row.id}
                  className="grid grid-cols-[1fr_auto] items-end gap-3 rounded-xl border border-border p-3"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Method</Label>
                      <select
                        value={row.methodCode}
                        onChange={(event) => {
                          const next = methods.find(
                            (entry) => entry.code === event.target.value,
                          )
                          updateRow(row.id, {
                            methodCode: event.target.value,
                            kind: next?.kind ?? row.kind,
                          })
                        }}
                        className="h-11 w-full rounded-lg border border-border bg-background px-2 text-sm"
                      >
                        {methods.map((entry) => (
                          <option key={entry.id} value={entry.code}>
                            {formatTenderLabel(entry.kind, entry.name)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Amount</Label>
                      <Input
                        inputMode="decimal"
                        value={row.amount}
                        onChange={(event) =>
                          updateRow(row.id, { amount: event.target.value })
                        }
                        className="h-11 text-right text-lg"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">
                        Reference
                        {method?.requiresReference ? '' : ' (optional)'}
                      </Label>
                      <Input
                        value={row.reference}
                        onChange={(event) =>
                          updateRow(row.id, { reference: event.target.value })
                        }
                        className="h-11"
                        placeholder={
                          row.kind === 'GIFT_CARD'
                            ? 'Card number'
                            : 'Auth / ref'
                        }
                      />
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11"
                    onClick={() =>
                      setRows((current) =>
                        current.filter((entry) => entry.id !== row.id),
                      )
                    }
                    disabled={rows.length === 1}
                  >
                    Remove
                  </Button>
                </div>
              )
            })}

            <Button type="button" variant="outline" onClick={addRow}>
              Add another tender
            </Button>
          </div>

          {error && (
            <p className="text-sm font-medium text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={working}>
            Cancel
          </Button>
          <Button
            onClick={confirm}
            disabled={working || !settled}
            className="min-w-40 text-base"
          >
            {working ? 'Completing…' : 'Complete sale'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
