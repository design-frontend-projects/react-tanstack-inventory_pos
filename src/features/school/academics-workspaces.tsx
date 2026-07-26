'use client'

import * as React from 'react'
import type { DataTableColumn } from '#/components/data/data-table'
import { StatCard } from '#/components/data/stat-card'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  DateFilter,
  FilterBarRow,
  KpiRow,
  RecordDialog,
  SchoolCrudScreen,
  SchoolListScreen,
  SchoolScreen,
  SelectFilter,
  StatusBadge,
  WorkspaceEmptyState,
  WorkspacePanel,
  errorMessage,
  formatDate,
  formatNumber,
  nameById,
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import {
  useAssessmentMutations,
  useAssessmentScoreSheet,
  useAssessments,
  useSubstitutions,
  useTimetable,
  useTimetableAudit,
  useTimetableMutations,
} from '#/features/school/use-school-academics'
import { useSchoolStaff } from '#/features/school/use-school-people'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Academics screens: the weekly timetable grid (with live conflict checking),
// the teacher and room views of the same grid, daily substitutions, and
// continuous assessments with their score sheet.

const VIEW = ['school.academics.view']
const MANAGE = ['school.academics.manage']
const GRADES_ENTER = ['school.grades.enter']

const DAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

const DAY_OPTIONS = DAY_LABELS.map((label, index) => ({
  value: String(index),
  label,
}))

type SlotValues = {
  campusId: string
  academicYearId: string
  termId: string | null
  classId: string
  sectionId: string
  subjectId: string
  teacherStaffId: string | null
  roomId: string | null
  bellPeriodId: string
  dayOfWeek: number
  startTime: string
  endTime: string
  notes: string | null
}

// --- Weekly timetable grid --------------------------------------------------

