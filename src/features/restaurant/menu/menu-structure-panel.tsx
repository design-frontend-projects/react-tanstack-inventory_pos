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
import { MENU_TYPE_OPTIONS } from '#/features/restaurant/menu/menu-constants'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import {
  categoryCreateSchema,
  categoryUpdateSchema,
  menuCreateSchema,
  menuUpdateSchema,
} from '#/features/restaurant/menu/validation'
import { errorMessage, titleCase } from '#/features/restaurant/shared/format'
import { cn } from '#/lib/utils'

// Menus and their category tree. Deletes are refused server-side while children
// remain, and the conflict message is surfaced verbatim on the confirm dialog.

interface MenuRow {
  id: string
  code: string
  name: string
  menuType: string
  branchId: string | null
  startsAt: string | Date | null
  endsAt: string | Date | null
  displayOrder: number
  isActive: boolean
}

interface CategoryRow {
  id: string
  menuId: string
  parentId: string | null
  code: string
  name: string
  description: string | null
  imageUrl: string | null
  displayOrder: number
  isActive: boolean
}

type DrawerTarget =
  | { kind: 'menu'; id: string | null }
  | { kind: 'category'; id: string | null; parentId: string | null }

type ConfirmTarget = { kind: 'menu' | 'category'; id: string; label: string }

function toDateInput(value: string | Date | null): string {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16)
}

