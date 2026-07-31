'use client'

import * as React from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { DataTable } from '#/components/data/data-table'
import { DrawerForm } from '#/components/forms/drawer-form'
import { WorkspaceEmptyState } from '#/components/layout/workspace-page'
import { cn } from '#/lib/utils'
import type { DataTableColumn } from '#/components/data/data-table'
import type { LookupOption } from '#/features/lookups/lookup-types'

// Shared building blocks for the lookup + geography admin screens. Everything
// here composes the generic kit (DataTable / DrawerForm / WorkspaceEmptyState)
// rather than re-styling it, so these screens age with the rest of the app.

export const inputClassName =
  'h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none transition focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

export const selectClassName = cn(inputClassName, 'appearance-none pr-8')

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export function Field({
  label,
  hint,
  required,
  span = 1,
  children,
}: {
  label: string
  hint?: string
  required?: boolean
  span?: 1 | 2
  children: React.ReactNode
}) {
  return (
    <label className={cn('flex flex-col gap-1.5', span === 2 && 'sm:col-span-2')}>
      <span className="text-sm font-medium text-foreground">
        {label}
        {required ? <span className="ml-1 text-primary">*</span> : null}
      </span>
      {children}
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  )
}

export function FieldGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>
}

export function ErrorNote({ error }: { error: string | null | undefined }) {
  if (!error) return null
  return (
    <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {error}
    </p>
  )
}

// --- badges ------------------------------------------------------------------

export function SourceBadge({ sourceKind }: { sourceKind: string }) {
  const label =
    sourceKind === 'enum'
      ? 'Locked'
      : sourceKind === 'table'
        ? 'Linked'
        : sourceKind === 'geo'
          ? 'Geography'
          : 'Open'

  const tone =
    sourceKind === 'generic'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : 'border-border bg-muted text-muted-foreground'

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[0.68rem] font-semibold uppercase tracking-wide',
        tone,
      )}
    >
      {label}
    </span>
  )
}

