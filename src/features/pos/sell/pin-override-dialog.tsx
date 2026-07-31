'use client'

import * as React from 'react'
import { getAccessToken } from '#/features/auth/browser-auth'
import {
  listPosApproversServerFn,
  verifyPosOverrideServerFn,
} from '#/features/pos/config-server-functions'
import {
  POS_KEYS,
  usePosQuery,
  usePosTenantId,
} from '#/features/pos/shared/use-pos-query'
import { errorMessage } from '#/features/pos/shared/format'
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

// Supervisor authorisation at the counter.
//
// POS exceptions go through a PIN, not the asynchronous approval engine the
// purchasing module uses: `openApprovalRequest` is correct for a purchase order
// and completely wrong for a cashier holding a queue. The PIN is verified
// server-side (scrypt, with lockout) and the result is attached to the sale as a
// PosOverride, so every exception names the person who allowed it.

export type OverrideKind =
  | 'PRICE'
  | 'DISCOUNT'
  | 'VOID_LINE'
  | 'VOID_SALE'
  | 'REFUND_NO_RECEIPT'
  | 'NEGATIVE_STOCK'
  | 'TAX_EXEMPT'
  | 'NO_SALE'
  | 'MANUAL_ITEM'

export interface OverrideResult {
  approverProfileId: string
  overrideId: string | null
}

function usePosApprovers() {
  return usePosQuery(
    [POS_KEYS.overrides, 'approvers'],
    listPosApproversServerFn,
    undefined,
    { staleTimeMs: 5 * 60 * 1000 },
  )
}

interface PinOverrideDialogProps {
  open: boolean
  kind: OverrideKind
  title: string
  description: string
  posSaleId?: string | null
  reasonCodeId?: string | null
  oldValue?: string | null
  newValue?: string | null
  onCancel: () => void
  onApproved: (result: OverrideResult) => void
}

export function PinOverrideDialog({
  open,
  kind,
  title,
  description,
  posSaleId,
  reasonCodeId,
  oldValue,
  newValue,
  onCancel,
  onApproved,
}: PinOverrideDialogProps) {
  const tenantId = usePosTenantId()
  const approvers = usePosApprovers()
  const [approverProfileId, setApproverProfileId] = React.useState('')
  const [pin, setPin] = React.useState('')
  const [note, setNote] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement | null>(null)

  React.useEffect(() => {
    if (open) {
      setPin('')
      setNote('')
      setError(null)
      setApproverProfileId('')
      // The supervisor is standing at the till; put the caret where their
      // fingers already are.
      window.setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [open])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!tenantId || pin.length === 0 || !approverProfileId || busy) {
      return
    }

    setBusy(true)
    setError(null)
    try {
      const accessToken = await getAccessToken()
      if (!accessToken) {
        throw new Error('Your session has expired. Sign in again.')
      }

      const result = await verifyPosOverrideServerFn({
        data: {
          accessToken,
          tenantId,
          input: {
            approverProfileId,
            pin,
            kind,
            posSaleId: posSaleId ?? null,
            reasonCodeId: reasonCodeId ?? null,
            oldValue: oldValue ?? null,
            newValue: newValue ?? null,
            note: note || null,
          },
        },
      })

      if (!result.approved) {
        setError(result.error ?? 'That PIN was not accepted.')
        setPin('')
        return
      }

      onApproved({
        approverProfileId: result.approverProfileId,
        overrideId: result.overrideId ?? null,
      })
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {(oldValue || newValue) && (
              <div className="ops-panel flex items-center justify-between rounded-xl px-4 py-3 text-sm">
                <span className="text-muted-foreground">Change</span>
                <span className="font-medium">
                  {oldValue ?? '—'} → {newValue ?? '—'}
                </span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="override-approver">Approver</Label>
              <select
                id="override-approver"
                value={approverProfileId}
                onChange={(event) => setApproverProfileId(event.target.value)}
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              >
                <option value="">Select a supervisor…</option>
                {(approvers.data ?? []).map((approver) => (
                  <option key={approver.profileId} value={approver.profileId}>
                    {approver.displayName}
                  </option>
                ))}
              </select>
              {approvers.data?.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No supervisor PINs have been set up yet. Add one in POS
                  settings.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="override-pin">Supervisor PIN</Label>
              <Input
                id="override-pin"
                ref={inputRef}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                className="h-14 text-center text-2xl tracking-[0.5em]"
                placeholder="••••"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="override-note">Note (optional)</Label>
              <Input
                id="override-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Why this was approved"
              />
            </div>

            {error && (
              <p className="text-sm font-medium text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={busy || pin.length === 0 || !approverProfileId}
            >
              {busy ? 'Checking…' : 'Approve'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
