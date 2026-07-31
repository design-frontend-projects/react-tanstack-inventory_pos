'use client'

import * as React from 'react'
import { CalendarClock, Minus, Plus, Users } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet'
import { formatReservationTime } from '#/features/restaurant/floor/floor-setup-helpers'
import { useFloorMutations } from '#/features/restaurant/floor/use-floor'
import { useGuestMutations } from '#/features/restaurant/guests/use-guests'
import { useOrderMutations } from '#/features/restaurant/orders/use-orders'
import {
  errorMessage,
  formatElapsed,
  formatMoney,
  StatusPill,
  TABLE_STATUS_STYLES,
} from '#/features/restaurant/shared/format'
import { cn } from '#/lib/utils'
import type {
  LiveReservation,
  LiveTableEntry,
} from '#/features/restaurant/floor/floor-live-types'

// Everything a captain can do to one table: seat guests into a new order, open
// or transfer the running order, seat a booking, reserve it, or take it out of
// service.

const selectClassName =
  'h-9 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary/50'

export function FloorTableSheet({
  entry,
  branchId,
  now,
  canCreateOrder,
  canManageFloor,
  canReserve,
  transferTargets,
  upcoming,
  onClose,
  onOpenOrder,
  onReserve,
}: {
  entry: LiveTableEntry
  branchId: string
  now: number
  canCreateOrder: boolean
  canManageFloor: boolean
  canReserve: boolean
  transferTargets: Array<LiveTableEntry>
  upcoming: Array<LiveReservation>
  onClose: () => void
  onOpenOrder: (orderId: string) => void
  onReserve: () => void
}) {
  const floorMutations = useFloorMutations()
  const orderMutations = useOrderMutations()
  const guestMutations = useGuestMutations()

  const [guestCount, setGuestCount] = React.useState(() =>
    Math.min(2, entry.table.seats),
  )
  const [transferTargetId, setTransferTargetId] = React.useState('')
  const [actionError, setActionError] = React.useState<string | null>(null)

  const { table, area, section } = entry
  const style =
    TABLE_STATUS_STYLES[table.effectiveStatus] ?? TABLE_STATUS_STYLES.AVAILABLE

  const seatGuests = async () => {
    setActionError(null)
    try {
      const order = await orderMutations.createOrder.mutateAsync({
        branchId,
        tableId: table.id,
        orderType: 'DINE_IN',
        guestCount,
      })
      onClose()
      onOpenOrder(order.id)
    } catch (error: unknown) {
      setActionError(errorMessage(error))
    }
  }

  const seatReservation = async (reservationId: string) => {
    setActionError(null)
    try {
      const result = await guestMutations.seatReservation.mutateAsync({
        id: reservationId,
        tableIds: [table.id],
        openOrder: true,
      })
      onClose()
      const orderId = (result as { orderId?: string | null }).orderId
      if (orderId) {
        onOpenOrder(orderId)
      }
    } catch (error: unknown) {
      setActionError(errorMessage(error))
    }
  }

  const setStatus = async (status: 'AVAILABLE' | 'RESERVED' | 'BLOCKED') => {
    setActionError(null)
    try {
      await floorMutations.setTableStatus.mutateAsync({
        tableId: table.id,
        status,
      })
    } catch (error: unknown) {
      setActionError(errorMessage(error))
    }
  }

  const transferHere = async () => {
    if (!table.activeOrder || !transferTargetId) {
      return
    }
    setActionError(null)
    try {
      await orderMutations.transferTable.mutateAsync({
        orderId: table.activeOrder.id,
        toTableId: transferTargetId,
      })
      onClose()
    } catch (error: unknown) {
      setActionError(errorMessage(error))
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-md">
        <div className="flex flex-col gap-5 overflow-y-auto p-5">
          <SheetHeader className="p-0">
            <SheetTitle className="flex items-center gap-3 text-xl">
              Table {table.code}
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold',
                  style.badge,
                )}
              >
                {style.label}
              </span>
            </SheetTitle>
            <SheetDescription>
              {area.name} · {section.name} · {table.seats} seats
              {table.waiters.length > 0
                ? ` · ${table.waiters
                    .map((waiter) => waiter.displayName)
                    .join(', ')}`
                : ''}
            </SheetDescription>
          </SheetHeader>

          {table.activeOrder ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">
                  {table.activeOrder.orderNumber}
                </p>
                <StatusPill status={table.activeOrder.status} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {table.activeOrder.guestCount} guests ·{' '}
                {table.activeOrder.itemCount} items ·{' '}
                {formatMoney(table.activeOrder.grandTotal)} ·{' '}
                {formatElapsed(table.activeOrder.openedAt, now)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  onClick={() => onOpenOrder(table.activeOrder?.id ?? '')}
                >
                  Open order & add items
                </Button>
              </div>
              {canManageFloor && transferTargets.length > 0 ? (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    Transfer to another table
                  </p>
                  <div className="flex gap-2">
                    <select
                      value={transferTargetId}
                      onChange={(event) =>
                        setTransferTargetId(event.target.value)
                      }
                      className={selectClassName}
                    >
                      <option value="">Choose a free table…</option>
                      {transferTargets.map((target) => (
                        <option key={target.table.id} value={target.table.id}>
                          {target.table.code} — {target.section.name} (
                          {target.table.seats} seats)
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="outline"
                      disabled={
                        !transferTargetId ||
                        orderMutations.transferTable.isPending
                      }
                      onClick={transferHere}
                    >
                      Transfer
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              {table.effectiveStatus !== 'BLOCKED' && canCreateOrder ? (
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="mb-3 text-sm font-semibold">Seat guests</p>
                  <div className="flex items-center gap-3">
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() =>
                        setGuestCount((count) => Math.max(1, count - 1))
                      }
                    >
                      <Minus />
                    </Button>
                    <span className="flex min-w-16 items-center justify-center gap-1.5 text-lg font-bold">
                      <Users className="size-4" /> {guestCount}
                    </span>
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() =>
                        setGuestCount((count) => Math.min(100, count + 1))
                      }
                    >
                      <Plus />
                    </Button>
                  </div>
                  <Button
                    className="mt-4 w-full"
                    disabled={orderMutations.createOrder.isPending}
                    onClick={seatGuests}
                  >
                    Seat & open order
                  </Button>
                </div>
              ) : null}

              {canReserve && table.effectiveStatus !== 'BLOCKED' ? (
                <Button variant="outline" onClick={onReserve}>
                  <CalendarClock /> Reserve table
                </Button>
              ) : null}
            </>
          )}

          {upcoming.length > 0 ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-3 text-sm font-semibold">Booked next</p>
              <ul className="flex flex-col gap-2">
                {upcoming.map((reservation) => (
                  <li
                    key={reservation.id}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="font-medium">
                        {formatReservationTime(reservation.requestedAt)}
                      </span>{' '}
                      <span className="truncate text-muted-foreground">
                        {reservation.guestName} ×{reservation.partySize}
                      </span>
                    </span>
                    {canReserve && !table.activeOrder && canCreateOrder ? (
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={guestMutations.seatReservation.isPending}
                        onClick={() => seatReservation(reservation.id)}
                      >
                        Seat
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {canManageFloor && !table.activeOrder ? (
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-3 text-sm font-semibold">Table status</p>
              <div className="flex flex-wrap gap-2">
                {(['AVAILABLE', 'RESERVED', 'BLOCKED'] as const).map(
                  (status) => (
                    <Button
                      key={status}
                      size="sm"
                      variant={
                        table.storedStatus === status ? 'default' : 'outline'
                      }
                      disabled={floorMutations.setTableStatus.isPending}
                      onClick={() => setStatus(status)}
                    >
                      {TABLE_STATUS_STYLES[status].label}
                    </Button>
                  ),
                )}
              </div>
            </div>
          ) : null}

          {actionError ? (
            <p className="text-sm text-destructive">{actionError}</p>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}