// The three states a row in the value table can be in. Kept in one component so
// "customised" always reads the same across the tenant and platform screens.
export function ValueOriginBadge({ option }: { option: LookupOption }) {
  if (!option.isSystem) {
    return (
      <Badge variant="outline" className="border-primary/40 text-primary">
        Workspace
      </Badge>
    )
  }
  if (option.isOverridden) {
    return (
      <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-300">
        Customised
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="text-muted-foreground">
      System
    </Badge>
  )
}

export function ColorDot({ color }: { color: string | null }) {
  if (!color) return null
  return (
    <span
      aria-hidden
      className="inline-block size-2.5 shrink-0 rounded-full border border-black/10"
      style={{ backgroundColor: color }}
    />
  )
}

// --- value table -------------------------------------------------------------

export interface LookupValueTableProps {
  options: Array<LookupOption>
  isLoading: boolean
  isError: boolean
  canManage: boolean
  canOverride: boolean
  // Present only for OPEN types: a locked/aliased type cannot gain rows.
  onEditValue?: (option: LookupOption) => void
  onDeleteValue?: (option: LookupOption) => void
  onCustomise?: (option: LookupOption) => void
  onToggleHidden?: (option: LookupOption) => void
  onResetOverride?: (option: LookupOption) => void
  onCreate?: () => void
  emptyDescription?: string
  exportFileName?: string
}

export function LookupValueTable({
  options,
  isLoading,
  isError,
  canManage,
  canOverride,
  onEditValue,
  onDeleteValue,
  onCustomise,
  onToggleHidden,
  onResetOverride,
  onCreate,
  emptyDescription,
  exportFileName,
}: LookupValueTableProps) {
  const columns: Array<DataTableColumn<LookupOption>> = [
    {
      id: 'label',
      header: 'Label',
      alwaysVisible: true,
      sortValue: (row) => row.label,
      exportValue: (row) => row.label,
      cell: (row) => (
        <span className="flex items-center gap-2">
          <ColorDot color={row.color} />
          <span className={cn('font-medium', row.isHidden && 'text-muted-foreground line-through')}>
            {row.label}
          </span>
        </span>
      ),
    },
    {
      id: 'labelAr',
      header: 'Arabic',
      sortValue: (row) => row.labelAr ?? '',
      exportValue: (row) => row.labelAr ?? '',
      cell: (row) => (
        <span dir="rtl" className="text-muted-foreground">
          {row.labelAr ?? '—'}
        </span>
      ),
    },
    {
      id: 'code',
      header: 'Code',
      sortValue: (row) => row.code,
      exportValue: (row) => row.code,
      cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.code}</span>,
    },
    {
      id: 'origin',
      header: 'Origin',
      exportValue: (row) => (row.isSystem ? (row.isOverridden ? 'customised' : 'system') : 'workspace'),
      cell: (row) => <ValueOriginBadge option={row} />,
    },
    {
      id: 'order',
      header: 'Order',
      align: 'end',
      defaultHidden: true,
      sortValue: (row) => row.sortOrder,
      exportValue: (row) => row.sortOrder,
      cell: (row) => <span className="tabular-nums text-muted-foreground">{row.sortOrder}</span>,
    },
    {
      id: 'flags',
      header: 'Status',
      exportValue: (row) => (row.isHidden ? 'hidden' : row.isActive ? 'active' : 'inactive'),
      cell: (row) => (
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {row.isDefault ? <Badge variant="secondary">Default</Badge> : null}
          {row.isFavorite ? <Badge variant="secondary">Pinned</Badge> : null}
          {row.isHidden ? <Badge variant="outline">Hidden</Badge> : null}
          {!row.isActive ? <Badge variant="outline">Inactive</Badge> : null}
        </span>
      ),
    },
  ]

  const actionColumn: DataTableColumn<LookupOption> = {
    id: 'actions',
    header: '',
    align: 'end',
    alwaysVisible: true,
    cell: (row) => (
      <span className="flex flex-wrap justify-end gap-1.5">
        {!row.isSystem && canManage && onEditValue ? (
          <Button size="sm" variant="outline" onClick={() => onEditValue(row)}>
            Edit
          </Button>
        ) : null}
        {row.isSystem && canOverride && onCustomise ? (
          <Button size="sm" variant="outline" onClick={() => onCustomise(row)}>
            Customise
          </Button>
        ) : null}
        {row.isSystem && canOverride && onToggleHidden ? (
          <Button size="sm" variant="ghost" onClick={() => onToggleHidden(row)}>
            {row.isHidden ? 'Show' : 'Hide'}
          </Button>
        ) : null}
        {row.isSystem && row.isOverridden && canOverride && onResetOverride ? (
          <Button size="sm" variant="ghost" onClick={() => onResetOverride(row)}>
            Reset
          </Button>
        ) : null}
        {!row.isSystem && canManage && onDeleteValue ? (
          <Button size="sm" variant="destructive" onClick={() => onDeleteValue(row)}>
            Delete
          </Button>
        ) : null}
      </span>
    ),
  }

  return (
    <DataTable
      columns={[...columns, actionColumn]}
      rows={options}
      rowKey={(row) => row.id}
      isLoading={isLoading}
      isError={isError}
      errorMessage="Could not load these values."
      emptyTitle="No values yet"
      emptyDescription={emptyDescription ?? 'Add the first value for this list.'}
      emptyChildren={
        canManage && onCreate ? (
          <Button onClick={onCreate}>Add value</Button>
        ) : null
      }
      enableColumnVisibility
      pageSize={25}
      exportFileName={exportFileName}
    />
  )
}

// --- value editor ------------------------------------------------------------

export interface LookupValueFormState {
  code: string
  label: string
  labelAr: string
  description: string
  color: string
  sortOrder: string
  isDefault: boolean
  isActive: boolean
}

export const EMPTY_VALUE_FORM: LookupValueFormState = {
  code: '',
  label: '',
  labelAr: '',
  description: '',
  color: '',
  sortOrder: '',
  isDefault: false,
  isActive: true,
}

export function toValueForm(option: LookupOption): LookupValueFormState {
  return {
    code: option.code,
    label: option.label,
    labelAr: option.labelAr ?? '',
    description: option.description ?? '',
    color: option.color ?? '',
    sortOrder: String(option.sortOrder),
    isDefault: option.isDefault,
    isActive: option.isActive,
  }
}

