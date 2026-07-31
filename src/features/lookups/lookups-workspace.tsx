'use client'

import * as React from 'react'
import { Button } from '#/components/ui/button'
import { DataTable } from '#/components/data/data-table'
import { FilterBar, FilterSearch, FilterSelect } from '#/components/data/filter-bar'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  EMPTY_VALUE_FORM,
  LookupOverrideDialog,
  LookupValueDialog,
  LookupValueTable,
  PermissionRequired,
  SourceBadge,
  errorMessage,
  toOverrideForm,
  toValueForm,
} from '#/features/lookups/lookup-ui'
import { useLookup } from '#/features/lookups/use-lookup'
import {
  useLookupAdminMutations,
  useLookupCatalog,
} from '#/features/lookups/use-lookup-admin'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'
import type { DataTableColumn } from '#/components/data/data-table'
import type {
  LookupValueFormState,
  OverrideFormState,
} from '#/features/lookups/lookup-ui'
import type { LookupModuleKey } from '#/features/lookups/lookup-catalog'
import type { LookupOption } from '#/features/lookups/lookup-types'

// Tenant reference-data screen: pick a list, then add workspace values, or
// rename / recolour / reorder / hide the seeded ones.
//
// The two panels are deliberately on one page — the type list is meaningless
// without seeing what is inside it, and a master-detail route would double the
// number of requests for what is near-static data.

const MODULE_LABELS: Record<string, string> = {
  org: 'Organization',
  party: 'People',
  address: 'Addresses',
  product: 'Products',
  inventory: 'Inventory',
  sales: 'Sales',
  pos: 'Point of Sale',
  purchase: 'Purchasing',
  finance: 'Finance',
  crm: 'CRM',
  hr: 'HR',
  restaurant: 'Restaurant',
  school: 'School',
  logistics: 'Logistics',
  platform: 'Platform',
  system: 'System',
}

type CatalogRow = NonNullable<ReturnType<typeof useLookupCatalog>['data']>[number]

