'use client'

import * as React from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { DataTable } from '#/components/data/data-table'
import { DrawerForm } from '#/components/forms/drawer-form'
import { FilterBar, FilterSearch } from '#/components/data/filter-bar'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import { CountrySelect } from '#/components/data/lookup-select'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  ErrorNote,
  Field,
  FieldGrid,
  PermissionRequired,
  errorMessage,
  inputClassName,
} from '#/features/lookups/lookup-ui'
import { useAreas, useCities, useStates } from '#/features/lookups/use-geo'
import { useGeoAdminMutations } from '#/features/lookups/use-lookup-admin'
import { useTenantOrganization } from '#/features/lookups/use-organization'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'
import type { DataTableColumn } from '#/components/data/data-table'
import type { GeoOption } from '#/features/lookups/lookup-types'

// Country → state → city → area, where the area row carries the commercial
// delivery-zone fields. This is the screen that lets a tenant add "Zone 7,
// 25 EGP, 40 minutes" without a deploy.

type Level = 'state' | 'city' | 'area'

interface GeoFormState {
  code: string
  name: string
  nameAr: string
  type: string
  postalCode: string
  deliveryFee: string
  minOrderAmount: string
  etaMinutes: string
  isDeliverable: boolean
  isActive: boolean
}

const EMPTY_FORM: GeoFormState = {
  code: '',
  name: '',
  nameAr: '',
  type: '',
  postalCode: '',
  deliveryFee: '',
  minOrderAmount: '',
  etaMinutes: '',
  isDeliverable: true,
  isActive: true,
}