export function MenuStructurePanel({
  branchId,
  canManage,
  menus,
  activeMenuId,
  onMenuChange,
  categories,
  isLoading,
}: {
  branchId: string | null
  canManage: boolean
  menus: Array<MenuRow>
  activeMenuId: string | null
  onMenuChange: (menuId: string) => void
  categories: Array<CategoryRow>
  isLoading: boolean
}) {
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

  function openMenuDrawer(row: MenuRow | null) {
    setFormError(null)
    setFields(
      row
        ? {
            code: row.code,
            name: row.name,
            menuType: row.menuType,
            startsAt: toDateInput(row.startsAt),
            endsAt: toDateInput(row.endsAt),
            displayOrder: String(row.displayOrder),
            isActive: row.isActive ? 'yes' : 'no',
          }
        : { menuType: 'STANDARD', displayOrder: '0', isActive: 'yes' },
    )
    setDrawer({ kind: 'menu', id: row?.id ?? null })
  }

  function openCategoryDrawer(
    row: CategoryRow | null,
    parentId: string | null,
  ) {
    setFormError(null)
    setFields(
      row
        ? {
            code: row.code,
            name: row.name,
            description: row.description ?? '',
            imageUrl: row.imageUrl ?? '',
            parentId: row.parentId ?? '',
            displayOrder: String(row.displayOrder),
            isActive: row.isActive ? 'yes' : 'no',
          }
        : { parentId: parentId ?? '', displayOrder: '0', isActive: 'yes' },
    )
    setDrawer({ kind: 'category', id: row?.id ?? null, parentId })
  }

  async function submitMenu(id: string | null) {
    const shared = {
      code: field('code'),
      name: field('name'),
      menuType: field('menuType') || 'STANDARD',
      startsAt: field('startsAt') ? new Date(field('startsAt')) : null,
      endsAt: field('endsAt') ? new Date(field('endsAt')) : null,
      displayOrder: Number(field('displayOrder') || '0'),
    }

    if (id) {
      const parsed = menuUpdateSchema.safeParse({
        ...shared,
        isActive: field('isActive') !== 'no',
      })
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? 'Check the form')
        return
      }
      await mutations.updateMenu.mutateAsync({ id, input: parsed.data })
      return
    }

    const parsed = menuCreateSchema.safeParse({ ...shared, branchId })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check the form')
      return
    }
    await mutations.createMenu.mutateAsync(parsed.data)
  }

  async function submitCategory(id: string | null) {
    const shared = {
      code: field('code'),
      name: field('name'),
      description: field('description') || null,
      imageUrl: field('imageUrl') || null,
      parentId: field('parentId') || null,
      displayOrder: Number(field('displayOrder') || '0'),
    }

    if (id) {
      const parsed = categoryUpdateSchema.safeParse({
        ...shared,
        isActive: field('isActive') !== 'no',
      })
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? 'Check the form')
        return
      }
      await mutations.updateCategory.mutateAsync({ id, input: parsed.data })
      return
    }

    if (!activeMenuId) {
      setFormError('Create a menu before adding categories.')
      return
    }
    const parsed = categoryCreateSchema.safeParse({
      ...shared,
      menuId: activeMenuId,
    })
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check the form')
      return
    }
    await mutations.createCategory.mutateAsync(parsed.data)
  }

  async function submitDrawer() {
    if (!drawer) return
    setFormError(null)
    try {
      if (drawer.kind === 'menu') {
        await submitMenu(drawer.id)
      } else {
        await submitCategory(drawer.id)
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
      if (confirm.kind === 'menu') {
        await mutations.deleteMenu.mutateAsync(confirm.id)
      } else {
        await mutations.deleteCategory.mutateAsync(confirm.id)
      }
      setConfirm(null)
    } catch (error: unknown) {
      setConfirmError(errorMessage(error))
    }
  }

  // Roots first, then their children directly beneath them.
  const roots = categories.filter((category) => !category.parentId)
  const orphans = categories.filter(
    (category) =>
      category.parentId &&
      !categories.some((row) => row.id === category.parentId),
  )
  const tree = [...roots, ...orphans].flatMap((root) => [
    { row: root, depth: 0 },
    ...categories
      .filter((category) => category.parentId === root.id)
      .map((child) => ({ row: child, depth: 1 })),
  ])

  const isPending =
    mutations.createMenu.isPending ||
    mutations.updateMenu.isPending ||
    mutations.createCategory.isPending ||
    mutations.updateCategory.isPending

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <WorkspacePanel
          eyebrow="Structure"
          title="Menus"
          description="A menu scopes a set of categories to a branch and a service window."
        >
          {canManage ? (
            <div className="mb-3 flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => openMenuDrawer(null)}
              >
                New menu
              </Button>
            </div>
          ) : null}

          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading menus…</p>
          ) : menus.length === 0 ? (
            <WorkspaceEmptyState
              title="No menus yet"
              description="Create a menu to start building the catalog."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {menus.map((menu) => (
                <li key={menu.id}>
                  <div
                    className={cn(
                      'flex items-start gap-2 rounded-xl border p-3 transition-colors',
                      menu.id === activeMenuId
                        ? 'border-primary/50 bg-primary/6'
                        : 'border-border bg-card hover:border-primary/40',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onMenuChange(menu.id)}
                      className="flex-1 text-start"
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-semibold">
                          {menu.name}
                        </span>
                        {menu.isActive ? null : (
                          <StatusChip tone="neutral">Inactive</StatusChip>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {menu.code} · {titleCase(menu.menuType)}
                        {menu.branchId ? '' : ' · all branches'}
                      </span>
                    </button>
                    {canManage ? (
                      <span className="flex shrink-0 gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openMenuDrawer(menu)}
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
                              kind: 'menu',
                              id: menu.id,
                              label: menu.name,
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
          eyebrow="Structure"
          title="Categories"
          description="Categories group items inside a menu and may nest one level for sub-menus."
        >
          {canManage && activeMenuId ? (
            <div className="mb-3 flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => openCategoryDrawer(null, null)}
              >
                New category
              </Button>
            </div>
          ) : null}

          {!activeMenuId ? (
            <WorkspaceEmptyState
              title="Select a menu"
              description="Pick a menu on the left to manage its categories."
            />
          ) : tree.length === 0 ? (
            <WorkspaceEmptyState
              title="No categories"
              description="Add a category to start placing items in this menu."
            />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {tree.map(({ row, depth }) => (
                <li
                  key={row.id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-card p-3"
                  style={{ marginInlineStart: depth * 20 }}
                >
                  <span className="flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{row.name}</span>
                      {row.isActive ? null : (
                        <StatusChip tone="neutral">Inactive</StatusChip>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {row.code}
                      {row.description ? ` · ${row.description}` : ''}
                    </span>
                  </span>
                  {canManage ? (
                    <span className="flex shrink-0 gap-1">
                      {depth === 0 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openCategoryDrawer(null, row.id)}
                        >
                          Add sub
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => openCategoryDrawer(row, row.parentId)}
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
                            kind: 'category',
                            id: row.id,
                            label: row.name,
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
          drawer?.kind === 'menu'
            ? drawer.id
              ? 'Edit menu'
              : 'New menu'
            : drawer?.id
              ? 'Edit category'
              : 'New category'
        }
        description={
          drawer?.kind === 'menu'
            ? 'Menus scope categories to a branch and an optional service window.'
            : 'Categories group items and may nest under another category.'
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

        {drawer?.kind === 'menu' ? (
          <>
            <Field label="Menu type">
              <select
                className={fieldInputClassName}
                value={field('menuType')}
                onChange={(event) => setField('menuType', event.target.value)}
              >
                {MENU_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Starts at" hint="Leave empty for an always-on menu.">
              <input
                type="datetime-local"
                className={fieldInputClassName}
                value={field('startsAt')}
                onChange={(event) => setField('startsAt', event.target.value)}
              />
            </Field>
            <Field label="Ends at">
              <input
                type="datetime-local"
                className={fieldInputClassName}
                value={field('endsAt')}
                onChange={(event) => setField('endsAt', event.target.value)}
              />
            </Field>
          </>
        ) : (
          <>
            <Field
              label="Parent category"
              hint="Leave empty for a top-level category."
            >
              <select
                className={fieldInputClassName}
                value={field('parentId')}
                onChange={(event) => setField('parentId', event.target.value)}
              >
                <option value="">None</option>
                {categories
                  .filter(
                    (category) =>
                      !category.parentId && category.id !== drawer?.id,
                  )
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Description">
              <textarea
                className={cn(fieldInputClassName, 'h-20 py-2')}
                value={field('description')}
                onChange={(event) =>
                  setField('description', event.target.value)
                }
              />
            </Field>
            <Field label="Image URL">
              <input
                type="url"
                className={fieldInputClassName}
                value={field('imageUrl')}
                onChange={(event) => setField('imageUrl', event.target.value)}
              />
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
        title={`Delete ${confirm?.kind ?? 'record'}?`}
        description={
          confirmError ??
          `“${confirm?.label ?? ''}” is archived, not erased. Items and sub-categories must be moved first.`
        }
        confirmLabel="Delete"
        isPending={
          mutations.deleteMenu.isPending || mutations.deleteCategory.isPending
        }
        onConfirm={submitDelete}
      />
    </>
  )
}
