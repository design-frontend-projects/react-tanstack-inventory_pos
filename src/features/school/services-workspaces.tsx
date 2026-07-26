'use client'

import * as React from 'react'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import type { DataTableColumn } from '#/components/data/data-table'
import { StatCard } from '#/components/data/stat-card'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  DateFilter,
  KpiRow,
  RecordDialog,
  SchoolCrudScreen,
  SchoolListScreen,
  SearchFilter,
  SelectFilter,
  StatusBadge,
  WorkspaceEmptyState,
  WorkspacePanel,
  errorMessage,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatPercent,
  nameById,
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import {
  useSchoolStaff,
  useStudents,
} from '#/features/school/use-school-people'
import {
  useBehaviorSummary,
  useBuses,
  useDisciplineRecords,
  useHealthNotes,
  useLibraryBooks,
  useLibraryIssues,
  useLibrarySummary,
  useSchoolServicesMutations,
  useServicesAnalytics,
  useTransportAssignments,
  useTransportRoutes,
  useTransportSummary,
} from '#/features/school/use-school-operations'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Optional student-service screens: transport (routes, buses, assignments),
// library (catalogue, circulation), the nurse's log, and discipline records. Each
// is gated by its own permission and can be switched off per tenant.

const TRANSPORT = ['school.transport.manage']
const LIBRARY = ['school.library.manage']
const HEALTH = ['school.health.manage']
const DISCIPLINE = ['school.discipline.manage']

// --- Transport routes + stops -----------------------------------------------

type RouteRow = NonNullable<
  ReturnType<typeof useTransportRoutes>['data']
>[number]

type RouteValues = {
  campusId: string | null
  code: string
  name: string
  directionCode: 'pickup' | 'drop' | 'both'
  distanceKm: number | null
  estimatedMinutes: number | null
  departureTime: string | null
  returnTime: string | null
  monthlyFee: number | null
  capacity: number | null
  isActive: boolean
}

export function TransportRoutesScreen() {
  const reference = useSchoolReferenceData()
  const summary = useTransportSummary()
  const query = useTransportRoutes({ includeInactive: true })
  const { createRoute, updateRoute, deleteRoute } = useSchoolServicesMutations()
  const [stopsFor, setStopsFor] = React.useState<string | null>(null)

  const rows = query.data ?? []
  const campuses = reference.data?.campuses ?? []
  const summaryRows = summary.data ?? []

  const occupancySeries = summaryRows
    .filter((row) => row.capacity !== null)
    .map((row) => ({
      route: row.name,
      assigned: row.assigned,
      capacity: row.capacity ?? 0,
    }))

  const columns: Array<DataTableColumn<RouteRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Route',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    { id: 'direction', header: 'Direction', cell: (row) => row.directionCode },
    {
      id: 'stops',
      header: 'Stops',
      align: 'end',
      cell: (row) => row.stops.length,
    },
    {
      id: 'occupancy',
      header: 'Assigned',
      align: 'end',
      cell: (row) =>
        row.capacity === null
          ? String(row.assignedCount)
          : `${row.assignedCount} / ${row.capacity}`,
    },
    {
      id: 'distance',
      header: 'Distance',
      align: 'end',
      cell: (row) =>
        row.distanceKm === null ? '—' : `${Number(row.distanceKm)} km`,
      defaultHidden: true,
    },
    {
      id: 'times',
      header: 'Times',
      cell: (row) =>
        [row.departureTime, row.returnTime].filter(Boolean).join(' / ') || '—',
    },
    {
      id: 'fee',
      header: 'Monthly fee',
      align: 'end',
      cell: (row) =>
        row.monthlyFee === null ? '—' : formatMoney(row.monthlyFee),
    },
    {
      id: 'active',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
    {
      id: 'manage',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) => (
        <Button size="xs" variant="outline" onClick={() => setStopsFor(row.id)}>
          Stops
        </Button>
      ),
    },
  ]

  const fields: Array<FormFieldSpec<RouteValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'campusId',
      label: 'Campus',
      kind: 'select',
      options: toOptions(campuses, (campus) => campus.name),
    },
    {
      key: 'directionCode',
      label: 'Direction',
      kind: 'select',
      options: [
        { value: 'pickup', label: 'Pickup only' },
        { value: 'drop', label: 'Drop only' },
        { value: 'both', label: 'Both ways' },
      ],
    },
    { key: 'distanceKm', label: 'Distance (km)', kind: 'number', min: 0 },
    {
      key: 'estimatedMinutes',
      label: 'Estimated minutes',
      kind: 'number',
      min: 0,
      max: 600,
    },
    { key: 'departureTime', label: 'Departure time', kind: 'time' },
    { key: 'returnTime', label: 'Return time', kind: 'time' },
    { key: 'monthlyFee', label: 'Monthly fee', kind: 'number', min: 0 },
    {
      key: 'capacity',
      label: 'Capacity',
      kind: 'number',
      min: 0,
      max: 200,
      hint: 'Assignments beyond capacity are rejected.',
    },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<RouteRow, RouteValues>
      eyebrow="Transport"
      title="Routes and stops."
      description="Capacity is enforced: once a route is full the next assignment is refused, and the assigned counter is kept in step whenever a student joins or leaves. A route with active riders cannot be deleted."
      entityLabel="route"
      viewPermissions={TRANSPORT}
      managePermissions={TRANSPORT}
      panelTitle="Routes"
      panelDescription="Open Stops to manage the pickup points."
      metrics={[
        {
          label: 'Routes',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Riders',
          value: formatNumber(
            summaryRows.reduce((total, row) => total + row.assigned, 0),
          ),
          hint: 'Students on transport',
          tone: 'accent',
        },
        {
          label: 'Full routes',
          value: String(
            summaryRows.filter(
              (row) => row.capacity !== null && row.assigned >= row.capacity,
            ).length,
          ),
          hint: 'At capacity',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-transport-routes"
      fields={fields}
      emptyValues={{
        campusId: campuses.at(0)?.id ?? null,
        code: '',
        name: '',
        directionCode: 'both',
        distanceKm: null,
        estimatedMinutes: null,
        departureTime: null,
        returnTime: null,
        monthlyFee: null,
        capacity: null,
        isActive: true,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        code: row.code,
        name: row.name,
        directionCode: row.directionCode as RouteValues['directionCode'],
        distanceKm: row.distanceKm === null ? null : Number(row.distanceKm),
        estimatedMinutes: row.estimatedMinutes,
        departureTime: row.departureTime,
        returnTime: row.returnTime,
        monthlyFee: row.monthlyFee === null ? null : Number(row.monthlyFee),
        capacity: row.capacity,
        isActive: row.isActive,
      })}
      onCreate={(values) => createRoute.mutateAsync({ input: values })}
      onUpdate={(id, values) => updateRoute.mutateAsync({ id, input: values })}
      onDelete={(row) => deleteRoute.mutateAsync({ id: row.id })}
      isSaving={createRoute.isPending || updateRoute.isPending}
    >
      <WorkspacePanel
        eyebrow="Occupancy"
        title="Assigned against capacity"
        description="Which routes have room left."
      >
        {occupancySeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No capacity configured"
            description="Set a capacity on a route to track occupancy."
          />
        ) : (
          <>
            <SimpleBarChart
              data={occupancySeries}
              xKey="route"
              series={[
                { key: 'assigned', label: 'Assigned' },
                { key: 'capacity', label: 'Capacity' },
              ]}
              horizontal
              height={Math.max(240, occupancySeries.length * 34)}
            />
            <KpiRow>
              {summaryRows.slice(0, 4).map((row) => (
                <StatCard
                  key={row.routeId}
                  label={row.name}
                  value={
                    row.occupancyPercent === null
                      ? String(row.assigned)
                      : formatPercent(row.occupancyPercent)
                  }
                  hint={`${row.assigned} riders${row.capacity === null ? '' : ` of ${row.capacity}`}`}
                  tone={
                    row.occupancyPercent !== null && row.occupancyPercent >= 100
                      ? 'danger'
                      : 'neutral'
                  }
                />
              ))}
            </KpiRow>
          </>
        )}
      </WorkspacePanel>

      <RouteStopsDialog
        route={rows.find((row) => row.id === stopsFor) ?? null}
        onClose={() => setStopsFor(null)}
      />
    </SchoolCrudScreen>
  )
}

type StopValues = {
  code: string
  name: string
  sequence: number
  landmark: string | null
  pickupTime: string | null
  dropTime: string | null
  monthlyFee: number | null
  isActive: boolean
}

