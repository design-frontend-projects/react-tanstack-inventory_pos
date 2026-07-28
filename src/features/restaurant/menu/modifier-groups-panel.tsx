'use client'

import * as React from 'react'
import {
  WorkspaceEmptyState,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import {
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import { StatusChip } from '#/components/board/status-chip'
import { Button } from '#/components/ui/button'
import { SELECTION_TYPE_OPTIONS } from '#/features/restaurant/menu/menu-constants'
import {
  useModifierGroups,
  useModifiers,
} from '#/features/restaurant/menu/use-menu'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import {
  modifierCreateSchema,
  modifierGroupCreateSchema,
  modifierGroupUpdateSchema,
  modifierUpdateSchema,
} from '#/features/restaurant/menu/validation'
import {
  errorMessage,
  formatMoney,
  titleCase,
} from '#/features/restaurant/shared/format'
import { cn } from '#/lib/utils'

// Modifier groups (choose-a-sauce, add-a-topping) and the modifiers inside them.
// Groups are attached to items from the item editor's Modifiers tab.

type DrawerTarget =
  | { kind: 'group'; id: string | null }
  | { kind: 'modifier'; id: string | null }

type ConfirmTarget = { kind: 'group' | 'modifier'; id: string; label: string }

export function ModifierGroupsPanel({
  branchId,
  canManage,
}: {
  branchId: string | null
  canManage: boolean
}) {
  const groupsQuery = useModifierGroups(branchId, true)
  const groups = groupsQuery.data ?? []
  const [groupId, setGroupId] = React.useState<string | null>(null)
  const activeGroup =
    groups.find((group) => group.id === groupId) ?? groups.at(0) ?? null
  const modifiersQuery = useModifiers(activeGroup?.id ?? null, true)
  const modifiers = modifiersQuery.data ?? []
  const mutations = useMenuMutations()

  const [drawer, setDrawer] = React.useState<DrawerTarget | null>(null)
  const [confirm, setConfirm] = React.useState<ConfirmTarget | null>(null)
  const [fields, setFields] = React.useState<Record<string, string>>({})
  const [formError, setFormError] = React.useState<string | null>(null)
  const [confirmError, setConfirmError] = React.useState<string | null>(null)

  function field(key: string): string {
    return fields[key] ?? ''
  }
  function setField(key: string, value: string) {
    setFields((current) => ({ ...current, [key]: value }))
  }

  function openGroupDrawer(group: (typeof groups)[number] | null) {
    setFormError(null)
    setFields(
      group
        ? {
            code: group.code,
            name: group.name,
            selectionType: group.selectionType,
            minSelect: String(group.minSelect),
            maxSelect: group.maxSelect?.toString() ?? '',
            isRequired: group.isRequired ? 'yes' : 'no',
            displayOrder: String(group.displayOrder),
            isActive: group.isActive ? 'yes' : 'no',
          }
        : {
            selectionType: 'SINGLE',
            minSelect: '0',
            isRequired: 'no',
            displayOrder: '0',
            isActive: 'yes',
          },
    )
    setDrawer({ kind: 'group', id: group?.id ?? null })
  }

  function openModifierDrawer(modifier: (typeof modifiers)[number] | null) {
    setFormError(null)
    setFields(
      modifier
        ? {
            code: modifier.code,
            name: modifier.name,
            priceDelta: modifier.priceDelta,
            isDefault: modifier.isDefault ? 'yes' : 'no',
            displayOrder: String(modifier.displayOrder),
            isActive: modifier.isActive ? 'yes' : 'no',
          }
        : {
            priceDelta: '0',
            isDefault: 'no',
            displayOrder: '0',
            isActive: 'yes',
          },
    )
    setDrawer({ kind: 'modifier', id: modifier?.id ?? null })
  }

  async function submitGroup(id: string | null) {
    const shared = {
      code: field('code'),
      name: field('name'),
      selectionType: field('selectionType') || 'SINGLE',
      minSelect: Number(field('minSelect') || '0'),
      maxSelect: field('maxSelect') ? Number(field('maxSelect')) : null,
      isRequired: field('isRequired') === 'yes',
      displayOrder: Number(field('displayOrder') || '0'),
    }

    if (id) {
      const parsed = modifierGroupUpdateSchema.safeParse({
        ...shared,
        isActive: field('isActive') !== 'no',
      })
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? 'Check the form')
        return
      }
      await mutations.updateModifierGroup.mutateAsync({
        id,
        input: parsed.data,
      })
      return
    }

    const parsed = modifierGroupCreateSchema.safeParse({ ...shared, branchId })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check the form')
      return
    }
    await mutations.createModifierGroup.mutateAsync(parsed.data)
  }

  async function submitModifier(id: string | null) {
    const shared = {
      code: field('code'),
      name: field('name'),
      priceDelta: field('priceDelta') || '0',
      isDefault: field('isDefault') === 'yes',
      displayOrder: Number(field('displayOrder') || '0'),
    }

    if (id) {
      const parsed = modifierUpdateSchema.safeParse({
        ...shared,
        isActive: field('isActive') !== 'no',
      })
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? 'Check the form')
        return
      }
      await mutations.updateModifier.mutateAsync({ id, input: parsed.data })
      return
    }

    if (!activeGroup) {
      setFormError('Select a modifier group first.')
      return
    }
    const parsed = modifierCreateSchema.safeParse({
      ...shared,
      groupId: activeGroup.id,
    })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check the form')
      return
    }
    await mutations.createModifier.mutateAsync(parsed.data)
  }

  async function submitDrawer() {
    if (!drawer) return
    setFormError(null)
    try {
      if (drawer.kind === 'group') {
        await submitGroup(drawer.id)
      } else {
        await submitModifier(drawer.id)
      }
      setDrawer(null)
    } catch (error: unknown) {
      setFormError(errorMessage(error))
    }
  }

  async function submitDelete() {
    if (!confirm) return
    setConfirmError(null)
    try {
      if (confirm.kind === 'group') {
        await mutations.deleteModifierGroup.mutateAsync(confirm.id)
      } else {
        await mutations.deleteModifier.mutateAsync(confirm.id)
      }
      setConfirm(null)
    } catch (error: unknown) {
      setConfirmError(errorMessage(error))
    }
  }

  const isPending =
    mutations.createModifierGroup.isPending ||
    mutations.updateModifierGroup.isPending ||
    mutations.createModifier.isPending ||
    mutations.updateModifier.isPending

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <WorkspacePanel
          eyebrow="Modifiers"
          title="Groups"
          description="A group defines how many choices a guest may pick and whether the choice is required."
        >
          {canManage ? (
            <div className="mb-3 flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => openGroupDrawer(null)}
              >
                New group
              </Button>
            </div>
          ) : null}

          {groupsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading groups…</p>
          ) : groups.length === 0 ? (
            <WorkspaceEmptyState
              title="No modifier groups"
              description="Create a group to offer add-ons and choices on menu items."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {groups.map((group) => (
                <li key={group.id}>
                  <div
                    className={cn(
                      'flex items-start gap-2 rounded-xl border p-3 transition-colors',
                      group.id === activeGroup?.id
                        ? 'border-primary/50 bg-primary/6'
                        : 'border-border bg-card hover:border-primary/40',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setGroupId(group.id)}
                      className="flex-1 text-start"
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">
                          {group.name}
                        </span>
                        {group.isRequired ? (
                          <StatusChip tone="primary">Required</StatusChip>
                        ) : null}
                        {group.isActive ? null : (
                          <StatusChip tone="neutral">Inactive</StatusChip>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {group.code} · {titleCase(group.selectionType)} · choose{' '}
                        {group.minSelect}
                        {group.maxSelect === null ? '+' : `–${group.maxSelect}`}
                      </span>
                    </button>
                    {canManage ? (
                      <span className="flex shrink-0 gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openGroupDrawer(group)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setConfirmError(null)
                            setConfirm({
                              kind: 'group',
                              id: group.id,
                              label: group.name,
                            })
                          }}
                        >
                          Delete
                        </Button>
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </WorkspacePanel>

        <WorkspacePanel
          eyebrow="Modifiers"
          title={activeGroup ? `Options in ${activeGroup.name}` : 'Options'}
          description="Each option carries a price delta added to the item price when chosen."
        >
          {canManage && activeGroup ? (
            <div className="mb-3 flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => openModifierDrawer(null)}
              >
                New option
              </Button>
            </div>
          ) : null}

          {!activeGroup ? (
            <WorkspaceEmptyState
              title="Select a group"
              description="Pick a modifier group on the left to manage its options."
            />
          ) : modifiers.length === 0 ? (
            <WorkspaceEmptyState
              title="No options"
              description="Add the choices guests can pick from this group."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {modifiers.map((modifier) => (
                <li
                  key={modifier.id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-card p-3"
                >
                  <span className="flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">
                        {modifier.name}
                      </span>
                      {modifier.isDefault ? (
                        <StatusChip tone="primary">Default</StatusChip>
                      ) : null}
                      {modifier.isActive ? null : (
                        <StatusChip tone="neutral">Inactive</StatusChip>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {modifier.code} ·{' '}
                      {Number(modifier.priceDelta) >= 0 ? '+' : ''}
                      {formatMoney(modifier.priceDelta)}
                    </span>
                  </span>
                  {canManage ? (
                    <span className="flex shrink-0 gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => openModifierDrawer(modifier)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setConfirmError(null)
                          setConfirm({
                            kind: 'modifier',
                            id: modifier.id,
                            label: modifier.name,
                          })
                        }}
                      >
                        Delete
                      </Button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </WorkspacePanel>
      </div>

      <DrawerForm
        open={drawer !== null}
        onOpenChange={(open) => {
          if (!open) setDrawer(null)
        }}
        title={
          drawer?.kind === 'group'
            ? drawer.id
              ? 'Edit modifier group'
              : 'New modifier group'
            : drawer?.id
              ? 'Edit option'
              : 'New option'
        }
        onSubmit={submitDrawer}
        isPending={isPending}
        error={formError}
      >
        <Field label="Code" required>
          <input
            className={fieldInputClassName}
            value={field('code')}
            onChange={(event) => setField('code', event.target.value)}
            required
          />
        </Field>
        <Field label="Name" required>
          <input
            className={fieldInputClassName}
            value={field('name')}
            onChange={(event) => setField('name', event.target.value)}
            required
          />
        </Field>

        {drawer?.kind === 'group' ? (
          <>
            <Field label="Selection">
              <select
                className={fieldInputClassName}
                value={field('selectionType')}
                onChange={(event) =>
                  setField('selectionType', event.target.value)
                }
              >
                {SELECTION_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Minimum choices">
              <input
                type="number"
                min={0}
                className={fieldInputClassName}
                value={field('minSelect')}
                onChange={(event) => setField('minSelect', event.target.value)}
              />
            </Field>
            <Field label="Maximum choices" hint="Leave empty for unlimited.">
              <input
                type="number"
                min={0}
                className={fieldInputClassName}
                value={field('maxSelect')}
                onChange={(event) => setField('maxSelect', event.target.value)}
              />
            </Field>
            <Field label="Required">
              <select
                className={fieldInputClassName}
                value={field('isRequired')}
                onChange={(event) => setField('isRequired', event.target.value)}
              >
                <option value="no">Optional</option>
                <option value="yes">Required</option>
              </select>
            </Field>
          </>
        ) : (
          <>
            <Field
              label="Price delta"
              hint="Added to the item price when chosen."
            >
              <input
                type="number"
                step="0.01"
                className={fieldInputClassName}
                value={field('priceDelta')}
                onChange={(event) => setField('priceDelta', event.target.value)}
              />
            </Field>
            <Field label="Selected by default">
              <select
                className={fieldInputClassName}
                value={field('isDefault')}
                onChange={(event) => setField('isDefault', event.target.value)}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </Field>
          </>
        )}

        <Field label="Display order">
          <input
            type="number"
            min={0}
            className={fieldInputClassName}
            value={field('displayOrder')}
            onChange={(event) => setField('displayOrder', event.target.value)}
          />
        </Field>

        {drawer?.id ? (
          <Field label="Status">
            <select
              className={fieldInputClassName}
              value={field('isActive')}
              onChange={(event) => setField('isActive', event.target.value)}
            >
              <option value="yes">Active</option>
              <option value="no">Inactive</option>
            </select>
          </Field>
        ) : null}
      </DrawerForm>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        tone="destructive"
        title={`Delete ${confirm?.kind === 'group' ? 'group' : 'option'}?`}
        description={
          confirmError ??
          `“${confirm?.label ?? ''}” is archived, not erased. Groups still attached to menu items cannot be deleted.`
        }
        confirmLabel="Delete"
        isPending={
          mutations.deleteModifierGroup.isPending ||
          mutations.deleteModifier.isPending
        }
        onConfirm={submitDelete}
      />
    </>
  )
}