const OVERRIDE_DEFAULTS: OverrideFormState = {
  labelOverride: '',
  labelArOverride: '',
  colorOverride: '',
  sortOrderOverride: '',
  isFavorite: false,
  isHidden: false,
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

export function LookupsWorkspace() {
  const { can } = usePermissions()
  const canView = can(['lookup.view'])
  const canManage = can(['lookup.manage'])
  const canOverride = can(['lookup.override'])

  const [moduleKey, setModuleKey] = React.useState('')
  const [search, setSearch] = React.useState('')
  const [selectedCode, setSelectedCode] = React.useState<string | null>(null)

  const catalog = useLookupCatalog({
    moduleKey: (moduleKey || undefined) as LookupModuleKey | undefined,
    search: search || undefined,
  })
  const rows = React.useMemo(() => catalog.data ?? [], [catalog.data])

  // Keep a selection alive across filter changes when it is still visible.
  const selected = rows.find((row) => row.code === selectedCode) ?? null

  // Admin view: hidden and inactive rows are listed with a badge so they can be
  // brought back. Pickers never pass these flags.
  const values = useLookup(selectedCode ?? '', {
    includeHidden: true,
    includeInactive: true,
    enabled: Boolean(selectedCode),
  })

  const {
    createValue,
    updateValue,
    deleteValue,
    setOverride,
    clearOverride,
  } = useLookupAdminMutations()

  const [valueDialogOpen, setValueDialogOpen] = React.useState(false)
  const [editingValueId, setEditingValueId] = React.useState<string | null>(null)
  const [valueForm, setValueForm] = React.useState<LookupValueFormState>(EMPTY_VALUE_FORM)
  const [valueError, setValueError] = React.useState<string | null>(null)

  const [overrideTarget, setOverrideTarget] = React.useState<LookupOption | null>(null)
  const [overrideForm, setOverrideForm] = React.useState<OverrideFormState>(OVERRIDE_DEFAULTS)
  const [overrideError, setOverrideError] = React.useState<string | null>(null)

  const [pendingDelete, setPendingDelete] = React.useState<LookupOption | null>(null)

  if (!canView) {
    return (
      <WorkspacePage
        eyebrow="Settings"
        title="Lookups & reference data"
        description="Central catalog of every option list in the workspace."
        metrics={[]}
      >
        <PermissionRequired what="workspace reference data" />
      </WorkspacePage>
    )
  }

  const openCreate = () => {
    setEditingValueId(null)
    setValueForm(EMPTY_VALUE_FORM)
    setValueError(null)
    setValueDialogOpen(true)
  }

  const openEdit = (option: LookupOption) => {
    setEditingValueId(option.id)
    setValueForm(toValueForm(option))
    setValueError(null)
    setValueDialogOpen(true)
  }

  const submitValue = async () => {
    if (!selectedCode) return
    setValueError(null)

    try {
      const shared = {
        label: valueForm.label,
        labelAr: toNullable(valueForm.labelAr),
        description: toNullable(valueForm.description),
        color: toNullable(valueForm.color),
        sortOrder: toOptionalInt(valueForm.sortOrder),
        isDefault: valueForm.isDefault,
        isActive: valueForm.isActive,
      }

      if (editingValueId) {
        await updateValue.mutateAsync({ id: editingValueId, input: shared })
        notifySuccess('Value updated')
      } else {
        await createValue.mutateAsync({
          input: { typeCode: selectedCode, code: valueForm.code, ...shared },
        })
        notifySuccess('Value added')
      }
      setValueDialogOpen(false)
    } catch (error) {
      setValueError(errorMessage(error))
    }
  }

  const openCustomise = (option: LookupOption) => {
    setOverrideTarget(option)
    setOverrideForm(toOverrideForm(option))
    setOverrideError(null)
  }

  const submitOverride = async () => {
    if (!selectedCode || !overrideTarget) return
    setOverrideError(null)

    try {
      await setOverride.mutateAsync({
        input: {
          typeCode: selectedCode,
          targetId: overrideTarget.id,
          labelOverride: toNullable(overrideForm.labelOverride),
          labelArOverride: toNullable(overrideForm.labelArOverride),
          colorOverride: toNullable(overrideForm.colorOverride),
          sortOrderOverride: toOptionalInt(overrideForm.sortOrderOverride) ?? null,
          isFavorite: overrideForm.isFavorite,
          isHidden: overrideForm.isHidden,
        },
      })
      notifySuccess('Customisation saved')
      setOverrideTarget(null)
    } catch (error) {
      setOverrideError(errorMessage(error))
    }
  }

  // Hide/show is the one override common enough to deserve a one-click action
  // rather than a trip through the drawer.
  const toggleHidden = async (option: LookupOption) => {
    if (!selectedCode) return
    try {
      await setOverride.mutateAsync({
        input: { typeCode: selectedCode, targetId: option.id, isHidden: !option.isHidden },
      })
      notifySuccess(option.isHidden ? 'Value shown' : 'Value hidden')
    } catch (error) {
      notifyError(error, 'Could not update visibility')
    }
  }

  const resetOverride = async (option: LookupOption) => {
    if (!selectedCode) return
    try {
      await clearOverride.mutateAsync({
        input: { typeCode: selectedCode, targetId: option.id },
      })
      notifySuccess('Reset to the system default')
    } catch (error) {
      notifyError(error, 'Could not reset value')
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    try {
      await deleteValue.mutateAsync({ id: pendingDelete.id })
      notifySuccess('Value removed')
    } catch (error) {
      notifyError(error, 'Could not remove value')
    } finally {
      setPendingDelete(null)
    }
  }

  const catalogColumns: Array<DataTableColumn<CatalogRow>> = [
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
      cell: (row) => MODULE_LABELS[row.moduleKey] ?? row.moduleKey,
    },
    {
      id: 'kind',
      header: 'Kind',
      exportValue: (row) => row.sourceKind,
      cell: (row) => <SourceBadge sourceKind={row.sourceKind} />,
    },
    {
      id: 'values',
      header: 'Values',
      align: 'end',
      sortValue: (row) => row.valueCount,
      exportValue: (row) => row.valueCount,
      cell: (row) => <span className="tabular-nums">{row.valueCount}</span>,
    },
    {
      id: 'customised',
      header: 'Customised',
      align: 'end',
      sortValue: (row) => row.overrideCount + row.tenantValueCount,
      exportValue: (row) => row.overrideCount + row.tenantValueCount,
      cell: (row) => (
        <span className="tabular-nums text-muted-foreground">
          {row.overrideCount + row.tenantValueCount || '—'}
        </span>
      ),
    },
  ]

  const totalValues = rows.reduce((sum, row) => sum + row.valueCount, 0)
  const totalCustomised = rows.reduce(
    (sum, row) => sum + row.overrideCount + row.tenantValueCount,
    0,
  )
  const openLists = rows.filter((row) => row.allowTenantValues).length

  const canAddToSelected = Boolean(
    canManage && selected?.allowTenantValues && selectedCode,
  )

  return (
    <WorkspacePage
      eyebrow="Settings"
      title="Lookups & reference data"
      description="Every option list in the workspace, in one place. Add your own values, translate them, reorder them, or hide the ones you do not use."
      metrics={[
        {
          label: 'Lists',
          value: catalog.isLoading ? '—' : String(rows.length),
          hint: `${openLists} accept your own values`,
          tone: 'red',
        },
        {
          label: 'Values',
          value: catalog.isLoading ? '—' : String(totalValues),
          hint: 'Across every visible list',
          tone: 'accent',
        },
        {
          label: 'Customised',
          value: catalog.isLoading ? '—' : String(totalCustomised),
          hint: 'Added or changed by this workspace',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Catalog"
        title="Reference lists"
        description="Pick a list to see and edit its values. “Locked” lists come from the application itself — you can still translate, reorder and hide their values."
      >
        <DataTable
          columns={catalogColumns}
          rows={rows}
          rowKey={(row) => row.code}
          isLoading={catalog.isLoading}
          isError={catalog.isError}
          errorMessage="Could not load the reference catalog."
          emptyTitle="No lists match"
          emptyDescription="Try a different module or search term."
          onRowClick={(row) => setSelectedCode(row.code)}
          pageSize={15}
          enableColumnVisibility
          exportFileName="lookup-catalog"
          toolbarChildren={
            <FilterBar>
              <FilterSelect
                label="Module"
                value={moduleKey}
                onChange={setModuleKey}
                includeAll
                allLabel="All modules"
                options={Object.entries(MODULE_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
              <FilterSearch
                value={search}
                onChange={setSearch}
                placeholder="Search lists…"
              />
            </FilterBar>
          }
        />
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Values"
        title={selected ? selected.name : 'Select a list'}
        description={
          selected
            ? (selected.description ??
              (selected.allowTenantValues
                ? 'Add your own values, or customise the ones that ship with the app.'
                : 'This list is managed by the application. You can rename, recolour, reorder and hide its values for this workspace.'))
            : 'Choose a reference list above to see its values.'
        }
      >
        {!selectedCode ? (
          <WorkspaceEmptyState
            title="Nothing selected"
            description="Pick a list from the catalog to review and edit its values."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {canAddToSelected ? (
              <div className="flex justify-end">
                <Button onClick={openCreate}>Add value</Button>
              </div>
            ) : null}
            <LookupValueTable
              options={values.options}
              isLoading={values.isLoading}
              isError={values.isError}
              canManage={canAddToSelected}
              canOverride={canOverride}
              onCreate={canAddToSelected ? openCreate : undefined}
              onEditValue={openEdit}
              onDeleteValue={setPendingDelete}
              onCustomise={openCustomise}
              onToggleHidden={toggleHidden}
              onResetOverride={resetOverride}
              exportFileName={`lookup-${selectedCode.replace('.', '-')}`}
              emptyDescription={
                selected?.allowTenantValues
                  ? 'Add the first value for this list.'
                  : 'This list has no values yet.'
              }
            />
          </div>
        )}
      </WorkspacePanel>

      <LookupValueDialog
        open={valueDialogOpen}
        onOpenChange={setValueDialogOpen}
        isEditing={Boolean(editingValueId)}
        values={valueForm}
        onChange={setValueForm}
        onSubmit={submitValue}
        isPending={createValue.isPending || updateValue.isPending}
        error={valueError}
      />

      <LookupOverrideDialog
        open={overrideTarget !== null}
        onOpenChange={(next) => {
          if (!next) setOverrideTarget(null)
        }}
        option={overrideTarget}
        values={overrideForm}
        onChange={setOverrideForm}
        onSubmit={submitOverride}
        isPending={setOverride.isPending}
        error={overrideError}
        allowRename={selected?.allowRename ?? true}
        allowHide={selected?.allowHide ?? true}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null)
        }}
        title="Remove this value?"
        description="Records that already use it keep their stored code — it simply stops appearing in pickers."
        confirmLabel="Remove"
        tone="destructive"
        isPending={deleteValue.isPending}
        onConfirm={confirmDelete}
      />
    </WorkspacePage>
  )
}
