'use client'

import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { AccessGuard } from '#/features/auth/access-guard'
import { hasAnyPermission, hasPermission } from '#/features/auth/permissions'
import { useSessionBootstrap } from '#/features/auth/use-session-bootstrap'
import { FloorLiveGrid } from '#/features/restaurant/floor/floor-live-grid'
import {
  FloorSetupButtons,
  useFloorSetup,
} from '#/features/restaurant/floor/floor-setup-actions'
import { upcomingReservationsByTable } from '#/features/restaurant/floor/floor-setup-helpers'
import { FloorTableSheet } from '#/features/restaurant/floor/floor-table-sheet'
import { TableReserveDialog } from '#/features/restaurant/floor/table-reserve-dialog'
import { useFloorStatus } from '#/features/restaurant/floor/use-floor'
import { useReservations } from '#/features/restaurant/guests/use-guests'
import { BranchPicker } from '#/features/restaurant/shared/branch-picker'
import { formatMoney, useNowTick } from '#/features/restaurant/shared/format'
import { useBranchSelection } from '#/features/restaurant/shared/use-branches'
import { useRestaurantRealtime } from '#/features/restaurant/shared/use-restaurant-realtime'
import { cn } from '#/lib/utils'
import type {
  LiveArea,
  LiveReservation,
  LiveTableEntry,
} from '#/features/restaurant/floor/floor-live-types'

const RESERVATION_HORIZON_MINUTES = 720

