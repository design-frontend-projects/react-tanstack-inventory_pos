'use client'

import * as React from 'react'
import { Field, fieldInputClassName } from '#/components/forms/drawer-form'
import { Button } from '#/components/ui/button'
import { WEEKDAY_LABELS } from '#/features/restaurant/menu/menu-constants'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import { availabilitySetSchema } from '#/features/restaurant/menu/validation'
import { errorMessage } from '#/features/restaurant/shared/format'

// When the item may be ordered. An empty list means "always available"; a window
// with isAvailable=false blocks the item for that slot (with an optional reason).

interface AvailabilityRow {
  dayOfWeek: number | null
  startsAt: string | null
  endsAt: string | null
  isAvailable: boolean
  reason: string | null
}

export function ItemAvailabilityTab({
  menuItemId,
  windows,
  canManage,
}: {
  menuItemId: string
  windows: Array<AvailabilityRow>
  canManage: boolean
}) {
  const mutations = useMenuMutations()
  const [draft, setDraft] = React.useState<Array<AvailabilityRow>>(() =>
    windows.map((row) => ({ ...row })),
  )
  const [error, setError] = React.useState<string | null>(null)
  const [saved, setSaved] = React.useState(false)

  function update(index: number, patch: Partial<AvailabilityRow>) {
    setSaved(false)
    setDraft((current) =>
      current.map((row, position) =>
        position === index ? { ...row, ...patch } : row,
      ),
    )
  }

  async function save() {
    setError(null)
    setSaved(false)
    const parsed = availabilitySetSchema.safeParse({
      menuItemId,
      windows: draft,
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    try {
      await mutations.setAvailability.mutateAsync(parsed.data)
      setSaved(true)
    } catch (saveError: unknown) {
      setError(errorMessage(saveError))
    }
  }

  return (
    <div className="flex flex-col gap-4 pt-4">
      <p className="text-sm text-muted-foreground">
        No windows means the item is orderable whenever its menu is. Add a
        window to restrict it — for example breakfast items from 07:00 to 11:00.
      </p>

      {draft.map((row, index) => (
        <div
          key={index}
          className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-2"
        >
          <Field label="Day">
            <select
              className={fieldInputClassName}
              value={row.dayOfWeek === null ? '' : String(row.dayOfWeek)}
              onChange={(event) =>
                update(index, {
                  dayOfWeek:
                    event.target.value === ''
                      ? null
                      : Number(event.target.value),
                })
              }
              disabled={!canManage}
            >
              <option value="">Every day</option>
              {WEEKDAY_LABELS.map((label, day) => (
                <option key={label} value={day}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Availability">
            <select
              className={fieldInputClassName}
              value={row.isAvailable ? 'yes' : 'no'}
              onChange={(event) =>
                update(index, { isAvailable: event.target.value === 'yes' })
              }
              disabled={!canManage}
            >
              <option value="yes">Available</option>
              <option value="no">Blocked</option>
            </select>
          </Field>
          <Field label="From">
            <input
              type="time"
              className={fieldInputClassName}
              value={row.startsAt ?? ''}
              onChange={(event) =>
                update(index, { startsAt: event.target.value || null })
              }
              disabled={!canManage}
            />
          </Field>
          <Field label="To">
            <input
              type="time"
              className={fieldInputClassName}
              value={row.endsAt ?? ''}
              onChange={(event) =>
                update(index, { endsAt: event.target.value || null })
              }
              disabled={!canManage}
            />
          </Field>
          <Field label="Reason" hint="Shown to staff when the item is blocked.">
            <input
              className={fieldInputClassName}
              value={row.reason ?? ''}
              onChange={(event) =>
                update(index, { reason: event.target.value || null })
              }
              disabled={!canManage}
            />
          </Field>
          {canManage ? (
            <div className="flex items-end">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSaved(false)
                  setDraft((current) =>
                    current.filter((_, position) => position !== index),
                  )
                }}
              >
                Remove window
              </Button>
            </div>
          ) : null}
        </div>
      ))}

      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {canManage ? (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setSaved(false)
              setDraft((current) => [
                ...current,
                {
                  dayOfWeek: null,
                  startsAt: null,
                  endsAt: null,
                  isAvailable: true,
                  reason: null,
                },
              ])
            }}
          >
            Add window
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={save}
            disabled={mutations.setAvailability.isPending}
          >
            {mutations.setAvailability.isPending
              ? 'Saving…'
              : 'Save availability'}
          </Button>
          {saved ? (
            <span className="text-sm text-muted-foreground">Saved.</span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
