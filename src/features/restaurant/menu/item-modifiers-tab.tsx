'use client'

import * as React from 'react'
import { Field, fieldInputClassName } from '#/components/forms/drawer-form'
import { StatusChip } from '#/components/board/status-chip'
import { Button } from '#/components/ui/button'
import { useModifierGroups } from '#/features/restaurant/menu/use-menu'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import { attachModifierGroupSchema } from '#/features/restaurant/menu/validation'
import { errorMessage, titleCase } from '#/features/restaurant/shared/format'

// Which modifier groups this item offers, and the per-item overrides that beat
// the group's own required/min/max defaults.

interface AttachedGroup {
  modifierGroupId: string
  code: string
  name: string
  selectionType: string
  groupIsRequired: boolean
  groupMinSelect: number
  groupMaxSelect: number | null
  isRequiredOverride: boolean | null
  minSelectOverride: number | null
  maxSelectOverride: number | null
  displayOrder: number
}

const emptyDraft = {
  modifierGroupId: '',
  isRequiredOverride: '',
  minSelectOverride: '',
  maxSelectOverride: '',
  displayOrder: '0',
}

export function ItemModifiersTab({
  menuItemId,
  branchId,
  attached,
  canManage,
}: {
  menuItemId: string
  branchId: string | null
  attached: Array<AttachedGroup>
  canManage: boolean
}) {
  const groupsQuery = useModifierGroups(branchId)
  const mutations = useMenuMutations()
  const [draft, setDraft] = React.useState<Record<string, string>>(emptyDraft)
  const [isEditing, setIsEditing] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  function value(key: string): string {
    return draft[key] ?? ''
  }
  function setValue(key: string, next: string) {
    setDraft((current) => ({ ...current, [key]: next }))
  }

  function startEdit(row: AttachedGroup) {
    setError(null)
    setIsEditing(true)
    setDraft({
      modifierGroupId: row.modifierGroupId,
      isRequiredOverride:
        row.isRequiredOverride === null
          ? ''
          : row.isRequiredOverride
            ? 'yes'
            : 'no',
      minSelectOverride: row.minSelectOverride?.toString() ?? '',
      maxSelectOverride: row.maxSelectOverride?.toString() ?? '',
      displayOrder: String(row.displayOrder),
    })
  }

  function resetDraft() {
    setIsEditing(false)
    setDraft(emptyDraft)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    const parsed = attachModifierGroupSchema.safeParse({
      menuItemId,
      modifierGroupId: value('modifierGroupId'),
      isRequiredOverride:
        value('isRequiredOverride') === ''
          ? null
          : value('isRequiredOverride') === 'yes',
      minSelectOverride: value('minSelectOverride')
        ? Number(value('minSelectOverride'))
        : null,
      maxSelectOverride: value('maxSelectOverride')
        ? Number(value('maxSelectOverride'))
        : null,
      displayOrder: Number(value('displayOrder') || '0'),
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Pick a modifier group')
      return
    }

    try {
      await mutations.attachModifierGroup.mutateAsync(parsed.data)
      resetDraft()
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  async function detach(modifierGroupId: string) {
    setError(null)
    try {
      await mutations.detachModifierGroup.mutateAsync({
        menuItemId,
        modifierGroupId,
      })
      if (value('modifierGroupId') === modifierGroupId) resetDraft()
    } catch (detachError: unknown) {
      setError(errorMessage(detachError))
    }
  }

  const attachedIds = new Set(attached.map((row) => row.modifierGroupId))
  const available = (groupsQuery.data ?? []).filter(
    (group) =>
      !attachedIds.has(group.id) || value('modifierGroupId') === group.id,
  )

  return (
    <div className="flex flex-col gap-4 pt-4">
      {attached.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No modifier groups attached. Guests order this item as-is.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {attached.map((row) => {
            const required = row.isRequiredOverride ?? row.groupIsRequired
            const min = row.minSelectOverride ?? row.groupMinSelect
            const max = row.maxSelectOverride ?? row.groupMaxSelect
            return (
              <li
                key={row.modifierGroupId}
                className="flex items-center gap-2 rounded-xl border border-border bg-card p-3"
              >
                <span className="flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{row.name}</span>
                    <StatusChip tone={required ? 'primary' : 'neutral'}>
                      {required ? 'Required' : 'Optional'}
                    </StatusChip>
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {row.code} · {titleCase(row.selectionType)} · choose {min}
                    {max === null ? '+' : `–${max}`}
                  </span>
                </span>
                {canManage ? (
                  <span className="flex shrink-0 gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => startEdit(row)}
                    >
                      Overrides
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => detach(row.modifierGroupId)}
                    >
                      Detach
                    </Button>
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {canManage ? (
        <form
          className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3"
          onSubmit={submit}
        >
          <p className="text-sm font-semibold">
            {isEditing ? 'Edit overrides' : 'Attach a modifier group'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Modifier group" required>
              <select
                className={fieldInputClassName}
                value={value('modifierGroupId')}
                onChange={(event) =>
                  setValue('modifierGroupId', event.target.value)
                }
                disabled={isEditing}
                required
              >
                <option value="">Select a group…</option>
                {available.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Required override"
              hint="Empty keeps the group default."
            >
              <select
                className={fieldInputClassName}
                value={value('isRequiredOverride')}
                onChange={(event) =>
                  setValue('isRequiredOverride', event.target.value)
                }
              >
                <option value="">Group default</option>
                <option value="yes">Required</option>
                <option value="no">Optional</option>
              </select>
            </Field>
            <Field label="Min select override">
              <input
                type="number"
                min={0}
                className={fieldInputClassName}
                value={value('minSelectOverride')}
                onChange={(event) =>
                  setValue('minSelectOverride', event.target.value)
                }
              />
            </Field>
            <Field label="Max select override">
              <input
                type="number"
                min={0}
                className={fieldInputClassName}
                value={value('maxSelectOverride')}
                onChange={(event) =>
                  setValue('maxSelectOverride', event.target.value)
                }
              />
            </Field>
            <Field label="Display order">
              <input
                type="number"
                min={0}
                className={fieldInputClassName}
                value={value('displayOrder')}
                onChange={(event) =>
                  setValue('displayOrder', event.target.value)
                }
              />
            </Field>
          </div>

          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={mutations.attachModifierGroup.isPending}
            >
              {mutations.attachModifierGroup.isPending
                ? 'Saving…'
                : isEditing
                  ? 'Save overrides'
                  : 'Attach group'}
            </Button>
            {isEditing ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={resetDraft}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  )
}
