'use client'

import * as React from 'react'
import {
  WorkspaceEmptyState,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { FloorDesigner } from '#/components/floor/floor-designer'
import type { FloorItem } from '#/components/floor/floor-designer'
import { Button } from '#/components/ui/button'
import { useFloorMutations } from '#/features/restaurant/floor/use-floor'
import { tablePositionsSchema } from '#/features/restaurant/floor/validation'
import { errorMessage } from '#/features/restaurant/shared/format'

// Visual layout editor for one floor. Drag/resize writes to a local override map
// and "Save layout" persists the dirty tables in one batch — per-drag saves
// would fire a mutation (and a realtime broadcast) on every pointer release.

interface DesignerTable {
  id: string
  sectionId: string
  code: string
  seats: number
  shape: string | null
  posX: string | null
  posY: string | null
  width: string | null
  height: string | null
}

interface DesignerSection {
  id: string
  name: string
}

interface Geometry {
  x: number
  y: number
  w: number
  h: number
}

const DEFAULT_SIZE = 0.09
// Decimal(6,5) columns — anything longer is rejected by the database.
const DECIMALS = 5

function round(value: number): number {
  return Number(value.toFixed(DECIMALS))
}

// Unpositioned tables get a deterministic grid slot so a fresh floor opens as a
// readable layout instead of a stack at the origin.
function fallbackGeometry(index: number): Geometry {
  return {
    x: 0.1 + (index % 6) * 0.15,
    y: 0.15 + Math.floor(index / 6) * 0.22,
    w: DEFAULT_SIZE,
    h: DEFAULT_SIZE,
  }
}

function storedGeometry(table: DesignerTable, index: number): Geometry {
  if (table.posX === null || table.posY === null) {
    return fallbackGeometry(index)
  }
  return {
    x: Number(table.posX),
    y: Number(table.posY),
    w: table.width === null ? DEFAULT_SIZE : Number(table.width),
    h: table.height === null ? DEFAULT_SIZE : Number(table.height),
  }
}

export function FloorDesignerPanel({
  branchId,
  areaName,
  sections,
  tables,
  canManage,
  onTableClick,
}: {
  branchId: string
  areaName: string
  sections: Array<DesignerSection>
  tables: Array<DesignerTable>
  canManage: boolean
  onTableClick: (tableId: string) => void
}) {
  const { updateTablePositions } = useFloorMutations()
  const [overrides, setOverrides] = React.useState<Record<string, Geometry>>({})
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  // The canvas fires a click after every drag (pointerup lands on the item), so
  // a move would otherwise pop the edit dialog open. Remember the last drag and
  // swallow the click that trails it.
  const lastDragRef = React.useRef<{ id: string; at: number } | null>(null)

  const sectionIds = new Set(sections.map((section) => section.id))
  const areaTables = tables.filter((table) => sectionIds.has(table.sectionId))

  const items: Array<FloorItem> = areaTables.map((table, index) => {
    const geometry = overrides[table.id] ?? storedGeometry(table, index)
    return {
      id: table.id,
      label: table.code,
      sublabel: `${table.seats} seats`,
      shape: table.shape === 'round' ? 'round' : 'rect',
      x: geometry.x,
      y: geometry.y,
      w: geometry.w,
      h: geometry.h,
    }
  })

  const dirtyIds = Object.keys(overrides)

  async function save() {
    setError(null)
    const positions = Object.entries(overrides).map(([id, geometry]) => {
      return {
        id,
        posX: round(geometry.x),
        posY: round(geometry.y),
        width: round(geometry.w),
        height: round(geometry.h),
      }
    })

    const parsed = tablePositionsSchema.safeParse({ branchId, positions })
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? 'The layout could not be saved',
      )
      return
    }

    try {
      await updateTablePositions.mutateAsync(parsed.data)
      setOverrides({})
    } catch (saveError: unknown) {
      setError(errorMessage(saveError))
    }
  }

  return (
    <WorkspacePanel
      eyebrow="Designer"
      title={`Layout — ${areaName}`}
      description={
        canManage
          ? 'Drag tables to place them and use the corner handle to resize. Positions are saved as a normalized layout the live floor screens read.'
          : 'Read-only layout. Floor-setup permission is required to move tables.'
      }
    >
      {areaTables.length === 0 ? (
        <WorkspaceEmptyState
          title="No tables on this floor"
          description="Add sections and tables in the list view, then arrange them here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          <FloorDesigner
            items={items}
            selectedItemId={selectedId}
            onItemClick={(item) => {
              setSelectedId(item.id)
              const lastDrag = lastDragRef.current
              if (lastDrag?.id === item.id && Date.now() - lastDrag.at < 300) {
                return
              }
              onTableClick(item.id)
            }}
            onItemChange={
              canManage
                ? (item) => {
                    lastDragRef.current = { id: item.id, at: Date.now() }
                    setOverrides((current) => ({
                      ...current,
                      [item.id]: { x: item.x, y: item.y, w: item.w, h: item.h },
                    }))
                  }
                : undefined
            }
            emptyLabel="No tables placed yet."
          />

          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          {canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={save}
                disabled={
                  dirtyIds.length === 0 || updateTablePositions.isPending
                }
              >
                {updateTablePositions.isPending
                  ? 'Saving…'
                  : `Save layout${dirtyIds.length > 0 ? ` (${dirtyIds.length})` : ''}`}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setOverrides({})
                  setError(null)
                }}
                disabled={dirtyIds.length === 0}
              >
                Discard changes
              </Button>
              <span className="text-xs text-muted-foreground">
                {dirtyIds.length === 0
                  ? 'No unsaved moves.'
                  : `${dirtyIds.length} table${dirtyIds.length === 1 ? '' : 's'} moved.`}
              </span>
            </div>
          ) : null}
        </div>
      )}
    </WorkspacePanel>
  )
}