function toNullable(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function toNullableNumber(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed === '') return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

const LEVEL_LABEL: Record<Level, string> = {
  state: 'state / governorate',
  city: 'city',
  area: 'area',
}

export function GeographyWorkspace() {
  const { can } = usePermissions()
  const canView = can(['lookup.view'])
  const canManage = can(['lookup.geo_manage'])

  const organization = useTenantOrganization()
  const [countryCode, setCountryCode] = React.useState<string | null>(null)
  const [stateId, setStateId] = React.useState<string | null>(null)
  const [cityId, setCityId] = React.useState<string | null>(null)
  const [citySearch, setCitySearch] = React.useState('')

  // Default to the workspace's own country rather than making the user pick it
  // every time they open the screen.
  React.useEffect(() => {
    if (!countryCode && organization.data?.country) {
      setCountryCode(organization.data.country)
    }
  }, [countryCode, organization.data?.country])

  const states = useStates(countryCode)
  const cities = useCities(stateId, { countryCode, search: citySearch || undefined })
  const areas = useAreas(cityId)

  const mutations = useGeoAdminMutations()

  const [dialogLevel, setDialogLevel] = React.useState<Level | null>(null)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [form, setForm] = React.useState<GeoFormState>(EMPTY_FORM)
  const [formError, setFormError] = React.useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = React.useState<
    { level: Level; row: GeoOption } | null
  >(null)

  if (!canView) {
    return (
      <WorkspacePage
        eyebrow="Settings"
        title="Geography & zones"
        description="Countries, cities and the delivery areas your workspace serves."
        metrics={[]}
      >
        <PermissionRequired what="workspace geography" />
      </WorkspacePage>
    )
  }

  const openCreate = (level: Level) => {
    setDialogLevel(level)
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormError(null)
  }

  const openEdit = (level: Level, row: GeoOption) => {
    setDialogLevel(level)
    setEditingId(row.id)
    setForm({
      code: row.code,
      name: row.label,
      nameAr: row.labelAr ?? '',
      type: row.type ?? '',
      postalCode: '',
      deliveryFee: row.deliveryFee ?? '',
      minOrderAmount: row.minOrderAmount ?? '',
      etaMinutes: row.etaMinutes === null || row.etaMinutes === undefined ? '' : String(row.etaMinutes),
      isDeliverable: row.isDeliverable ?? true,
      isActive: true,
    })
    setFormError(null)
  }

  const closeDialog = () => {
    setDialogLevel(null)
    setEditingId(null)
    setFormError(null)
  }

  const submit = async () => {
    if (!dialogLevel) return
    setFormError(null)
    const code = form.code.trim() || slugify(form.name)

    try {
      if (dialogLevel === 'state') {
        if (!countryCode) throw new Error('Select a country first.')
        const input = {
          countryCode,
          code,
          name: form.name,
          nameAr: toNullable(form.nameAr),
          type: toNullable(form.type),
          isActive: form.isActive,
        }
        if (editingId) {
          await mutations.updateState.mutateAsync({ id: editingId, input })
        } else {
          await mutations.createState.mutateAsync({ input })
        }
      } else if (dialogLevel === 'city') {
        if (!countryCode) throw new Error('Select a country first.')
        const input = {
          countryCode,
          stateId,
          code,
          name: form.name,
          nameAr: toNullable(form.nameAr),
          postalCode: toNullable(form.postalCode),
          isActive: form.isActive,
        }
        if (editingId) {
          await mutations.updateCity.mutateAsync({ id: editingId, input })
        } else {
          await mutations.createCity.mutateAsync({ input })
        }
      } else {
        if (!cityId) throw new Error('Select a city first.')
        const input = {
          cityId,
          code,
          name: form.name,
          nameAr: toNullable(form.nameAr),
          postalCode: toNullable(form.postalCode),
          deliveryFee: toNullableNumber(form.deliveryFee),
          minOrderAmount: toNullableNumber(form.minOrderAmount),
          etaMinutes: toNullableNumber(form.etaMinutes),
          isDeliverable: form.isDeliverable,
          isActive: form.isActive,
        }
        if (editingId) {
          await mutations.updateArea.mutateAsync({ id: editingId, input })
        } else {
          await mutations.createArea.mutateAsync({ input })
        }
      }

      notifySuccess(editingId ? 'Saved' : `Added ${LEVEL_LABEL[dialogLevel]}`)
      closeDialog()
    } catch (error) {
      setFormError(errorMessage(error))
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    const { level, row } = pendingDelete
    try {
      if (level === 'state') await mutations.deleteState.mutateAsync({ id: row.id })
      else if (level === 'city') await mutations.deleteCity.mutateAsync({ id: row.id })
      else await mutations.deleteArea.mutateAsync({ id: row.id })
      notifySuccess('Removed')
      if (level === 'state' && stateId === row.id) setStateId(null)
      if (level === 'city' && cityId === row.id) setCityId(null)
    } catch (error) {
      notifyError(error, 'Could not remove')
    } finally {
      setPendingDelete(null)
    }
  }

  // System rows come from the seeded ISO/curated set and belong to every
  // workspace — a tenant may hide them from pickers but not delete them.
  const nameColumn = (level: Level): DataTableColumn<GeoOption> => ({
    id: 'name',
    header: 'Name',
    alwaysVisible: true,
    sortValue: (row) => row.label,
    exportValue: (row) => row.label,
    cell: (row) => (
      <span className="flex flex-col">
        <span className="font-medium">{row.label}</span>
        {row.labelAr ? (
          <span dir="rtl" className="text-xs text-muted-foreground">
            {row.labelAr}
          </span>
        ) : null}
      </span>
    ),
  })

  const originColumn: DataTableColumn<GeoOption> = {
    id: 'origin',
    header: 'Origin',
    exportValue: (row) => (row.isSystem ? 'system' : 'workspace'),
    cell: (row) =>
      row.isSystem ? (
        <Badge variant="outline" className="text-muted-foreground">
          System
        </Badge>
      ) : (
        <Badge variant="outline" className="border-primary/40 text-primary">
          Workspace
        </Badge>
      ),
  }

  const actionsColumn = (level: Level): DataTableColumn<GeoOption> => ({
    id: 'actions',
    header: '',
    align: 'end',
    alwaysVisible: true,
    cell: (row) =>
      canManage && !row.isSystem ? (
        <span className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" onClick={() => openEdit(level, row)}>
            Edit
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => setPendingDelete({ level, row })}
          >
            Delete
          </Button>
        </span>
      ) : null,
  })

  const stateColumns: Array<DataTableColumn<GeoOption>> = [
    nameColumn('state'),
    {
      id: 'type',
      header: 'Type',
      exportValue: (row) => row.type ?? '',
      cell: (row) => <span className="text-muted-foreground">{row.type ?? '—'}</span>,
    },
    originColumn,
    actionsColumn('state'),
  ]

  const cityColumns: Array<DataTableColumn<GeoOption>> = [
    nameColumn('city'),
    originColumn,
    actionsColumn('city'),
  ]

  const areaColumns: Array<DataTableColumn<GeoOption>> = [
    nameColumn('area'),
    {
      id: 'fee',
      header: 'Delivery fee',
      align: 'end',
      sortValue: (row) => Number(row.deliveryFee ?? 0),
      exportValue: (row) => row.deliveryFee ?? '',
      cell: (row) => (
        <span className="tabular-nums">{row.deliveryFee ?? '—'}</span>
      ),
    },
    {
      id: 'minOrder',
      header: 'Min. order',
      align: 'end',
      defaultHidden: true,
      exportValue: (row) => row.minOrderAmount ?? '',
      cell: (row) => (
        <span className="tabular-nums">{row.minOrderAmount ?? '—'}</span>
      ),
    },
    {
      id: 'eta',
      header: 'ETA',
      align: 'end',
      sortValue: (row) => row.etaMinutes ?? 0,
      exportValue: (row) => row.etaMinutes ?? '',
      cell: (row) => (
        <span className="tabular-nums">
          {row.etaMinutes ? `${row.etaMinutes} min` : '—'}
        </span>
      ),
    },
    {
      id: 'deliverable',
      header: 'Delivers',
      exportValue: (row) => (row.isDeliverable ? 'yes' : 'no'),
      cell: (row) =>
        row.isDeliverable === false ? (
          <Badge variant="outline">No delivery</Badge>
        ) : (
          <Badge variant="secondary">Yes</Badge>
        ),
    },
    originColumn,
    actionsColumn('area'),
  ]

  const deliverableAreas = areas.options.filter((row) => row.isDeliverable !== false).length

  return (
    <WorkspacePage
      eyebrow="Settings"
      title="Geography & zones"
      description="States, cities and delivery areas. Areas carry the fee, minimum order and ETA that your delivery and shipping screens read."
      metrics={[
        {
          label: 'States',
          value: countryCode ? String(states.options.length) : '—',
          hint: countryCode ? `In ${countryCode}` : 'Pick a country',
          tone: 'red',
        },
        {
          label: 'Cities',
          value: stateId || countryCode ? String(cities.options.length) : '—',
          hint: citySearch ? 'Matching your search' : 'In the current selection',
          tone: 'accent',
        },
        {
          label: 'Delivery areas',
          value: cityId ? String(deliverableAreas) : '—',
          hint: cityId ? `${areas.options.length} total` : 'Pick a city',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Step 1"
        title="States & governorates"
        description="Choose a country, then drill down. Workspace rows are yours to edit; system rows ship with the app."
      >
        <div className="flex flex-col gap-4">
          <div className="max-w-sm">
            <Field label="Country">
              <CountrySelect
                value={countryCode}
                onChange={(code) => {
                  setCountryCode(code)
                  setStateId(null)
                  setCityId(null)
                }}
              />
            </Field>
          </div>

          {!countryCode ? (
            <WorkspaceEmptyState
              title="Pick a country"
              description="States, cities and areas are listed per country."
            />
          ) : (
            <>
              {canManage ? (
                <div className="flex justify-end">
                  <Button variant="outline" onClick={() => openCreate('state')}>
                    Add state
                  </Button>
                </div>
              ) : null}
              <DataTable
                columns={stateColumns}
                rows={states.options}
                rowKey={(row) => row.id}
                isLoading={states.isLoading}
                isError={states.isError}
                emptyTitle="No states yet"
                emptyDescription="Add one, or import a full set from the platform geography screen."
                onRowClick={(row) => {
                  setStateId(row.id)
                  setCityId(null)
                }}
                pageSize={15}
                exportFileName={`geo-states-${countryCode}`}
              />
            </>
          )}
        </div>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Step 2"
        title="Cities"
        description="Cities belong to a state where one exists, and to the country otherwise."
      >
        {!countryCode ? (
          <WorkspaceEmptyState title="Pick a country first" description="Then choose a state." />
        ) : (
          <div className="flex flex-col gap-4">
            <FilterBar>
              <FilterSearch
                value={citySearch}
                onChange={setCitySearch}
                placeholder="Search cities…"
              />
              {canManage ? (
                <Button variant="outline" onClick={() => openCreate('city')}>
                  Add city
                </Button>
              ) : null}
            </FilterBar>
            <DataTable
              columns={cityColumns}
              rows={cities.options}
              rowKey={(row) => row.id}
              isLoading={cities.isLoading}
              isError={cities.isError}
              emptyTitle="No cities"
              emptyDescription="Select a state above, search, or add a city."
              onRowClick={(row) => setCityId(row.id)}
              pageSize={15}
              exportFileName="geo-cities"
            />
          </div>
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Step 3"
        title="Delivery areas"
        description="Districts and zones inside a city, with the fee, minimum order and ETA used by delivery pricing."
      >
        {!cityId ? (
          <WorkspaceEmptyState
            title="Pick a city"
            description="Choose a city above to manage its delivery areas."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {canManage ? (
              <div className="flex justify-end">
                <Button onClick={() => openCreate('area')}>Add area</Button>
              </div>
            ) : null}
            <DataTable
              columns={areaColumns}
              rows={areas.options}
              rowKey={(row) => row.id}
              isLoading={areas.isLoading}
              isError={areas.isError}
              emptyTitle="No areas yet"
              emptyDescription="Add the first delivery zone for this city."
              emptyChildren={
                canManage ? <Button onClick={() => openCreate('area')}>Add area</Button> : null
              }
              pageSize={20}
              enableColumnVisibility
              exportFileName="geo-areas"
            />
          </div>
        )}
      </WorkspacePanel>

      <DrawerForm
        open={dialogLevel !== null}
        onOpenChange={(next) => {
          if (!next) closeDialog()
        }}
        title={`${editingId ? 'Edit' : 'New'} ${dialogLevel ? LEVEL_LABEL[dialogLevel] : ''}`}
        description="Workspace rows sit alongside the system set and only apply to this workspace."
        onSubmit={submit}
        isPending={
          mutations.createArea.isPending ||
          mutations.updateArea.isPending ||
          mutations.createCity.isPending ||
          mutations.updateCity.isPending ||
          mutations.createState.isPending ||
          mutations.updateState.isPending
        }
        error={formError}
        submitLabel={editingId ? 'Save changes' : 'Add'}
      >
        <div className="flex flex-col gap-4">
          <ErrorNote error={formError} />
          <FieldGrid>
            <Field label="Name" required>
              <input
                className={inputClassName}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
              />
            </Field>
            <Field label="Arabic name">
              <input
                className={inputClassName}
                dir="rtl"
                value={form.nameAr}
                onChange={(event) => setForm({ ...form, nameAr: event.target.value })}
              />
            </Field>
            <Field label="Code" hint="Left blank, a code is derived from the name.">
              <input
                className={inputClassName}
                value={form.code}
                placeholder={slugify(form.name) || 'auto'}
                onChange={(event) => setForm({ ...form, code: event.target.value })}
                disabled={Boolean(editingId)}
              />
            </Field>

            {dialogLevel === 'state' ? (
              <Field label="Type" hint="Governorate, emirate, region, province…">
                <input
                  className={inputClassName}
                  value={form.type}
                  onChange={(event) => setForm({ ...form, type: event.target.value })}
                />
              </Field>
            ) : null}

            {dialogLevel !== 'state' ? (
              <Field label="Postal code">
                <input
                  className={inputClassName}
                  value={form.postalCode}
                  onChange={(event) => setForm({ ...form, postalCode: event.target.value })}
                />
              </Field>
            ) : null}

            {dialogLevel === 'area' ? (
              <>
                <Field label="Delivery fee">
                  <input
                    className={inputClassName}
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.deliveryFee}
                    onChange={(event) => setForm({ ...form, deliveryFee: event.target.value })}
                  />
                </Field>
                <Field label="Minimum order">
                  <input
                    className={inputClassName}
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.minOrderAmount}
                    onChange={(event) =>
                      setForm({ ...form, minOrderAmount: event.target.value })
                    }
                  />
                </Field>
                <Field label="ETA (minutes)">
                  <input
                    className={inputClassName}
                    type="number"
                    min={0}
                    value={form.etaMinutes}
                    onChange={(event) => setForm({ ...form, etaMinutes: event.target.value })}
                  />
                </Field>
              </>
            ) : null}
          </FieldGrid>

          <div className="flex flex-wrap gap-6">
            {dialogLevel === 'area' ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isDeliverable}
                  onChange={(event) =>
                    setForm({ ...form, isDeliverable: event.target.checked })
                  }
                />
                We deliver here
              </label>
            ) : null}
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
        title="Remove this location?"
        description="Anything nested inside it is removed too. Records that reference it keep their stored value."
        confirmLabel="Remove"
        tone="destructive"
        onConfirm={confirmDelete}
      />
    </WorkspacePage>
  )
}
