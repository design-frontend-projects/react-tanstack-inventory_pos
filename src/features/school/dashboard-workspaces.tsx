'use client'

import * as React from 'react'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import { SimpleLineChart } from '#/components/charts/simple-line-chart'
import { StatCard } from '#/components/data/stat-card'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  CURRICULUM_OPTIONS,
  DEFAULT_GRADE_LEVELS,
  SCHOOL_OPTIONAL_MODULE_CODES,
  SCHOOL_TYPE_OPTIONS,
} from '#/features/school/school-defaults'
import {
  Field,
  FilterBarRow,
  KpiRow,
  SchoolScreen,
  StatusBadge,
  WorkspaceEmptyState,
  WorkspacePanel,
  errorMessage,
  formatMoney,
  formatNumber,
  formatPercent,
  selectClassName,
} from '#/features/school/school-ui'
import {
  useProvisioningStatus,
  useSchoolProfile,
  useSchoolSetupMutations,
} from '#/features/school/use-school-setup'
import {
  useAcademicAnalytics,
  useAdmissionsAnalytics,
  useCommunicationAnalytics,
  useProgressionReport,
  useSchoolAttendanceReport,
  useSchoolDashboard,
  useServicesAnalytics,
  useUsageReport,
} from '#/features/school/use-school-operations'
import { useTeachingLoad } from '#/features/school/use-school-people'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Executive dashboard, the onboarding wizard, School Settings, and the four
// analytics screens. All read pre-aggregated payloads from reports-service, so
// each screen is a single round trip.

const REPORTS_VIEW = ['school.reports.view']
const SETTINGS = ['school.settings.manage']

// --- Executive dashboard ----------------------------------------------------

