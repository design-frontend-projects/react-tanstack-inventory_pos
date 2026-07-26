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
  FilterBarRow,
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
  formatMoney,
  formatNumber,
  formatPercent,
  nameById,
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import {
  usePayrollLinks,
  useSchoolStaff,
  useStaffContracts,
  useStaffLeave,
  useStaffMember,
  useStaffMutations,
  useTeacherAssignments,
  useTeachingLoad,
} from '#/features/school/use-school-people'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// School staffing screens. HR owns the employee master; this overlay records who
// teaches what, their contract, leave, and the payroll inputs the HR run reads.

const VIEW = ['school.hr.view']
const MANAGE = ['school.hr.manage']

const STAFF_TYPE_OPTIONS = [
  { value: 'teacher', label: 'Teacher' },
  { value: 'administrator', label: 'Administrator' },
  { value: 'support', label: 'Support' },
  { value: 'librarian', label: 'Librarian' },
  { value: 'nurse', label: 'Nurse' },
  { value: 'driver', label: 'Driver' },
  { value: 'security', label: 'Security' },
  { value: 'other', label: 'Other' },
]

// --- Staff directory --------------------------------------------------------

type StaffRow = NonNullable<
  ReturnType<typeof useSchoolStaff>['data']
>['rows'][number]

type StaffValues = {
  campusId: string | null
  firstName: string
  lastName: string
  staffType:
    | 'teacher'
    | 'administrator'
    | 'support'
    | 'librarian'
    | 'nurse'
    | 'driver'
    | 'security'
    | 'other'
  designation: string | null
  email: string | null
  phone: string | null
  qualification: string | null
  specialization: string | null
  experienceYears: number | null
  joinedOn: string | null
  isTeaching: boolean
  maxWeeklyPeriods: number | null
  notes: string | null
}

