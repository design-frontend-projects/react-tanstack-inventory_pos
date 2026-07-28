'use client'

import * as React from 'react'
import { Field, fieldInputClassName } from '#/components/forms/drawer-form'
import { StatusChip } from '#/components/board/status-chip'
import { Button } from '#/components/ui/button'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import {
  variantCreateSchema,
  variantUpdateSchema,
} from '#/features/restaurant/menu/validation'
import { errorMessage, formatMoney } from '#/features/restaurant/shared/format'

// Size/portion variants. The price delta stacks on top of the item base price.

interface VariantRow {
  id: string
  code: string
  name: string
  priceDelta: string
  isDefault: boolean
  displayOrder: number
  isActive: boolean
}

const emptyDraft = {
  code: '',
  name: '',
  priceDelta: '0',
  isDefault: 'no',
  displayOrder: '0',
  isActive: 'yes',
}

export function ItemVariantsTab({
  menuItemId,
  variants,
  canManage,
}: {
  menuItemId: string
  variants: Array<VariantRow>
  canManage: boolean
}) {
  const mutations = useMenuMutations()
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [draft, setDraft] = React.useState<Record<string, string>>(emptyDraft)
  const [error, setError] = React.useState<string | null>(null)

  function value(key: string): string {
    return draft[key] ?? ''
  }
  function setValue(key: string, next: string) {
    setDraft((current) => ({ ...current, [key]: next }))
  }

  function startEdit(row: VariantRow) {
    setError(null)
    setEditingId(row.id)
    setDraft({
      code: row.code,
      name: row.name,
      priceDelta: row.priceDelta,
      isDefault: row.isDefault ? 'yes' : 'no',
      displayOrder: String(row.displayOrder),
      isActive: row.isActive ? 'yes' : 'no',
    })
  }

  function resetDraft() {
    setEditingId(null)
    setDraft(emptyDraft)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    const shared = {
      code: value('code'),
      name: value('name'),
      priceDelta: value('priceDelta') || '0',
      isDefault: value('isDefault') === 'yes',
      displayOrder: Number(value('displayOrder') || '0'),
    }

    try {
      if (editingId) {
        const parsed = variantUpdateSchema.safeParse({
          ...shared,
          isActive: value('isActive') !== 'no',
        })
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Check the form')
          return
        }
        await mutations.updateVariant.mutateAsync({
          id: editingId,
          input: parsed.data,
        })
      } else {
        const parsed = variantCreateSchema.safeParse({ ...shared, menuItemId })
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Check the form')
          return
        }
        await mutations.createVariant.mutateAsync(parsed.data)
      }
      resetDraft()
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  async function remove(id: string) {
    setError(null)
    try {
      await mutations.deleteVariant.mutateAsync(id)
      if (editingId === id) resetDraft()
    } catch (removeError: unknown) {
      setError(errorMessage(removeError))
    }
  }

  const isPending =
    mutations.createVariant.isPending || mutations.updateVariant.isPending

  return (
    <div className="flex flex-col gap-4 pt-4">
      {variants.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No variants yet. Items without variants sell at the base price.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {variants.map((variant) => (
            <li
              key={variant.id}
              className="flex items-center gap-2 rounded-xl border border-border bg-card p-3"
            >
              <span className="flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{variant.name}</span>
                  {variant.isDefault ? (
                    <StatusChip tone="primary">Default</StatusChip>
                  ) : null}
                  {variant.isActive ? null : (
                    <StatusChip tone="neutral">Inactive</StatusChip>
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {variant.code} · {Number(variant.priceDelta) >= 0 ? '+' : ''}
                  {formatMoney(variant.priceDelta)}
                </span>
              </span>
              {canManage ? (
                <span className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => startEdit(variant)}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => remove(variant.id)}
                  >
                    Remove
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <form
          className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3"
          onSubmit={submit}
        >
          <p className="text-sm font-semibold">
            {editingId ? 'Edit variant' : 'Add variant'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" required>
              <input
                className={fieldInputClassName}
                value={value('code')}
                onChange={(event) => setValue('code', event.target.value)}
                required
              />
            </Field>
            <Field label="Name" required>
              <input
                className={fieldInputClassName}
                value={value('name')}
                onChange={(event) => setValue('name', event.target.value)}
                required
              />
            </Field>
            <Field label="Price delta" hint="Added to the base price.">
              <input
                type="number"
                step="0.01"
                className={fieldInputClassName}
                value={value('priceDelta')}
                onChange={(event) => setValue('priceDelta', event.target.value)}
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
            <Field label="Default choice">
              <select
                className={fieldInputClassName}
                value={value('isDefault')}
                onChange={(event) => setValue('isDefault', event.target.value)}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </Field>
            {editingId ? (
              <Field label="Status">
                <select
                  className={fieldInputClassName}
                  value={value('isActive')}
                  onChange={(event) => setValue('isActive', event.target.value)}
                >
                  <option value="yes">Active</option>
                  <option value="no">Inactive</option>
                </select>
              </Field>
            ) : null}
          </div>

          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending
                ? 'Saving…'
                : editingId
                  ? 'Save variant'
                  : 'Add variant'}
            </Button>
            {editingId ? (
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
