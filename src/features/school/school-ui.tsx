'use client'

import * as React from 'react'
import { StatusChip } from '#/components/board/status-chip'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import type { WorkspaceMetric } from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { AccessGuard } from '#/features/auth/access-guard'
import { usePermissions } from '#/features/auth/use-permissions'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Shared UI kit for the School module. Every school screen is built from
// `SchoolScreen` (permission-gated workspace shell) plus either `SchoolCrudScreen`
// (master data) or bespoke panels, so ~60 screens stay visually consistent
// without re-implementing the table/dialog/permission plumbing each time.

export const selectClassName =
  'h-9 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary/50'

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">
        {label}
      </span>
      {children}
      {hint ? (
        <span className="mt-1 block text-[0.7rem] leading-4 text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </label>
  )
}

export function ErrorNote({ error }: { error: string | null | undefined }) {
  if (!error) {
    return null
  }

  return (
    <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
      {error}
    </p>
  )
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return 'Something went wrong. Please try again.'
}

// --- Formatting -------------------------------------------------------------

export function formatMoney(
  value: string | number | null | undefined,
  currencyCode = 'USD',
): string {
  if (value === null || value === undefined) {
    return '—'
  }

  const amount = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(amount)) {
    return '—'
  }

  return `${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currencyCode}`
}

export function formatNumber(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : value.toLocaleString()
}

