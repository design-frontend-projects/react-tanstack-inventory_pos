'use client'

import * as React from 'react'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import { SimpleLineChart } from '#/components/charts/simple-line-chart'
import type { DataTableColumn } from '#/components/data/data-table'
import { StatCard } from '#/components/data/stat-card'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  DateFilter,
  FilterBarRow,
  KpiRow,
  RecordDialog,
  SchoolListScreen,
  SchoolScreen,
  SelectFilter,
  StatusBadge,
  WorkspaceEmptyState,
  WorkspacePanel,
  errorMessage,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  nameById,
  selectClassName,
  toOptions,
} from '#/features/school/school-ui'
import {
  useAttendanceAnalytics,
  useAttendanceExceptions,
  useAttendanceMutations,
  useAttendanceSessions,
  useStaffAttendance,
} from '#/features/school/use-school-academics'
import {
  useSchoolStaff,
  useStudents,
} from '#/features/school/use-school-people'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Attendance screens: the daily register, staff attendance, absence exceptions,
// and the attendance analytics view.

const VIEW = ['school.attendance.view']
const MARK = ['school.attendance.mark']
const MANAGE = ['school.academics.manage']

const STUDENT_STATUS_OPTIONS = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'excused', label: 'Excused' },
  { value: 'half_day', label: 'Half day' },
]

const STAFF_STATUS_OPTIONS = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'on_leave', label: 'On leave' },
  { value: 'half_day', label: 'Half day' },
  { value: 'holiday', label: 'Holiday' },
]

type MarkDraft = {
  statusCode: string
  minutesLate: number | null
  reason: string | null
}

// Keyed by student id. The value is optional on purpose: the roster can contain
// a student the draft has not been seeded for yet, so every read guards.
type MarkDrafts = Record<string, MarkDraft | undefined>

// --- Daily register ---------------------------------------------------------