function RouteStopsDialog({
  route,
  onClose,
}: {
  route: RouteRow | null
  onClose: () => void
}) {
  const { createStop, updateStop, deleteStop } = useSchoolServicesMutations()
  const { can } = usePermissions()
  const canManage = can(TRANSPORT)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState<StopValues>({
    code: '',
    name: '',
    sequence: 1,
    landmark: null,
    pickupTime: null,
    dropTime: null,
    monthlyFee: null,
    isActive: true,
  })

  const stops = route?.stops ?? []

  const submit = async () => {
    if (!route) return
    setError(null)
    try {
      if (editingId) {
        await updateStop.mutateAsync({ id: editingId, input: values })
        notifySuccess('Stop updated')
      } else {
        await createStop.mutateAsync({
          input: { ...values, routeId: route.id },
        })
        notifySuccess('Stop added')
      }
      setFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      open={route !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{route?.name ?? 'Route stops'}</DialogTitle>
          <DialogDescription>
            Stops run in sequence order along the route.
          </DialogDescription>
        </DialogHeader>

        {canManage ? (
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={() => {
                setEditingId(null)
                setError(null)
                setValues({
                  code: '',
                  name: '',
                  sequence: stops.length + 1,
                  landmark: null,
                  pickupTime: null,
                  dropTime: null,
                  monthlyFee: null,
                  isActive: true,
                })
                setFormOpen(true)
              }}
            >
              Add stop
            </Button>
          </div>
        ) : null}

        {stops.length === 0 ? (
          <WorkspaceEmptyState
            title="No stops yet"
            description="Add the pickup points along this route."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2">#</th>
                  <th className="py-2">Stop</th>
                  <th className="py-2">Landmark</th>
                  <th className="py-2">Pickup</th>
                  <th className="py-2">Drop</th>
                  <th className="py-2 text-right">Fee</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {stops.map((stop) => (
                  <tr key={stop.id} className="border-b border-border/60">
                    <td className="py-2">{stop.sequence}</td>
                    <td className="py-2 font-medium">{stop.name}</td>
                    <td className="py-2">{stop.landmark ?? '—'}</td>
                    <td className="py-2">{stop.pickupTime ?? '—'}</td>
                    <td className="py-2">{stop.dropTime ?? '—'}</td>
                    <td className="py-2 text-right">
                      {stop.monthlyFee === null
                        ? '—'
                        : formatMoney(stop.monthlyFee)}
                    </td>
                    <td className="py-2 text-right">
                      {canManage ? (
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => {
                              setEditingId(stop.id)
                              setError(null)
                              setValues({
                                code: stop.code,
                                name: stop.name,
                                sequence: stop.sequence,
                                landmark: stop.landmark,
                                pickupTime: stop.pickupTime,
                                dropTime: stop.dropTime,
                                monthlyFee:
                                  stop.monthlyFee === null
                                    ? null
                                    : Number(stop.monthlyFee),
                                isActive: stop.isActive,
                              })
                              setFormOpen(true)
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="xs"
                            variant="destructive"
                            onClick={() => {
                              void deleteStop
                                .mutateAsync({ id: stop.id })
                                .then(() => notifySuccess('Stop removed'))
                                .catch((caught: unknown) =>
                                  notifyError(errorMessage(caught)),
                                )
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <RecordDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          title={editingId ? 'Edit stop' : 'Add stop'}
          fields={[
            { key: 'code', label: 'Code', kind: 'text', required: true },
            { key: 'name', label: 'Name', kind: 'text', required: true },
            {
              key: 'sequence',
              label: 'Sequence',
              kind: 'number',
              min: 1,
              max: 200,
            },
            { key: 'landmark', label: 'Landmark', kind: 'text' },
            { key: 'pickupTime', label: 'Pickup time', kind: 'time' },
            { key: 'dropTime', label: 'Drop time', kind: 'time' },
            { key: 'monthlyFee', label: 'Monthly fee', kind: 'number', min: 0 },
            { key: 'isActive', label: 'Active', kind: 'checkbox' },
          ]}
          values={values}
          onChange={setValues}
          onSubmit={submit}
          isPending={createStop.isPending || updateStop.isPending}
          error={error}
          submitLabel={editingId ? 'Save' : 'Add'}
        />
      </DialogContent>
    </Dialog>
  )
}

// --- Buses ------------------------------------------------------------------

type BusRow = NonNullable<ReturnType<typeof useBuses>['data']>[number]

type BusValues = {
  campusId: string | null
  routeId: string | null
  busCode: string
  plateNumber: string
  model: string | null
  manufactureYear: number | null
  seatCapacity: number
  driverStaffId: string | null
  attendantStaffId: string | null
  gpsDeviceId: string | null
  insuranceExpiry: string | null
  licenseExpiry: string | null
  lastServiceOn: string | null
  nextServiceOn: string | null
  isActive: boolean
}

export function BusesScreen() {
  const reference = useSchoolReferenceData()
  const routes = useTransportRoutes({})
  const staff = useSchoolStaff({}, { take: 300 })
  const [routeId, setRouteId] = React.useState('')
  const query = useBuses({
    routeId: routeId || undefined,
    includeInactive: true,
  })
  const { createBus, updateBus } = useSchoolServicesMutations()

  const rows = query.data ?? []
  const campuses = reference.data?.campuses ?? []
  const routeRows = routes.data ?? []
  const staffRows = staff.data?.rows ?? []

  const today = new Date()
  const soon = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000)
  const expiringSoon = (value: Date | string | null) => {
    if (!value) return false
    const date = new Date(value)
    return date <= soon
  }

  const columns: Array<DataTableColumn<BusRow>> = [
    {
      id: 'code',
      header: 'Bus',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">
          {row.busCode}
          <span className="ml-2 font-mono text-xs text-muted-foreground">
            {row.plateNumber}
          </span>
        </span>
      ),
      sortValue: (row) => row.busCode,
    },
    {
      id: 'route',
      header: 'Route',
      cell: (row) => nameById(routeRows, row.routeId, (route) => route.name),
    },
    {
      id: 'seats',
      header: 'Seats',
      align: 'end',
      cell: (row) => row.seatCapacity,
    },
    {
      id: 'driver',
      header: 'Driver',
      cell: (row) =>
        nameById(
          staffRows,
          row.driverStaffId,
          (item) => `${item.firstName} ${item.lastName}`,
        ),
    },
    {
      id: 'attendant',
      header: 'Attendant',
      cell: (row) =>
        nameById(
          staffRows,
          row.attendantStaffId,
          (item) => `${item.firstName} ${item.lastName}`,
        ),
      defaultHidden: true,
    },
    {
      id: 'insurance',
      header: 'Insurance',
      cell: (row) => (
        <span
          className={
            expiringSoon(row.insuranceExpiry) ? 'text-destructive' : ''
          }
        >
          {formatDate(row.insuranceExpiry)}
        </span>
      ),
    },
    {
      id: 'license',
      header: 'Licence',
      cell: (row) => (
        <span
          className={expiringSoon(row.licenseExpiry) ? 'text-destructive' : ''}
        >
          {formatDate(row.licenseExpiry)}
        </span>
      ),
    },
    {
      id: 'service',
      header: 'Next service',
      cell: (row) => (
        <span
          className={expiringSoon(row.nextServiceOn) ? 'text-destructive' : ''}
        >
          {formatDate(row.nextServiceOn)}
        </span>
      ),
    },
    {
      id: 'gps',
      header: 'GPS',
      cell: (row) => row.gpsDeviceId ?? '—',
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<BusValues>> = [
    { key: 'busCode', label: 'Bus code', kind: 'text', required: true },
    {
      key: 'plateNumber',
      label: 'Plate number',
      kind: 'text',
      required: true,
    },
    {
      key: 'routeId',
      label: 'Route',
      kind: 'select',
      options: toOptions(routeRows, (route) => route.name),
    },
    {
      key: 'campusId',
      label: 'Campus',
      kind: 'select',
      options: toOptions(campuses, (campus) => campus.name),
    },
    { key: 'model', label: 'Model', kind: 'text' },
    {
      key: 'manufactureYear',
      label: 'Year',
      kind: 'number',
      min: 1950,
      max: 2100,
    },
    {
      key: 'seatCapacity',
      label: 'Seat capacity',
      kind: 'number',
      min: 0,
      max: 120,
    },
    {
      key: 'driverStaffId',
      label: 'Driver',
      kind: 'select',
      options: staffRows.map((row) => ({
        value: row.id,
        label: `${row.firstName} ${row.lastName}`,
      })),
    },
    {
      key: 'attendantStaffId',
      label: 'Attendant',
      kind: 'select',
      options: staffRows.map((row) => ({
        value: row.id,
        label: `${row.firstName} ${row.lastName}`,
      })),
    },
    { key: 'gpsDeviceId', label: 'GPS device', kind: 'text' },
    { key: 'insuranceExpiry', label: 'Insurance expiry', kind: 'date' },
    { key: 'licenseExpiry', label: 'Licence expiry', kind: 'date' },
    { key: 'lastServiceOn', label: 'Last service', kind: 'date' },
    { key: 'nextServiceOn', label: 'Next service', kind: 'date' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<BusRow, BusValues>
      eyebrow="Transport"
      title="The fleet."
      description="Insurance, licence, and service dates falling within thirty days show in red — that is the compliance list, not a decoration."
      entityLabel="bus"
      viewPermissions={TRANSPORT}
      managePermissions={TRANSPORT}
      panelTitle="Buses"
      panelDescription="Assign each bus to a route and a driver."
      toolbar={
        <SelectFilter
          label="Route"
          value={routeId}
          onChange={setRouteId}
          options={toOptions(routeRows, (route) => route.name)}
          allLabel="All routes"
        />
      }
      metrics={[
        {
          label: 'Buses',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Seats',
          value: formatNumber(
            rows.reduce((total, row) => total + row.seatCapacity, 0),
          ),
          hint: 'Total fleet capacity',
          tone: 'accent',
        },
        {
          label: 'Compliance due',
          value: String(
            rows.filter(
              (row) =>
                expiringSoon(row.insuranceExpiry) ||
                expiringSoon(row.licenseExpiry) ||
                expiringSoon(row.nextServiceOn),
            ).length,
          ),
          hint: 'Within thirty days',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-buses"
      fields={fields}
      emptyValues={{
        campusId: campuses.at(0)?.id ?? null,
        routeId: null,
        busCode: '',
        plateNumber: '',
        model: null,
        manufactureYear: null,
        seatCapacity: 0,
        driverStaffId: null,
        attendantStaffId: null,
        gpsDeviceId: null,
        insuranceExpiry: null,
        licenseExpiry: null,
        lastServiceOn: null,
        nextServiceOn: null,
        isActive: true,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        routeId: row.routeId,
        busCode: row.busCode,
        plateNumber: row.plateNumber,
        model: row.model,
        manufactureYear: row.manufactureYear,
        seatCapacity: row.seatCapacity,
        driverStaffId: row.driverStaffId,
        attendantStaffId: row.attendantStaffId,
        gpsDeviceId: row.gpsDeviceId,
        insuranceExpiry: toDateInputValue(row.insuranceExpiry),
        licenseExpiry: toDateInputValue(row.licenseExpiry),
        lastServiceOn: toDateInputValue(row.lastServiceOn),
        nextServiceOn: toDateInputValue(row.nextServiceOn),
        isActive: row.isActive,
      })}
      onCreate={(values) =>
        createBus.mutateAsync({
          input: {
            ...values,
            insuranceExpiry: values.insuranceExpiry
              ? new Date(values.insuranceExpiry)
              : null,
            licenseExpiry: values.licenseExpiry
              ? new Date(values.licenseExpiry)
              : null,
            lastServiceOn: values.lastServiceOn
              ? new Date(values.lastServiceOn)
              : null,
            nextServiceOn: values.nextServiceOn
              ? new Date(values.nextServiceOn)
              : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateBus.mutateAsync({
          id,
          input: {
            ...values,
            insuranceExpiry: values.insuranceExpiry
              ? new Date(values.insuranceExpiry)
              : null,
            licenseExpiry: values.licenseExpiry
              ? new Date(values.licenseExpiry)
              : null,
            lastServiceOn: values.lastServiceOn
              ? new Date(values.lastServiceOn)
              : null,
            nextServiceOn: values.nextServiceOn
              ? new Date(values.nextServiceOn)
              : null,
          },
        })
      }
      isSaving={createBus.isPending || updateBus.isPending}
    />
  )
}

// --- Transport assignments --------------------------------------------------

type TransportAssignmentRow = NonNullable<
  ReturnType<typeof useTransportAssignments>['data']
>[number]

export function TransportAssignmentsScreen() {
  const routes = useTransportRoutes({})
  const buses = useBuses({})
  const students = useStudents({ statusCode: 'active' }, { take: 300 })
  const [routeId, setRouteId] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('active')
  const query = useTransportAssignments({
    routeId: routeId || undefined,
    statusCode: statusCode || undefined,
  })
  const { assignTransport, endTransport } = useSchoolServicesMutations()
  const { can } = usePermissions()
  const canManage = can(TRANSPORT)

  const [assignOpen, setAssignOpen] = React.useState(false)
  const [assignError, setAssignError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    studentId: '',
    routeId: '',
    stopId: null as string | null,
    busId: null as string | null,
    directionCode: 'both' as 'pickup' | 'drop' | 'both',
    seatNumber: null as string | null,
    monthlyFee: null as number | null,
    startDate: new Date().toISOString().slice(0, 10),
  })

  const rows = query.data ?? []
  const routeRows = routes.data ?? []
  const busRows = buses.data ?? []
  const studentRows = students.data?.rows ?? []
  const selectedRoute = routeRows.find((row) => row.id === values.routeId)

  const studentLabel = (id: string) =>
    nameById(studentRows, id, (row) => `${row.firstName} ${row.lastName}`)

  const submitAssign = async () => {
    setAssignError(null)
    try {
      await assignTransport.mutateAsync({
        input: { ...values, startDate: new Date(values.startDate) },
      })
      notifySuccess('Transport assigned')
      setAssignOpen(false)
    } catch (caught) {
      setAssignError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<TransportAssignmentRow>> = [
    {
      id: 'student',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    {
      id: 'route',
      header: 'Route',
      cell: (row) => nameById(routeRows, row.routeId, (route) => route.name),
    },
    {
      id: 'stop',
      header: 'Stop',
      cell: (row) => {
        const route = routeRows.find((item) => item.id === row.routeId)
        return route?.stops.find((stop) => stop.id === row.stopId)?.name ?? '—'
      },
    },
    {
      id: 'bus',
      header: 'Bus',
      cell: (row) => nameById(busRows, row.busId, (bus) => bus.busCode),
    },
    { id: 'direction', header: 'Direction', cell: (row) => row.directionCode },
    {
      id: 'seat',
      header: 'Seat',
      cell: (row) => row.seatNumber ?? '—',
      defaultHidden: true,
    },
    {
      id: 'fee',
      header: 'Monthly fee',
      align: 'end',
      cell: (row) =>
        row.monthlyFee === null ? '—' : formatMoney(row.monthlyFee),
    },
    {
      id: 'window',
      header: 'From',
      cell: (row) =>
        `${formatDate(row.startDate)}${row.endDate ? ` → ${formatDate(row.endDate)}` : ''}`,
    },
    {
      id: 'boarded',
      header: 'Last boarded',
      cell: (row) => formatDateTime(row.lastBoardedAt),
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage && row.statusCode === 'active' ? (
          <Button
            size="xs"
            variant="destructive"
            onClick={() => {
              void endTransport
                .mutateAsync({ id: row.id, endDate: new Date() })
                .then(() => notifySuccess('Assignment ended'))
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
          >
            End
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Transport"
      title="Who rides which route."
      description="A student holds one active assignment at a time, and a full route refuses the next rider. Ending an assignment frees the seat immediately."
      viewPermissions={TRANSPORT}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setValues((current) => ({
                ...current,
                studentId: studentRows.at(0)?.id ?? '',
                routeId: routeId || (routeRows.at(0)?.id ?? ''),
              }))
              setAssignError(null)
              setAssignOpen(true)
            }}
          >
            Assign transport
          </Button>
        ) : null
      }
      panelTitle="Assignments"
      panelDescription="Active riders per route."
      toolbar={
        <>
          <SelectFilter
            label="Route"
            value={routeId}
            onChange={setRouteId}
            options={toOptions(routeRows, (route) => route.name)}
            allLabel="All routes"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'ended', label: 'Ended' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Assignments',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Monthly revenue',
          value: formatMoney(
            rows
              .filter((row) => row.statusCode === 'active')
              .reduce((total, row) => total + Number(row.monthlyFee ?? 0), 0),
          ),
          hint: 'From active riders',
          tone: 'accent',
        },
        {
          label: 'Routes used',
          value: String(new Set(rows.map((row) => row.routeId)).size),
          hint: 'Distinct routes',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No transport assignments"
      emptyDescription="Assign a student to a route to see them here."
      exportFileName="school-transport-assignments"
    >
      <RecordDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        title="Assign transport"
        description={
          selectedRoute
            ? `${selectedRoute.name}: ${selectedRoute.assignedCount}${selectedRoute.capacity === null ? '' : ` of ${selectedRoute.capacity}`} seats taken.`
            : 'Choose a route with a free seat.'
        }
        fields={[
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            required: true,
            span: 2,
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.studentCode} — ${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'routeId',
            label: 'Route',
            kind: 'select',
            required: true,
            options: toOptions(routeRows, (route) => route.name),
          },
          {
            key: 'stopId',
            label: 'Stop',
            kind: 'select',
            options: (selectedRoute?.stops ?? []).map((stop) => ({
              value: stop.id,
              label: `${stop.sequence}. ${stop.name}`,
            })),
          },
          {
            key: 'busId',
            label: 'Bus',
            kind: 'select',
            options: busRows
              .filter(
                (bus) => !values.routeId || bus.routeId === values.routeId,
              )
              .map((bus) => ({
                value: bus.id,
                label: `${bus.busCode} (${bus.plateNumber})`,
              })),
          },
          {
            key: 'directionCode',
            label: 'Direction',
            kind: 'select',
            options: [
              { value: 'pickup', label: 'Pickup only' },
              { value: 'drop', label: 'Drop only' },
              { value: 'both', label: 'Both ways' },
            ],
          },
          { key: 'seatNumber', label: 'Seat number', kind: 'text' },
          { key: 'monthlyFee', label: 'Monthly fee', kind: 'number', min: 0 },
          {
            key: 'startDate',
            label: 'Start date',
            kind: 'date',
            required: true,
          },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submitAssign}
        isPending={assignTransport.isPending}
        error={assignError}
        submitLabel="Assign"
      />
    </SchoolListScreen>
  )
}

// --- Library catalogue ------------------------------------------------------

type BookRow = NonNullable<
  ReturnType<typeof useLibraryBooks>['data']
>['rows'][number]

type BookValues = {
  accessionNumber: string
  isbn: string | null
  title: string
  author: string | null
  publisher: string | null
  edition: string | null
  publishedYear: number | null
  languageCode: 'en' | 'ar' | 'fr' | 'other'
  categoryCode:
    | 'general'
    | 'fiction'
    | 'reference'
    | 'science'
    | 'history'
    | 'religion'
    | 'textbook'
  deweyCode: string | null
  shelfLocation: string | null
  totalCopies: number
  availableCopies: number
  unitPrice: number | null
  loanDays: number
  isReferenceOnly: boolean
  isActive: boolean
}

const BOOK_CATEGORY_OPTIONS = [
  { value: 'general', label: 'General' },
  { value: 'fiction', label: 'Fiction' },
  { value: 'reference', label: 'Reference' },
  { value: 'science', label: 'Science' },
  { value: 'history', label: 'History' },
  { value: 'religion', label: 'Religion' },
  { value: 'textbook', label: 'Textbook' },
]

export function LibraryBooksScreen() {
  const summary = useLibrarySummary()
  const [categoryCode, setCategoryCode] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useLibraryBooks(
    {
      categoryCode: categoryCode || undefined,
      search: search || undefined,
    },
    { take: 200 },
  )
  const { createBook, updateBook } = useSchoolServicesMutations()

  const rows = query.data?.rows ?? []
  const summaryRows = summary.data?.byStatus ?? []

  const columns: Array<DataTableColumn<BookRow>> = [
    {
      id: 'accession',
      header: 'Accession',
      cell: (row) => (
        <span className="font-mono text-xs">{row.accessionNumber}</span>
      ),
    },
    {
      id: 'title',
      header: 'Title',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.title}</span>,
      sortValue: (row) => row.title,
    },
    { id: 'author', header: 'Author', cell: (row) => row.author ?? '—' },
    { id: 'category', header: 'Category', cell: (row) => row.categoryCode },
    {
      id: 'shelf',
      header: 'Shelf',
      cell: (row) => row.shelfLocation ?? '—',
    },
    {
      id: 'copies',
      header: 'Available',
      align: 'end',
      cell: (row) => (
        <span className={row.availableCopies === 0 ? 'text-destructive' : ''}>
          {row.availableCopies} / {row.totalCopies}
        </span>
      ),
      sortValue: (row) => row.availableCopies,
    },
    {
      id: 'issued',
      header: 'On loan',
      align: 'end',
      cell: (row) => row.issuedCopies,
    },
    {
      id: 'lost',
      header: 'Lost / damaged',
      align: 'end',
      cell: (row) => `${row.lostCopies} / ${row.damagedCopies}`,
      defaultHidden: true,
    },
    {
      id: 'loan',
      header: 'Loan days',
      align: 'end',
      cell: (row) => row.loanDays,
    },
    {
      id: 'reference',
      header: 'Reference only',
      cell: (row) => (row.isReferenceOnly ? 'Yes' : 'No'),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
  ]

  const fields: Array<FormFieldSpec<BookValues>> = [
    {
      key: 'accessionNumber',
      label: 'Accession number',
      kind: 'text',
      required: true,
    },
    { key: 'isbn', label: 'ISBN', kind: 'text' },
    { key: 'title', label: 'Title', kind: 'text', required: true, span: 2 },
    { key: 'author', label: 'Author', kind: 'text' },
    { key: 'publisher', label: 'Publisher', kind: 'text' },
    { key: 'edition', label: 'Edition', kind: 'text' },
    {
      key: 'publishedYear',
      label: 'Published year',
      kind: 'number',
      min: 1000,
      max: 2100,
    },
    {
      key: 'languageCode',
      label: 'Language',
      kind: 'select',
      options: [
        { value: 'en', label: 'English' },
        { value: 'ar', label: 'Arabic' },
        { value: 'fr', label: 'French' },
        { value: 'other', label: 'Other' },
      ],
    },
    {
      key: 'categoryCode',
      label: 'Category',
      kind: 'select',
      options: BOOK_CATEGORY_OPTIONS,
    },
    { key: 'deweyCode', label: 'Dewey code', kind: 'text' },
    { key: 'shelfLocation', label: 'Shelf location', kind: 'text' },
    {
      key: 'totalCopies',
      label: 'Total copies',
      kind: 'number',
      min: 1,
      max: 10000,
    },
    {
      key: 'availableCopies',
      label: 'Available copies',
      kind: 'number',
      min: 0,
      max: 10000,
    },
    { key: 'unitPrice', label: 'Unit price', kind: 'number', min: 0 },
    {
      key: 'loanDays',
      label: 'Loan days',
      kind: 'number',
      min: 1,
      max: 365,
      hint: 'Drives the default due date when a copy is issued.',
    },
    {
      key: 'isReferenceOnly',
      label: 'Reference only (cannot be taken out)',
      kind: 'checkbox',
    },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<BookRow, BookValues>
      eyebrow="Library"
      title="The catalogue."
      description="Availability is decremented atomically when a copy goes out, so two librarians cannot both issue the last copy. A reference-only title can be reserved but never taken away."
      entityLabel="book"
      viewPermissions={LIBRARY}
      managePermissions={LIBRARY}
      panelTitle="Books"
      panelDescription="Search by title, author, or accession number."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Title, author, or accession"
          />
          <SelectFilter
            label="Category"
            value={categoryCode}
            onChange={setCategoryCode}
            options={BOOK_CATEGORY_OPTIONS}
            allLabel="All categories"
          />
        </>
      }
      metrics={[
        {
          label: 'Titles',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Copies available',
          value: formatNumber(
            rows.reduce((total, row) => total + row.availableCopies, 0),
          ),
          hint: 'Ready to lend',
          tone: 'accent',
        },
        {
          label: 'Overdue loans',
          value: formatNumber(summary.data?.overdueCount ?? 0),
          hint: `${summaryRows.find((row) => row.statusCode === 'issued')?.count ?? 0} on loan`,
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-library-books"
      fields={fields}
      emptyValues={{
        accessionNumber: '',
        isbn: null,
        title: '',
        author: null,
        publisher: null,
        edition: null,
        publishedYear: null,
        languageCode: 'en',
        categoryCode: 'general',
        deweyCode: null,
        shelfLocation: null,
        totalCopies: 1,
        availableCopies: 1,
        unitPrice: null,
        loanDays: 14,
        isReferenceOnly: false,
        isActive: true,
      }}
      toFormValues={(row) => ({
        accessionNumber: row.accessionNumber,
        isbn: row.isbn,
        title: row.title,
        author: row.author,
        publisher: row.publisher,
        edition: row.edition,
        publishedYear: row.publishedYear,
        languageCode: row.languageCode as BookValues['languageCode'],
        categoryCode: row.categoryCode as BookValues['categoryCode'],
        deweyCode: row.deweyCode,
        shelfLocation: row.shelfLocation,
        totalCopies: row.totalCopies,
        availableCopies: row.availableCopies,
        unitPrice: row.unitPrice === null ? null : Number(row.unitPrice),
        loanDays: row.loanDays,
        isReferenceOnly: row.isReferenceOnly,
        isActive: row.isActive,
      })}
      onCreate={(values) => createBook.mutateAsync({ input: values })}
      onUpdate={(id, values) => updateBook.mutateAsync({ id, input: values })}
      isSaving={createBook.isPending || updateBook.isPending}
    />
  )
}

// --- Library circulation ----------------------------------------------------

type LibraryIssueRow = NonNullable<
  ReturnType<typeof useLibraryIssues>['data']
>['rows'][number]

export function LibraryIssuesScreen() {
  const books = useLibraryBooks({}, { take: 300 })
  const students = useStudents({ statusCode: 'active' }, { take: 300 })
  const staff = useSchoolStaff({}, { take: 300 })
  const [statusCode, setStatusCode] = React.useState('issued')
  const [overdueOnly, setOverdueOnly] = React.useState('')
  const query = useLibraryIssues(
    {
      statusCode: statusCode || undefined,
      overdueOn: overdueOnly === 'yes' ? new Date() : undefined,
    },
    { take: 200 },
  )
  const { issueBook, returnBook } = useSchoolServicesMutations()
  const { can } = usePermissions()
  const canManage = can(LIBRARY)

  const [issueOpen, setIssueOpen] = React.useState(false)
  const [issueError, setIssueError] = React.useState<string | null>(null)
  const [returnFor, setReturnFor] = React.useState<LibraryIssueRow | null>(null)
  const [returnError, setReturnError] = React.useState<string | null>(null)
  const [issueValues, setIssueValues] = React.useState({
    bookId: '',
    borrowerType: 'student' as 'student' | 'staff',
    studentId: null as string | null,
    staffProfileId: null as string | null,
    issuedOn: new Date().toISOString().slice(0, 10),
    dueOn: '',
    isReservation: false,
    notes: null as string | null,
  })
  const [returnValues, setReturnValues] = React.useState({
    returnedOn: new Date().toISOString().slice(0, 10),
    conditionOnReturn: 'good' as 'good' | 'fair' | 'damaged',
    isDamaged: false,
    isLost: false,
    lateFeePerDay: 0,
    damageFeeAmount: 0,
    feeWaived: false,
  })

  const rows = query.data?.rows ?? []
  const bookRows = books.data?.rows ?? []
  const studentRows = students.data?.rows ?? []
  const staffRows = staff.data?.rows ?? []

  const borrowerLabel = (row: LibraryIssueRow) => {
    if (row.studentId) {
      return nameById(
        studentRows,
        row.studentId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    if (row.staffProfileId) {
      return nameById(
        staffRows,
        row.staffProfileId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    return '—'
  }

  const isOverdue = (row: LibraryIssueRow) =>
    row.statusCode === 'issued' && new Date(row.dueOn) < new Date()

  const submitIssue = async () => {
    setIssueError(null)
    try {
      await issueBook.mutateAsync({
        input: {
          ...issueValues,
          issuedOn: new Date(issueValues.issuedOn),
          dueOn: issueValues.dueOn ? new Date(issueValues.dueOn) : undefined,
        },
      })
      notifySuccess('Copy issued')
      setIssueOpen(false)
    } catch (caught) {
      setIssueError(errorMessage(caught))
    }
  }

  const submitReturn = async () => {
    if (!returnFor) return
    setReturnError(null)
    try {
      await returnBook.mutateAsync({
        id: returnFor.id,
        input: {
          ...returnValues,
          returnedOn: new Date(returnValues.returnedOn),
        },
      })
      notifySuccess('Copy returned')
      setReturnFor(null)
    } catch (caught) {
      setReturnError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<LibraryIssueRow>> = [
    {
      id: 'number',
      header: 'Issue',
      cell: (row) => (
        <span className="font-mono text-xs">{row.issueNumber}</span>
      ),
    },
    {
      id: 'book',
      header: 'Title',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">
          {nameById(bookRows, row.bookId, (book) => book.title)}
        </span>
      ),
    },
    { id: 'borrower', header: 'Borrower', cell: (row) => borrowerLabel(row) },
    {
      id: 'issued',
      header: 'Issued',
      cell: (row) => formatDate(row.issuedOn),
    },
    {
      id: 'due',
      header: 'Due',
      cell: (row) => (
        <span className={isOverdue(row) ? 'font-medium text-destructive' : ''}>
          {formatDate(row.dueOn)}
        </span>
      ),
      sortValue: (row) => formatDate(row.dueOn),
    },
    {
      id: 'returned',
      header: 'Returned',
      cell: (row) => formatDate(row.returnedOn),
    },
    {
      id: 'late',
      header: 'Late days',
      align: 'end',
      cell: (row) => row.lateDays,
    },
    {
      id: 'fees',
      header: 'Fees',
      align: 'end',
      cell: (row) =>
        row.feeWaived
          ? 'Waived'
          : formatMoney(
              Number(row.lateFeeAmount) + Number(row.damageFeeAmount),
            ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={isOverdue(row) ? 'overdue' : row.statusCode} />
      ),
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage && row.statusCode === 'issued' ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setReturnValues({
                returnedOn: new Date().toISOString().slice(0, 10),
                conditionOnReturn: 'good',
                isDamaged: false,
                isLost: false,
                lateFeePerDay: 0,
                damageFeeAmount: 0,
                feeWaived: false,
              })
              setReturnError(null)
              setReturnFor(row)
            }}
          >
            Return
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Library"
      title="Circulation."
      description="Issuing takes a copy out of availability atomically. Returning computes the late fee from the loan window and the per-day rate you enter; marking a copy lost keeps it out of circulation instead of returning it."
      viewPermissions={LIBRARY}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setIssueValues((current) => ({
                ...current,
                bookId: bookRows.at(0)?.id ?? '',
                studentId: studentRows.at(0)?.id ?? null,
              }))
              setIssueError(null)
              setIssueOpen(true)
            }}
          >
            Issue a copy
          </Button>
        ) : null
      }
      panelTitle="Loans"
      panelDescription="Overdue loans are highlighted."
      toolbar={
        <>
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'issued', label: 'On loan' },
              { value: 'returned', label: 'Returned' },
              { value: 'lost', label: 'Lost' },
            ]}
            allLabel="All statuses"
          />
          <SelectFilter
            label="Overdue"
            value={overdueOnly}
            onChange={setOverdueOnly}
            options={[{ value: 'yes', label: 'Overdue only' }]}
            allLabel="Any"
          />
        </>
      }
      metrics={[
        {
          label: 'Loans',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Overdue',
          value: String(rows.filter(isOverdue).length),
          hint: 'Past their due date',
          tone: 'accent',
        },
        {
          label: 'Fees outstanding',
          value: formatMoney(
            rows
              .filter((row) => !row.feeWaived)
              .reduce(
                (total, row) =>
                  total +
                  Number(row.lateFeeAmount) +
                  Number(row.damageFeeAmount),
                0,
              ),
          ),
          hint: 'Late and damage fees',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No loans"
      emptyDescription="Issue a copy to see it here."
      exportFileName="school-library-issues"
    >
      <RecordDialog
        open={issueOpen}
        onOpenChange={setIssueOpen}
        title="Issue a copy"
        description="The due date defaults to the title's loan period."
        fields={[
          {
            key: 'bookId',
            label: 'Title',
            kind: 'select',
            required: true,
            span: 2,
            options: bookRows.map((row) => ({
              value: row.id,
              label: `${row.title} (${row.availableCopies} available)`,
            })),
          },
          {
            key: 'borrowerType',
            label: 'Borrower type',
            kind: 'select',
            options: [
              { value: 'student', label: 'Student' },
              { value: 'staff', label: 'Staff' },
            ],
          },
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'staffProfileId',
            label: 'Staff member',
            kind: 'select',
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          { key: 'issuedOn', label: 'Issued on', kind: 'date', required: true },
          { key: 'dueOn', label: 'Due on', kind: 'date' },
          {
            key: 'isReservation',
            label: 'Reservation only',
            kind: 'checkbox',
            hint: 'Allows a reference-only title to be held.',
          },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={issueValues}
        onChange={setIssueValues}
        onSubmit={submitIssue}
        isPending={issueBook.isPending}
        error={issueError}
        submitLabel="Issue"
      />

      <RecordDialog
        open={returnFor !== null}
        onOpenChange={(next) => {
          if (!next) setReturnFor(null)
        }}
        title="Return a copy"
        description="The late fee is the per-day rate times the days past due."
        fields={[
          {
            key: 'returnedOn',
            label: 'Returned on',
            kind: 'date',
            required: true,
          },
          {
            key: 'conditionOnReturn',
            label: 'Condition',
            kind: 'select',
            options: [
              { value: 'good', label: 'Good' },
              { value: 'fair', label: 'Fair' },
              { value: 'damaged', label: 'Damaged' },
            ],
          },
          {
            key: 'lateFeePerDay',
            label: 'Late fee per day',
            kind: 'number',
            min: 0,
          },
          {
            key: 'damageFeeAmount',
            label: 'Damage fee',
            kind: 'number',
            min: 0,
          },
          { key: 'isDamaged', label: 'Damaged', kind: 'checkbox' },
          { key: 'isLost', label: 'Lost', kind: 'checkbox' },
          { key: 'feeWaived', label: 'Waive all fees', kind: 'checkbox' },
        ]}
        values={returnValues}
        onChange={setReturnValues}
        onSubmit={submitReturn}
        isPending={returnBook.isPending}
        error={returnError}
        submitLabel="Return"
      />
    </SchoolListScreen>
  )
}

// --- Health / clinic --------------------------------------------------------

type HealthNoteRow = NonNullable<
  ReturnType<typeof useHealthNotes>['data']
>['rows'][number]

export function HealthNotesScreen() {
  const students = useStudents({}, { take: 300 })
  const staff = useSchoolStaff({}, { take: 300 })
  const analytics = useServicesAnalytics()
  const [noteType, setNoteType] = React.useState('')
  const [severityCode, setSeverityCode] = React.useState('')
  const [from, setFrom] = React.useState('')
  const query = useHealthNotes(
    {
      noteType: noteType || undefined,
      severityCode: severityCode || undefined,
      from: from ? new Date(from) : undefined,
    },
    { take: 200 },
  )
  const { createHealthNote, updateHealthNote, notifyHealthParent } =
    useSchoolServicesMutations()
  const { can } = usePermissions()
  const canManage = can(HEALTH)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    studentId: null as string | null,
    staffProfileId: null as string | null,
    noteType: 'clinic_visit' as
      | 'clinic_visit'
      | 'medication'
      | 'incident'
      | 'screening'
      | 'follow_up',
    occurredAt: new Date().toISOString().slice(0, 10),
    complaint: null as string | null,
    diagnosis: null as string | null,
    treatment: null as string | null,
    medicationGiven: null as string | null,
    dosage: null as string | null,
    temperatureC: null as number | null,
    pulseRate: null as number | null,
    severityCode: 'low' as 'low' | 'medium' | 'high' | 'critical',
    outcomeCode: 'returned_to_class' as
      | 'returned_to_class'
      | 'sent_home'
      | 'referred'
      | 'hospitalised',
    referredTo: null as string | null,
    followUpOn: null as string | null,
    sentHome: false,
    isConfidential: true,
    notes: null as string | null,
  })

  const rows = query.data?.rows ?? []
  const studentRows = students.data?.rows ?? []
  const staffRows = staff.data?.rows ?? []

  const healthSeries = (analytics.data?.health ?? []).map((row) => ({
    type: row.noteType,
    count: row.count,
  }))

  const subjectLabel = (row: HealthNoteRow) => {
    if (row.studentId) {
      return nameById(
        studentRows,
        row.studentId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    if (row.staffProfileId) {
      return nameById(
        staffRows,
        row.staffProfileId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    return '—'
  }

  const submit = async () => {
    setError(null)
    try {
      const payload = {
        ...values,
        occurredAt: new Date(values.occurredAt),
        followUpOn: values.followUpOn ? new Date(values.followUpOn) : null,
      }
      if (editingId) {
        await updateHealthNote.mutateAsync({ id: editingId, input: payload })
        notifySuccess('Note updated')
      } else {
        await createHealthNote.mutateAsync({ input: payload })
        notifySuccess('Note recorded')
      }
      setFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<HealthNoteRow>> = [
    {
      id: 'number',
      header: 'Note',
      cell: (row) => (
        <span className="font-mono text-xs">{row.noteNumber}</span>
      ),
    },
    {
      id: 'when',
      header: 'When',
      alwaysVisible: true,
      cell: (row) => formatDateTime(row.occurredAt),
      sortValue: (row) => formatDateTime(row.occurredAt),
    },
    {
      id: 'subject',
      header: 'Patient',
      cell: (row) => <span className="font-medium">{subjectLabel(row)}</span>,
    },
    { id: 'type', header: 'Type', cell: (row) => row.noteType },
    {
      id: 'complaint',
      header: 'Complaint',
      cell: (row) =>
        row.isConfidential ? (
          <span className="text-muted-foreground">Confidential</span>
        ) : (
          (row.complaint ?? '—')
        ),
    },
    {
      id: 'severity',
      header: 'Severity',
      cell: (row) => (
        <StatusBadge
          code={
            row.severityCode === 'critical' || row.severityCode === 'high'
              ? 'overdue'
              : row.severityCode
          }
        />
      ),
    },
    { id: 'outcome', header: 'Outcome', cell: (row) => row.outcomeCode },
    {
      id: 'sentHome',
      header: 'Sent home',
      cell: (row) => (row.sentHome ? 'Yes' : 'No'),
    },
    {
      id: 'followUp',
      header: 'Follow up',
      cell: (row) => formatDate(row.followUpOn),
    },
    {
      id: 'notified',
      header: 'Parent told',
      cell: (row) => (row.parentNotified ? 'Yes' : 'No'),
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <div className="flex justify-end gap-1.5">
            {!row.parentNotified ? (
              <Button
                size="xs"
                onClick={() => {
                  void notifyHealthParent
                    .mutateAsync({ id: row.id })
                    .then(() => notifySuccess('Parent marked as notified'))
                    .catch((caught: unknown) =>
                      notifyError(errorMessage(caught)),
                    )
                }}
              >
                Notify
              </Button>
            ) : null}
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                setEditingId(row.id)
                setError(null)
                setValues({
                  studentId: row.studentId,
                  staffProfileId: row.staffProfileId,
                  noteType: row.noteType as (typeof values)['noteType'],
                  occurredAt: toDateInputValue(row.occurredAt),
                  complaint: row.complaint,
                  diagnosis: row.diagnosis,
                  treatment: row.treatment,
                  medicationGiven: row.medicationGiven,
                  dosage: row.dosage,
                  temperatureC:
                    row.temperatureC === null ? null : Number(row.temperatureC),
                  pulseRate: row.pulseRate,
                  severityCode:
                    row.severityCode as (typeof values)['severityCode'],
                  outcomeCode:
                    row.outcomeCode as (typeof values)['outcomeCode'],
                  referredTo: row.referredTo,
                  followUpOn: toDateInputValue(row.followUpOn),
                  sentHome: row.sentHome,
                  isConfidential: row.isConfidential,
                  notes: row.notes,
                })
                setFormOpen(true)
              }}
            >
              Edit
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Health"
      title="The nurse's log."
      description="Clinic visits, medication given, and incidents. Confidential notes are masked in the list — open the record to read them. Parent notification is journalled so nobody has to remember whether the call was made."
      viewPermissions={HEALTH}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setEditingId(null)
              setError(null)
              setValues((current) => ({
                ...current,
                studentId: studentRows.at(0)?.id ?? null,
                occurredAt: new Date().toISOString().slice(0, 10),
              }))
              setFormOpen(true)
            }}
          >
            Record visit
          </Button>
        ) : null
      }
      panelTitle="Health notes"
      panelDescription="Newest first."
      toolbar={
        <>
          <SelectFilter
            label="Type"
            value={noteType}
            onChange={setNoteType}
            options={[
              { value: 'clinic_visit', label: 'Clinic visit' },
              { value: 'medication', label: 'Medication' },
              { value: 'incident', label: 'Incident' },
              { value: 'screening', label: 'Screening' },
              { value: 'follow_up', label: 'Follow up' },
            ]}
            allLabel="All types"
          />
          <SelectFilter
            label="Severity"
            value={severityCode}
            onChange={setSeverityCode}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
              { value: 'critical', label: 'Critical' },
            ]}
            allLabel="Any severity"
          />
          <DateFilter label="From" value={from} onChange={setFrom} />
        </>
      }
      metrics={[
        {
          label: 'Notes',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Sent home',
          value: String(rows.filter((row) => row.sentHome).length),
          hint: 'Left the school',
          tone: 'accent',
        },
        {
          label: 'Parent not told',
          value: String(rows.filter((row) => !row.parentNotified).length),
          hint: 'Awaiting a call',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No health notes"
      emptyDescription="Record a clinic visit to see it here."
      exportFileName="school-health-notes"
    >
      <WorkspacePanel
        eyebrow="Analytics"
        title="Visits by type"
        description="Over the last ninety days."
      >
        {healthSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No data"
            description="Clinic visits appear here once recorded."
          />
        ) : (
          <SimpleBarChart
            data={healthSeries}
            xKey="type"
            series={[{ key: 'count', label: 'Visits' }]}
          />
        )}
      </WorkspacePanel>

      <RecordDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editingId ? 'Edit health note' : 'Record clinic visit'}
        description="Link the note to a student or a staff member."
        fields={[
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            span: 2,
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.studentCode} — ${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'staffProfileId',
            label: 'Staff member',
            kind: 'select',
            span: 2,
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'noteType',
            label: 'Type',
            kind: 'select',
            options: [
              { value: 'clinic_visit', label: 'Clinic visit' },
              { value: 'medication', label: 'Medication' },
              { value: 'incident', label: 'Incident' },
              { value: 'screening', label: 'Screening' },
              { value: 'follow_up', label: 'Follow up' },
            ],
          },
          {
            key: 'occurredAt',
            label: 'Occurred on',
            kind: 'date',
            required: true,
          },
          { key: 'complaint', label: 'Complaint', kind: 'text', span: 2 },
          { key: 'diagnosis', label: 'Diagnosis', kind: 'text', span: 2 },
          { key: 'treatment', label: 'Treatment', kind: 'textarea', span: 2 },
          { key: 'medicationGiven', label: 'Medication given', kind: 'text' },
          { key: 'dosage', label: 'Dosage', kind: 'text' },
          {
            key: 'temperatureC',
            label: 'Temperature (°C)',
            kind: 'number',
            step: 0.1,
          },
          {
            key: 'pulseRate',
            label: 'Pulse',
            kind: 'number',
            min: 0,
            max: 300,
          },
          {
            key: 'severityCode',
            label: 'Severity',
            kind: 'select',
            options: [
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
              { value: 'critical', label: 'Critical' },
            ],
          },
          {
            key: 'outcomeCode',
            label: 'Outcome',
            kind: 'select',
            options: [
              { value: 'returned_to_class', label: 'Returned to class' },
              { value: 'sent_home', label: 'Sent home' },
              { value: 'referred', label: 'Referred' },
              { value: 'hospitalised', label: 'Hospitalised' },
            ],
          },
          { key: 'referredTo', label: 'Referred to', kind: 'text' },
          { key: 'followUpOn', label: 'Follow up on', kind: 'date' },
          { key: 'sentHome', label: 'Sent home', kind: 'checkbox' },
          { key: 'isConfidential', label: 'Confidential', kind: 'checkbox' },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submit}
        isPending={createHealthNote.isPending || updateHealthNote.isPending}
        error={error}
        submitLabel={editingId ? 'Save' : 'Record'}
      />
    </SchoolListScreen>
  )
}

// --- Discipline -------------------------------------------------------------

type DisciplineRow = NonNullable<
  ReturnType<typeof useDisciplineRecords>['data']
>['rows'][number]

export function DisciplineScreen() {
  const reference = useSchoolReferenceData()
  const students = useStudents({}, { take: 300 })
  const staff = useSchoolStaff({}, { take: 300 })
  const analytics = useServicesAnalytics()
  const [recordType, setRecordType] = React.useState('')
  const [severityCode, setSeverityCode] = React.useState('')
  const [studentId, setStudentId] = React.useState('')
  const query = useDisciplineRecords(
    {
      recordType: recordType || undefined,
      severityCode: severityCode || undefined,
      studentId: studentId || undefined,
    },
    { take: 200 },
  )
  const behaviour = useBehaviorSummary(studentId || null)
  const {
    createDisciplineRecord,
    updateDisciplineRecord,
    notifyDisciplineParent,
  } = useSchoolServicesMutations()
  const { can } = usePermissions()
  const canManage = can(DISCIPLINE)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    studentId: '',
    sectionId: null as string | null,
    recordType: 'incident' as 'incident' | 'warning' | 'reward' | 'counseling',
    categoryCode: 'behavior' as
      | 'behavior'
      | 'attendance'
      | 'uniform'
      | 'academic_honesty'
      | 'bullying'
      | 'property'
      | 'other',
    severityCode: 'minor' as 'minor' | 'moderate' | 'major' | 'severe',
    occurredAt: new Date().toISOString().slice(0, 10),
    location: null as string | null,
    title: '',
    description: null as string | null,
    pointsDelta: 0,
    witnessNames: null as string | null,
    actionCode: null as
      | 'verbal_warning'
      | 'written_warning'
      | 'detention'
      | 'suspension'
      | 'community_service'
      | 'parent_meeting'
      | 'none'
      | null,
    actionDetail: null as string | null,
    actionFromDate: null as string | null,
    actionToDate: null as string | null,
    counselingNotes: null as string | null,
    counselorStaffId: null as string | null,
    isConfidential: false,
  })

  const rows = query.data?.rows ?? []
  const sections = reference.data?.sections ?? []
  const studentRows = students.data?.rows ?? []
  const staffRows = staff.data?.rows ?? []

  const disciplineSeries = (analytics.data?.discipline ?? []).map((row) => ({
    category: `${row.categoryCode} (${row.severityCode})`,
    count: row.count,
  }))

  const studentLabel = (id: string) =>
    nameById(studentRows, id, (row) => `${row.firstName} ${row.lastName}`)

  const submit = async () => {
    setError(null)
    try {
      const payload = {
        ...values,
        occurredAt: new Date(values.occurredAt),
        actionFromDate: values.actionFromDate
          ? new Date(values.actionFromDate)
          : null,
        actionToDate: values.actionToDate
          ? new Date(values.actionToDate)
          : null,
      }
      if (editingId) {
        await updateDisciplineRecord.mutateAsync({
          id: editingId,
          input: payload,
        })
        notifySuccess('Record updated')
      } else {
        await createDisciplineRecord.mutateAsync({ input: payload })
        notifySuccess('Record created')
      }
      setFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<DisciplineRow>> = [
    {
      id: 'number',
      header: 'Record',
      cell: (row) => (
        <span className="font-mono text-xs">{row.recordNumber}</span>
      ),
    },
    {
      id: 'when',
      header: 'When',
      cell: (row) => formatDate(row.occurredAt),
      sortValue: (row) => formatDateTime(row.occurredAt),
    },
    {
      id: 'student',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    { id: 'title', header: 'Title', cell: (row) => row.title },
    {
      id: 'type',
      header: 'Type',
      cell: (row) => (
        <StatusBadge
          code={row.recordType === 'reward' ? 'approved' : row.recordType}
        />
      ),
    },
    { id: 'category', header: 'Category', cell: (row) => row.categoryCode },
    {
      id: 'severity',
      header: 'Severity',
      cell: (row) => (
        <StatusBadge
          code={
            row.severityCode === 'severe' || row.severityCode === 'major'
              ? 'overdue'
              : row.severityCode
          }
        />
      ),
    },
    {
      id: 'points',
      header: 'Points',
      align: 'end',
      cell: (row) => (
        <span
          className={
            row.pointsDelta < 0 ? 'text-destructive' : 'text-emerald-600'
          }
        >
          {row.pointsDelta > 0 ? `+${row.pointsDelta}` : row.pointsDelta}
        </span>
      ),
      sortValue: (row) => row.pointsDelta,
    },
    { id: 'action', header: 'Action', cell: (row) => row.actionCode ?? '—' },
    {
      id: 'notified',
      header: 'Parent told',
      cell: (row) => (row.parentNotified ? 'Yes' : 'No'),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <div className="flex justify-end gap-1.5">
            {!row.parentNotified ? (
              <Button
                size="xs"
                onClick={() => {
                  void notifyDisciplineParent
                    .mutateAsync({ id: row.id })
                    .then(() => notifySuccess('Parent marked as notified'))
                    .catch((caught: unknown) =>
                      notifyError(errorMessage(caught)),
                    )
                }}
              >
                Notify
              </Button>
            ) : null}
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                setEditingId(row.id)
                setError(null)
                setValues({
                  studentId: row.studentId,
                  sectionId: row.sectionId,
                  recordType: row.recordType as (typeof values)['recordType'],
                  categoryCode:
                    row.categoryCode as (typeof values)['categoryCode'],
                  severityCode:
                    row.severityCode as (typeof values)['severityCode'],
                  occurredAt: toDateInputValue(row.occurredAt),
                  location: row.location,
                  title: row.title,
                  description: row.description,
                  pointsDelta: row.pointsDelta,
                  witnessNames: row.witnessNames,
                  actionCode: row.actionCode as (typeof values)['actionCode'],
                  actionDetail: row.actionDetail,
                  actionFromDate: toDateInputValue(row.actionFromDate),
                  actionToDate: toDateInputValue(row.actionToDate),
                  counselingNotes: row.counselingNotes,
                  counselorStaffId: row.counselorStaffId,
                  isConfidential: row.isConfidential,
                })
                setFormOpen(true)
              }}
            >
              Edit
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Discipline"
      title="Behaviour and rewards."
      description="Both sides of the ledger: incidents and warnings alongside rewards, with a running points balance per student. Filter to one student to see their net position."
      viewPermissions={DISCIPLINE}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setEditingId(null)
              setError(null)
              setValues((current) => ({
                ...current,
                studentId: studentId || (studentRows.at(0)?.id ?? ''),
                occurredAt: new Date().toISOString().slice(0, 10),
                title: '',
              }))
              setFormOpen(true)
            }}
          >
            New record
          </Button>
        ) : null
      }
      panelTitle="Discipline records"
      panelDescription="Newest first."
      toolbar={
        <>
          <SelectFilter
            label="Student"
            value={studentId}
            onChange={setStudentId}
            options={studentRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            }))}
            allLabel="All students"
          />
          <SelectFilter
            label="Type"
            value={recordType}
            onChange={setRecordType}
            options={[
              { value: 'incident', label: 'Incident' },
              { value: 'warning', label: 'Warning' },
              { value: 'reward', label: 'Reward' },
              { value: 'counseling', label: 'Counselling' },
            ]}
            allLabel="All types"
          />
          <SelectFilter
            label="Severity"
            value={severityCode}
            onChange={setSeverityCode}
            options={[
              { value: 'minor', label: 'Minor' },
              { value: 'moderate', label: 'Moderate' },
              { value: 'major', label: 'Major' },
              { value: 'severe', label: 'Severe' },
            ]}
            allLabel="Any severity"
          />
        </>
      }
      metrics={[
        {
          label: 'Records',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: studentId ? 'Net points' : 'Rewards',
          value: studentId
            ? formatNumber(behaviour.data?.netPoints ?? 0)
            : String(rows.filter((row) => row.recordType === 'reward').length),
          hint: studentId ? 'For this student' : 'Positive records',
          tone: 'accent',
        },
        {
          label: 'Parent not told',
          value: String(rows.filter((row) => !row.parentNotified).length),
          hint: 'Awaiting contact',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No discipline records"
      emptyDescription="Record an incident or a reward to see it here."
      exportFileName="school-discipline"
    >
      {studentId && behaviour.data ? (
        <WorkspacePanel
          eyebrow="Student"
          title="Behaviour summary"
          description="The running balance for the selected student."
        >
          <KpiRow>
            <StatCard
              label="Net points"
              value={formatNumber(behaviour.data.netPoints)}
              hint="Rewards less penalties"
              tone={behaviour.data.netPoints < 0 ? 'danger' : 'success'}
            />
            <StatCard
              label="Records"
              value={formatNumber(behaviour.data.recordCount)}
              hint="All time"
            />
            <StatCard
              label="Incidents"
              value={formatNumber(behaviour.data.incidents)}
              hint="Negative events"
              tone="warning"
            />
            <StatCard
              label="Rewards"
              value={formatNumber(behaviour.data.rewards)}
              hint="Positive events"
              tone="success"
            />
          </KpiRow>
        </WorkspacePanel>
      ) : null}

      <WorkspacePanel
        eyebrow="Analytics"
        title="By category and severity"
        description="Over the last ninety days."
      >
        {disciplineSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No data"
            description="Records appear here once logged."
          />
        ) : (
          <SimpleBarChart
            data={disciplineSeries}
            xKey="category"
            series={[{ key: 'count', label: 'Records' }]}
            horizontal
            height={Math.max(240, disciplineSeries.length * 32)}
          />
        )}
      </WorkspacePanel>

      <RecordDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editingId ? 'Edit record' : 'New discipline record'}
        description="Use a positive points delta for a reward and a negative one for a penalty."
        fields={[
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            required: true,
            span: 2,
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.studentCode} — ${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'title',
            label: 'Title',
            kind: 'text',
            required: true,
            span: 2,
          },
          {
            key: 'recordType',
            label: 'Type',
            kind: 'select',
            options: [
              { value: 'incident', label: 'Incident' },
              { value: 'warning', label: 'Warning' },
              { value: 'reward', label: 'Reward' },
              { value: 'counseling', label: 'Counselling' },
            ],
          },
          {
            key: 'categoryCode',
            label: 'Category',
            kind: 'select',
            options: [
              { value: 'behavior', label: 'Behaviour' },
              { value: 'attendance', label: 'Attendance' },
              { value: 'uniform', label: 'Uniform' },
              { value: 'academic_honesty', label: 'Academic honesty' },
              { value: 'bullying', label: 'Bullying' },
              { value: 'property', label: 'Property' },
              { value: 'other', label: 'Other' },
            ],
          },
          {
            key: 'severityCode',
            label: 'Severity',
            kind: 'select',
            options: [
              { value: 'minor', label: 'Minor' },
              { value: 'moderate', label: 'Moderate' },
              { value: 'major', label: 'Major' },
              { value: 'severe', label: 'Severe' },
            ],
          },
          {
            key: 'occurredAt',
            label: 'Occurred on',
            kind: 'date',
            required: true,
          },
          {
            key: 'sectionId',
            label: 'Section',
            kind: 'select',
            options: toOptions(sections, (section) => section.name),
          },
          { key: 'location', label: 'Location', kind: 'text' },
          {
            key: 'pointsDelta',
            label: 'Points delta',
            kind: 'number',
            min: -100,
            max: 100,
          },
          { key: 'witnessNames', label: 'Witnesses', kind: 'text' },
          {
            key: 'actionCode',
            label: 'Action taken',
            kind: 'select',
            options: [
              { value: 'verbal_warning', label: 'Verbal warning' },
              { value: 'written_warning', label: 'Written warning' },
              { value: 'detention', label: 'Detention' },
              { value: 'suspension', label: 'Suspension' },
              { value: 'community_service', label: 'Community service' },
              { value: 'parent_meeting', label: 'Parent meeting' },
              { value: 'none', label: 'None' },
            ],
          },
          { key: 'actionFromDate', label: 'Action from', kind: 'date' },
          { key: 'actionToDate', label: 'Action to', kind: 'date' },
          {
            key: 'counselorStaffId',
            label: 'Counsellor',
            kind: 'select',
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          { key: 'isConfidential', label: 'Confidential', kind: 'checkbox' },
          {
            key: 'actionDetail',
            label: 'Action detail',
            kind: 'textarea',
            span: 2,
          },
          {
            key: 'description',
            label: 'Description',
            kind: 'textarea',
            span: 2,
          },
          {
            key: 'counselingNotes',
            label: 'Counselling notes',
            kind: 'textarea',
            span: 2,
          },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submit}
        isPending={
          createDisciplineRecord.isPending || updateDisciplineRecord.isPending
        }
        error={error}
        submitLabel={editingId ? 'Save' : 'Create'}
      />
    </SchoolListScreen>
  )
}
