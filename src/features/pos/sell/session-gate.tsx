'use client'

import * as React from 'react'
import { getAccessToken } from '#/features/auth/browser-auth'
import { openPosShiftServerFn } from '#/features/pos/shift-server-functions'
import { usePosTenantId } from '#/features/pos/shared/use-pos-query'
import { errorMessage } from '#/features/pos/shared/format'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/features/pos/shared/field-label'

// Nothing may be sold until a drawer is open on a register.
//
// This is not ceremony: the session is what every sale, cash movement and Z
// report hangs off, and a sale with no session is a sale nobody is accountable
// for. The gate is modal and unskippable for that reason.

interface RegisterOption {
  id: string
  code: string
  name: string
  warehouseId: string
}

interface SessionOption {
  id: string
  posRegisterId: string | null
  registerName: string
  cashierProfileId: string
  openedAt: string | Date
}

interface SessionGateProps {
  registers: ReadonlyArray<RegisterOption>
  sessions: ReadonlyArray<SessionOption>
  registerId: string | null
  posSessionId: string | null
  onReady: (input: {
    registerId: string | null
    posSessionId: string | null
    warehouseId: string | null
  }) => void
}

export function SessionGate({
  registers,
  sessions,
  registerId,
  posSessionId,
  onReady,
}: SessionGateProps) {
  const tenantId = usePosTenantId()
  const [selectedRegister, setSelectedRegister] = React.useState('')
  const [openingFloat, setOpeningFloat] = React.useState('0.00')
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  // Already bound to an open shift — stay out of the way.
  const bound =
    posSessionId !== null &&
    sessions.some((session) => session.id === posSessionId)

  // Resuming: this register already has an open drawer, so adopt it rather than
  // asking the cashier to open a second one.
  React.useEffect(() => {
    if (bound || sessions.length === 0) {
      return
    }
    const existing = registerId
      ? sessions.find((session) => session.posRegisterId === registerId)
      : sessions[0]
    if (existing) {
      const register = registers.find(
        (entry) => entry.id === existing.posRegisterId,
      )
      onReady({
        registerId: existing.posRegisterId,
        posSessionId: existing.id,
        warehouseId: register?.warehouseId ?? null,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bound, sessions, registerId, registers])

  async function openShift(event: React.FormEvent) {
    event.preventDefault()
    if (!tenantId || !selectedRegister || busy) {
      return
    }

    setBusy(true)
    setError(null)
    try {
      const accessToken = await getAccessToken()
      if (!accessToken) {
        throw new Error('Your session has expired. Sign in again.')
      }

      const session = await openPosShiftServerFn({
        data: {
          accessToken,
          tenantId,
          input: {
            posRegisterId: selectedRegister,
            openingFloat: String(Number(openingFloat || '0').toFixed(2)),
          },
        },
      })

      const register = registers.find((entry) => entry.id === selectedRegister)
      onReady({
        registerId: selectedRegister,
        posSessionId: (session as { id: string }).id,
        warehouseId: register?.warehouseId ?? null,
      })
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  if (bound) {
    return null
  }

  return (
    <Dialog open>
      <DialogContent className="sm:max-w-lg" showCloseButton={false}>
        <form onSubmit={openShift}>
          <DialogHeader>
            <DialogTitle>Open your drawer</DialogTitle>
            <DialogDescription>
              Pick a register and count the float in. Nothing can be sold until
              a shift is open.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="register">Register</Label>
              <select
                id="register"
                value={selectedRegister}
                onChange={(event) => setSelectedRegister(event.target.value)}
                className="h-12 w-full rounded-xl border border-border bg-background px-3"
              >
                <option value="">Select a register…</option>
                {registers.map((register) => (
                  <option key={register.id} value={register.id}>
                    {register.name} ({register.code})
                  </option>
                ))}
              </select>
              {registers.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No registers configured yet. Add one in POS settings.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="float">Opening float</Label>
              <Input
                id="float"
                inputMode="decimal"
                value={openingFloat}
                onChange={(event) => setOpeningFloat(event.target.value)}
                className="h-12 text-lg"
              />
              <p className="text-xs text-muted-foreground">
                Counted into the drawer now — you are accountable for it at
                close.
              </p>
            </div>

            {error && (
              <p className="text-sm font-medium text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>

          <Button
            type="submit"
            className="h-14 w-full text-base"
            disabled={busy || !selectedRegister}
          >
            {busy ? 'Opening…' : 'Open shift'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