export function SchoolDashboardScreen() {
  const dashboard = useSchoolDashboard()
  const attendance = useSchoolAttendanceReport()
  const data = dashboard.data

  const attendanceSeries = (attendance.data?.daily ?? []).map((row) => ({
    date: row.date.slice(5),
    percent: row.percent,
  }))

  const gradeSeries = (data?.students.byStatus ?? []).map((row) => ({
    status: row.statusCode,
    count: row.count,
  }))

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="School control room"
      title="Today's school at a glance."
      description="Enrolment, attendance, admissions, staffing, and fee collection in one place — every figure comes straight from the operational tables."
      viewPermissions={REPORTS_VIEW}
      metrics={[
        {
          label: 'Active students',
          value: dashboard.isLoading
            ? '—'
            : formatNumber(data?.students.active),
          hint: `${formatNumber(data?.students.total)} on record`,
          tone: 'red',
        },
        {
          label: 'Attendance today',
          value: dashboard.isLoading
            ? '—'
            : formatPercent(data?.attendanceToday.percent),
          hint: `${formatNumber(data?.attendanceToday.marked)} marks recorded`,
          tone: 'accent',
        },
        {
          label: 'Fees collected',
          value: dashboard.isLoading
            ? '—'
            : formatPercent(data?.finance.collectionPercent),
          hint: `${formatMoney(data?.finance.outstanding)} outstanding`,
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Key figures"
        title="Operational KPIs"
        description="Students, staffing, admissions, and capacity."
      >
        <KpiRow>
          <StatCard
            label="Teachers"
            value={formatNumber(data?.staff.teachers)}
            hint={`${formatNumber(data?.staff.total)} staff total`}
            tone="primary"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="Student : teacher"
            value={data?.staff.studentTeacherRatio ?? '—'}
            hint="Active students per teacher"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="Seat utilisation"
            value={formatPercent(data?.capacity.utilizationPercent)}
            hint={`${formatNumber(data?.capacity.filled)} of ${formatNumber(data?.capacity.seats)} seats`}
            tone="warning"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="Applications"
            value={formatNumber(data?.admissions.applications)}
            hint={`${formatNumber(data?.admissions.enrolled)} enrolled`}
            tone="success"
            isLoading={dashboard.isLoading}
          />
        </KpiRow>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Attendance"
        title="Attendance rate — last 30 days"
        description="Late and excused days count as attended."
      >
        {attendanceSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No attendance recorded yet"
            description="Open a class register to start tracking attendance."
          />
        ) : (
          <SimpleLineChart
            data={attendanceSeries}
            xKey="date"
            series={[{ key: 'percent', label: 'Attendance %' }]}
            height={260}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Enrolment"
        title="Students by status"
        description="Active, transferred, withdrawn, and graduated."
      >
        {gradeSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No students yet"
            description="Enrol students from the admissions pipeline."
          />
        ) : (
          <SimpleBarChart
            data={gradeSeries}
            xKey="status"
            series={[{ key: 'count', label: 'Students' }]}
            height={260}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Fees"
        title="Collection position"
        description="Billed versus collected for the current academic year."
      >
        <KpiRow>
          <StatCard
            label="Billed"
            value={formatMoney(data?.finance.billed)}
            hint="Invoiced this year"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="Collected"
            value={formatMoney(data?.finance.collected)}
            hint="Confirmed payments"
            tone="success"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="Outstanding"
            value={formatMoney(data?.finance.outstanding)}
            hint="Open balance"
            tone="danger"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="This month"
            value={formatMoney(data?.finance.collectedThisMonth)}
            hint="Collected in current month"
            tone="primary"
            isLoading={dashboard.isLoading}
          />
        </KpiRow>
      </WorkspacePanel>
    </SchoolScreen>
  )
}

// --- Onboarding wizard ------------------------------------------------------

const STEP_LABELS: Array<{ key: string; label: string; hint: string }> = [
  { key: 'profile', label: 'School profile', hint: 'Name, type, currency' },
  { key: 'campus', label: 'Campus', hint: 'At least one campus' },
  { key: 'academicYear', label: 'Academic year', hint: 'Current year set' },
  { key: 'terms', label: 'Terms', hint: 'Year split into terms' },
  { key: 'gradeLevels', label: 'Grade levels', hint: 'The grade ladder' },
  { key: 'classes', label: 'Classes', hint: 'One class per grade' },
  { key: 'subjects', label: 'Subjects', hint: 'Core subject list' },
  { key: 'grading', label: 'Grading', hint: 'Scale and bands' },
  { key: 'fees', label: 'Fee categories', hint: 'Tuition and extras' },
]

export function SchoolOnboardingScreen() {
  const status = useProvisioningStatus()
  const { provisionSchool } = useSchoolSetupMutations()
  const { can } = usePermissions()
  const canManage = can(SETTINGS)

  const [schoolName, setSchoolName] = React.useState('')
  const [schoolType, setSchoolType] = React.useState('k12')
  const [curriculum, setCurriculum] = React.useState('')
  const [campusCount, setCampusCount] = React.useState(1)
  const [termCount, setTermCount] = React.useState(3)
  const [enableFees, setEnableFees] = React.useState(true)
  const [enableNotifications, setEnableNotifications] = React.useState(true)
  const [selectedGrades, setSelectedGrades] = React.useState<Array<string>>(
    DEFAULT_GRADE_LEVELS.map((grade) => grade.code),
  )
  const [optionalModules, setOptionalModules] = React.useState<Array<string>>(
    [],
  )
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (status.data?.schoolName && !schoolName) {
      setSchoolName(status.data.schoolName)
    }
  }, [status.data?.schoolName, schoolName])

  const steps = status.data?.steps
  const completed = steps
    ? STEP_LABELS.filter((step) => steps[step.key as keyof typeof steps]).length
    : 0

  const run = async () => {
    setError(null)
    try {
      await provisionSchool.mutateAsync({
        input: {
          schoolName: schoolName.trim(),
          schoolType: schoolType as
            | 'k12'
            | 'kindergarten'
            | 'primary'
            | 'secondary'
            | 'international'
            | 'vocational'
            | 'religious',
          curriculum: curriculum || null,
          campusCount,
          termCount,
          gradeLevelCodes: selectedGrades,
          enableFees,
          enableNotifications,
          optionalModules,
        },
      })
      notifySuccess('School setup applied')
    } catch (caught) {
      setError(errorMessage(caught))
      notifyError(errorMessage(caught))
    }
  }

  const toggle = (
    list: Array<string>,
    setList: (next: Array<string>) => void,
    value: string,
  ) => {
    setList(
      list.includes(value)
        ? list.filter((item) => item !== value)
        : [...list, value],
    )
  }

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="Setup wizard"
      title="Get the school operational in one pass."
      description="This seeds the academic year, terms, grade ladder, classes, subjects, grading scale, and fee categories. It is safe to re-run — existing records are left untouched."
      viewPermissions={SETTINGS}
      metrics={[
        {
          label: 'Steps complete',
          value: status.isLoading
            ? '—'
            : `${completed} / ${STEP_LABELS.length}`,
          hint: 'Setup progress',
          tone: 'red',
        },
        {
          label: 'Academic year',
          value: status.data?.academicYearCode ?? 'Not set',
          hint: 'Current year',
          tone: 'accent',
        },
        {
          label: 'Modules on',
          value: String(status.data?.enabledModules.length ?? 0),
          hint: 'Enabled for this tenant',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Progress"
        title="Setup checklist"
        description="Each step is satisfied as soon as the matching records exist."
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {STEP_LABELS.map((step) => {
            const done = steps?.[step.key as keyof typeof steps] ?? false
            return (
              <div
                key={step.key}
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium">{step.label}</p>
                  <p className="text-xs text-muted-foreground">{step.hint}</p>
                </div>
                <StatusBadge code={done ? 'active' : 'pending'} />
              </div>
            )
          })}
        </div>
      </WorkspacePanel>

      {canManage ? (
        <WorkspacePanel
          eyebrow="Provision"
          title="Apply school defaults"
          description="Choose the shape of the school; everything else is generated."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="School name">
              <Input
                value={schoolName}
                onChange={(event) => setSchoolName(event.target.value)}
                placeholder="Greenfield International School"
              />
            </Field>
            <Field label="School type">
              <select
                className={selectClassName}
                value={schoolType}
                onChange={(event) => setSchoolType(event.target.value)}
              >
                {SCHOOL_TYPE_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Curriculum">
              <select
                className={selectClassName}
                value={curriculum}
                onChange={(event) => setCurriculum(event.target.value)}
              >
                <option value="">Not specified</option>
                {CURRICULUM_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Campuses">
              <Input
                type="number"
                min={1}
                max={20}
                value={campusCount}
                onChange={(event) => setCampusCount(Number(event.target.value))}
              />
            </Field>
            <Field label="Terms per year">
              <Input
                type="number"
                min={1}
                max={6}
                value={termCount}
                onChange={(event) => setTermCount(Number(event.target.value))}
              />
            </Field>
            <div className="flex flex-col justify-end gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={enableFees}
                  onChange={(event) => setEnableFees(event.target.checked)}
                />
                Seed default fee categories
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={enableNotifications}
                  onChange={(event) =>
                    setEnableNotifications(event.target.checked)
                  }
                />
                Seed message templates and alert rules
              </label>
            </div>
          </div>

          <div className="mt-5">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Grade levels to create
            </p>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_GRADE_LEVELS.map((grade) => {
                const selected = selectedGrades.includes(grade.code)
                return (
                  <button
                    key={grade.code}
                    type="button"
                    onClick={() =>
                      toggle(selectedGrades, setSelectedGrades, grade.code)
                    }
                    className={
                      selected
                        ? 'rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary'
                        : 'rounded-full border border-border px-3 py-1 text-xs text-muted-foreground'
                    }
                  >
                    {grade.name}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-5">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Optional extensions
            </p>
            <div className="flex flex-wrap gap-2">
              {SCHOOL_OPTIONAL_MODULE_CODES.map((code) => {
                const selected = optionalModules.includes(code)
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() =>
                      toggle(optionalModules, setOptionalModules, code)
                    }
                    className={
                      selected
                        ? 'rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium capitalize text-primary'
                        : 'rounded-full border border-border px-3 py-1 text-xs capitalize text-muted-foreground'
                    }
                  >
                    {code.replace('school_', '')}
                  </button>
                )
              })}
            </div>
          </div>

          {error ? (
            <p className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="mt-5 flex justify-end">
            <Button
              onClick={() => void run()}
              disabled={
                provisionSchool.isPending || schoolName.trim().length === 0
              }
            >
              {provisionSchool.isPending ? 'Applying…' : 'Apply setup'}
            </Button>
          </div>
        </WorkspacePanel>
      ) : null}
    </SchoolScreen>
  )
}

// --- Settings ---------------------------------------------------------------

export function SchoolSettingsScreen() {
  const status = useProvisioningStatus()
  const profile = useSchoolProfile()
  const { setOptionalModules } = useSchoolSetupMutations()
  const { can } = usePermissions()
  const canManage = can(SETTINGS)

  const enabled = status.data?.enabledModules ?? []
  const [selection, setSelection] = React.useState<Array<string> | null>(null)
  const current =
    selection ??
    SCHOOL_OPTIONAL_MODULE_CODES.filter((code) => enabled.includes(code))

  const save = async () => {
    try {
      await setOptionalModules.mutateAsync({ input: { codes: current } })
      notifySuccess('Module selection saved')
    } catch (caught) {
      notifyError(errorMessage(caught))
    }
  }

  return (
    <SchoolScreen
      eyebrow="School settings"
      title="Turn school extensions on or off."
      description="Core modules are governed by your subscription plan. Transport, library, health, and discipline are optional and can be switched at any time."
      viewPermissions={SETTINGS}
      metrics={[
        {
          label: 'School',
          value: profile.data?.schoolName ?? '—',
          hint: profile.data?.schoolType ?? 'Profile not set',
          tone: 'red',
        },
        {
          label: 'Modules enabled',
          value: String(enabled.length),
          hint: 'Including core modules',
          tone: 'accent',
        },
        {
          label: 'Extensions on',
          value: String(current.length),
          hint: `of ${SCHOOL_OPTIONAL_MODULE_CODES.length} available`,
          tone: 'neutral',
        },
      ]}
      actions={
        canManage ? (
          <Button
            onClick={() => void save()}
            disabled={setOptionalModules.isPending}
          >
            {setOptionalModules.isPending ? 'Saving…' : 'Save modules'}
          </Button>
        ) : null
      }
    >
      <WorkspacePanel
        eyebrow="Extensions"
        title="Optional school modules"
        description="Disabling an extension hides its screens; the data is retained."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {SCHOOL_OPTIONAL_MODULE_CODES.map((code) => {
            const on = current.includes(code)
            return (
              <label
                key={code}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium capitalize">
                    {code.replace('school_', '').replace('_', ' ')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {code === 'school_transport'
                      ? 'Routes, stops, buses, and student allocation'
                      : code === 'school_library'
                        ? 'Catalog, issuing, returns, and late fees'
                        : code === 'school_health'
                          ? 'Health profiles, clinic visits, medication log'
                          : 'Behaviour incidents, actions, and rewards'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!canManage}
                  onChange={() =>
                    setSelection(
                      on
                        ? current.filter((item) => item !== code)
                        : [...current, code],
                    )
                  }
                />
              </label>
            )
          })}
        </div>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Core modules"
        title="Enabled for this workspace"
        description="Managed by the platform owner through your subscription plan."
      >
        <div className="flex flex-wrap gap-2">
          {enabled.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No modules recorded yet — run the setup wizard.
            </p>
          ) : (
            enabled.map((code) => (
              <span
                key={code}
                className="rounded-full border border-border bg-muted/60 px-3 py-1 text-xs text-muted-foreground"
              >
                {code}
              </span>
            ))
          )}
        </div>
      </WorkspacePanel>
    </SchoolScreen>
  )
}

// --- Reports ----------------------------------------------------------------

export function SchoolPerformanceScreen() {
  const dashboard = useSchoolDashboard()
  const progression = useProgressionReport()
  const rows = progression.data?.rows ?? []

  return (
    <SchoolScreen
      eyebrow="Reports"
      title="School performance and capacity."
      description="Enrolment by grade against declared capacity, alongside the headline operational indicators."
      viewPermissions={REPORTS_VIEW}
      metrics={[
        {
          label: 'Active students',
          value: formatNumber(dashboard.data?.students.active),
          hint: 'Currently enrolled',
          tone: 'red',
        },
        {
          label: 'Grades in use',
          value: String(rows.filter((row) => row.enrolled > 0).length),
          hint: `of ${rows.length} configured`,
          tone: 'accent',
        },
        {
          label: 'Utilisation',
          value: formatPercent(dashboard.data?.capacity.utilizationPercent),
          hint: 'Seats filled',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Progression"
        title="Enrolment by grade level"
        description="Ordered along the promotion ladder."
      >
        {rows.length === 0 ? (
          <WorkspaceEmptyState
            title="No enrolment data"
            description="Enrol students to populate this report."
          />
        ) : (
          <SimpleBarChart
            data={rows.map((row) => ({
              grade: row.gradeName,
              enrolled: row.enrolled,
              capacity: row.capacity,
            }))}
            xKey="grade"
            series={[
              { key: 'enrolled', label: 'Enrolled' },
              { key: 'capacity', label: 'Capacity' },
            ]}
            height={320}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Detail"
        title="Grade utilisation"
        description="Sections, seats, and fill rate per grade."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2">Grade</th>
                <th className="py-2">Stage</th>
                <th className="py-2 text-right">Sections</th>
                <th className="py-2 text-right">Enrolled</th>
                <th className="py-2 text-right">Capacity</th>
                <th className="py-2 text-right">Fill</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.gradeLevelId}
                  className="border-b border-border/60"
                >
                  <td className="py-2 font-medium">{row.gradeName}</td>
                  <td className="py-2 text-muted-foreground">
                    {row.stageCode}
                  </td>
                  <td className="py-2 text-right">{row.sections}</td>
                  <td className="py-2 text-right">
                    {formatNumber(row.enrolled)}
                  </td>
                  <td className="py-2 text-right">
                    {formatNumber(row.capacity)}
                  </td>
                  <td className="py-2 text-right">
                    {formatPercent(row.utilizationPercent)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </WorkspacePanel>
    </SchoolScreen>
  )
}

export function AdmissionsFunnelScreen() {
  const analytics = useAdmissionsAnalytics()
  const data = analytics.data

  return (
    <SchoolScreen
      eyebrow="Reports"
      title="Where applicants drop out of the funnel."
      description="Inquiry through enrolment, plus the source mix driving your intake."
      viewPermissions={REPORTS_VIEW}
      metrics={[
        {
          label: 'Acceptance rate',
          value: formatPercent(data?.conversion.acceptancePercent),
          hint: 'Accepted of applied',
          tone: 'red',
        },
        {
          label: 'Enrolment rate',
          value: formatPercent(data?.conversion.enrollmentPercent),
          hint: 'Enrolled of accepted',
          tone: 'accent',
        },
        {
          label: 'Waitlisted',
          value: formatNumber(data?.conversion.waitlistedCount),
          hint: `${formatNumber(data?.conversion.rejectedCount)} rejected`,
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Funnel"
        title="Admissions stages"
        description="Counts at each stage for the current academic year."
      >
        {(data?.funnel ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No admissions activity"
            description="Capture an inquiry to start the funnel."
          />
        ) : (
          <SimpleBarChart
            data={(data?.funnel ?? []).map((row) => ({
              stage: row.stage,
              count: row.count,
            }))}
            xKey="stage"
            series={[{ key: 'count', label: 'Applicants' }]}
            height={280}
            horizontal
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Sources"
        title="Where inquiries come from"
        description="Use this to steer your admissions spend."
      >
        {(data?.bySource ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No inquiry sources recorded"
            description="Tag inquiries with a source to see the mix."
          />
        ) : (
          <SimpleBarChart
            data={(data?.bySource ?? []).map((row) => ({
              source: row.sourceName,
              count: row.count,
            }))}
            xKey="source"
            series={[{ key: 'count', label: 'Inquiries' }]}
            height={280}
          />
        )}
      </WorkspacePanel>
    </SchoolScreen>
  )
}

export function AcademicAnalyticsScreen() {
  const analytics = useAcademicAnalytics()
  const data = analytics.data

  return (
    <SchoolScreen
      eyebrow="Reports"
      title="Where the cohort is strong and where it is not."
      description="Subject averages, grade distribution, and promotion outcomes for the current academic year."
      viewPermissions={REPORTS_VIEW}
      metrics={[
        {
          label: 'Subjects assessed',
          value: String(data?.subjectAverages.length ?? 0),
          hint: 'With recorded marks',
          tone: 'red',
        },
        {
          label: 'Strongest subject',
          value: data?.subjectAverages[0]?.subjectName ?? '—',
          hint: data?.subjectAverages[0]
            ? `${data.subjectAverages[0].averagePercent}% average`
            : 'No marks yet',
          tone: 'accent',
        },
        {
          label: 'Promotions decided',
          value: formatNumber(
            (data?.promotions ?? []).reduce(
              (total, row) => total + row.count,
              0,
            ),
          ),
          hint: 'Evaluated students',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Subjects"
        title="Average score by subject"
        description="Weakest subjects appear at the bottom."
      >
        {(data?.subjectAverages ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No marks recorded"
            description="Enter exam or assessment marks to populate this report."
          />
        ) : (
          <SimpleBarChart
            data={(data?.subjectAverages ?? []).map((row) => ({
              subject: row.subjectName,
              average: row.averagePercent,
            }))}
            xKey="subject"
            series={[{ key: 'average', label: 'Average %' }]}
            height={320}
            horizontal
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Distribution"
        title="Grade distribution"
        description="How marks spread across the grading bands."
      >
        {(data?.gradeDistribution ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No graded entries"
            description="Grades appear once marks are entered against a grading scale."
          />
        ) : (
          <SimpleBarChart
            data={(data?.gradeDistribution ?? []).map((row) => ({
              grade: row.gradeLabel,
              count: row.count,
            }))}
            xKey="grade"
            series={[{ key: 'count', label: 'Entries' }]}
            height={260}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Promotion"
        title="Promotion outcomes"
        description="Proposed and confirmed decisions."
      >
        <div className="flex flex-wrap gap-3">
          {(data?.promotions ?? []).map((row) => (
            <div
              key={row.decisionCode}
              className="rounded-xl border border-border bg-card px-4 py-3"
            >
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {row.decisionCode.replace(/_/g, ' ')}
              </p>
              <p className="text-lg font-semibold">{formatNumber(row.count)}</p>
            </div>
          ))}
          {(data?.promotions ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No promotion evaluation has been run for this year yet.
            </p>
          ) : null}
        </div>
      </WorkspacePanel>
    </SchoolScreen>
  )
}

export function OperationsAnalyticsScreen() {
  const [days, setDays] = React.useState(90)
  const range = React.useMemo(() => {
    const to = new Date()
    const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000)
    return { from, to }
  }, [days])

  const usage = useUsageReport(range)
  const comms = useCommunicationAnalytics(range)
  const services = useServicesAnalytics(range)
  const load = useTeachingLoad()

  const loadRows = load.data ?? []

  return (
    <SchoolScreen
      eyebrow="Reports"
      title="Operations: stock, communication, staffing, and conduct."
      description="Cross-module view of how the school is running day to day."
      viewPermissions={REPORTS_VIEW}
      metrics={[
        {
          label: 'Items issued',
          value: formatNumber(
            (usage.data?.byProduct ?? []).reduce(
              (total, row) => total + row.issues,
              0,
            ),
          ),
          hint: `Last ${days} days`,
          tone: 'red',
        },
        {
          label: 'Messages sent',
          value: formatNumber(
            (comms.data?.byChannel ?? []).reduce(
              (total, row) => total + row.sent + row.delivered,
              0,
            ),
          ),
          hint: 'Across all channels',
          tone: 'accent',
        },
        {
          label: 'Behaviour records',
          value: formatNumber(
            (services.data?.discipline ?? []).reduce(
              (total, row) => total + row.count,
              0,
            ),
          ),
          hint: 'Incidents and rewards',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Window"
        title="Reporting period"
        description="Pick the trailing window for every panel on this screen."
      >
        <FilterBarRow>
          <div className="min-w-40">
            <Field label="Period">
              <select
                className={selectClassName}
                value={String(days)}
                onChange={(event) => setDays(Number(event.target.value))}
              >
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
                <option value="180">Last 180 days</option>
                <option value="365">Last 12 months</option>
              </select>
            </Field>
          </div>
        </FilterBarRow>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Communication"
        title="Delivery by channel"
        description="Queued, sent, delivered, and failed per channel."
      >
        {(comms.data?.byChannel ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No messages in this window"
            description="Send an announcement to populate this panel."
          />
        ) : (
          <SimpleBarChart
            data={(comms.data?.byChannel ?? []).map((row) => ({
              channel: row.channelCode,
              delivered: row.delivered,
              sent: row.sent,
              failed: row.failed,
            }))}
            xKey="channel"
            series={[
              { key: 'delivered', label: 'Delivered' },
              { key: 'sent', label: 'Sent' },
              { key: 'failed', label: 'Failed' },
            ]}
            height={260}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Teaching load"
        title="Scheduled periods per teacher"
        description="Utilisation against each teacher's declared maximum."
      >
        {loadRows.length === 0 ? (
          <WorkspaceEmptyState
            title="No teaching assignments"
            description="Assign teachers to sections and subjects to see their load."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2">Teacher</th>
                  <th className="py-2">Designation</th>
                  <th className="py-2 text-right">Assignments</th>
                  <th className="py-2 text-right">Scheduled periods</th>
                  <th className="py-2 text-right">Maximum</th>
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
                    <td className="py-2 text-muted-foreground">
                      {row.designation ?? '—'}
                    </td>
                    <td className="py-2 text-right">{row.assignmentCount}</td>
                    <td className="py-2 text-right">{row.scheduledPeriods}</td>
                    <td className="py-2 text-right">
                      {row.maxWeeklyPeriods ?? '—'}
                    </td>
                    <td className="py-2 text-right">
                      {formatPercent(row.utilizationPercent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Inventory"
        title="Item usage"
        description="Quantity and cost issued per product."
      >
        {(usage.data?.byProduct ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No stock issued in this window"
            description="Issue books or uniforms to populate this panel."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2">Product</th>
                  <th className="py-2 text-right">Issues</th>
                  <th className="py-2 text-right">Quantity</th>
                  <th className="py-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody>
                {(usage.data?.byProduct ?? []).map((row) => (
                  <tr key={row.productId} className="border-b border-border/60">
                    <td className="py-2 font-mono text-xs">
                      {row.productId.slice(0, 8)}
                    </td>
                    <td className="py-2 text-right">{row.issues}</td>
                    <td className="py-2 text-right">{row.quantity}</td>
                    <td className="py-2 text-right">{formatMoney(row.cost)}</td>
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