export function SchoolStaffScreen() {
  const reference = useSchoolReferenceData()
  const [staffType, setStaffType] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('active')
  const [search, setSearch] = React.useState('')
  const query = useSchoolStaff(
    {
      staffType: staffType || undefined,
      statusCode: statusCode || undefined,
      search: search || undefined,
    },
    { take: 200 },
  )
  const { createStaff, updateStaff, deactivateStaff } = useStaffMutations()
  const [detailFor, setDetailFor] = React.useState<string | null>(null)

  const rows = query.data?.rows ?? []
  const campuses = reference.data?.campuses ?? []

  const columns: Array<DataTableColumn<StaffRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.staffCode}</span>,
    },
    {
      id: 'name',
      header: 'Staff',
      alwaysVisible: true,
      cell: (row) => (
        <button
          type="button"
          className="text-left font-medium underline-offset-2 hover:underline"
          onClick={() => setDetailFor(row.id)}
        >
          {row.firstName} {row.lastName}
        </button>
      ),
      sortValue: (row) => `${row.lastName} ${row.firstName}`,
    },
    { id: 'type', header: 'Type', cell: (row) => row.staffType },
    {
      id: 'designation',
      header: 'Designation',
      cell: (row) => row.designation ?? '—',
    },
    {
      id: 'campus',
      header: 'Campus',
      cell: (row) => nameById(campuses, row.campusId, (campus) => campus.name),
      defaultHidden: true,
    },
    { id: 'phone', header: 'Phone', cell: (row) => row.phone ?? '—' },
    { id: 'email', header: 'Email', cell: (row) => row.email ?? '—' },
    {
      id: 'teaching',
      header: 'Teaching',
      cell: (row) => (row.isTeaching ? 'Yes' : 'No'),
    },
    {
      id: 'load',
      header: 'Max periods',
      align: 'end',
      cell: (row) => row.maxWeeklyPeriods ?? '—',
    },
    {
      id: 'employee',
      header: 'HR link',
      cell: (row) => (row.employeeId ? 'Linked' : '—'),
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
  ]

  const fields: Array<FormFieldSpec<StaffValues>> = [
    { key: 'firstName', label: 'First name', kind: 'text', required: true },
    { key: 'lastName', label: 'Last name', kind: 'text', required: true },
    {
      key: 'staffType',
      label: 'Staff type',
      kind: 'select',
      options: STAFF_TYPE_OPTIONS,
    },
    { key: 'designation', label: 'Designation', kind: 'text' },
    {
      key: 'campusId',
      label: 'Campus',
      kind: 'select',
      options: toOptions(campuses, (campus) => campus.name),
    },
    { key: 'email', label: 'Email', kind: 'text' },
    { key: 'phone', label: 'Phone', kind: 'text' },
    { key: 'qualification', label: 'Qualification', kind: 'text' },
    { key: 'specialization', label: 'Specialization', kind: 'text' },
    {
      key: 'experienceYears',
      label: 'Years of experience',
      kind: 'number',
      min: 0,
    },
    { key: 'joinedOn', label: 'Joined on', kind: 'date' },
    { key: 'isTeaching', label: 'Teaching staff', kind: 'checkbox' },
    {
      key: 'maxWeeklyPeriods',
      label: 'Maximum weekly periods',
      kind: 'number',
      min: 0,
      max: 60,
      hint: 'Assignments beyond this ceiling are rejected.',
    },
    { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
  ]

  return (
    <SchoolCrudScreen<StaffRow, StaffValues>
      eyebrow="Staff"
      title="School staff."
      description="The education overlay on the HR employee record. The weekly-period ceiling set here is what blocks an over-allocation when a teacher is assigned another class."
      entityLabel="staff member"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Staff directory"
      panelDescription="Click a name to see assignments, contracts, and leave."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Name, code, or email"
          />
          <SelectFilter
            label="Type"
            value={staffType}
            onChange={setStaffType}
            options={STAFF_TYPE_OPTIONS}
            allLabel="All types"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Staff',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Teaching',
          value: String(rows.filter((row) => row.isTeaching).length),
          hint: 'Can be timetabled',
          tone: 'accent',
        },
        {
          label: 'Linked to HR',
          value: String(rows.filter((row) => row.employeeId).length),
          hint: 'Have an employee record',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-staff"
      fields={fields}
      emptyValues={{
        campusId: campuses.at(0)?.id ?? null,
        firstName: '',
        lastName: '',
        staffType: 'teacher',
        designation: null,
        email: null,
        phone: null,
        qualification: null,
        specialization: null,
        experienceYears: null,
        joinedOn: new Date().toISOString().slice(0, 10),
        isTeaching: true,
        maxWeeklyPeriods: null,
        notes: null,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        firstName: row.firstName,
        lastName: row.lastName,
        staffType: row.staffType as StaffValues['staffType'],
        designation: row.designation,
        email: row.email,
        phone: row.phone,
        qualification: row.qualification,
        specialization: row.specialization,
        experienceYears:
          row.experienceYears === null ? null : Number(row.experienceYears),
        joinedOn: toDateInputValue(row.joinedOn),
        isTeaching: row.isTeaching,
        maxWeeklyPeriods: row.maxWeeklyPeriods,
        notes: row.notes,
      })}
      onCreate={(values) =>
        createStaff.mutateAsync({
          input: {
            ...values,
            joinedOn: values.joinedOn ? new Date(values.joinedOn) : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateStaff.mutateAsync({
          id,
          input: {
            ...values,
            joinedOn: values.joinedOn ? new Date(values.joinedOn) : null,
          },
        })
      }
      onDelete={(row) => deactivateStaff.mutateAsync({ id: row.id })}
      isSaving={createStaff.isPending || updateStaff.isPending}
    >
      <StaffDetailDialog
        staffId={detailFor}
        onClose={() => setDetailFor(null)}
      />
    </SchoolCrudScreen>
  )
}

function StaffDetailDialog({
  staffId,
  onClose,
}: {
  staffId: string | null
  onClose: () => void
}) {
  const detail = useStaffMember(staffId)
  const reference = useSchoolReferenceData()

  const staff = detail.data?.staff
  const assignments = detail.data?.assignments ?? []
  const contracts = detail.data?.contracts ?? []
  const leave = detail.data?.leaveRequests ?? []
  const sections = reference.data?.sections ?? []
  const subjects = reference.data?.subjects ?? []

  return (
    <Dialog
      open={staffId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {staff ? `${staff.firstName} ${staff.lastName}` : 'Staff record'}
          </DialogTitle>
          <DialogDescription>
            {staff
              ? `${staff.staffCode} · ${staff.staffType}${staff.designation ? ` · ${staff.designation}` : ''}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading record…</p>
        ) : (
          <div className="space-y-4">
            <KpiRow>
              <StatCard
                label="Assignments"
                value={formatNumber(assignments.length)}
                hint="Classes and subjects"
              />
              <StatCard
                label="Weekly periods"
                value={formatNumber(
                  assignments.reduce(
                    (total, row) => total + (row.weeklyPeriods ?? 0),
                    0,
                  ),
                )}
                hint={
                  staff?.maxWeeklyPeriods
                    ? `Ceiling ${staff.maxWeeklyPeriods}`
                    : 'No ceiling set'
                }
              />
              <StatCard
                label="Contracts"
                value={formatNumber(contracts.length)}
                hint="Including superseded"
              />
              <StatCard
                label="Leave requests"
                value={formatNumber(leave.length)}
                hint={`${leave.filter((row) => row.statusCode === 'pending').length} pending`}
              />
            </KpiRow>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Teaching assignments
              </h3>
              {assignments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No assignment — this member cannot enter grades or mark
                  attendance for any class.
                </p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {assignments.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <span>
                        {nameById(
                          sections,
                          row.sectionId,
                          (section) => section.name,
                        )}
                        {' · '}
                        {nameById(
                          subjects,
                          row.subjectId,
                          (subject) => subject.name,
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {row.assignmentType}
                        {row.isClassTeacher ? ' · class teacher' : ''}
                        {row.canEnterGrades ? ' · grades' : ''}
                        {row.canMarkAttendance ? ' · attendance' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Contracts
              </h3>
              {contracts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No contract recorded.
                </p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {contracts.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <span className="font-mono text-xs">
                        {row.contractNumber}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {row.contractType} · {formatDate(row.startDate)} →{' '}
                        {row.endDate ? formatDate(row.endDate) : 'open'} ·{' '}
                        {row.statusCode}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

// --- Teaching assignments ---------------------------------------------------

type AssignmentRow = NonNullable<
  ReturnType<typeof useTeacherAssignments>['data']
>[number]

type AssignmentValues = {
  staffProfileId: string
  academicYearId: string
  termId: string | null
  classId: string | null
  sectionId: string | null
  subjectId: string | null
  assignmentType:
    | 'subject_teacher'
    | 'class_teacher'
    | 'assistant'
    | 'coordinator'
  weeklyPeriods: number | null
  isClassTeacher: boolean
  canEnterGrades: boolean
  canMarkAttendance: boolean
  effectiveFrom: string | null
  effectiveTo: string | null
}

export function TeacherAssignmentsScreen() {
  const reference = useSchoolReferenceData()
  const staff = useSchoolStaff({ isTeaching: true }, { take: 300 })
  const load = useTeachingLoad()
  const [staffProfileId, setStaffProfileId] = React.useState('')
  const [sectionId, setSectionId] = React.useState('')
  const query = useTeacherAssignments({
    staffProfileId: staffProfileId || undefined,
    sectionId: sectionId || undefined,
  })
  const { assignTeacher, updateAssignment, removeAssignment } =
    useStaffMutations()

  const rows = query.data ?? []
  const staffRows = staff.data?.rows ?? []
  const years = reference.data?.academicYears ?? []
  const terms = reference.data?.terms ?? []
  const classes = reference.data?.classes ?? []
  const sections = reference.data?.sections ?? []
  const subjects = reference.data?.subjects ?? []
  const loadRows = load.data ?? []
  const currentYearId =
    years.find((year) => year.isCurrent)?.id ?? years.at(0)?.id ?? ''

  const staffLabel = (id: string) =>
    nameById(staffRows, id, (row) => `${row.firstName} ${row.lastName}`)

  const loadSeries = loadRows
    .filter((row) => row.scheduledPeriods > 0 || row.assignmentCount > 0)
    .slice(0, 15)
    .map((row) => ({
      teacher: row.name,
      assigned: row.assignedWeeklyPeriods,
      scheduled: row.scheduledPeriods,
    }))

  const columns: Array<DataTableColumn<AssignmentRow>> = [
    {
      id: 'staff',
      header: 'Teacher',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{staffLabel(row.staffProfileId)}</span>
      ),
    },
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
    { id: 'type', header: 'Role', cell: (row) => row.assignmentType },
    {
      id: 'periods',
      header: 'Periods/week',
      align: 'end',
      cell: (row) => row.weeklyPeriods ?? '—',
    },
    {
      id: 'rights',
      header: 'Can',
      cell: (row) =>
        [
          row.canEnterGrades ? 'grades' : null,
          row.canMarkAttendance ? 'attendance' : null,
        ]
          .filter(Boolean)
          .join(', ') || '—',
    },
    {
      id: 'classTeacher',
      header: 'Class teacher',
      cell: (row) => (row.isClassTeacher ? 'Yes' : 'No'),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
  ]

  const fields: Array<FormFieldSpec<AssignmentValues>> = [
    {
      key: 'staffProfileId',
      label: 'Teacher',
      kind: 'select',
      required: true,
      span: 2,
      options: staffRows.map((row) => ({
        value: row.id,
        label: `${row.staffCode} — ${row.firstName} ${row.lastName}`,
      })),
    },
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
      key: 'classId',
      label: 'Class',
      kind: 'select',
      options: toOptions(classes, (klass) => klass.name),
    },
    {
      key: 'sectionId',
      label: 'Section',
      kind: 'select',
      options: toOptions(sections, (section) => section.name),
      hint: 'A class or a section is required.',
    },
    {
      key: 'subjectId',
      label: 'Subject',
      kind: 'select',
      options: toOptions(subjects, (subject) => subject.name),
    },
    {
      key: 'assignmentType',
      label: 'Role',
      kind: 'select',
      options: [
        { value: 'subject_teacher', label: 'Subject teacher' },
        { value: 'class_teacher', label: 'Class teacher' },
        { value: 'assistant', label: 'Assistant' },
        { value: 'coordinator', label: 'Coordinator' },
      ],
    },
    {
      key: 'weeklyPeriods',
      label: 'Periods per week',
      kind: 'number',
      min: 0,
      max: 60,
    },
    { key: 'isClassTeacher', label: 'Is class teacher', kind: 'checkbox' },
    { key: 'canEnterGrades', label: 'May enter grades', kind: 'checkbox' },
    {
      key: 'canMarkAttendance',
      label: 'May mark attendance',
      kind: 'checkbox',
    },
    { key: 'effectiveFrom', label: 'Effective from', kind: 'date' },
    { key: 'effectiveTo', label: 'Effective to', kind: 'date' },
  ]

  return (
    <SchoolCrudScreen<AssignmentRow, AssignmentValues>
      eyebrow="Staff"
      title="Who teaches what."
      description="This is the scope check behind grade entry and the register: a teacher without an active assignment for a section and subject is refused, whatever their role says."
      entityLabel="assignment"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Assignments"
      panelDescription="Active assignments across the year."
      toolbar={
        <>
          <SelectFilter
            label="Teacher"
            value={staffProfileId}
            onChange={setStaffProfileId}
            options={staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            }))}
            allLabel="All teachers"
          />
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="All sections"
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
          label: 'Class teachers',
          value: String(rows.filter((row) => row.isClassTeacher).length),
          hint: 'Named form tutors',
          tone: 'accent',
        },
        {
          label: 'Over-loaded',
          value: String(
            loadRows.filter(
              (row) =>
                row.utilizationPercent !== null && row.utilizationPercent > 100,
            ).length,
          ),
          hint: 'Above their ceiling',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-assignments"
      fields={fields}
      emptyValues={{
        staffProfileId: staffRows.at(0)?.id ?? '',
        academicYearId: currentYearId,
        termId: null,
        classId: null,
        sectionId: sections.at(0)?.id ?? null,
        subjectId: subjects.at(0)?.id ?? null,
        assignmentType: 'subject_teacher',
        weeklyPeriods: null,
        isClassTeacher: false,
        canEnterGrades: true,
        canMarkAttendance: true,
        effectiveFrom: null,
        effectiveTo: null,
      }}
      toFormValues={(row) => ({
        staffProfileId: row.staffProfileId,
        academicYearId: row.academicYearId,
        termId: row.termId,
        classId: row.classId,
        sectionId: row.sectionId,
        subjectId: row.subjectId,
        assignmentType:
          row.assignmentType as AssignmentValues['assignmentType'],
        weeklyPeriods: row.weeklyPeriods,
        isClassTeacher: row.isClassTeacher,
        canEnterGrades: row.canEnterGrades,
        canMarkAttendance: row.canMarkAttendance,
        effectiveFrom: toDateInputValue(row.effectiveFrom),
        effectiveTo: toDateInputValue(row.effectiveTo),
      })}
      onCreate={(values) =>
        assignTeacher.mutateAsync({
          input: {
            ...values,
            effectiveFrom: values.effectiveFrom
              ? new Date(values.effectiveFrom)
              : null,
            effectiveTo: values.effectiveTo
              ? new Date(values.effectiveTo)
              : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateAssignment.mutateAsync({
          id,
          input: {
            ...values,
            effectiveFrom: values.effectiveFrom
              ? new Date(values.effectiveFrom)
              : null,
            effectiveTo: values.effectiveTo
              ? new Date(values.effectiveTo)
              : null,
          },
        })
      }
      onDelete={(row) => removeAssignment.mutateAsync({ id: row.id })}
      isSaving={assignTeacher.isPending || updateAssignment.isPending}
    >
      <WorkspacePanel
        eyebrow="Load"
        title="Teaching load"
        description="Assigned periods against what the timetable actually schedules."
      >
        {loadSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No load to show"
            description="Assign teachers and build the timetable to populate this."
          />
        ) : (
          <SimpleBarChart
            data={loadSeries}
            xKey="teacher"
            series={[
              { key: 'assigned', label: 'Assigned' },
              { key: 'scheduled', label: 'Scheduled' },
            ]}
            horizontal
            height={Math.max(240, loadSeries.length * 34)}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Utilisation"
        title="Against the ceiling"
        description="Teachers over 100% are scheduled beyond their configured maximum."
      >
        {loadRows.length === 0 ? (
          <WorkspaceEmptyState
            title="No teaching staff"
            description="Add teaching staff to see utilisation."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2">Teacher</th>
                  <th className="py-2 text-right">Assignments</th>
                  <th className="py-2 text-right">Assigned</th>
                  <th className="py-2 text-right">Scheduled</th>
                  <th className="py-2 text-right">Ceiling</th>
                  <th className="py-2 text-right">Utilisation</th>
                </tr>
              </thead>
              <tbody>
                {loadRows.map((row) => (
                  <tr
                    key={row.staffProfileId}
                    className="border-b border-border/60"
                  >
                    <td className="py-2 font-medium">{row.name}</td>
                    <td className="py-2 text-right">{row.assignmentCount}</td>
                    <td className="py-2 text-right">
                      {row.assignedWeeklyPeriods}
                    </td>
                    <td className="py-2 text-right">{row.scheduledPeriods}</td>
                    <td className="py-2 text-right">
                      {row.maxWeeklyPeriods ?? '—'}
                    </td>
                    <td className="py-2 text-right">
                      <span
                        className={
                          row.utilizationPercent !== null &&
                          row.utilizationPercent > 100
                            ? 'font-medium text-destructive'
                            : ''
                        }
                      >
                        {row.utilizationPercent === null
                          ? '—'
                          : formatPercent(row.utilizationPercent)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </WorkspacePanel>
    </SchoolCrudScreen>
  )
}

// --- Contracts --------------------------------------------------------------

type ContractRow = NonNullable<
  ReturnType<typeof useStaffContracts>['data']
>[number]

type ContractValues = {
  staffProfileId: string
  contractType:
    | 'permanent'
    | 'fixed_term'
    | 'part_time'
    | 'visiting'
    | 'probation'
  startDate: string
  endDate: string | null
  probationEndDate: string | null
  currencyCode: string
  baseSalary: number | null
  weeklyHours: number | null
  noticePeriodDays: number | null
  documentPath: string | null
}

export function StaffContractsScreen() {
  const staff = useSchoolStaff({}, { take: 300 })
  const [staffProfileId, setStaffProfileId] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('')
  const query = useStaffContracts({
    staffProfileId: staffProfileId || undefined,
    statusCode: statusCode || undefined,
  })
  const { createContract, updateContract } = useStaffMutations()

  const rows = query.data ?? []
  const staffRows = staff.data?.rows ?? []

  const staffLabel = (id: string) =>
    nameById(staffRows, id, (row) => `${row.firstName} ${row.lastName}`)

  const columns: Array<DataTableColumn<ContractRow>> = [
    {
      id: 'number',
      header: 'Contract',
      cell: (row) => (
        <span className="font-mono text-xs">{row.contractNumber}</span>
      ),
    },
    {
      id: 'staff',
      header: 'Staff',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{staffLabel(row.staffProfileId)}</span>
      ),
    },
    { id: 'type', header: 'Type', cell: (row) => row.contractType },
    {
      id: 'window',
      header: 'Period',
      cell: (row) =>
        `${formatDate(row.startDate)} → ${row.endDate ? formatDate(row.endDate) : 'open'}`,
    },
    {
      id: 'salary',
      header: 'Base salary',
      align: 'end',
      cell: (row) =>
        row.baseSalary === null
          ? '—'
          : formatMoney(row.baseSalary, row.currencyCode),
      sortValue: (row) => Number(row.baseSalary ?? 0),
    },
    {
      id: 'hours',
      header: 'Weekly hours',
      align: 'end',
      cell: (row) => (row.weeklyHours === null ? '—' : Number(row.weeklyHours)),
    },
    {
      id: 'notice',
      header: 'Notice',
      align: 'end',
      cell: (row) =>
        row.noticePeriodDays === null ? '—' : `${row.noticePeriodDays} d`,
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
  ]

  const fields: Array<FormFieldSpec<ContractValues>> = [
    {
      key: 'staffProfileId',
      label: 'Staff member',
      kind: 'select',
      required: true,
      span: 2,
      options: staffRows.map((row) => ({
        value: row.id,
        label: `${row.staffCode} — ${row.firstName} ${row.lastName}`,
      })),
    },
    {
      key: 'contractType',
      label: 'Type',
      kind: 'select',
      options: [
        { value: 'permanent', label: 'Permanent' },
        { value: 'fixed_term', label: 'Fixed term' },
        { value: 'part_time', label: 'Part time' },
        { value: 'visiting', label: 'Visiting' },
        { value: 'probation', label: 'Probation' },
      ],
    },
    { key: 'startDate', label: 'Start date', kind: 'date', required: true },
    { key: 'endDate', label: 'End date', kind: 'date' },
    { key: 'probationEndDate', label: 'Probation ends', kind: 'date' },
    { key: 'currencyCode', label: 'Currency', kind: 'text' },
    { key: 'baseSalary', label: 'Base salary', kind: 'number', min: 0 },
    { key: 'weeklyHours', label: 'Weekly hours', kind: 'number', min: 0 },
    {
      key: 'noticePeriodDays',
      label: 'Notice period (days)',
      kind: 'number',
      min: 0,
      max: 365,
    },
    { key: 'documentPath', label: 'Document path', kind: 'text', span: 2 },
  ]

  return (
    <SchoolCrudScreen<ContractRow, ContractValues>
      eyebrow="Staff"
      title="Contracts."
      description="One active contract per staff member. Creating a new one supersedes the previous automatically, so the history is kept without two contracts ever being live at once."
      entityLabel="contract"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Contracts"
      panelDescription="Active and superseded contracts."
      toolbar={
        <>
          <SelectFilter
            label="Staff"
            value={staffProfileId}
            onChange={setStaffProfileId}
            options={staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            }))}
            allLabel="All staff"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'superseded', label: 'Superseded' },
              { value: 'terminated', label: 'Terminated' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Contracts',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Active',
          value: String(
            rows.filter((row) => row.statusCode === 'active').length,
          ),
          hint: 'Currently in force',
          tone: 'accent',
        },
        {
          label: 'Payroll cost',
          value: formatMoney(
            rows
              .filter((row) => row.statusCode === 'active')
              .reduce((total, row) => total + Number(row.baseSalary ?? 0), 0),
          ),
          hint: 'Sum of active base salaries',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-contracts"
      fields={fields}
      emptyValues={{
        staffProfileId: staffRows.at(0)?.id ?? '',
        contractType: 'permanent',
        startDate: new Date().toISOString().slice(0, 10),
        endDate: null,
        probationEndDate: null,
        currencyCode: 'USD',
        baseSalary: null,
        weeklyHours: null,
        noticePeriodDays: null,
        documentPath: null,
      }}
      toFormValues={(row) => ({
        staffProfileId: row.staffProfileId,
        contractType: row.contractType as ContractValues['contractType'],
        startDate: toDateInputValue(row.startDate),
        endDate: toDateInputValue(row.endDate),
        probationEndDate: toDateInputValue(row.probationEndDate),
        currencyCode: row.currencyCode,
        baseSalary: row.baseSalary === null ? null : Number(row.baseSalary),
        weeklyHours: row.weeklyHours === null ? null : Number(row.weeklyHours),
        noticePeriodDays: row.noticePeriodDays,
        documentPath: row.documentPath,
      })}
      onCreate={(values) =>
        createContract.mutateAsync({
          input: {
            ...values,
            startDate: new Date(values.startDate),
            endDate: values.endDate ? new Date(values.endDate) : null,
            probationEndDate: values.probationEndDate
              ? new Date(values.probationEndDate)
              : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateContract.mutateAsync({
          id,
          input: {
            ...values,
            startDate: new Date(values.startDate),
            endDate: values.endDate ? new Date(values.endDate) : null,
            probationEndDate: values.probationEndDate
              ? new Date(values.probationEndDate)
              : null,
          },
        })
      }
      isSaving={createContract.isPending || updateContract.isPending}
    />
  )
}

// --- Leave ------------------------------------------------------------------

type LeaveRow = NonNullable<ReturnType<typeof useStaffLeave>['data']>[number]

export function StaffLeaveScreen() {
  const staff = useSchoolStaff({}, { take: 300 })
  const [staffProfileId, setStaffProfileId] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('pending')
  const query = useStaffLeave({
    staffProfileId: staffProfileId || undefined,
    statusCode: statusCode || undefined,
  })
  const { requestLeave, decideLeave } = useStaffMutations()
  const { can } = usePermissions()
  const canView = can(VIEW)
  const canManage = can(MANAGE)

  const [requestOpen, setRequestOpen] = React.useState(false)
  const [requestError, setRequestError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    staffProfileId: '',
    leaveTypeCode: 'annual',
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: null as string | null,
    documentPath: null as string | null,
  })

  const rows = query.data ?? []
  const staffRows = staff.data?.rows ?? []

  const staffLabel = (id: string) =>
    nameById(staffRows, id, (row) => `${row.firstName} ${row.lastName}`)

  const submitRequest = async () => {
    setRequestError(null)
    try {
      await requestLeave.mutateAsync({
        input: {
          ...values,
          fromDate: new Date(values.fromDate),
          toDate: new Date(values.toDate),
        },
      })
      notifySuccess('Leave requested')
      setRequestOpen(false)
    } catch (caught) {
      setRequestError(errorMessage(caught))
    }
  }

  const decide = (id: string, decision: 'approved' | 'rejected') => {
    void decideLeave
      .mutateAsync({ id, input: { decision, reason: null } })
      .then(() => notifySuccess(`Leave ${decision}`))
      .catch((caught: unknown) => notifyError(errorMessage(caught)))
  }

  const columns: Array<DataTableColumn<LeaveRow>> = [
    {
      id: 'number',
      header: 'Request',
      cell: (row) => (
        <span className="font-mono text-xs">{row.requestNumber}</span>
      ),
    },
    {
      id: 'staff',
      header: 'Staff',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{staffLabel(row.staffProfileId)}</span>
      ),
    },
    { id: 'type', header: 'Type', cell: (row) => row.leaveTypeCode },
    {
      id: 'window',
      header: 'Dates',
      cell: (row) => `${formatDate(row.fromDate)} → ${formatDate(row.toDate)}`,
      sortValue: (row) => formatDate(row.fromDate),
    },
    {
      id: 'days',
      header: 'Days',
      align: 'end',
      cell: (row) => Number(row.daysCount),
    },
    { id: 'reason', header: 'Reason', cell: (row) => row.reason ?? '—' },
    {
      id: 'cover',
      header: 'Cover',
      cell: (row) => (row.substitutionArranged ? 'Arranged' : '—'),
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
        canManage && row.statusCode === 'pending' ? (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" onClick={() => decide(row.id, 'approved')}>
              Approve
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => decide(row.id, 'rejected')}
            >
              Reject
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Staff"
      title="Staff leave."
      description="Approving leave writes the covered days straight into staff attendance as 'on leave', which is what feeds the substitution planner and the payroll link."
      viewPermissions={VIEW}
      actions={
        canView ? (
          <Button
            onClick={() => {
              setValues((current) => ({
                ...current,
                staffProfileId: staffProfileId || (staffRows.at(0)?.id ?? ''),
              }))
              setRequestError(null)
              setRequestOpen(true)
            }}
          >
            Request leave
          </Button>
        ) : null
      }
      panelTitle="Leave requests"
      panelDescription="Pending requests need a decision."
      toolbar={
        <>
          <SelectFilter
            label="Staff"
            value={staffProfileId}
            onChange={setStaffProfileId}
            options={staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            }))}
            allLabel="All staff"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'pending', label: 'Pending' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Requests',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Pending',
          value: String(
            rows.filter((row) => row.statusCode === 'pending').length,
          ),
          hint: 'Awaiting a decision',
          tone: 'accent',
        },
        {
          label: 'Days requested',
          value: formatNumber(
            rows.reduce((total, row) => total + Number(row.daysCount), 0),
          ),
          hint: 'Across the filter',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No leave requests"
      emptyDescription="Raise one to see it here."
      exportFileName="school-leave"
    >
      <RecordDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        title="Request leave"
        description="Days are counted inclusively unless you override the count."
        fields={[
          {
            key: 'staffProfileId',
            label: 'Staff member',
            kind: 'select',
            required: true,
            span: 2,
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.staffCode} — ${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'leaveTypeCode',
            label: 'Leave type',
            kind: 'select',
            required: true,
            options: [
              { value: 'annual', label: 'Annual' },
              { value: 'sick', label: 'Sick' },
              { value: 'unpaid', label: 'Unpaid' },
              { value: 'maternity', label: 'Maternity' },
              { value: 'compassionate', label: 'Compassionate' },
              { value: 'study', label: 'Study' },
            ],
          },
          { key: 'fromDate', label: 'From', kind: 'date', required: true },
          { key: 'toDate', label: 'To', kind: 'date', required: true },
          { key: 'documentPath', label: 'Evidence path', kind: 'text' },
          { key: 'reason', label: 'Reason', kind: 'textarea', span: 2 },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submitRequest}
        isPending={requestLeave.isPending}
        error={requestError}
        submitLabel="Request"
      />
    </SchoolListScreen>
  )
}

// --- Payroll link -----------------------------------------------------------

type PayrollRow = NonNullable<
  ReturnType<typeof usePayrollLinks>['data']
>['rows'][number]

export function SchoolPayrollScreen() {
  const staff = useSchoolStaff({}, { take: 300 })
  const [periodCode, setPeriodCode] = React.useState(
    new Date().toISOString().slice(0, 7),
  )
  const query = usePayrollLinks({ periodCode: periodCode || undefined })
  const { syncPayroll } = useStaffMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [syncOpen, setSyncOpen] = React.useState(false)
  const [syncError, setSyncError] = React.useState<string | null>(null)
  const [syncValues, setSyncValues] = React.useState({
    periodCode: new Date().toISOString().slice(0, 7),
    from: new Date().toISOString().slice(0, 8) + '01',
    to: new Date().toISOString().slice(0, 10),
  })

  const rows = query.data?.rows ?? []
  const totals = query.data?.totals
  const staffRows = staff.data?.rows ?? []

  const staffLabel = (id: string) =>
    nameById(staffRows, id, (row) => `${row.firstName} ${row.lastName}`)

  const submitSync = async () => {
    setSyncError(null)
    try {
      const result = await syncPayroll.mutateAsync({
        input: {
          periodCode: syncValues.periodCode,
          from: new Date(syncValues.from),
          to: new Date(syncValues.to),
        },
      })
      notifySuccess(`${result.synced} staff synced for ${result.periodCode}`)
      setPeriodCode(syncValues.periodCode)
      setSyncOpen(false)
    } catch (caught) {
      setSyncError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<PayrollRow>> = [
    {
      id: 'staff',
      header: 'Staff',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{staffLabel(row.staffProfileId)}</span>
      ),
    },
    { id: 'period', header: 'Period', cell: (row) => row.periodCode },
    {
      id: 'gross',
      header: 'Gross',
      align: 'end',
      cell: (row) => formatMoney(row.grossAmount, row.currencyCode),
      sortValue: (row) => Number(row.grossAmount),
    },
    {
      id: 'deductions',
      header: 'Deductions',
      align: 'end',
      cell: (row) => formatMoney(row.deductionAmount, row.currencyCode),
    },
    {
      id: 'net',
      header: 'Net',
      align: 'end',
      cell: (row) => (
        <span className="font-medium">
          {formatMoney(row.netAmount, row.currencyCode)}
        </span>
      ),
    },
    {
      id: 'periods',
      header: 'Periods taught',
      align: 'end',
      cell: (row) => row.periodsTaught ?? '—',
    },
    {
      id: 'present',
      header: 'Days present',
      align: 'end',
      cell: (row) => (row.daysPresent === null ? '—' : Number(row.daysPresent)),
    },
    {
      id: 'absent',
      header: 'Days absent',
      align: 'end',
      cell: (row) => (row.daysAbsent === null ? '—' : Number(row.daysAbsent)),
    },
    {
      id: 'hr',
      header: 'HR run',
      cell: (row) => (row.hrPayrollRunId ? 'Linked' : '—'),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Staff"
      title="Payroll inputs."
      description="School-side inputs for the HR payroll run: contract salary, periods taught, and days present or absent. Payroll itself is calculated and paid in HR — this is the handover."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setSyncError(null)
              setSyncOpen(true)
            }}
          >
            Sync period
          </Button>
        ) : null
      }
      panelTitle="Payroll links"
      panelDescription="One row per staff member per period."
      toolbar={
        <FilterBarRow>
          <SelectFilter
            label="Period"
            value={periodCode}
            onChange={setPeriodCode}
            options={[...new Set(rows.map((row) => row.periodCode))].map(
              (code) => ({ value: code, label: code }),
            )}
            allLabel="All periods"
          />
        </FilterBarRow>
      }
      metrics={[
        {
          label: 'Headcount',
          value: query.isLoading
            ? '—'
            : formatNumber(totals?.headcount ?? rows.length),
          hint: periodCode || 'All periods',
          tone: 'red',
        },
        {
          label: 'Gross',
          value: formatMoney(
            totals?.gross ??
              rows.reduce((total, row) => total + Number(row.grossAmount), 0),
          ),
          hint: 'Before deductions',
          tone: 'accent',
        },
        {
          label: 'Net',
          value: formatMoney(
            totals?.net ??
              rows.reduce((total, row) => total + Number(row.netAmount), 0),
          ),
          hint: 'Payable',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="Nothing synced for this period"
      emptyDescription="Run the sync to build the period's payroll inputs."
      exportFileName="school-payroll"
    >
      <RecordDialog
        open={syncOpen}
        onOpenChange={setSyncOpen}
        title="Sync payroll period"
        description="Rebuilds the period from active contracts and recorded staff attendance. Safe to re-run."
        fields={[
          {
            key: 'periodCode',
            label: 'Period code',
            kind: 'text',
            required: true,
            hint: 'For example 2026-07.',
          },
          { key: 'from', label: 'From', kind: 'date', required: true },
          { key: 'to', label: 'To', kind: 'date', required: true },
        ]}
        values={syncValues}
        onChange={setSyncValues}
        onSubmit={submitSync}
        isPending={syncPayroll.isPending}
        error={syncError}
        submitLabel="Sync"
      />
    </SchoolListScreen>
  )
}