export function LookupValueDialog({
  open,
  onOpenChange,
  isEditing,
  values,
  onChange,
  onSubmit,
  isPending,
  error,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  isEditing: boolean
  values: LookupValueFormState
  onChange: (next: LookupValueFormState) => void
  onSubmit: () => void | Promise<void>
  isPending: boolean
  error: string | null
}) {
  const set = <TKey extends keyof LookupValueFormState>(
    key: TKey,
    value: LookupValueFormState[TKey],
  ) => onChange({ ...values, [key]: value })

  return (
    <DrawerForm
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Edit value' : 'New value'}
      description="Workspace values sit alongside the system list and can be edited freely."
      onSubmit={onSubmit}
      isPending={isPending}
      error={error}
      submitLabel={isEditing ? 'Save changes' : 'Add value'}
    >
      <div className="flex flex-col gap-4">
        <ErrorNote error={error} />
        <FieldGrid>
          <Field label="Code" required hint="Stored in the database. Cannot be changed later.">
            <input
              className={inputClassName}
              value={values.code}
              onChange={(event) => set('code', event.target.value)}
              disabled={isEditing}
              required
            />
          </Field>
          <Field label="Sort order" hint="Lower numbers appear first.">
            <input
              className={inputClassName}
              type="number"
              min={0}
              value={values.sortOrder}
              onChange={(event) => set('sortOrder', event.target.value)}
            />
          </Field>
          <Field label="Label" required>
            <input
              className={inputClassName}
              value={values.label}
              onChange={(event) => set('label', event.target.value)}
              required
            />
          </Field>
          <Field label="Arabic label">
            <input
              className={inputClassName}
              dir="rtl"
              value={values.labelAr}
              onChange={(event) => set('labelAr', event.target.value)}
            />
          </Field>
          <Field label="Colour" hint="Hex value such as #e60023.">
            <input
              className={inputClassName}
              value={values.color}
              placeholder="#e60023"
              onChange={(event) => set('color', event.target.value)}
            />
          </Field>
          <Field label="Description" span={2}>
            <textarea
              className={cn(inputClassName, 'h-20 py-2')}
              value={values.description}
              onChange={(event) => set('description', event.target.value)}
            />
          </Field>
        </FieldGrid>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={values.isDefault}
              onChange={(event) => set('isDefault', event.target.checked)}
            />
            Preselect this value
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={values.isActive}
              onChange={(event) => set('isActive', event.target.checked)}
            />
            Active
          </label>
        </div>
      </div>
    </DrawerForm>
  )
}

// --- override editor ---------------------------------------------------------

export interface OverrideFormState {
  labelOverride: string
  labelArOverride: string
  colorOverride: string
  sortOrderOverride: string
  isFavorite: boolean
  isHidden: boolean
}

export function toOverrideForm(option: LookupOption): OverrideFormState {
  return {
    labelOverride: option.label,
    labelArOverride: option.labelAr ?? '',
    colorOverride: option.color ?? '',
    sortOrderOverride: String(option.sortOrder),
    isFavorite: option.isFavorite,
    isHidden: option.isHidden,
  }
}

export function LookupOverrideDialog({
  open,
  onOpenChange,
  option,
  values,
  onChange,
  onSubmit,
  isPending,
  error,
  allowRename,
  allowHide,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  option: LookupOption | null
  values: OverrideFormState
  onChange: (next: OverrideFormState) => void
  onSubmit: () => void | Promise<void>
  isPending: boolean
  error: string | null
  allowRename: boolean
  allowHide: boolean
}) {
  const set = <TKey extends keyof OverrideFormState>(
    key: TKey,
    value: OverrideFormState[TKey],
  ) => onChange({ ...values, [key]: value })

  return (
    <DrawerForm
      open={open}
      onOpenChange={onOpenChange}
      title="Customise for this workspace"
      description={
        option
          ? `"${option.code}" is a system value. Its code never changes — only how it is presented here.`
          : ''
      }
      onSubmit={onSubmit}
      isPending={isPending}
      error={error}
      submitLabel="Save customisation"
    >
      <div className="flex flex-col gap-4">
        <ErrorNote error={error} />
        <FieldGrid>
          <Field label="Label" hint={allowRename ? undefined : 'Renaming is disabled for this list.'}>
            <input
              className={inputClassName}
              value={values.labelOverride}
              onChange={(event) => set('labelOverride', event.target.value)}
              disabled={!allowRename}
            />
          </Field>
          <Field label="Arabic label">
            <input
              className={inputClassName}
              dir="rtl"
              value={values.labelArOverride}
              onChange={(event) => set('labelArOverride', event.target.value)}
              disabled={!allowRename}
            />
          </Field>
          <Field label="Colour">
            <input
              className={inputClassName}
              value={values.colorOverride}
              placeholder="#e60023"
              onChange={(event) => set('colorOverride', event.target.value)}
            />
          </Field>
          <Field label="Sort order">
            <input
              className={inputClassName}
              type="number"
              min={0}
              value={values.sortOrderOverride}
              onChange={(event) => set('sortOrderOverride', event.target.value)}
            />
          </Field>
        </FieldGrid>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={values.isFavorite}
              onChange={(event) => set('isFavorite', event.target.checked)}
            />
            Pin to the top of pickers
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={values.isHidden}
              onChange={(event) => set('isHidden', event.target.checked)}
              disabled={!allowHide}
            />
            Hide from pickers
          </label>
        </div>
      </div>
    </DrawerForm>
  )
}

export function PermissionRequired({ what }: { what: string }) {
  return (
    <WorkspaceEmptyState
      title="Permission required"
      description={`You do not have access to ${what}. Ask a workspace administrator for the relevant permission.`}
    />
  )
}
