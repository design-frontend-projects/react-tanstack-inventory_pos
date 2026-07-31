'use client'

import * as React from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { DataTable } from '#/components/data/data-table'
import { DrawerForm } from '#/components/forms/drawer-form'
import { FilterBar, FilterSearch, FilterSelect } from '#/components/data/filter-bar'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import {
  ErrorNote,
  Field,
  FieldGrid,
  SourceBadge,
  errorMessage,
  inputClassName,
} from '#/features/lookups/lookup-ui'
import { LOOKUP_MODULE_KEYS } from '#/features/lookups/lookup-catalog'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatLookupMutations,
  usePlatLookupSummary,
  usePlatLookupTypes,
  usePlatLookupValues,
} from '#/features/platform/use-plat-lookups'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'
import type { DataTableColumn } from '#/components/data/data-table'
import type {
  PlatLookupTypeRow,
  PlatLookupValueRow,
} from '#/features/platform/use-plat-lookups'

// Platform-owner view of the global lookup catalog. Edits here change what
// every tenant sees, including the labels of LOCKED types (Prisma enums) —
// which is how a new Arabic translation ships without a deploy.

interface ValueForm {
  id?: string
  code: string
  label: string
  labelAr: string
  description: string
  color: string
  sortOrder: string
  isDefault: boolean
  isActive: boolean
}

const EMPTY_VALUE: ValueForm = {
  code: '',
  label: '',
  labelAr: '',
  description: '',
  color: '',
  sortOrder: '',
  isDefault: false,
  isActive: true,
}

