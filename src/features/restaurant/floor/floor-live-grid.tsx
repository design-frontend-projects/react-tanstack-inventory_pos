'use client'

import { Armchair, CalendarClock, Plus } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { formatReservationTime } from '#/features/restaurant/floor/floor-setup-helpers'
import {
  formatElapsed,
  formatMoney,
  TABLE_STATUS_STYLES,
} from '#/features/restaurant/shared/format'
import { cn } from '#/lib/utils'
import type { FloorSetupController } from '#/features/restaurant/floor/floor-setup-actions'
import type {
  LiveArea,
  LiveReservation,
} from '#/features/restaurant/floor/floor-live-types'

// The table grid, area by area. Setup affordances (+ section, + table) render
// inline so an empty floor can be built without leaving the screen.

export function FloorLiveGrid({
  areas,
  now,
  onSelectTable,
  reservationsByTable,
  setup,
}: {
  areas: Array<LiveArea>
  now: number
  onSelectTable: (tableId: string) => void
  reservationsByTable: Map<string, Array<LiveReservation>>
  setup: FloorSetupController
}) {
  return (
    <div className="flex flex-col gap-6">
      {areas.map((area) => (
        <div key={area.id}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="ops-kicker">{area.name}</span>
            {area.floorManager ? (
              <span className="text-xs text-muted-foreground">
                Manager: {area.floorManager.displayName}
              </span>
            ) : null}
            {setup.canSetup ? (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setup.openNewSection(area.id)}
              >
                <Plus /> Section
              </Button>
            ) : null}
          </div>

          {area.sections.length === 0 && setup.canSetup ? (
            <p className="text-xs text-muted-foreground">
              No sections yet — add one to start placing tables.
            </p>
          ) : null}

          <div className="flex flex-col gap-4">
            {area.sections.map((section) => (
              <div key={section.id}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {section.name}
                  {section.waiters.length > 0
                    ? ` · ${section.waiters
                        .map((waiter) => waiter.displayName)
                        .join(', ')}`
                    : ''}
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                  {section.tables.map((table) => {
                    const style =
                      TABLE_STATUS_STYLES[table.effectiveStatus] ??
                      TABLE_STATUS_STYLES.AVAILABLE
                    const nextReservation = reservationsByTable.get(
                      table.id,
                    )?.[0]

                    return (
                      <button
                        key={table.id}
                        type="button"
                        onClick={() => onSelectTable(table.id)}
                        className={cn(
                          'pin-card flex min-h-24 flex-col justify-between border p-3 text-left transition-colors',
                          style.card,
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-base font-bold">
                            {table.code}
                          </span>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Armchair className="size-3.5" />
                            {table.seats}
                          </span>
                        </div>
                        {table.activeOrder ? (
                          <div className="mt-2 text-xs">
                            <p className="font-semibold">
                              {table.activeOrder.orderNumber}
                            </p>
                            <p className="text-muted-foreground">
                              {formatMoney(table.activeOrder.grandTotal)} ·{' '}
                              {formatElapsed(table.activeOrder.openedAt, now)}
                            </p>
                          </div>
                        ) : (
                          <span
                            className={cn(
                              'mt-2 inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-[0.68rem] font-semibold',
                              style.badge,
                            )}
                          >
                            {style.label}
                          </span>
                        )}
                        {!table.activeOrder && nextReservation ? (
                          <p className="mt-1.5 flex items-center gap-1 truncate text-[0.68rem] text-muted-foreground">
                            <CalendarClock className="size-3" />
                            {formatReservationTime(
                              nextReservation.requestedAt,
                            )}{' '}
                            · {nextReservation.guestName} ×
                            {nextReservation.partySize}
                          </p>
                        ) : null}
                        {table.waiters.length > 0 ? (
                          <p className="mt-1.5 truncate text-[0.68rem] text-muted-foreground">
                            {table.waiters
                              .map((waiter) => waiter.displayName)
                              .join(', ')}
                          </p>
                        ) : null}
                      </button>
                    )
                  })}

                  {setup.canSetup ? (
                    <button
                      type="button"
                      onClick={() => setup.openNewTable(section.id)}
                      className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
                    >
                      <Plus className="size-4" />
                      Add table
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
