'use client'

import * as React from 'react'
import { Minus, Plus, Users } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { useFloorStatus } from '#/features/restaurant/floor/use-floor'
import { TABLE_STATUS_STYLES } from '#/features/restaurant/shared/format'
import {
  canSeatTable,
  seatWarningFor,
  tableActionFor,
} from '#/features/restaurant/terminal/table-selection-guards'
import type { SelectableTable } from '#/features/restaurant/terminal/table-selection-guards'
import { cn } from '#/lib/utils'

// Dine-in pre-flight: floor (dining area) → table → guests. Occupied tables
// resume their open order instead of double-seating; capacity and blocked
// checks come from the pure guards module.

export function DineInTablePicker({
  branchId,
  onSeat,
  onResume,
}: {
  branchId: string | null
  onSeat: (tableId: string, guestCount: number) => void
  onResume: (orderId: string) => void
}) {
  const floorQuery = useFloorStatus(branchId)
  const [areaId, setAreaId] = React.useState<string | null>(null)
  const [guestCount, setGuestCount] = React.useState(2)
  const [notice, setNotice] = React.useState<string | null>(null)

  const areas = floorQuery.data?.areas ?? []
  const activeArea =
    areas.find((area) => area.id === areaId) ?? areas[0] ?? null

  const handleTap = (table: SelectableTable) => {
    setNotice(null)
    const action = tableActionFor(table)
    if (action === 'resume' && table.activeOrder) {
      onResume(table.activeOrder.id)
      return
    }
    if (action === 'blocked') {
      setNotice(`Table ${table.code} is blocked — pick another table.`)
      return
    }
    const check = canSeatTable(table, guestCount)
    if (!check.ok) {
      setNotice(check.reason)
      return
    }
    const warning = seatWarningFor(table)
    if (warning) {
      setNotice(warning)
    }
    onSeat(table.id, guestCount)
  }

  if (floorQuery.isLoading) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        Loading the floor…
      </p>
    )
  }
  if (areas.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        No dining areas configured yet — set up the floor plan first.
      </p>
    )
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-hidden">
      {/* Step 1 — floor */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Floor
        </span>
        {areas.map((area) => (
          <button
            key={area.id}
            type="button"
            onClick={() => setAreaId(area.id)}
            className={cn(
              'pin-pill border px-3 py-1.5 text-sm font-medium',
              activeArea?.id === area.id
                ? 'border-primary/50 bg-primary/10 text-primary'
                : 'border-border bg-card',
            )}
          >
            {area.name}
          </button>
        ))}

        <div className="ms-auto flex items-center gap-2">
          <Users className="size-4 text-muted-foreground" />
          <Button
            size="icon-sm"
            variant="outline"
            onClick={() => setGuestCount((value) => Math.max(1, value - 1))}
          >
            <Minus />
          </Button>
          <span className="min-w-8 text-center text-lg font-bold">
            {guestCount}
          </span>
          <Button
            size="icon-sm"
            variant="outline"
            onClick={() => setGuestCount((value) => Math.min(200, value + 1))}
          >
            <Plus />
          </Button>
        </div>
      </div>

      {notice ? (
        <p className="rounded-lg border border-amber-300/60 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
          {notice}
        </p>
      ) : null}

      {/* Step 2 — table */}
      <div className="flex-1 space-y-5 overflow-y-auto pe-1">
        {(activeArea?.sections ?? []).map((section) => (
          <div key={section.id}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {section.name}
            </p>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
              {section.tables.map((table) => {
                const style =
                  TABLE_STATUS_STYLES[table.effectiveStatus] ??
                  TABLE_STATUS_STYLES.AVAILABLE
                return (
                  <button
                    key={table.id}
                    type="button"
                    onClick={() => handleTap(table)}
                    className={cn(
                      'pin-card flex min-h-24 flex-col items-center justify-center gap-1 border p-2 text-center transition',
                      style.card,
                    )}
                  >
                    <span className="text-lg font-bold">{table.code}</span>
                    <span className="text-xs text-muted-foreground">
                      {table.seats} seats
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium',
                        style.badge,
                      )}
                    >
                      {table.activeOrder
                        ? `#${table.activeOrder.orderNumber}`
                        : style.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        Tap a free table to seat the party · tap an occupied table to resume its
        order.
      </p>
    </div>
  )
}