function toNullable(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function toOptionalInt(value: string): number | undefined {
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined
}

export function PlatformLookupsWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const canView = canPlatform(['platform.lookup_view'])
  const canManage = canPlatform(['platform.lookup_manage'])

  const [moduleKey, setModuleKey] = React.useState('')
  const [search, setSearch] = React.useState('')
  const [selected, setSelected] = React.useState<PlatLookupTypeRow | null>(null)

  const summary = usePlatLookupSummary()
  const types = usePlatLookupTypes({
    moduleKey: moduleKey || undefined,
    search: search || undefined,
  })
  const values = usePlatLookupValues(selected?.id ?? null)
  const { upsertValue, deleteValue } = usePlatLookupMutations()

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [form, setForm] = React.useState<ValueForm>(EMPTY_VALUE)
  const [formError, setFormError] = React.useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = React.useState<PlatLookupValueRow | null>(null)

  if (!canView) {
    return (
      <WorkspacePage
        eyebrow="Platform"
        title="Lookup catalog"
        description="Global reference lists shared by every workspace."
        metrics={[]}
      >
        <WorkspaceEmptyState
          title="Permission required"
          description="You need the platform lookup viewer permission to open this screen."
        />
      </WorkspacePage>
    )
  }

  const openCreate = () => {
    setForm(EMPTY_VALUE)
    setFormError(null)
    setDialogOpen(true)
  }

  const openEdit = (row: PlatLookupValueRow) => {
    setForm({
      id: row.id,
      code: row.code,
      label: row.label,
      labelAr: row.labelAr ?? '',
      description: row.description ?? '',
      color: row.color ?? '',
      sortOrder: String(row.sortOrder),
      isDefault: row.isDefault,
      isActive: row.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }

  const submit = async () => {
    if (!selected) return
    setFormError(null)

    try {
      await upsertValue.mutateAsync({
        id: form.id,
        typeId: selected.id,
        code: form.code,
        label: form.label,
        labelAr: toNullable(form.labelAr),
        description: toNullable(form.description),
        color: toNullable(form.color),
        sortOrder: toOptionalInt(form.sortOrder),
        isDefault: form.isDefault,
        isActive: form.isActive,
      })
      notifySuccess(form.id ? 'Value updated' : 'Value added')
      setDialogOpen(false)
    } catch (error) {
      setFormError(errorMessage(error))
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    try {
      await deleteValue.mutateAsync(pendingDelete.id)
      notifySuccess('Value removed')
    } catch (error) {
      notifyError(error, 'Could not remove value')
    } finally {
      setPendingDelete(null)
    }
  }

  const typeColumns: Array<DataTableColumn<PlatLookupTypeRow>> = [
    {
      id: 'name',
      header: 'List',
      alwaysVisible: true,
      sortValue: (row) => row.name,
      exportValue: (row) => row.name,
      cell: (row) => (
        <span className="flex flex-col">
          <span className="font-medium">{row.name}</span>
          <span className="font-mono text-[0.7rem] text-muted-foreground">{row.code}</span>
        </span>
      ),
    },
    {
      id: 'module',
      header: 'Module',
      sortValue: (row) => row.moduleKey,
      exportValue: (row) => row.moduleKey,
      cell: (row) => row.moduleKey,
    },
    {
      id: 'kind',
      header: 'Kind',
      exportValue: (row) => row.sourceKind,
      cell: (row) => (
        <span className="flex items-center gap-2">
          <SourceBadge sourceKind={row.sourceKind} />
          {row.sourceRef ? (
            <span className="font-mono text-[0.68rem] text-muted-foreground">
              {row.sourceRef}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: 'values',
      header: 'Values',
      align: 'end',
      sortValue: (row) => row.valueCount,
      exportValue: (row) => row.valueCount,
      cell: (row) => <span className="tabular-nums">{row.valueCount}</span>,
    },
  ]

  const valueColumns: Array<DataTableColumn<PlatLookupValueRow>> = [
    {
      id: 'label',
      header: 'Label',
      alwaysVisible: true,
      sortValue: (row) => row.label,
      exportValue: (row) => row.label,
      cell: (row) => <span className="font-medium">{row.label}</span>,
    },
    {
      id: 'labelAr',
      header: 'Arabic',
      exportValue: (row) => row.labelAr ?? '',
      cell: (row) => (
        <span dir="rtl" className={row.labelAr ? '' : 'text-muted-foreground'}>
          {row.labelAr ?? 'Not translated'}
        </span>
      ),
    },
    {
      id: 'code',
      header: 'Code',
      sortValue: (row) => row.code,
      exportValue: (row) => row.code,
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'order',
      header: 'Order',
      align: 'end',
      sortValue: (row) => row.sortOrder,
      exportValue: (row) => row.sortOrder,
      cell: (row) => <span className="tabular-nums">{row.sortOrder}</span>,
    },
    {
      id: 'status',
      header: 'Status',
      exportValue: (row) => (row.isActive ? 'active' : 'inactive'),
      cell: (row) => (
        <span className="flex gap-1.5">
          {row.isDefault ? <Badge variant="secondary">Default</Badge> : null}
          {!row.isActive ? <Badge variant="outline">Inactive</Badge> : null}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <span className="flex justify-end gap-1.5">
            <Button size="sm" variant="outline" onClick={() => openEdit(row)}>
              Edit
            </Button>
            {/* A locked type's members mirror a Prisma enum: deleting a label
                row would leave stored values unlabelled, so only OPEN lists
                allow removal. */}
            {selected?.sourceKind === 'generic' ? (
              <Button size="sm" variant="destructive" onClick={() => setPendingDelete(row)}>
                Delete
              </Button>
            ) : null}
          </span>
        ) : null,
    },
  ]

  const untranslated = (values.data ?? []).filter((row) => !row.labelAr).length

  return (
    <WorkspacePage
      eyebrow="Platform"
      title="Lookup catalog"
      description="The global reference lists every workspace inherits. Editing a label or translation here changes it for all tenants that have not overridden it."
      metrics={[
        {
          label: 'Lists',
          value: summary.isLoading ? '—' : String(summary.data?.types ?? 0),
          hint: 'Global reference lists',
          tone: 'red',
        },
        {
          label: 'System values',
          value: summary.isLoading ? '—' : String(summary.data?.values ?? 0),
          hint: 'Rows every workspace inherits',
          tone: 'accent',
        },
        {
          label: 'Tenant changes',
          value: summary.isLoading
            ? '—'
            : String((summary.data?.overrides ?? 0) + (summary.data?.tenantValues ?? 0)),
          hint: 'Overrides and workspace-added values',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Catalog"
        title="Reference lists"
        description="Select a list to edit its values, labels and translations."
      >
        <DataTable
          columns={typeColumns}
          rows={types.data ?? []}
          rowKey={(row) => row.id}
          isLoading={types.isLoading}
          isError={types.isError}
          errorMessage="Could not load the global catalog."
          emptyTitle="No lists match"
          emptyDescription="Try a different module or search term."
          onRowClick={setSelected}
          pageSize={15}
          enableColumnVisibility
          exportFileName="platform-lookup-types"
          toolbarChildren={
            <FilterBar>
              <FilterSelect
                label="Module"
                value={moduleKey}
                onChange={setModuleKey}
                includeAll
                allLabel="All modules"
                options={LOOKUP_MODULE_KEYS.map((key) => ({ value: key, label: key }))}
              />
              <FilterSearch value={search} onChange={setSearch} placeholder="Search lists…" />
            </FilterBar>
          }
        />
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Values"
        title={selected ? selected.name : 'Select a list'}
        description={
          selected
            ? selected.sourceKind === 'enum'
              ? 'This list mirrors an application enum. Labels, translations, colours and order are editable; membership is not.'
              : selected.sourceKind === 'generic'
                ? 'Values you add here become the default set every workspace starts from.'
                : 'This list reads from another table. Presentation is editable here; the values themselves live in their owning module.'
            : 'Choose a list above to edit its values.'
        }
      >
        {!selected ? (
          <WorkspaceEmptyState
            title="Nothing selected"
            description="Pick a list from the catalog to review its values."
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {untranslated > 0
                  ? `${untranslated} value${untranslated === 1 ? '' : 's'} still without an Arabic label.`
                  : 'Every value is translated.'}
              </p>
              {canManage && selected.sourceKind === 'generic' ? (
                <Button onClick={openCreate}>Add value</Button>
              ) : null}
            </div>
            <DataTable
              columns={valueColumns}
              rows={values.data ?? []}
              rowKey={(row) => row.id}
              isLoading={values.isLoading}
              isError={values.isError}
              emptyTitle="No values"
              emptyDescription="This list has no system values yet."
              pageSize={25}
              enableColumnVisibility
              exportFileName={`platform-lookup-${selected.code.replace('.', '-')}`}
            />
          </div>
        )}
      </WorkspacePanel>

      <DrawerForm
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={form.id ? 'Edit global value' : 'New global value'}
        description="Changes apply to every workspace that has not customised this value."
        onSubmit={submit}
        isPending={upsertValue.isPending}
        error={formError}
        submitLabel={form.id ? 'Save changes' : 'Add value'}
      >
        <div className="flex flex-col gap-4">
          <ErrorNote error={formError} />
          <FieldGrid>
            <Field label="Code" required hint="Must match the value stored in the database.">
              <input
                className={inputClassName}
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value })}
                disabled={Boolean(form.id)}
                required
              />
            </Field>
            <Field label="Sort order">
              <input
                className={inputClassName}
                type="number"
                min={0}
                value={form.sortOrder}
                onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
              />
            </Field>
            <Field label="Label" required>
              <input
                className={inputClassName}
                value={form.label}
                onChange={(event) => setForm({ ...form, label: event.target.value })}
                required
              />
            </Field>
            <Field label="Arabic label">
              <input
                className={inputClassName}
                dir="rtl"
                value={form.labelAr}
                onChange={(event) => setForm({ ...form, labelAr: event.target.value })}
              />
            </Field>
            <Field label="Colour">
              <input
                className={inputClassName}
                placeholder="#e60023"
                value={form.color}
                onChange={(event) => setForm({ ...form, color: event.target.value })}
              />
            </Field>
            <Field label="Description" span={2}>
              <textarea
                className={`${inputClassName} h-20 py-2`}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
          </FieldGrid>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(event) => setForm({ ...form, isDefault: event.target.checked })}
              />
              Preselect by default
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
              />
              Active
            </label>
          </div>
        </div>
      </DrawerForm>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null)
        }}
        title="Remove this global value?"
        description="It disappears from every workspace that has not added its own copy."
        confirmLabel="Remove"
        tone="destructive"
        isPending={deleteValue.isPending}
        onConfirm={confirmDelete}
      />
    </WorkspacePage>
  )
}