export function formatPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${value}%`
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) {
    return '—'
  }

  const date = typeof value === 'string' ? new Date(value) : value
  return Number.isNaN(date.getTime()) ? '—' : date.toISOString().slice(0, 10)
}

export function formatDateTime(
  value: string | Date | null | undefined,
): string {
  if (!value) {
    return '—'
  }

  const date = typeof value === 'string' ? new Date(value) : value
  return Number.isNaN(date.getTime())
    ? '—'
    : `${date.toISOString().slice(0, 10)} ${date.toISOString().slice(11, 16)}`
}

export function toDateInputValue(
  value: string | Date | null | undefined,
): string {
  return formatDate(value) === '—' ? '' : formatDate(value)
}

const POSITIVE = [
  'active',
  'approved',
  'present',
  'paid',
  'published',
  'confirmed',
  'enrolled',
  'promoted',
  'issued',
  'resolved',
  'returned',
  'available',
  'delivered',
]
const WARNING = [
  'pending',
  'draft',
  'partial',
  'submitted',
  'under_review',
  'waiting',
  'late',
  'planning',
  'assessment',
  'waitlisted',
  'promoted_conditional',
  'queued',
  'in_progress',
]
const NEGATIVE = [
  'rejected',
  'absent',
  'cancelled',
  'overdue',
  'retained',
  'failed',
  'lost',
  'withdrawn',
  'suspended',
  'voided',
]

// Maps the module's string status codes onto the shared chip tones so a status
// reads the same everywhere without a per-screen lookup table.
export function statusTone(
  code: string | null | undefined,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (!code) return 'neutral'
  const normalized = code.toLowerCase()
  if (POSITIVE.includes(normalized)) return 'success'
  if (WARNING.includes(normalized)) return 'warning'
  if (NEGATIVE.includes(normalized)) return 'danger'

  return 'neutral'
}

export function StatusBadge({ code }: { code: string | null | undefined }) {
  return (
    <StatusChip tone={statusTone(code)}>
      {(code ?? 'unknown').replace(/_/g, ' ')}
    </StatusChip>
  )
}

// --- Screen shell -----------------------------------------------------------

export function SchoolScreen({
  eyebrow,
  title,
  description,
  metrics = [],
  actions,
  viewPermissions,
  children,
  variant = 'compact',
}: {
  eyebrow: string
  title: string
  description: string
  metrics?: Array<WorkspaceMetric>
  actions?: React.ReactNode
  viewPermissions: Array<string>
  children: React.ReactNode
  variant?: 'hero' | 'compact'
}) {
  const { permissions, roles } = usePermissions()

  return (
    <WorkspacePage
      variant={variant}
      eyebrow={eyebrow}
      title={title}
      description={description}
      metrics={metrics}
      actions={actions}
    >
      <AccessGuard
        permissions={viewPermissions}
        userRoles={roles}
        userPermissions={permissions}
        fallback={
          <WorkspaceEmptyState
            title="No access to this screen"
            description="Ask a school administrator to grant you the matching School permission."
          />
        }
      >
        {children}
      </AccessGuard>
    </WorkspacePage>
  )
}

export { WorkspacePanel, WorkspaceEmptyState }

// --- Generic form dialog ----------------------------------------------------

export type FormFieldSpec<TValues> = {
  key: keyof TValues & string
  label: string
  kind: 'text' | 'number' | 'date' | 'time' | 'textarea' | 'select' | 'checkbox'
  required?: boolean
  hint?: string
  placeholder?: string
  options?: Array<{ value: string; label: string }>
  // Full-width rows for long text.
  span?: 1 | 2
  min?: number
  max?: number
  step?: number
}

// Schema-light dialog: a field spec drives rendering, and the caller's Zod
// schema does the real validation on submit (and again on the server).
export function RecordDialog<TValues extends Record<string, unknown>>({
  open,
  onOpenChange,
  title,
  description,
  fields,
  values,
  onChange,
  onSubmit,
  isPending,
  error,
  submitLabel = 'Save',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  fields: Array<FormFieldSpec<TValues>>
  values: TValues
  onChange: (next: TValues) => void
  onSubmit: () => void | Promise<void>
  isPending?: boolean
  error?: string | null
  submitLabel?: string
}) {
  const setValue = (key: string, value: unknown) => {
    onChange({ ...values, [key]: value } as TValues)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription>{description}</DialogDescription>
          ) : null}
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            void onSubmit()
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((field) => {
              const raw = values[field.key]
              const stringValue =
                raw === null || raw === undefined ? '' : String(raw)

              return (
                <div
                  key={field.key}
                  className={field.span === 2 ? 'sm:col-span-2' : undefined}
                >
                  {field.kind === 'checkbox' ? (
                    <label className="flex items-center gap-2 pt-5 text-sm">
                      <input
                        type="checkbox"
                        checked={Boolean(raw)}
                        onChange={(event) =>
                          setValue(field.key, event.target.checked)
                        }
                      />
                      <span>{field.label}</span>
                    </label>
                  ) : (
                    <Field label={field.label} hint={field.hint}>
                      {field.kind === 'select' ? (
                        <select
                          className={selectClassName}
                          value={stringValue}
                          required={field.required}
                          onChange={(event) =>
                            setValue(field.key, event.target.value || null)
                          }
                        >
                          <option value="">
                            {field.placeholder ?? 'Select…'}
                          </option>
                          {(field.options ?? []).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      ) : field.kind === 'textarea' ? (
                        <Textarea
                          value={stringValue}
                          required={field.required}
                          placeholder={field.placeholder}
                          rows={3}
                          onChange={(event) =>
                            setValue(field.key, event.target.value)
                          }
                        />
                      ) : (
                        <Input
                          type={
                            field.kind === 'number'
                              ? 'number'
                              : field.kind === 'date'
                                ? 'date'
                                : field.kind === 'time'
                                  ? 'time'
                                  : 'text'
                          }
                          value={stringValue}
                          required={field.required}
                          placeholder={field.placeholder}
                          min={field.min}
                          max={field.max}
                          step={field.step}
                          onChange={(event) =>
                            setValue(
                              field.key,
                              field.kind === 'number'
                                ? event.target.value === ''
                                  ? null
                                  : Number(event.target.value)
                                : event.target.value,
                            )
                          }
                        />
                      )}
                    </Field>
                  )}
                </div>
              )
            })}
          </div>

          <ErrorNote error={error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Saving…' : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// --- Generic CRUD screen ----------------------------------------------------

export interface CrudMutationLike<TInput> {
  mutateAsync: (input: TInput) => Promise<unknown>
  isPending: boolean
}

export interface SchoolCrudScreenProps<
  TRow,
  TValues extends Record<string, unknown>,
> {
  eyebrow: string
  title: string
  description: string
  entityLabel: string
  viewPermissions: Array<string>
  managePermissions: Array<string>
  metrics?: Array<WorkspaceMetric>
  panelTitle: string
  panelDescription?: string
  rows: Array<TRow>
  rowKey: (row: TRow) => string
  columns: Array<DataTableColumn<TRow>>
  isLoading?: boolean
  isError?: boolean
  exportFileName?: string
  pageSize?: number
  toolbar?: React.ReactNode
  // Form
  fields: Array<FormFieldSpec<TValues>>
  emptyValues: TValues
  toFormValues: (row: TRow) => TValues
  onCreate: (values: TValues) => Promise<unknown>
  onUpdate?: (id: string, values: TValues) => Promise<unknown>
  onDelete?: (row: TRow) => Promise<unknown>
  isSaving?: boolean
  children?: React.ReactNode
}

// Master-data screen: table + create/edit dialog + delete confirmation, wired to
// the caller's mutations. Every setup/registry screen in the module uses this.
export function SchoolCrudScreen<
  TRow extends { id: string },
  TValues extends Record<string, unknown>,
>({
  eyebrow,
  title,
  description,
  entityLabel,
  viewPermissions,
  managePermissions,
  metrics = [],
  panelTitle,
  panelDescription,
  rows,
  rowKey,
  columns,
  isLoading,
  isError,
  exportFileName,
  pageSize = 25,
  toolbar,
  fields,
  emptyValues,
  toFormValues,
  onCreate,
  onUpdate,
  onDelete,
  isSaving,
  children,
}: SchoolCrudScreenProps<TRow, TValues>) {
  const { can } = usePermissions()
  const canManage = can(managePermissions)

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [values, setValues] = React.useState<TValues>(emptyValues)
  const [error, setError] = React.useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = React.useState<TRow | null>(null)

  const openCreate = () => {
    setEditingId(null)
    setValues(emptyValues)
    setError(null)
    setDialogOpen(true)
  }

  const openEdit = (row: TRow) => {
    setEditingId(row.id)
    setValues(toFormValues(row))
    setError(null)
    setDialogOpen(true)
  }

  const submit = async () => {
    setError(null)
    try {
      if (editingId && onUpdate) {
        await onUpdate(editingId, values)
        notifySuccess(`${entityLabel} updated`)
      } else {
        await onCreate(values)
        notifySuccess(`${entityLabel} created`)
      }
      setDialogOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete || !onDelete) return
    try {
      await onDelete(pendingDelete)
      notifySuccess(`${entityLabel} removed`)
    } catch (caught) {
      notifyError(errorMessage(caught))
    } finally {
      setPendingDelete(null)
    }
  }

  const actionColumn: DataTableColumn<TRow> = {
    id: 'actions',
    header: '',
    align: 'end',
    alwaysVisible: true,
    cell: (row) => (
      <div className="flex justify-end gap-1.5">
        {onUpdate ? (
          <Button size="xs" variant="outline" onClick={() => openEdit(row)}>
            Edit
          </Button>
        ) : null}
        {onDelete ? (
          <Button
            size="xs"
            variant="destructive"
            onClick={() => setPendingDelete(row)}
          >
            Delete
          </Button>
        ) : null}
      </div>
    ),
  }

  return (
    <SchoolScreen
      eyebrow={eyebrow}
      title={title}
      description={description}
      metrics={metrics}
      viewPermissions={viewPermissions}
      actions={
        canManage ? (
          <Button onClick={openCreate}>New {entityLabel}</Button>
        ) : null
      }
    >
      <WorkspacePanel
        eyebrow="Records"
        title={panelTitle}
        description={panelDescription}
      >
        <DataTable
          columns={canManage ? [...columns, actionColumn] : columns}
          rows={rows}
          rowKey={rowKey}
          isLoading={isLoading}
          isError={isError}
          emptyTitle={`No ${entityLabel.toLowerCase()} yet`}
          emptyDescription={`Create your first ${entityLabel.toLowerCase()} to get started.`}
          emptyChildren={
            canManage ? (
              <Button onClick={openCreate}>Create {entityLabel}</Button>
            ) : null
          }
          pageSize={pageSize}
          enableColumnVisibility
          exportFileName={exportFileName}
          toolbarChildren={toolbar}
        />
      </WorkspacePanel>

      {children}

      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingId ? `Edit ${entityLabel}` : `New ${entityLabel}`}
        fields={fields}
        values={values}
        onChange={setValues}
        onSubmit={submit}
        isPending={isSaving}
        error={error}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null)
        }}
        title={`Remove ${entityLabel.toLowerCase()}?`}
        description="This archives the record. Linked history is preserved."
        confirmLabel="Remove"
        onConfirm={confirmDelete}
      />
    </SchoolScreen>
  )
}

// Read-mostly screen: filters + table + optional header actions, without the
// create/edit dialog. Used by the operational lists (invoices, attendance
// history, messages, tickets …) where writes happen through their own flows.
export function SchoolListScreen<TRow extends { id: string }>({
  eyebrow,
  title,
  description,
  viewPermissions,
  metrics = [],
  actions,
  panelTitle,
  panelDescription,
  rows,
  columns,
  rowKey,
  isLoading,
  isError,
  emptyTitle,
  emptyDescription,
  exportFileName,
  pageSize = 25,
  toolbar,
  onRowClick,
  children,
}: {
  eyebrow: string
  title: string
  description: string
  viewPermissions: Array<string>
  metrics?: Array<WorkspaceMetric>
  actions?: React.ReactNode
  panelTitle: string
  panelDescription?: string
  rows: Array<TRow>
  columns: Array<DataTableColumn<TRow>>
  rowKey?: (row: TRow) => string
  isLoading?: boolean
  isError?: boolean
  emptyTitle?: string
  emptyDescription?: string
  exportFileName?: string
  pageSize?: number
  toolbar?: React.ReactNode
  onRowClick?: (row: TRow) => void
  children?: React.ReactNode
}) {
  return (
    <SchoolScreen
      eyebrow={eyebrow}
      title={title}
      description={description}
      metrics={metrics}
      viewPermissions={viewPermissions}
      actions={actions}
    >
      <WorkspacePanel
        eyebrow="Records"
        title={panelTitle}
        description={panelDescription}
      >
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={rowKey ?? ((row) => row.id)}
          isLoading={isLoading}
          isError={isError}
          emptyTitle={emptyTitle ?? 'Nothing to show yet'}
          emptyDescription={
            emptyDescription ?? 'Records appear here once the flow is used.'
          }
          pageSize={pageSize}
          enableColumnVisibility
          exportFileName={exportFileName}
          toolbarChildren={toolbar}
          onRowClick={onRowClick}
        />
      </WorkspacePanel>
      {children}
    </SchoolScreen>
  )
}

// --- Small building blocks --------------------------------------------------

export function KpiRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
  )
}

export function FilterBarRow({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-end gap-3">{children}</div>
}

export function SelectFilter({
  label,
  value,
  onChange,
  options,
  allLabel = 'All',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
  allLabel?: string
}) {
  return (
    <div className="min-w-44">
      <Field label={label}>
        <select
          className={selectClassName}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">{allLabel}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
}

export function SearchFilter({
  value,
  onChange,
  placeholder = 'Search…',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <div className="min-w-56 flex-1">
      <Field label="Search">
        <Input
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
    </div>
  )
}

export function DateFilter({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="min-w-40">
      <Field label={label}>
        <Input
          type="date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
    </div>
  )
}

// Option list helper: turns any {id,name}-shaped reference list into select
// options, so screens never hand-roll the mapping.
export function toOptions<T extends { id: string }>(
  rows: Array<T> | undefined,
  label: (row: T) => string,
): Array<{ value: string; label: string }> {
  return (rows ?? []).map((row) => ({ value: row.id, label: label(row) }))
}

export function nameById<T extends { id: string }>(
  rows: Array<T> | undefined,
  id: string | null | undefined,
  label: (row: T) => string,
): string {
  if (!id) return '—'
  const row = (rows ?? []).find((candidate) => candidate.id === id)

  return row ? label(row) : '—'
}