export function TimetableScreen() {
  const reference = useSchoolReferenceData()
  const staff = useSchoolStaff({ isTeaching: true }, { take: 300 })
  const [sectionId, setSectionId] = React.useState('')
  const query = useTimetable({ sectionId: sectionId || undefined })
  const audit = useTimetableAudit({})
  const { createSlot, updateSlot, deleteSlot } = useTimetableMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = React.useState<string | null>(null)
  const [values, setValues] = React.useState<SlotValues>({
    campusId: '',
    academicYearId: '',
    termId: null,
    classId: '',
    sectionId: '',
    subjectId: '',
    teacherStaffId: null,
    roomId: null,
    bellPeriodId: '',
    dayOfWeek: 1,
    startTime: '08:00',
    endTime: '08:45',
    notes: null,
  })

  const slots = query.data?.slots ?? []
  const periods = query.data?.bellPeriods ?? []
  const subjects = query.data?.subjects ?? []
  const sections = query.data?.sections ?? []
  const rooms = query.data?.rooms ?? []
  const teachers = staff.data?.rows ?? []
  const campuses = reference.data?.campuses ?? []
  const years = reference.data?.academicYears ?? []
  const terms = reference.data?.terms ?? []
  const classes = reference.data?.classes ?? []

  const currentYearId =
    years.find((year) => year.isCurrent)?.id ?? years.at(0)?.id ?? ''
  const instructional = periods.filter((period) => period.isInstructional)
  const conflictSlotIds = new Set(
    (audit.data?.conflicts ?? []).flatMap((conflict) => [
      conflict.slotId,
      conflict.otherSlotId,
    ]),
  )

  const openCreate = (dayOfWeek: number, bellPeriodId: string) => {
    const period = periods.find((row) => row.id === bellPeriodId)
    const section = sections.find((row) => row.id === sectionId)
    setEditingId(null)
    setError(null)
    setValues({
      campusId: campuses.at(0)?.id ?? '',
      academicYearId: currentYearId,
      termId: terms.find((term) => term.isCurrent)?.id ?? null,
      classId: section?.classId ?? classes.at(0)?.id ?? '',
      sectionId: sectionId || (sections.at(0)?.id ?? ''),
      subjectId: subjects.at(0)?.id ?? '',
      teacherStaffId: null,
      roomId: section?.roomId ?? null,
      bellPeriodId,
      dayOfWeek,
      startTime: period?.startTime ?? '08:00',
      endTime: period?.endTime ?? '08:45',
      notes: null,
    })
    setDialogOpen(true)
  }

  const openEdit = (slotId: string) => {
    const slot = slots.find((row) => row.id === slotId)
    if (!slot) return
    setEditingId(slotId)
    setError(null)
    setValues({
      campusId: slot.campusId,
      academicYearId: slot.academicYearId,
      termId: slot.termId,
      classId: slot.classId,
      sectionId: slot.sectionId,
      subjectId: slot.subjectId,
      teacherStaffId: slot.teacherStaffId,
      roomId: slot.roomId,
      bellPeriodId: slot.bellPeriodId,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      notes: slot.notes,
    })
    setDialogOpen(true)
  }

  const submit = async () => {
    setError(null)
    try {
      if (editingId) {
        await updateSlot.mutateAsync({
          id: editingId,
          input: {
            subjectId: values.subjectId,
            teacherStaffId: values.teacherStaffId,
            roomId: values.roomId,
            bellPeriodId: values.bellPeriodId,
            dayOfWeek: values.dayOfWeek,
            startTime: values.startTime,
            endTime: values.endTime,
            notes: values.notes,
          },
        })
        notifySuccess('Slot updated')
      } else {
        await createSlot.mutateAsync({ input: values })
        notifySuccess('Slot added')
      }
      setDialogOpen(false)
    } catch (caught) {
      // The service reports which dimension clashed (section, teacher, or room).
      setError(errorMessage(caught))
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    try {
      await deleteSlot.mutateAsync({ id: pendingDelete })
      notifySuccess('Slot removed')
    } catch (caught) {
      notifyError(errorMessage(caught))
    } finally {
      setPendingDelete(null)
    }
  }

  const fields: Array<FormFieldSpec<SlotValues>> = [
    {
      key: 'academicYearId',
      label: 'Academic year',
      kind: 'select',
      required: true,
      options: toOptions(years, (year) => year.name),
    },
    {
      key: 'termId',
      label: 'Term',
      kind: 'select',
      options: toOptions(terms, (term) => term.name),
    },
    {
      key: 'campusId',
      label: 'Campus',
      kind: 'select',
      required: true,
      options: toOptions(campuses, (campus) => campus.name),
    },
    {
      key: 'classId',
      label: 'Class',
      kind: 'select',
      required: true,
      options: toOptions(classes, (klass) => klass.name),
    },
    {
      key: 'sectionId',
      label: 'Section',
      kind: 'select',
      required: true,
      options: toOptions(
        sections.filter(
          (section) => !values.classId || section.classId === values.classId,
        ),
        (section) => section.name,
      ),
    },
    {
      key: 'subjectId',
      label: 'Subject',
      kind: 'select',
      required: true,
      options: toOptions(subjects, (subject) => subject.name),
    },
    {
      key: 'teacherStaffId',
      label: 'Teacher',
      kind: 'select',
      options: teachers.map((row) => ({
        value: row.id,
        label: `${row.firstName} ${row.lastName}`,
      })),
    },
    {
      key: 'roomId',
      label: 'Room',
      kind: 'select',
      options: toOptions(rooms, (room) => room.name),
    },
    {
      key: 'dayOfWeek',
      label: 'Day',
      kind: 'select',
      required: true,
      options: DAY_OPTIONS,
    },
    {
      key: 'bellPeriodId',
      label: 'Period',
      kind: 'select',
      required: true,
      options: periods.map((period) => ({
        value: period.id,
        label: `${period.name} (${period.startTime}–${period.endTime})`,
      })),
    },
    { key: 'startTime', label: 'Start time', kind: 'time', required: true },
    { key: 'endTime', label: 'End time', kind: 'time', required: true },
    { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
  ]

  const slotAt = (dayOfWeek: number, bellPeriodId: string) =>
    slots.find(
      (slot) =>
        slot.dayOfWeek === dayOfWeek && slot.bellPeriodId === bellPeriodId,
    )

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="Academics"
      title="Build the weekly timetable."
      description="The grid is one section's week. A slot is rejected the moment it would double-book the section, the teacher, or the room — the message names which one clashed."
      viewPermissions={VIEW}
      metrics={[
        {
          label: 'Slots',
          value: query.isLoading ? '—' : formatNumber(slots.length),
          hint: sectionId ? 'In this section' : 'Across the school',
          tone: 'red',
        },
        {
          label: 'Conflicts',
          value: formatNumber(audit.data?.conflicts.length ?? 0),
          hint: 'Clashes in the full grid',
          tone: 'accent',
        },
        {
          label: 'Periods',
          value: formatNumber(instructional.length),
          hint: 'Instructional periods a day',
          tone: 'neutral',
        },
      ]}
      actions={
        canManage && instructional.length > 0 ? (
          <Button
            onClick={() => openCreate(1, instructional[0].id)}
            disabled={sections.length === 0}
          >
            Add slot
          </Button>
        ) : null
      }
    >
      <WorkspacePanel
        eyebrow="Grid"
        title="Weekly view"
        description="Pick a section to see its week. Click any cell to add or edit a lesson."
      >
        <FilterBarRow>
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="All sections"
          />
        </FilterBarRow>

        {instructional.length === 0 ? (
          <WorkspaceEmptyState
            title="No bell periods configured"
            description="Define the daily periods in School Setup → Bell periods first."
          />
        ) : !sectionId ? (
          <WorkspaceEmptyState
            title="Choose a section"
            description="The grid shows one section's week at a time."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th className="w-28 text-left font-medium text-muted-foreground">
                    Period
                  </th>
                  {DAY_LABELS.map((label, index) => (
                    <th
                      key={label}
                      className="text-left font-medium text-muted-foreground"
                    >
                      {label.slice(0, 3)}
                      <span className="sr-only"> (day {index})</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {instructional.map((period) => (
                  <tr key={period.id}>
                    <th className="text-left align-top font-normal">
                      <span className="block font-medium">{period.name}</span>
                      <span className="text-muted-foreground">
                        {period.startTime}–{period.endTime}
                      </span>
                    </th>
                    {DAY_LABELS.map((label, dayOfWeek) => {
                      const slot = slotAt(dayOfWeek, period.id)
                      const clashes = slot
                        ? conflictSlotIds.has(slot.id)
                        : false

                      return (
                        <td key={`${period.id}-${label}`} className="align-top">
                          {slot ? (
                            <button
                              type="button"
                              disabled={!canManage}
                              onClick={() => openEdit(slot.id)}
                              className={`w-full rounded-lg border px-2 py-1.5 text-left ${
                                clashes
                                  ? 'border-destructive/50 bg-destructive/10'
                                  : 'border-border bg-card'
                              }`}
                            >
                              <span className="block font-medium">
                                {nameById(
                                  subjects,
                                  slot.subjectId,
                                  (subject) => subject.name,
                                )}
                              </span>
                              <span className="block text-muted-foreground">
                                {slot.teacherStaffId
                                  ? nameById(
                                      teachers,
                                      slot.teacherStaffId,
                                      (row) =>
                                        `${row.firstName} ${row.lastName}`,
                                    )
                                  : 'No teacher'}
                              </span>
                              <span className="block text-muted-foreground">
                                {slot.roomId
                                  ? nameById(
                                      rooms,
                                      slot.roomId,
                                      (room) => room.name,
                                    )
                                  : '—'}
                              </span>
                            </button>
                          ) : canManage ? (
                            <button
                              type="button"
                              onClick={() => openCreate(dayOfWeek, period.id)}
                              className="w-full rounded-lg border border-dashed border-border px-2 py-3 text-muted-foreground hover:border-primary/50 hover:text-foreground"
                            >
                              +
                            </button>
                          ) : (
                            <span className="block rounded-lg border border-dashed border-border px-2 py-3 text-center text-muted-foreground">
                              —
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {editingId && canManage ? (
          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setPendingDelete(editingId)}
            >
              Delete the slot being edited
            </Button>
          </div>
        ) : null}
      </WorkspacePanel>

      <ConflictPanel />

      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingId ? 'Edit timetable slot' : 'Add timetable slot'}
        description="A clash on the section, teacher, or room is rejected on save."
        fields={fields}
        values={values}
        onChange={setValues}
        onSubmit={submit}
        isPending={createSlot.isPending || updateSlot.isPending}
        error={error}
        submitLabel={editingId ? 'Save slot' : 'Add slot'}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null)
        }}
        title="Remove this timetable slot?"
        description="The lesson disappears from the grid. Attendance already taken against it is kept."
        confirmLabel="Remove"
        onConfirm={confirmDelete}
      />
    </SchoolScreen>
  )
}

function ConflictPanel() {
  const audit = useTimetableAudit({})
  const conflicts = audit.data?.conflicts ?? []

  return (
    <WorkspacePanel
      eyebrow="Audit"
      title="Timetable conflicts"
      description="Every clash currently present in the year's grid — run this after a bulk edit or import."
    >
      {conflicts.length === 0 ? (
        <WorkspaceEmptyState
          title="No conflicts"
          description={`Checked ${formatNumber(audit.data?.slotCount ?? 0)} slots — the grid is clean.`}
        />
      ) : (
        <ul className="space-y-1.5">
          {conflicts.map((conflict) => (
            <li
              key={`${conflict.slotId}-${conflict.otherSlotId}-${conflict.dimension}`}
              className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
            >
              <span className="font-medium capitalize">
                {conflict.dimension}
              </span>{' '}
              — {conflict.message}
            </li>
          ))}
        </ul>
      )}
    </WorkspacePanel>
  )
}

// --- Teacher view -----------------------------------------------------------

export function TeacherTimetableScreen() {
  const staff = useSchoolStaff({ isTeaching: true }, { take: 300 })
  const [teacherStaffId, setTeacherStaffId] = React.useState('')
  const query = useTimetable({ teacherStaffId: teacherStaffId || undefined })

  const teachers = staff.data?.rows ?? []

  return (
    <TimetableLensScreen
      eyebrow="Academics"
      title="One teacher's week."
      description="The same grid seen from a teacher's side — useful for checking load before adding another class, and for finding cover when they are away."
      filterLabel="Teacher"
      filterValue={teacherStaffId}
      onFilterChange={setTeacherStaffId}
      filterOptions={teachers.map((row) => ({
        value: row.id,
        label: `${row.firstName} ${row.lastName}`,
      }))}
      allLabel="Choose a teacher"
      emptyPrompt="Pick a teacher to see their week."
      query={query}
      secondaryLabel={(slot, lookups) =>
        nameById(lookups.sections, slot.sectionId, (section) => section.name)
      }
    />
  )
}

// --- Room view --------------------------------------------------------------

export function RoomTimetableScreen() {
  const [roomId, setRoomId] = React.useState('')
  const query = useTimetable({ roomId: roomId || undefined })
  const rooms = query.data?.rooms ?? []

  return (
    <TimetableLensScreen
      eyebrow="Academics"
      title="Room occupancy."
      description="Which room is in use when. A room can only hold one lesson per period, so an empty cell here is genuinely bookable."
      filterLabel="Room"
      filterValue={roomId}
      onFilterChange={setRoomId}
      filterOptions={toOptions(rooms, (room) => room.name)}
      allLabel="Choose a room"
      emptyPrompt="Pick a room to see its week."
      query={query}
      secondaryLabel={(slot, lookups) =>
        nameById(lookups.sections, slot.sectionId, (section) => section.name)
      }
    />
  )
}

type TimetableQuery = ReturnType<typeof useTimetable>
type TimetableSlot = NonNullable<TimetableQuery['data']>['slots'][number]
type TimetableLookups = NonNullable<TimetableQuery['data']>

// Shared read-only lens over the timetable, used by the teacher and room views so
// both stay in step with the builder's grid.
function TimetableLensScreen({
  eyebrow,
  title,
  description,
  filterLabel,
  filterValue,
  onFilterChange,
  filterOptions,
  allLabel,
  emptyPrompt,
  query,
  secondaryLabel,
}: {
  eyebrow: string
  title: string
  description: string
  filterLabel: string
  filterValue: string
  onFilterChange: (value: string) => void
  filterOptions: Array<{ value: string; label: string }>
  allLabel: string
  emptyPrompt: string
  query: TimetableQuery
  secondaryLabel: (slot: TimetableSlot, lookups: TimetableLookups) => string
}) {
  const slots = query.data?.slots ?? []
  const periods = (query.data?.bellPeriods ?? []).filter(
    (period) => period.isInstructional,
  )
  const subjects = query.data?.subjects ?? []
  const lookups = query.data

  return (
    <SchoolScreen
      eyebrow={eyebrow}
      title={title}
      description={description}
      viewPermissions={VIEW}
      metrics={[
        {
          label: 'Scheduled periods',
          value: query.isLoading ? '—' : formatNumber(slots.length),
          hint: 'In the current selection',
          tone: 'red',
        },
        {
          label: 'Free periods',
          value: formatNumber(Math.max(0, periods.length * 5 - slots.length)),
          hint: 'Across a five-day week',
          tone: 'accent',
        },
        {
          label: 'Distinct subjects',
          value: formatNumber(
            new Set(slots.map((slot) => slot.subjectId)).size,
          ),
          hint: 'Being taught',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Grid"
        title="Weekly view"
        description="Read-only — edit the timetable from the builder."
      >
        <FilterBarRow>
          <SelectFilter
            label={filterLabel}
            value={filterValue}
            onChange={onFilterChange}
            options={filterOptions}
            allLabel={allLabel}
          />
        </FilterBarRow>

        {!filterValue ? (
          <WorkspaceEmptyState
            title="Nothing selected"
            description={emptyPrompt}
          />
        ) : periods.length === 0 ? (
          <WorkspaceEmptyState
            title="No bell periods configured"
            description="Define the daily periods in School Setup first."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th className="w-28 text-left font-medium text-muted-foreground">
                    Period
                  </th>
                  {DAY_LABELS.map((label) => (
                    <th
                      key={label}
                      className="text-left font-medium text-muted-foreground"
                    >
                      {label.slice(0, 3)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {periods.map((period) => (
                  <tr key={period.id}>
                    <th className="text-left align-top font-normal">
                      <span className="block font-medium">{period.name}</span>
                      <span className="text-muted-foreground">
                        {period.startTime}–{period.endTime}
                      </span>
                    </th>
                    {DAY_LABELS.map((label, dayOfWeek) => {
                      const slot = slots.find(
                        (row) =>
                          row.dayOfWeek === dayOfWeek &&
                          row.bellPeriodId === period.id,
                      )

                      return (
                        <td key={`${period.id}-${label}`} className="align-top">
                          {slot && lookups ? (
                            <div className="rounded-lg border border-border bg-card px-2 py-1.5">
                              <span className="block font-medium">
                                {nameById(
                                  subjects,
                                  slot.subjectId,
                                  (subject) => subject.name,
                                )}
                              </span>
                              <span className="block text-muted-foreground">
                                {secondaryLabel(slot, lookups)}
                              </span>
                            </div>
                          ) : (
                            <span className="block rounded-lg border border-dashed border-border px-2 py-3 text-center text-muted-foreground">
                              Free
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </WorkspacePanel>
    </SchoolScreen>
  )
}

// --- Substitutions ----------------------------------------------------------

type SubstitutionRow = NonNullable<
  ReturnType<typeof useSubstitutions>['data']
>['substitutions'][number]

export function SubstitutionsScreen() {
  const [from, setFrom] = React.useState(new Date().toISOString().slice(0, 10))
  const [statusCode, setStatusCode] = React.useState('')
  const query = useSubstitutions({
    from: from ? new Date(from) : undefined,
    statusCode: statusCode || undefined,
  })
  const timetable = useTimetable({})
  const staff = useSchoolStaff({ isTeaching: true }, { take: 300 })
  const { assignSubstitution, cancelSubstitution } = useTimetableMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [assignOpen, setAssignOpen] = React.useState(false)
  const [assignError, setAssignError] = React.useState<string | null>(null)
  const [assignValues, setAssignValues] = React.useState({
    timetableId: '',
    substituteDate: new Date().toISOString().slice(0, 10),
    substituteStaffId: '',
    roomId: null as string | null,
    reasonCode: null as string | null,
    reason: null as string | null,
  })

  const rows = query.data?.substitutions ?? []
  const onLeave = query.data?.staffOnLeave ?? []
  const slots = timetable.data?.slots ?? []
  const subjects = timetable.data?.subjects ?? []
  const sections = timetable.data?.sections ?? []
  const rooms = timetable.data?.rooms ?? []
  const teachers = staff.data?.rows ?? []

  const teacherLabel = (id: string | null) =>
    id
      ? nameById(teachers, id, (row) => `${row.firstName} ${row.lastName}`)
      : '—'

  const slotLabel = (id: string) => {
    const slot = slots.find((row) => row.id === id)
    if (!slot) return '—'
    return `${DAY_LABELS[slot.dayOfWeek]?.slice(0, 3) ?? '?'} ${slot.startTime} · ${nameById(
      subjects,
      slot.subjectId,
      (subject) => subject.name,
    )} · ${nameById(sections, slot.sectionId, (section) => section.name)}`
  }

  const submitAssign = async () => {
    setAssignError(null)
    try {
      await assignSubstitution.mutateAsync({
        input: {
          ...assignValues,
          substituteDate: new Date(assignValues.substituteDate),
        },
      })
      notifySuccess('Cover arranged')
      setAssignOpen(false)
    } catch (caught) {
      setAssignError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<SubstitutionRow>> = [
    {
      id: 'date',
      header: 'Date',
      alwaysVisible: true,
      cell: (row) => formatDate(row.substituteDate),
      sortValue: (row) => formatDate(row.substituteDate),
    },
    {
      id: 'lesson',
      header: 'Lesson',
      cell: (row) => slotLabel(row.timetableId),
    },
    {
      id: 'original',
      header: 'Absent teacher',
      cell: (row) => teacherLabel(row.originalStaffId),
    },
    {
      id: 'substitute',
      header: 'Covered by',
      cell: (row) => (
        <span className="font-medium">
          {teacherLabel(row.substituteStaffId)}
        </span>
      ),
    },
    {
      id: 'room',
      header: 'Room',
      cell: (row) => nameById(rooms, row.roomId, (room) => room.name),
    },
    { id: 'reason', header: 'Reason', cell: (row) => row.reason ?? '—' },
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
        canManage && row.statusCode === 'confirmed' ? (
          <Button
            size="xs"
            variant="destructive"
            onClick={() => {
              void cancelSubstitution
                .mutateAsync({ id: row.id })
                .then(() => notifySuccess('Cover cancelled'))
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
          >
            Cancel
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Academics"
      title="Arrange cover."
      description="A substitute must be genuinely free: the service rejects the assignment if they have their own lesson, or another cover, in the same period that day."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setAssignValues({
                timetableId: slots.at(0)?.id ?? '',
                substituteDate: from || new Date().toISOString().slice(0, 10),
                substituteStaffId: teachers.at(0)?.id ?? '',
                roomId: null,
                reasonCode: null,
                reason: null,
              })
              setAssignError(null)
              setAssignOpen(true)
            }}
          >
            Assign cover
          </Button>
        ) : null
      }
      panelTitle="Substitutions"
      panelDescription="Cover arranged from the selected date onward."
      toolbar={
        <>
          <DateFilter label="From" value={from} onChange={setFrom} />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'confirmed', label: 'Confirmed' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Cover arranged',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'From the selected date',
          tone: 'red',
        },
        {
          label: 'Staff on leave',
          value: formatNumber(onLeave.length),
          hint: 'Approved leave that day',
          tone: 'accent',
        },
        {
          label: 'Cancelled',
          value: String(
            rows.filter((row) => row.statusCode === 'cancelled').length,
          ),
          hint: 'No longer needed',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No cover arranged"
      emptyDescription="Assign a substitute for a lesson to see it here."
      exportFileName="school-substitutions"
    >
      <WorkspacePanel
        eyebrow="Needs cover"
        title="Approved leave on this date"
        description="Each of these teachers' lessons needs a substitute."
      >
        {onLeave.length === 0 ? (
          <WorkspaceEmptyState
            title="Nobody is on leave"
            description="No approved leave covers the selected date."
          />
        ) : (
          <ul className="space-y-1.5">
            {onLeave.map((leave) => (
              <li
                key={leave.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
              >
                <span className="font-medium">
                  {teacherLabel(leave.staffProfileId)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {leave.leaveTypeCode} · {formatDate(leave.fromDate)} →{' '}
                  {formatDate(leave.toDate)}
                  {leave.substitutionArranged ? ' · cover arranged' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </WorkspacePanel>

      <RecordDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        title="Assign cover"
        fields={[
          {
            key: 'timetableId',
            label: 'Lesson',
            kind: 'select',
            required: true,
            span: 2,
            options: slots.map((slot) => ({
              value: slot.id,
              label: slotLabel(slot.id),
            })),
          },
          {
            key: 'substituteDate',
            label: 'Date',
            kind: 'date',
            required: true,
          },
          {
            key: 'substituteStaffId',
            label: 'Substitute',
            kind: 'select',
            required: true,
            options: teachers.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'roomId',
            label: 'Room',
            kind: 'select',
            options: toOptions(rooms, (room) => room.name),
          },
          { key: 'reasonCode', label: 'Reason code', kind: 'text' },
          { key: 'reason', label: 'Reason', kind: 'textarea', span: 2 },
        ]}
        values={assignValues}
        onChange={setAssignValues}
        onSubmit={submitAssign}
        isPending={assignSubstitution.isPending}
        error={assignError}
        submitLabel="Assign"
      />
    </SchoolListScreen>
  )
}

// --- Assessments ------------------------------------------------------------

type AssessmentRow = NonNullable<
  ReturnType<typeof useAssessments>['data']
>[number]

type AssessmentValues = {
  academicYearId: string
  termId: string | null
  sectionId: string
  subjectId: string
  code: string
  title: string
  assessmentType:
    | 'assignment'
    | 'quiz'
    | 'project'
    | 'practical'
    | 'presentation'
  maxMark: number
  passMark: number
  weightPercent: number
  assignedOn: string | null
  dueOn: string | null
  instructions: string | null
}

export function AssessmentsScreen() {
  const reference = useSchoolReferenceData()
  const [sectionId, setSectionId] = React.useState('')
  const [subjectId, setSubjectId] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('')
  const query = useAssessments({
    sectionId: sectionId || undefined,
    subjectId: subjectId || undefined,
    statusCode: statusCode || undefined,
  })
  const { createAssessment, updateAssessment, deleteAssessment } =
    useAssessmentMutations()
  const { can } = usePermissions()

  const [scoreSheetFor, setScoreSheetFor] = React.useState<string | null>(null)

  const rows = query.data ?? []
  const years = reference.data?.academicYears ?? []
  const terms = reference.data?.terms ?? []
  const sections = reference.data?.sections ?? []
  const subjects = reference.data?.subjects ?? []
  const currentYearId =
    years.find((year) => year.isCurrent)?.id ?? years.at(0)?.id ?? ''

  const columns: Array<DataTableColumn<AssessmentRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'title',
      header: 'Assessment',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.title}</span>,
      sortValue: (row) => row.title,
    },
    { id: 'type', header: 'Type', cell: (row) => row.assessmentType },
    {
      id: 'section',
      header: 'Section',
      cell: (row) =>
        nameById(sections, row.sectionId, (section) => section.name),
    },
    {
      id: 'subject',
      header: 'Subject',
      cell: (row) =>
        nameById(subjects, row.subjectId, (subject) => subject.name),
    },
    {
      id: 'marks',
      header: 'Max',
      align: 'end',
      cell: (row) => row.maxMark,
    },
    {
      id: 'weight',
      header: 'Weight',
      align: 'end',
      cell: (row) => `${row.weightPercent}%`,
    },
    { id: 'due', header: 'Due', cell: (row) => formatDate(row.dueOn) },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.marksEntered ? 'marked' : row.statusCode} />
      ),
    },
    {
      id: 'scores',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        can(GRADES_ENTER) ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => setScoreSheetFor(row.id)}
          >
            Marks
          </Button>
        ) : null,
    },
  ]

  const fields: Array<FormFieldSpec<AssessmentValues>> = [
    {
      key: 'academicYearId',
      label: 'Academic year',
      kind: 'select',
      required: true,
      options: toOptions(years, (year) => year.name),
    },
    {
      key: 'termId',
      label: 'Term',
      kind: 'select',
      options: toOptions(terms, (term) => term.name),
    },
    {
      key: 'sectionId',
      label: 'Section',
      kind: 'select',
      required: true,
      options: toOptions(sections, (section) => section.name),
    },
    {
      key: 'subjectId',
      label: 'Subject',
      kind: 'select',
      required: true,
      options: toOptions(subjects, (subject) => subject.name),
    },
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'title', label: 'Title', kind: 'text', required: true },
    {
      key: 'assessmentType',
      label: 'Type',
      kind: 'select',
      options: [
        { value: 'assignment', label: 'Assignment' },
        { value: 'quiz', label: 'Quiz' },
        { value: 'project', label: 'Project' },
        { value: 'practical', label: 'Practical' },
        { value: 'presentation', label: 'Presentation' },
      ],
    },
    { key: 'maxMark', label: 'Maximum mark', kind: 'number', min: 1 },
    { key: 'passMark', label: 'Pass mark', kind: 'number', min: 0 },
    {
      key: 'weightPercent',
      label: 'Weight (%)',
      kind: 'number',
      min: 0,
      max: 100,
      hint: 'How much this counts toward the term aggregate.',
    },
    { key: 'assignedOn', label: 'Assigned on', kind: 'date' },
    { key: 'dueOn', label: 'Due on', kind: 'date' },
    { key: 'instructions', label: 'Instructions', kind: 'textarea', span: 2 },
  ]

  return (
    <SchoolCrudScreen<AssessmentRow, AssessmentValues>
      eyebrow="Academics"
      title="Continuous assessment."
      description="Assignments, quizzes, and projects. A teacher may only create or mark an assessment for a section and subject they are assigned to."
      entityLabel="assessment"
      viewPermissions={VIEW}
      managePermissions={GRADES_ENTER}
      panelTitle="Assessments"
      panelDescription="Open Marks to enter the score sheet."
      toolbar={
        <>
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="All sections"
          />
          <SelectFilter
            label="Subject"
            value={subjectId}
            onChange={setSubjectId}
            options={toOptions(subjects, (subject) => subject.name)}
            allLabel="All subjects"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'marked', label: 'Marked' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Assessments',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Awaiting marks',
          value: String(rows.filter((row) => !row.marksEntered).length),
          hint: 'Not yet marked',
          tone: 'accent',
        },
        {
          label: 'Due this week',
          value: String(
            rows.filter((row) => {
              if (!row.dueOn) return false
              const due = new Date(row.dueOn).getTime()
              const now = Date.now()
              return due >= now && due <= now + 7 * 24 * 60 * 60 * 1000
            }).length,
          ),
          hint: 'Next seven days',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-assessments"
      fields={fields}
      emptyValues={{
        academicYearId: currentYearId,
        termId: terms.find((term) => term.isCurrent)?.id ?? null,
        sectionId: sections.at(0)?.id ?? '',
        subjectId: subjects.at(0)?.id ?? '',
        code: '',
        title: '',
        assessmentType: 'assignment',
        maxMark: 100,
        passMark: 50,
        weightPercent: 0,
        assignedOn: new Date().toISOString().slice(0, 10),
        dueOn: null,
        instructions: null,
      }}
      toFormValues={(row) => ({
        academicYearId: row.academicYearId,
        termId: row.termId,
        sectionId: row.sectionId,
        subjectId: row.subjectId,
        code: row.code,
        title: row.title,
        assessmentType:
          row.assessmentType as AssessmentValues['assessmentType'],
        maxMark: Number(row.maxMark),
        passMark: Number(row.passMark),
        weightPercent: Number(row.weightPercent),
        assignedOn: toDateInputValue(row.assignedOn),
        dueOn: toDateInputValue(row.dueOn),
        instructions: row.instructions,
      })}
      onCreate={(values) =>
        createAssessment.mutateAsync({
          input: {
            ...values,
            assignedOn: values.assignedOn ? new Date(values.assignedOn) : null,
            dueOn: values.dueOn ? new Date(values.dueOn) : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateAssessment.mutateAsync({
          id,
          input: {
            ...values,
            assignedOn: values.assignedOn ? new Date(values.assignedOn) : null,
            dueOn: values.dueOn ? new Date(values.dueOn) : null,
          },
        })
      }
      onDelete={(row) => deleteAssessment.mutateAsync({ id: row.id })}
      isSaving={createAssessment.isPending || updateAssessment.isPending}
    >
      <AssessmentScoreSheetDialog
        assessmentId={scoreSheetFor}
        onClose={() => setScoreSheetFor(null)}
      />
    </SchoolCrudScreen>
  )
}

type ScoreDraft = {
  obtainedMark: number | null
  isAbsent: boolean
  remark: string | null
}
type ScoreDrafts = Record<string, ScoreDraft | undefined>

function AssessmentScoreSheetDialog({
  assessmentId,
  onClose,
}: {
  assessmentId: string | null
  onClose: () => void
}) {
  const sheet = useAssessmentScoreSheet(assessmentId)
  const { saveGrades } = useAssessmentMutations()
  const [drafts, setDrafts] = React.useState<ScoreDrafts>({})
  const [error, setError] = React.useState<string | null>(null)

  const assessment = sheet.data?.assessment
  const roster = sheet.data?.roster ?? []
  const maxMark = assessment ? Number(assessment.maxMark) : 100

  React.useEffect(() => {
    if (!sheet.data) return
    const seeded: ScoreDrafts = {}
    for (const student of sheet.data.roster) {
      const entry = sheet.data.entries.find(
        (row) => row.studentId === student.id,
      )
      seeded[student.id] = {
        obtainedMark:
          entry?.obtainedMark === null || entry?.obtainedMark === undefined
            ? null
            : Number(entry.obtainedMark),
        isAbsent: entry?.isAbsent ?? false,
        remark: entry?.remark ?? null,
      }
    }
    setDrafts(seeded)
  }, [sheet.data])

  const save = async () => {
    if (!assessmentId) return
    setError(null)
    try {
      await saveGrades.mutateAsync({
        id: assessmentId,
        input: {
          rows: roster.map((student) => ({
            studentId: student.id,
            obtainedMark: drafts[student.id]?.obtainedMark ?? null,
            isAbsent: drafts[student.id]?.isAbsent ?? false,
            remark: drafts[student.id]?.remark ?? null,
          })),
        },
      })
      notifySuccess('Marks saved')
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      open={assessmentId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{assessment?.title ?? 'Score sheet'}</DialogTitle>
          <DialogDescription>
            {assessment
              ? `Out of ${maxMark}, pass mark ${Number(assessment.passMark)}. A mark outside 0–${maxMark} is rejected.`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {sheet.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading roster…</p>
        ) : roster.length === 0 ? (
          <WorkspaceEmptyState
            title="No students in this section"
            description="Enrol students before entering marks."
          />
        ) : (
          <>
            <KpiRow>
              <StatCard
                label="Students"
                value={formatNumber(roster.length)}
                hint="On the sheet"
              />
              <StatCard
                label="Marked"
                value={formatNumber(
                  roster.filter(
                    (student) => drafts[student.id]?.obtainedMark !== null,
                  ).length,
                )}
                hint="Have a mark"
              />
              <StatCard
                label="Absent"
                value={formatNumber(
                  roster.filter((student) => drafts[student.id]?.isAbsent)
                    .length,
                )}
                hint="Scored zero"
              />
            </KpiRow>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2">Student</th>
                    <th className="py-2">Mark</th>
                    <th className="py-2">Absent</th>
                    <th className="py-2">Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.map((student) => {
                    const draft = drafts[student.id]
                    return (
                      <tr
                        key={student.id}
                        className="border-b border-border/60"
                      >
                        <td className="py-2">
                          {student.firstName} {student.lastName}
                        </td>
                        <td className="py-2">
                          <Input
                            type="number"
                            min={0}
                            max={maxMark}
                            className="w-24"
                            disabled={draft?.isAbsent}
                            value={draft?.obtainedMark ?? ''}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [student.id]: {
                                  ...(current[student.id] ?? {
                                    isAbsent: false,
                                    remark: null,
                                  }),
                                  obtainedMark:
                                    event.target.value === ''
                                      ? null
                                      : Number(event.target.value),
                                },
                              }))
                            }
                          />
                        </td>
                        <td className="py-2">
                          <input
                            type="checkbox"
                            checked={draft?.isAbsent ?? false}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [student.id]: {
                                  ...(current[student.id] ?? {
                                    obtainedMark: null,
                                    remark: null,
                                  }),
                                  isAbsent: event.target.checked,
                                },
                              }))
                            }
                          />
                        </td>
                        <td className="py-2">
                          <Input
                            className="min-w-40"
                            value={draft?.remark ?? ''}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [student.id]: {
                                  ...(current[student.id] ?? {
                                    obtainedMark: null,
                                    isAbsent: false,
                                  }),
                                  remark: event.target.value || null,
                                },
                              }))
                            }
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                onClick={() => void save()}
                disabled={saveGrades.isPending}
              >
                {saveGrades.isPending ? 'Saving…' : 'Save marks'}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