export function FloorLiveWorkspace() {
  const session = useSessionBootstrap()
  const permissions = session.context?.permissions ?? []
  const roles = session.context?.roles ?? []
  const canManageFloor = hasPermission(permissions, 'res.floor.manage')
  const canCreateOrder = hasPermission(permissions, 'res.orders.create')
  const canSetup = hasAnyPermission(permissions, [
    'res.settings.manage',
    'res.floor.manage',
  ])
  const canReserve = hasPermission(permissions, 'res.reservations.manage')
  const canViewReservations = hasAnyPermission(permissions, [
    'res.reservations.view',
    'res.reservations.manage',
  ])

  const navigate = useNavigate()
  const { branches, branchId, setBranchId } = useBranchSelection()
  const floorQuery = useFloorStatus(branchId)
  useRestaurantRealtime()
  const now = useNowTick(30_000)

  const [areaFilter, setAreaFilter] = React.useState<string | null>(null)
  const [selectedTableId, setSelectedTableId] = React.useState<string | null>(
    null,
  )
  const [reserveTableId, setReserveTableId] = React.useState<string | null>(
    null,
  )

  const payload = floorQuery.data
  const areas = (payload?.areas ?? []) as Array<LiveArea>
  const visibleAreas = areaFilter
    ? areas.filter((area) => area.id === areaFilter)
    : areas

  const setup = useFloorSetup({ branchId, areas, canSetup })

  // Re-anchored hourly so the query key stays stable between ticks.
  const hourBucket = Math.floor(now / 3_600_000)
  const reservationRange = React.useMemo(() => {
    const from = new Date(hourBucket * 3_600_000)
    const to = new Date(from.getTime() + 24 * 3_600_000)
    return { from: from.toISOString(), to: to.toISOString() }
  }, [hourBucket])

  const reservationsQuery = useReservations(
    canViewReservations && branchId ? { branchId, ...reservationRange } : null,
  )
  const reservationsByTable = React.useMemo(
    () =>
      upcomingReservationsByTable(
        (reservationsQuery.data ?? []) as Array<LiveReservation>,
        {
          now: new Date(hourBucket * 3_600_000),
          horizonMinutes: RESERVATION_HORIZON_MINUTES,
        },
      ),
    [reservationsQuery.data, hourBucket],
  )

  const allTables: Array<LiveTableEntry> = areas.flatMap((area) =>
    area.sections.flatMap((section) =>
      section.tables.map((table) => ({ table, area, section })),
    ),
  )
  const selected = allTables.find((entry) => entry.table.id === selectedTableId)
  const reserveEntry = allTables.find(
    (entry) => entry.table.id === reserveTableId,
  )

  const occupied = allTables.filter(
    (entry) => entry.table.effectiveStatus === 'OCCUPIED',
  )
  const covers = occupied.reduce(
    (sum, entry) => sum + (entry.table.activeOrder?.guestCount ?? 0),
    0,
  )
  const openValue = occupied.reduce(
    (sum, entry) => sum + Number(entry.table.activeOrder?.grandTotal ?? 0),
    0,
  )
  const transferTargets = allTables.filter(
    (entry) =>
      entry.table.effectiveStatus === 'AVAILABLE' &&
      entry.table.id !== selected?.table.id,
  )

  const goToOrder = (orderId: string) => {
    void navigate({ to: '/restaurant/orders/$orderId', params: { orderId } })
  }

  return (
    <AccessGuard
      permissions={['res.orders.view', 'res.floor.manage']}
      userRoles={roles}
      userPermissions={permissions}
      fallback={
        <WorkspaceEmptyState
          title="Access denied"
          description="You need order-view or floor-management access for the live floor."
        />
      }
    >
      <WorkspacePage
        variant="compact"
        eyebrow="Live floor"
        title="Every table, its guests, and its order — at a glance."
        description="Define your floors and tables, then tap a table to seat guests, take a booking, open its order, transfer it, or block it. Updates arrive in real time as waiters and the kitchen work."
        actions={
          <>
            <BranchPicker
              branches={branches}
              branchId={branchId}
              onChange={setBranchId}
            />
            <FloorSetupButtons setup={setup} />
          </>
        }
        metrics={[
          {
            label: 'Occupied',
            value: payload ? `${occupied.length}/${allTables.length}` : '—',
            hint: 'Tables with an active order',
            tone: 'red',
          },
          {
            label: 'Covers seated',
            value: payload ? String(covers) : '—',
            hint: 'Guests currently dining',
            tone: 'accent',
          },
          {
            label: 'Open value',
            value: payload ? formatMoney(openValue) : '—',
            hint: 'Running total of active orders',
            tone: 'neutral',
          },
        ]}
      >
        {!branchId ? (
          <WorkspaceEmptyState
            title="No branch found"
            description="Create a restaurant branch before running floor service."
          />
        ) : floorQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading the floor…</p>
        ) : floorQuery.isError ? (
          <WorkspaceEmptyState
            title="Could not load the floor"
            description="Check your connection and permissions, then retry."
          />
        ) : areas.length === 0 ? (
          <WorkspaceEmptyState
            title="Set up your floor"
            description={
              canSetup
                ? 'Start with a floor (Ground floor, Terrace…), add a section inside it, then add its tables. Once a table exists you can seat guests, open an order, and take reservations against it.'
                : 'No floors are defined for this branch yet. Ask a manager to set up floors, sections, and tables.'
            }
          >
            <FloorSetupButtons setup={setup} size="default" />
          </WorkspaceEmptyState>
        ) : (
          <WorkspacePanel
            eyebrow="Floor"
            title="Tables"
            description="Color shows live status — green available, red occupied, amber reserved."
          >
            {areas.length > 1 ? (
              <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setAreaFilter(null)}
                  className={cn(
                    'pin-pill shrink-0 border px-3 py-1.5 text-xs font-semibold',
                    areaFilter === null
                      ? 'border-primary/50 bg-primary/10 text-primary'
                      : 'border-border bg-card text-muted-foreground',
                  )}
                >
                  All floors
                </button>
                {areas.map((area) => (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => setAreaFilter(area.id)}
                    className={cn(
                      'pin-pill shrink-0 border px-3 py-1.5 text-xs font-semibold',
                      areaFilter === area.id
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : 'border-border bg-card text-muted-foreground',
                    )}
                  >
                    {area.name}
                  </button>
                ))}
              </div>
            ) : null}

            {allTables.length === 0 ? (
              <WorkspaceEmptyState
                className="mb-4"
                title="No tables yet"
                description={
                  canSetup
                    ? 'Add a section to a floor, then add the tables that sit in it.'
                    : 'This branch has floors but no tables. Ask a manager to add them.'
                }
              >
                <FloorSetupButtons setup={setup} showEditLayout={false} />
              </WorkspaceEmptyState>
            ) : null}

            <FloorLiveGrid
              areas={visibleAreas}
              now={now}
              onSelectTable={setSelectedTableId}
              reservationsByTable={reservationsByTable}
              setup={setup}
            />
          </WorkspacePanel>
        )}

        {selected && branchId ? (
          <FloorTableSheet
            key={selected.table.id}
            entry={selected}
            branchId={branchId}
            now={now}
            canCreateOrder={canCreateOrder}
            canManageFloor={canManageFloor}
            canReserve={canReserve}
            transferTargets={transferTargets}
            upcoming={reservationsByTable.get(selected.table.id) ?? []}
            onClose={() => setSelectedTableId(null)}
            onOpenOrder={goToOrder}
            onReserve={() => {
              setReserveTableId(selected.table.id)
              setSelectedTableId(null)
            }}
          />
        ) : null}

        {reserveEntry && branchId ? (
          <TableReserveDialog
            open
            onOpenChange={(open) => {
              if (!open) {
                setReserveTableId(null)
              }
            }}
            branchId={branchId}
            table={reserveEntry.table}
            canHoldTable={canManageFloor}
          />
        ) : null}

        {setup.dialogs}
      </WorkspacePage>
    </AccessGuard>
  )
}