export function AttendanceRegisterScreen() {
  const reference = useSchoolReferenceData()
  const { can } = usePermissions()
  const canMark = can(MARK)
  const canManage = can(MANAGE)

  const [sectionId, setSectionId] = React.useState('')
  const [sessionDate, setSessionDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  )
  const [bellPeriodId, setBellPeriodId] = React.useState('')
  const [drafts, setDrafts] = React.useState<MarkDrafts>({})
  const [error, setError] = React.useState<string | null>(null)

  const { openSession, markAttendance, lockSession, reopenSession } =
    useAttendanceMutations()

  const sections = reference.data?.sections ?? []
  const periods = reference.data?.bellPeriods ?? []
  const register = openSession.data
  const session = register?.session ?? null
  const roster = register?.roster ?? []

  // Seed the draft from whatever is already marked so a reopened register does
  // not silently reset a teacher's earlier entries.
  React.useEffect(() => {
    if (!register) return
    const seeded: MarkDrafts = {}
    for (const student of register.roster) {
      const existing = register.marks.find(
        (mark) => mark.studentId === student.id,
      )
      seeded[student.id] = {
        statusCode: existing?.statusCode ?? 'present',
        minutesLate: existing?.minutesLate ?? null,
        reason: existing?.reason ?? null,
      }
    }
    setDrafts(seeded)
  }, [register])

  const open = async () => {
    setError(null)
    if (!sectionId) {
      setError('Choose a section first.')
      return
    }
    try {
      await openSession.mutateAsync({
        input: {
          sectionId,
          sessionDate: new Date(sessionDate),
          bellPeriodId: bellPeriodId || null,
          sessionType: bellPeriodId ? 'period' : 'daily',
        },
      })
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const save = async () => {
    if (!session) return
    setError(null)
    const marks = roster.map((student) => {
      const draft = drafts[student.id]
      return {
        studentId: student.id,
        statusCode: (draft?.statusCode ?? 'present') as 'present',
        minutesLate: draft?.minutesLate ?? null,
        reasonCode: null,
        reason: draft?.reason ?? null,
      }
    })
    if (marks.length === 0) {
      setError('This section has no active students to mark.')
      return
    }

    try {
      await markAttendance.mutateAsync({
        input: { sessionId: session.id, marks },
      })
      notifySuccess(`${marks.length} students marked`)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const setAll = (statusCode: string) => {
    setDrafts((current) =>
      Object.fromEntries(
        roster.map((student) => [
          student.id,
          {
            ...(current[student.id] ?? { minutesLate: null, reason: null }),
            statusCode,
          },
        ]),
      ),
    )
  }

  const countOf = (statusCode: string) =>
    roster.filter(
      (student) => (drafts[student.id]?.statusCode ?? 'present') === statusCode,
    ).length
  // Late and excused count as attended, matching the grading engine.
  const presentish = countOf('present') + countOf('late') + countOf('excused')
  const tallyLabel = STUDENT_STATUS_OPTIONS.map(
    (option) => `${option.label}: ${countOf(option.value)}`,
  ).join(' · ')
  const isLocked = Boolean(session?.lockedAt)

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="Attendance"
      title="Take the register."
      description="Open a section for a date — daily, or one bell period at a time. A locked register rejects further marks until an academic manager reopens it, and an approved absence request is applied automatically as excused."
      viewPermissions={VIEW}
      metrics={[
        {
          label: 'On roll',
          value: session ? formatNumber(roster.length) : '—',
          hint: 'Active students in the section',
          tone: 'red',
        },
        {
          label: 'Marked present',
          value: session ? formatNumber(presentish) : '—',
          hint: 'Present, late, or excused',
          tone: 'accent',
        },
        {
          label: 'Register state',
          value: session ? (isLocked ? 'Locked' : session.statusCode) : '—',
          hint: session ? formatDate(session.sessionDate) : 'Not opened',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Register"
        title="Open a session"
        description="One register per section, date, and period."
      >
        <FilterBarRow>
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="Choose a section"
          />
          <DateFilter
            label="Date"
            value={sessionDate}
            onChange={setSessionDate}
          />
          <SelectFilter
            label="Period"
            value={bellPeriodId}
            onChange={setBellPeriodId}
            options={periods.map((period) => ({
              value: period.id,
              label: `${period.name} (${period.startTime}–${period.endTime})`,
            }))}
            allLabel="Whole day"
          />
          <Button onClick={() => void open()} disabled={openSession.isPending}>
            {openSession.isPending ? 'Opening…' : 'Open register'}
          </Button>
        </FilterBarRow>

        {error ? (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </WorkspacePanel>

      {session ? (
        <WorkspacePanel
          eyebrow={formatDate(session.sessionDate)}
          title={nameById(sections, session.sectionId, (row) => row.name)}
          description={
            isLocked
              ? 'This register is locked. Reopen it to make changes.'
              : 'Set a status per student, then save the register.'
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {canMark && !isLocked ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAll('present')}
                >
                  Mark all present
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAll('absent')}
                >
                  Mark all absent
                </Button>
              </>
            ) : null}
            <span className="text-xs text-muted-foreground">{tallyLabel}</span>
          </div>

          {roster.length === 0 ? (
            <WorkspaceEmptyState
              title="No active students in this section"
              description="Enrol students into the section before taking the register."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2">Student</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Minutes late</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.map((student) => {
                    const draft = drafts[student.id]
                    return (
                      <tr
                        key={student.id}
                        className="border-b border-border/60 align-middle"
                      >
                        <td className="py-2">
                          <span className="font-medium">
                            {student.firstName} {student.lastName}
                          </span>
                          <span className="ml-2 font-mono text-xs text-muted-foreground">
                            {student.studentCode}
                          </span>
                          {student.medicalAlert ? (
                            <span className="ml-2 text-xs text-destructive">
                              {student.medicalAlert}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2">
                          <select
                            className={selectClassName}
                            disabled={!canMark || isLocked}
                            value={draft?.statusCode ?? 'present'}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [student.id]: {
                                  ...(current[student.id] ?? {
                                    minutesLate: null,
                                    reason: null,
                                  }),
                                  statusCode: event.target.value,
                                },
                              }))
                            }
                          >
                            {STUDENT_STATUS_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2">
                          <Input
                            type="number"
                            min={0}
                            max={600}
                            className="w-24"
                            disabled={
                              !canMark ||
                              isLocked ||
                              draft?.statusCode !== 'late'
                            }
                            value={draft?.minutesLate ?? ''}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [student.id]: {
                                  ...(current[student.id] ?? {
                                    statusCode: 'late',
                                    reason: null,
                                  }),
                                  minutesLate:
                                    event.target.value === ''
                                      ? null
                                      : Number(event.target.value),
                                },
                              }))
                            }
                          />
                        </td>
                        <td className="py-2">
                          <Input
                            className="min-w-40"
                            disabled={!canMark || isLocked}
                            placeholder="Optional"
                            value={draft?.reason ?? ''}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [student.id]: {
                                  ...(current[student.id] ?? {
                                    statusCode: 'present',
                                    minutesLate: null,
                                  }),
                                  reason: event.target.value || null,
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
          )}

          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {canMark && !isLocked ? (
              <Button
                onClick={() => void save()}
                disabled={markAttendance.isPending}
              >
                {markAttendance.isPending ? 'Saving…' : 'Save register'}
              </Button>
            ) : null}
            {canMark && !isLocked ? (
              <Button
                variant="outline"
                onClick={() => {
                  void lockSession
                    .mutateAsync({ id: session.id })
                    .then(() => notifySuccess('Register locked'))
                    .catch((caught: unknown) =>
                      notifyError(errorMessage(caught)),
                    )
                }}
              >
                Lock
              </Button>
            ) : null}
            {canManage && isLocked ? (
              <Button
                variant="outline"
                onClick={() => {
                  void reopenSession
                    .mutateAsync({ id: session.id })
                    .then(() => notifySuccess('Register reopened'))
                    .catch((caught: unknown) =>
                      notifyError(errorMessage(caught)),
                    )
                }}
              >
                Reopen
              </Button>
            ) : null}
          </div>
        </WorkspacePanel>
      ) : null}

      <RecentSessionsPanel />
    </SchoolScreen>
  )
}

type SessionRow = NonNullable<
  ReturnType<typeof useAttendanceSessions>['data']
>[number]

function RecentSessionsPanel() {
  const reference = useSchoolReferenceData()
  const query = useAttendanceSessions({})
  const sections = reference.data?.sections ?? []
  const rows = (query.data ?? []).slice(0, 25)

  const columns: Array<DataTableColumn<SessionRow>> = [
    {
      id: 'date',
      header: 'Date',
      cell: (row) => formatDate(row.sessionDate),
    },
    {
      id: 'section',
      header: 'Section',
      cell: (row) => nameById(sections, row.sectionId, (item) => item.name),
    },
    { id: 'type', header: 'Type', cell: (row) => row.sessionType },
    {
      id: 'present',
      header: 'Present',
      align: 'end',
      cell: (row) => formatNumber(row.presentCount),
    },
    {
      id: 'absent',
      header: 'Absent',
      align: 'end',
      cell: (row) => formatNumber(row.absentCount),
    },
    {
      id: 'late',
      header: 'Late',
      align: 'end',
      cell: (row) => formatNumber(row.lateCount),
    },
    {
      id: 'rate',
      header: 'Rate',
      align: 'end',
      cell: (row) =>
        row.totalCount === 0
          ? '—'
          : formatPercent(
              Math.round(
                ((row.presentCount + row.lateCount + row.excusedCount) /
                  row.totalCount) *
                  1000,
              ) / 10,
            ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.lockedAt ? 'locked' : row.statusCode} />
      ),
    },
  ]

  return (
    <WorkspacePanel
      eyebrow="History"
      title="Recent registers"
      description="The last sessions taken across the school."
    >
      {rows.length === 0 ? (
        <WorkspaceEmptyState
          title="No registers taken yet"
          description="Open a section above to take the first register."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                {columns.map((column) => (
                  <th
                    key={column.id}
                    className={
                      column.align === 'end' ? 'py-2 text-right' : 'py-2'
                    }
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border/60">
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={
                        column.align === 'end' ? 'py-2 text-right' : 'py-2'
                      }
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WorkspacePanel>
  )
}

// --- Staff attendance -------------------------------------------------------

type StaffAttendanceRow = NonNullable<
  ReturnType<typeof useStaffAttendance>['data']
>[number]

export function StaffAttendanceScreen() {
  const [staffProfileId, setStaffProfileId] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('')
  const [from, setFrom] = React.useState('')
  const [to, setTo] = React.useState('')
  const staff = useSchoolStaff({}, { take: 300 })
  const query = useStaffAttendance({
    staffProfileId: staffProfileId || undefined,
    statusCode: statusCode || undefined,
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to) : undefined,
  })
  const { recordStaffAttendance } = useAttendanceMutations()
  const { can } = usePermissions()
  const canMark = can(MARK)

  const [recordOpen, setRecordOpen] = React.useState(false)
  const [recordError, setRecordError] = React.useState<string | null>(null)
  const [recordValues, setRecordValues] = React.useState({
    staffProfileId: '',
    attendanceDate: new Date().toISOString().slice(0, 10),
    statusCode: 'present' as
      | 'present'
      | 'absent'
      | 'late'
      | 'on_leave'
      | 'half_day'
      | 'holiday',
    minutesLate: null as number | null,
    workedMinutes: null as number | null,
    reason: null as string | null,
  })

  const rows = query.data ?? []
  const staffRows = staff.data?.rows ?? []

  const staffLabel = (id: string) => {
    const row = staffRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const submitRecord = async () => {
    setRecordError(null)
    try {
      await recordStaffAttendance.mutateAsync({
        input: {
          ...recordValues,
          attendanceDate: new Date(recordValues.attendanceDate),
        },
      })
      notifySuccess('Staff attendance recorded')
      setRecordOpen(false)
    } catch (caught) {
      setRecordError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<StaffAttendanceRow>> = [
    {
      id: 'date',
      header: 'Date',
      alwaysVisible: true,
      cell: (row) => formatDate(row.attendanceDate),
      sortValue: (row) => formatDate(row.attendanceDate),
    },
    {
      id: 'staff',
      header: 'Staff',
      cell: (row) => (
        <span className="font-medium">{staffLabel(row.staffProfileId)}</span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'checkIn',
      header: 'Check in',
      cell: (row) => formatDateTime(row.checkInAt),
      defaultHidden: true,
    },
    {
      id: 'checkOut',
      header: 'Check out',
      cell: (row) => formatDateTime(row.checkOutAt),
      defaultHidden: true,
    },
    {
      id: 'late',
      header: 'Late (min)',
      align: 'end',
      cell: (row) => (row.minutesLate === null ? '—' : row.minutesLate),
    },
    {
      id: 'worked',
      header: 'Worked (min)',
      align: 'end',
      cell: (row) => (row.workedMinutes === null ? '—' : row.workedMinutes),
    },
    {
      id: 'leave',
      header: 'From leave',
      cell: (row) => (row.leaveRequestId ? 'Yes' : 'No'),
    },
    { id: 'reason', header: 'Reason', cell: (row) => row.reason ?? '—' },
  ]

  return (
    <SchoolListScreen
      eyebrow="Attendance"
      title="Staff attendance."
      description="Approving a leave request writes these rows automatically, so the register and payroll never disagree about who was in."
      viewPermissions={VIEW}
      actions={
        canMark ? (
          <Button
            onClick={() => {
              setRecordValues((current) => ({
                ...current,
                staffProfileId: staffProfileId || (staffRows.at(0)?.id ?? ''),
              }))
              setRecordError(null)
              setRecordOpen(true)
            }}
          >
            Record attendance
          </Button>
        ) : null
      }
      panelTitle="Staff attendance"
      panelDescription="One row per staff member per day."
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
            options={STAFF_STATUS_OPTIONS}
            allLabel="All statuses"
          />
          <DateFilter label="From" value={from} onChange={setFrom} />
          <DateFilter label="To" value={to} onChange={setTo} />
        </>
      }
      metrics={[
        {
          label: 'Records',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Absent',
          value: String(
            rows.filter((row) => row.statusCode === 'absent').length,
          ),
          hint: 'Unexplained absence',
          tone: 'accent',
        },
        {
          label: 'On leave',
          value: String(
            rows.filter((row) => row.statusCode === 'on_leave').length,
          ),
          hint: 'Approved leave',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No staff attendance recorded"
      emptyDescription="Record a day, or approve a leave request to populate this."
      exportFileName="school-staff-attendance"
    >
      <RecordDialog
        open={recordOpen}
        onOpenChange={setRecordOpen}
        title="Record staff attendance"
        description="Re-recording the same staff member and date updates the existing row."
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
            key: 'attendanceDate',
            label: 'Date',
            kind: 'date',
            required: true,
          },
          {
            key: 'statusCode',
            label: 'Status',
            kind: 'select',
            required: true,
            options: STAFF_STATUS_OPTIONS,
          },
          {
            key: 'minutesLate',
            label: 'Minutes late',
            kind: 'number',
            min: 0,
            max: 600,
          },
          {
            key: 'workedMinutes',
            label: 'Minutes worked',
            kind: 'number',
            min: 0,
            max: 1440,
          },
          { key: 'reason', label: 'Reason', kind: 'textarea', span: 2 },
        ]}
        values={recordValues}
        onChange={setRecordValues}
        onSubmit={submitRecord}
        isPending={recordStaffAttendance.isPending}
        error={recordError}
        submitLabel="Record"
      />
    </SchoolListScreen>
  )
}

// --- Absence exceptions -----------------------------------------------------

type ExceptionRow = NonNullable<
  ReturnType<typeof useAttendanceExceptions>['data']
>[number]

export function AttendanceExceptionsScreen() {
  const [statusCode, setStatusCode] = React.useState('pending')
  const query = useAttendanceExceptions({
    statusCode: statusCode || undefined,
  })
  const students = useStudents({ statusCode: 'active' }, { take: 200 })
  const { requestException, decideException } = useAttendanceMutations()
  const { can } = usePermissions()
  const canMark = can(MARK)

  const [requestOpen, setRequestOpen] = React.useState(false)
  const [requestError, setRequestError] = React.useState<string | null>(null)
  const [requestValues, setRequestValues] = React.useState({
    studentId: '',
    exceptionType: 'excused_absence' as
      | 'excused_absence'
      | 'medical'
      | 'travel'
      | 'religious'
      | 'other',
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reasonCode: null as string | null,
    reason: null as string | null,
    documentPath: null as string | null,
  })

  const rows = query.data ?? []
  const studentRows = students.data?.rows ?? []

  const studentLabel = (id: string | null) => {
    if (!id) return '—'
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const submitRequest = async () => {
    setRequestError(null)
    try {
      await requestException.mutateAsync({
        input: {
          ...requestValues,
          fromDate: new Date(requestValues.fromDate),
          toDate: new Date(requestValues.toDate),
        },
      })
      notifySuccess('Absence request raised')
      setRequestOpen(false)
    } catch (caught) {
      setRequestError(errorMessage(caught))
    }
  }

  const decide = (id: string, decision: 'approved' | 'rejected') => {
    void decideException
      .mutateAsync({ id, input: { decision, reason: null } })
      .then(() => notifySuccess(`Request ${decision}`))
      .catch((caught: unknown) => notifyError(errorMessage(caught)))
  }

  const columns: Array<DataTableColumn<ExceptionRow>> = [
    {
      id: 'student',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    { id: 'type', header: 'Type', cell: (row) => row.exceptionType },
    {
      id: 'window',
      header: 'Window',
      cell: (row) => `${formatDate(row.fromDate)} → ${formatDate(row.toDate)}`,
    },
    { id: 'reason', header: 'Reason', cell: (row) => row.reason ?? '—' },
    {
      id: 'document',
      header: 'Evidence',
      cell: (row) => (row.documentPath ? 'Attached' : '—'),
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
        canMark && row.statusCode === 'pending' ? (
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
      eyebrow="Attendance"
      title="Absence requests."
      description="Approving a request retro-flags every mark inside the window as excused, so the student's attendance rate reflects the excuse without anyone re-editing the register."
      viewPermissions={VIEW}
      actions={
        canMark ? (
          <Button
            onClick={() => {
              setRequestValues((current) => ({
                ...current,
                studentId: studentRows.at(0)?.id ?? '',
              }))
              setRequestError(null)
              setRequestOpen(true)
            }}
          >
            Raise request
          </Button>
        ) : null
      }
      panelTitle="Absence requests"
      panelDescription="Pending requests are waiting on a decision."
      toolbar={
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
          hint: 'Needs a decision',
          tone: 'accent',
        },
        {
          label: 'Medical',
          value: String(
            rows.filter((row) => row.exceptionType === 'medical').length,
          ),
          hint: 'Health-related',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No absence requests"
      emptyDescription="Raise one on behalf of a family to see it here."
      exportFileName="school-absence-requests"
    >
      <RecordDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        title="Raise absence request"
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
            key: 'exceptionType',
            label: 'Type',
            kind: 'select',
            options: [
              { value: 'excused_absence', label: 'Excused absence' },
              { value: 'medical', label: 'Medical' },
              { value: 'travel', label: 'Travel' },
              { value: 'religious', label: 'Religious' },
              { value: 'other', label: 'Other' },
            ],
          },
          { key: 'reasonCode', label: 'Reason code', kind: 'text' },
          { key: 'fromDate', label: 'From', kind: 'date', required: true },
          { key: 'toDate', label: 'To', kind: 'date', required: true },
          { key: 'documentPath', label: 'Evidence path', kind: 'text' },
          { key: 'reason', label: 'Reason', kind: 'textarea', span: 2 },
        ]}
        values={requestValues}
        onChange={setRequestValues}
        onSubmit={submitRequest}
        isPending={requestException.isPending}
        error={requestError}
        submitLabel="Raise"
      />
    </SchoolListScreen>
  )
}

// --- Analytics --------------------------------------------------------------

export function AttendanceAnalyticsScreen() {
  const reference = useSchoolReferenceData()
  const [sectionId, setSectionId] = React.useState('')
  const [from, setFrom] = React.useState('')
  const [to, setTo] = React.useState('')
  const query = useAttendanceAnalytics({
    sectionId: sectionId || undefined,
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to) : undefined,
  })

  const data = query.data
  const sections = reference.data?.sections ?? []

  const dailySeries = (data?.daily ?? []).map((row) => ({
    date: row.date.slice(5),
    percent: row.percent,
  }))
  const sectionSeries = (data?.bySection ?? []).slice(0, 12).map((row) => ({
    section: row.sectionName,
    percent: row.percent,
  }))

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="Attendance"
      title="Where attendance is slipping."
      description="Late and excused marks count as attended, matching how the promotion engine reads attendance. Sections are listed worst-first so the intervention list is the top of the table."
      viewPermissions={VIEW}
      metrics={[
        {
          label: 'Overall rate',
          value: query.isLoading ? '—' : formatPercent(data?.overallPercent),
          hint: 'Across the window',
          tone: 'red',
        },
        {
          label: 'Absences',
          value: formatNumber(data?.counts.absent),
          hint: 'Unexcused marks',
          tone: 'accent',
        },
        {
          label: 'Late marks',
          value: formatNumber(data?.counts.late),
          hint: 'Counted as attended',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Window"
        title="Filter the period"
        description="Defaults to the last 30 days."
      >
        <FilterBarRow>
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="Whole school"
          />
          <DateFilter label="From" value={from} onChange={setFrom} />
          <DateFilter label="To" value={to} onChange={setTo} />
        </FilterBarRow>

        <KpiRow>
          <StatCard
            label="Present"
            value={formatNumber(data?.counts.present)}
            hint="Marks recorded"
            tone="success"
            isLoading={query.isLoading}
          />
          <StatCard
            label="Late"
            value={formatNumber(data?.counts.late)}
            hint="Arrived late"
            tone="warning"
            isLoading={query.isLoading}
          />
          <StatCard
            label="Excused"
            value={formatNumber(data?.counts.excused)}
            hint="Approved absence"
            tone="neutral"
            isLoading={query.isLoading}
          />
          <StatCard
            label="Absent"
            value={formatNumber(data?.counts.absent)}
            hint="Unexcused"
            tone="danger"
            isLoading={query.isLoading}
          />
        </KpiRow>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Trend"
        title="Daily attendance rate"
        description="Percentage attended per day."
      >
        {dailySeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No marks in this window"
            description="Take a register to build the trend."
          />
        ) : (
          <SimpleLineChart
            data={dailySeries}
            xKey="date"
            series={[{ key: 'percent', label: 'Attendance %' }]}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="By section"
        title="Lowest attendance first"
        description="The sections that need attention."
      >
        {sectionSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="Nothing to compare yet"
            description="Section rates appear once registers have been taken."
          />
        ) : (
          <SimpleBarChart
            data={sectionSeries}
            xKey="section"
            series={[{ key: 'percent', label: 'Attendance %' }]}
            horizontal
            height={Math.max(240, sectionSeries.length * 32)}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Detail"
        title="Section breakdown"
        description="Counts behind each rate."
      >
        {(data?.bySection ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No section data"
            description="Take registers to populate this table."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2">Section</th>
                  <th className="py-2 text-right">Present</th>
                  <th className="py-2 text-right">Late</th>
                  <th className="py-2 text-right">Excused</th>
                  <th className="py-2 text-right">Absent</th>
                  <th className="py-2 text-right">Rate</th>
                </tr>
              </thead>
              <tbody>
                {(data?.bySection ?? []).map((row) => (
                  <tr key={row.sectionId} className="border-b border-border/60">
                    <td className="py-2 font-medium">{row.sectionName}</td>
                    <td className="py-2 text-right">
                      {formatNumber(row.present)}
                    </td>
                    <td className="py-2 text-right">
                      {formatNumber(row.late)}
                    </td>
                    <td className="py-2 text-right">
                      {formatNumber(row.excused)}
                    </td>
                    <td className="py-2 text-right">
                      {formatNumber(row.absent)}
                    </td>
                    <td className="py-2 text-right font-medium">
                      {formatPercent(row.percent)}
                    </td>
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
