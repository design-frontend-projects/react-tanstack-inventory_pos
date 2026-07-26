'use client'

import * as React from 'react'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import { Button } from '#/components/ui/button'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  CURRICULUM_OPTIONS,
  SCHOOL_TYPE_OPTIONS,
} from '#/features/school/school-defaults'
import {
  Field,
  FilterBarRow,
  RecordDialog,
  SchoolCrudScreen,
  SchoolScreen,
  SelectFilter,
  StatusBadge,
  WorkspaceEmptyState,
  WorkspacePanel,
  errorMessage,
  formatDate,
  formatNumber,
  nameById,
  selectClassName,
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import {
  useAcademicYears,
  useBellPeriods,
  useCalendarEvents,
  useCampuses,
  useClasses,
  useGradeLevels,
  useGradingScales,
  usePromotionRules,
  useRooms,
  useSchoolProfile,
  useSchoolReferenceData,
  useSchoolSetupMutations,
  useSections,
  useSubjects,
  useTerms,
} from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// School Setup screens: profile, campuses, academic years, terms, grade levels,
// classes, sections, subjects, rooms, calendar, grading, and promotion rules.
// Master-data screens delegate the table/dialog/permission plumbing to
// `SchoolCrudScreen`; only the columns and the form spec differ.

const VIEW = ['school.setup.view']
const MANAGE = ['school.setup.manage']
const SETTINGS = ['school.settings.manage']

// --- School profile ---------------------------------------------------------

type ProfileValues = {
  schoolName: string
  schoolNameAr: string | null
  schoolType:
    | 'k12'
    | 'kindergarten'
    | 'primary'
    | 'secondary'
    | 'international'
    | 'vocational'
    | 'religious'
  curriculum: string | null
  boardAffiliation: string | null
  registrationNumber: string | null
  email: string | null
  phone: string | null
  website: string | null
  addressLine: string | null
  city: string | null
  country: string | null
  currencyCode: string
  studentCodePrefix: string
  gradingSystem: 'percentage' | 'gpa' | 'letter' | 'points'
}

const PROFILE_FIELDS: Array<FormFieldSpec<ProfileValues>> = [
  { key: 'schoolName', label: 'School name', kind: 'text', required: true },
  { key: 'schoolNameAr', label: 'School name (Arabic)', kind: 'text' },
  {
    key: 'schoolType',
    label: 'School type',
    kind: 'select',
    required: true,
    options: SCHOOL_TYPE_OPTIONS.map((option) => ({
      value: option.code,
      label: option.name,
    })),
  },
  {
    key: 'curriculum',
    label: 'Curriculum',
    kind: 'select',
    options: CURRICULUM_OPTIONS.map((option) => ({
      value: option,
      label: option,
    })),
  },
  { key: 'boardAffiliation', label: 'Board affiliation', kind: 'text' },
  { key: 'registrationNumber', label: 'Registration number', kind: 'text' },
  { key: 'email', label: 'Email', kind: 'text' },
  { key: 'phone', label: 'Phone', kind: 'text' },
  { key: 'website', label: 'Website', kind: 'text' },
  { key: 'city', label: 'City', kind: 'text' },
  { key: 'country', label: 'Country', kind: 'text' },
  {
    key: 'currencyCode',
    label: 'Currency',
    kind: 'text',
    hint: '3-letter ISO code',
  },
  {
    key: 'studentCodePrefix',
    label: 'Student code prefix',
    kind: 'text',
    hint: 'Used when generating student codes, e.g. STU-00001',
  },
  {
    key: 'gradingSystem',
    label: 'Grading system',
    kind: 'select',
    options: [
      { value: 'percentage', label: 'Percentage' },
      { value: 'gpa', label: 'GPA' },
      { value: 'letter', label: 'Letter grade' },
      { value: 'points', label: 'Points' },
    ],
  },
  { key: 'addressLine', label: 'Address', kind: 'textarea', span: 2 },
]

export function SchoolProfileScreen() {
  const { can } = usePermissions()
  const canManage = can(SETTINGS)
  const query = useSchoolProfile()
  const { saveProfile } = useSchoolSetupMutations()
  const [open, setOpen] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState<ProfileValues>({
    schoolName: '',
    schoolNameAr: null,
    schoolType: 'k12',
    curriculum: null,
    boardAffiliation: null,
    registrationNumber: null,
    email: null,
    phone: null,
    website: null,
    addressLine: null,
    city: null,
    country: null,
    currencyCode: 'USD',
    studentCodePrefix: 'STU',
    gradingSystem: 'percentage',
  })

  const profile = query.data

  const openEdit = () => {
    if (profile) {
      setValues({
        schoolName: profile.schoolName,
        schoolNameAr: profile.schoolNameAr,
        schoolType: profile.schoolType as ProfileValues['schoolType'],
        curriculum: profile.curriculum,
        boardAffiliation: profile.boardAffiliation,
        registrationNumber: profile.registrationNumber,
        email: profile.email,
        phone: profile.phone,
        website: profile.website,
        addressLine: profile.addressLine,
        city: profile.city,
        country: profile.country,
        currencyCode: profile.currencyCode,
        studentCodePrefix: profile.studentCodePrefix,
        gradingSystem: profile.gradingSystem as ProfileValues['gradingSystem'],
      })
    }
    setError(null)
    setOpen(true)
  }

  const submit = async () => {
    setError(null)
    try {
      await saveProfile.mutateAsync({ input: values })
      notifySuccess('School profile saved')
      setOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const rows: Array<{ label: string; value: string }> = profile
    ? [
        { label: 'School name', value: profile.schoolName },
        { label: 'Type', value: profile.schoolType },
        { label: 'Curriculum', value: profile.curriculum ?? '—' },
        { label: 'Board affiliation', value: profile.boardAffiliation ?? '—' },
        {
          label: 'Registration number',
          value: profile.registrationNumber ?? '—',
        },
        { label: 'Email', value: profile.email ?? '—' },
        { label: 'Phone', value: profile.phone ?? '—' },
        { label: 'Website', value: profile.website ?? '—' },
        {
          label: 'Address',
          value:
            [profile.addressLine, profile.city, profile.country]
              .filter(Boolean)
              .join(', ') || '—',
        },
        { label: 'Currency', value: profile.currencyCode },
        { label: 'Student code prefix', value: profile.studentCodePrefix },
        { label: 'Grading system', value: profile.gradingSystem },
      ]
    : []

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="School setup"
      title="Your school's identity and operating defaults."
      description="These values feed report cards, receipts, and every generated document. Everything else in School Setup builds on the academic year defined here."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button onClick={openEdit}>
            {profile ? 'Edit profile' : 'Create profile'}
          </Button>
        ) : null
      }
      metrics={[
        {
          label: 'School',
          value: query.isLoading ? '—' : (profile?.schoolName ?? 'Not set'),
          hint: profile?.schoolType ?? 'Create the profile to begin',
          tone: 'red',
        },
        {
          label: 'Currency',
          value: profile?.currencyCode ?? '—',
          hint: 'Used for all fee documents',
          tone: 'accent',
        },
        {
          label: 'Grading',
          value: profile?.gradingSystem ?? '—',
          hint: 'Default reporting system',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Profile"
        title="School details"
        description="Shown on report cards, invoices, and parent communication."
      >
        {query.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !profile ? (
          <WorkspaceEmptyState
            title="No school profile yet"
            description="Create the profile to unlock admissions, attendance, and fees."
          >
            {canManage ? (
              <Button onClick={openEdit}>Create profile</Button>
            ) : null}
          </WorkspaceEmptyState>
        ) : (
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex justify-between gap-4 border-b border-border/60 pb-2"
              >
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  {row.label}
                </dt>
                <dd className="text-sm font-medium">{row.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </WorkspacePanel>

      <RecordDialog
        open={open}
        onOpenChange={setOpen}
        title="School profile"
        description="Identity, contact details, and document defaults."
        fields={PROFILE_FIELDS}
        values={values}
        onChange={setValues}
        onSubmit={submit}
        isPending={saveProfile.isPending}
        error={error}
      />
    </SchoolScreen>
  )
}

// --- Campuses ---------------------------------------------------------------

type CampusRow = NonNullable<ReturnType<typeof useCampuses>['data']>[number]
type CampusValues = {
  code: string
  name: string
  campusType: 'main' | 'branch' | 'annex'
  city: string | null
  phone: string | null
  email: string | null
  timezone: string
  capacity: number | null
  isPrimary: boolean
  isActive: boolean
  addressLine: string | null
}

export function CampusesScreen() {
  const query = useCampuses(true)
  const { createCampus, updateCampus, deleteCampus } = useSchoolSetupMutations()
  const rows = query.data ?? []

  const columns: Array<DataTableColumn<CampusRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
      sortValue: (row) => row.code,
    },
    {
      id: 'name',
      header: 'Campus',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">
          {row.name}
          {row.isPrimary ? (
            <span className="ml-2 text-[0.65rem] uppercase tracking-wide text-primary">
              primary
            </span>
          ) : null}
        </span>
      ),
      sortValue: (row) => row.name,
    },
    { id: 'type', header: 'Type', cell: (row) => row.campusType },
    { id: 'city', header: 'City', cell: (row) => row.city ?? '—' },
    { id: 'phone', header: 'Phone', cell: (row) => row.phone ?? '—' },
    {
      id: 'capacity',
      header: 'Capacity',
      align: 'end',
      cell: (row) => formatNumber(row.capacity),
      sortValue: (row) => row.capacity ?? 0,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<CampusValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Campus name', kind: 'text', required: true },
    {
      key: 'campusType',
      label: 'Type',
      kind: 'select',
      options: [
        { value: 'main', label: 'Main' },
        { value: 'branch', label: 'Branch' },
        { value: 'annex', label: 'Annex' },
      ],
    },
    { key: 'city', label: 'City', kind: 'text' },
    { key: 'phone', label: 'Phone', kind: 'text' },
    { key: 'email', label: 'Email', kind: 'text' },
    { key: 'timezone', label: 'Timezone', kind: 'text' },
    { key: 'capacity', label: 'Capacity', kind: 'number', min: 0 },
    { key: 'addressLine', label: 'Address', kind: 'textarea', span: 2 },
    { key: 'isPrimary', label: 'Primary campus', kind: 'checkbox' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<CampusRow, CampusValues>
      eyebrow="School setup"
      title="Run one campus or a network of them."
      description="Classes, rooms, and staff all belong to a campus. The primary campus is the default for new records."
      entityLabel="campus"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Campuses"
      panelDescription="Every academic record is scoped to a campus."
      metrics={[
        {
          label: 'Campuses',
          value: query.isLoading ? '—' : String(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Active',
          value: String(rows.filter((row) => row.isActive).length),
          hint: 'Accepting enrolment',
          tone: 'accent',
        },
        {
          label: 'Total seats',
          value: formatNumber(
            rows.reduce((total, row) => total + (row.capacity ?? 0), 0),
          ),
          hint: 'Declared capacity',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-campuses"
      fields={fields}
      emptyValues={{
        code: '',
        name: '',
        campusType: 'branch',
        city: null,
        phone: null,
        email: null,
        timezone: 'UTC',
        capacity: null,
        isPrimary: false,
        isActive: true,
        addressLine: null,
      }}
      toFormValues={(row) => ({
        code: row.code,
        name: row.name,
        campusType: row.campusType as CampusValues['campusType'],
        city: row.city,
        phone: row.phone,
        email: row.email,
        timezone: row.timezone,
        capacity: row.capacity,
        isPrimary: row.isPrimary,
        isActive: row.isActive,
        addressLine: row.addressLine,
      })}
      onCreate={(values) => createCampus.mutateAsync({ input: values })}
      onUpdate={(id, values) => updateCampus.mutateAsync({ id, input: values })}
      onDelete={(row) => deleteCampus.mutateAsync({ id: row.id })}
      isSaving={createCampus.isPending || updateCampus.isPending}
    />
  )
}

// --- Academic years ---------------------------------------------------------

type YearRow = NonNullable<ReturnType<typeof useAcademicYears>['data']>[number]
type YearValues = {
  code: string
  name: string
  startDate: string
  endDate: string
  statusCode: 'planning' | 'active' | 'closed'
  isCurrent: boolean
}

export function AcademicYearsScreen() {
  const query = useAcademicYears()
  const { createAcademicYear, updateAcademicYear } = useSchoolSetupMutations()
  const rows = query.data ?? []

  const columns: Array<DataTableColumn<YearRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
      sortValue: (row) => row.code,
    },
    {
      id: 'name',
      header: 'Academic year',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">
          {row.name}
          {row.isCurrent ? (
            <span className="ml-2 text-[0.65rem] uppercase tracking-wide text-primary">
              current
            </span>
          ) : null}
        </span>
      ),
      sortValue: (row) => row.name,
    },
    { id: 'start', header: 'Starts', cell: (row) => formatDate(row.startDate) },
    { id: 'end', header: 'Ends', cell: (row) => formatDate(row.endDate) },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'locked',
      header: 'Results',
      cell: (row) => (row.resultsLocked ? 'Locked' : 'Open'),
    },
  ]

  const fields: Array<FormFieldSpec<YearValues>> = [
    {
      key: 'code',
      label: 'Code',
      kind: 'text',
      required: true,
      hint: 'e.g. 2026-2027',
    },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    { key: 'startDate', label: 'Start date', kind: 'date', required: true },
    { key: 'endDate', label: 'End date', kind: 'date', required: true },
    {
      key: 'statusCode',
      label: 'Status',
      kind: 'select',
      options: [
        { value: 'planning', label: 'Planning' },
        { value: 'active', label: 'Active' },
        { value: 'closed', label: 'Closed' },
      ],
    },
    { key: 'isCurrent', label: 'Set as current year', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<YearRow, YearValues>
      eyebrow="School setup"
      title="One academic year drives every dated record."
      description="Exactly one year is current at a time. Attendance, exams, invoices, and promotion all read the current year unless told otherwise."
      entityLabel="academic year"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Academic years"
      panelDescription="Set the current year before opening admissions."
      metrics={[
        {
          label: 'Years',
          value: query.isLoading ? '—' : String(rows.length),
          hint: 'Recorded',
          tone: 'red',
        },
        {
          label: 'Current',
          value: rows.find((row) => row.isCurrent)?.code ?? 'Not set',
          hint: 'Default for new records',
          tone: 'accent',
        },
        {
          label: 'Closed',
          value: String(
            rows.filter((row) => row.statusCode === 'closed').length,
          ),
          hint: 'Archived years',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-academic-years"
      fields={fields}
      emptyValues={{
        code: '',
        name: '',
        startDate: '',
        endDate: '',
        statusCode: 'planning',
        isCurrent: false,
      }}
      toFormValues={(row) => ({
        code: row.code,
        name: row.name,
        startDate: toDateInputValue(row.startDate),
        endDate: toDateInputValue(row.endDate),
        statusCode: row.statusCode as YearValues['statusCode'],
        isCurrent: row.isCurrent,
      })}
      onCreate={(values) =>
        createAcademicYear.mutateAsync({
          input: {
            ...values,
            startDate: new Date(values.startDate),
            endDate: new Date(values.endDate),
          },
        })
      }
      onUpdate={(id, values) =>
        updateAcademicYear.mutateAsync({
          id,
          input: {
            ...values,
            startDate: new Date(values.startDate),
            endDate: new Date(values.endDate),
          },
        })
      }
      isSaving={createAcademicYear.isPending || updateAcademicYear.isPending}
    />
  )
}

// --- Terms ------------------------------------------------------------------

type TermRow = NonNullable<ReturnType<typeof useTerms>['data']>[number]
type TermValues = {
  academicYearId: string
  code: string
  name: string
  sequence: number
  startDate: string
  endDate: string
  statusCode: 'planning' | 'active' | 'closed'
  isCurrent: boolean
}

export function TermsScreen() {
  const years = useAcademicYears()
  const [yearId, setYearId] = React.useState('')
  const query = useTerms(yearId || undefined)
  const { createTerm, updateTerm } = useSchoolSetupMutations()
  const rows = query.data ?? []
  const yearRows = years.data ?? []

  const columns: Array<DataTableColumn<TermRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Term',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">
          {row.name}
          {row.isCurrent ? (
            <span className="ml-2 text-[0.65rem] uppercase tracking-wide text-primary">
              current
            </span>
          ) : null}
        </span>
      ),
      sortValue: (row) => row.sequence,
    },
    {
      id: 'year',
      header: 'Academic year',
      cell: (row) =>
        nameById(yearRows, row.academicYearId, (year) => year.code),
    },
    { id: 'start', header: 'Starts', cell: (row) => formatDate(row.startDate) },
    { id: 'end', header: 'Ends', cell: (row) => formatDate(row.endDate) },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
  ]

  const fields: Array<FormFieldSpec<TermValues>> = [
    {
      key: 'academicYearId',
      label: 'Academic year',
      kind: 'select',
      required: true,
      options: toOptions(yearRows, (year) => year.name),
    },
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    { key: 'sequence', label: 'Sequence', kind: 'number', min: 1, max: 12 },
    { key: 'startDate', label: 'Start date', kind: 'date', required: true },
    { key: 'endDate', label: 'End date', kind: 'date', required: true },
    {
      key: 'statusCode',
      label: 'Status',
      kind: 'select',
      options: [
        { value: 'planning', label: 'Planning' },
        { value: 'active', label: 'Active' },
        { value: 'closed', label: 'Closed' },
      ],
    },
    { key: 'isCurrent', label: 'Set as current term', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<TermRow, TermValues>
      eyebrow="School setup"
      title="Split the year into terms or semesters."
      description="Terms scope fee schedules, exams, and report cards. Their dates must sit inside the parent academic year."
      entityLabel="term"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Terms & semesters"
      panelDescription="Ordered by start date."
      toolbar={
        <SelectFilter
          label="Academic year"
          value={yearId}
          onChange={setYearId}
          options={toOptions(yearRows, (year) => year.name)}
          allLabel="All years"
        />
      }
      metrics={[
        {
          label: 'Terms',
          value: query.isLoading ? '—' : String(rows.length),
          hint: yearId ? 'In selected year' : 'Across all years',
          tone: 'red',
        },
        {
          label: 'Current',
          value: rows.find((row) => row.isCurrent)?.name ?? 'Not set',
          hint: 'Default for new records',
          tone: 'accent',
        },
        {
          label: 'Active',
          value: String(
            rows.filter((row) => row.statusCode === 'active').length,
          ),
          hint: 'Open for marks',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-terms"
      fields={fields}
      emptyValues={{
        academicYearId: yearId || (yearRows.at(0)?.id ?? ''),
        code: '',
        name: '',
        sequence: rows.length + 1,
        startDate: '',
        endDate: '',
        statusCode: 'planning',
        isCurrent: false,
      }}
      toFormValues={(row) => ({
        academicYearId: row.academicYearId,
        code: row.code,
        name: row.name,
        sequence: row.sequence,
        startDate: toDateInputValue(row.startDate),
        endDate: toDateInputValue(row.endDate),
        statusCode: row.statusCode as TermValues['statusCode'],
        isCurrent: row.isCurrent,
      })}
      onCreate={(values) =>
        createTerm.mutateAsync({
          input: {
            ...values,
            startDate: new Date(values.startDate),
            endDate: new Date(values.endDate),
          },
        })
      }
      onUpdate={(id, values) =>
        updateTerm.mutateAsync({
          id,
          input: {
            code: values.code,
            name: values.name,
            sequence: values.sequence,
            startDate: new Date(values.startDate),
            endDate: new Date(values.endDate),
            statusCode: values.statusCode,
            isCurrent: values.isCurrent,
          },
        })
      }
      isSaving={createTerm.isPending || updateTerm.isPending}
    />
  )
}

// --- Grade levels -----------------------------------------------------------

type GradeRow = NonNullable<ReturnType<typeof useGradeLevels>['data']>[number]
type GradeValues = {
  code: string
  name: string
  nameAr: string | null
  stageCode: 'kindergarten' | 'primary' | 'middle' | 'secondary' | 'other'
  sequence: number
  minAge: number | null
  maxAge: number | null
  isActive: boolean
}

export function GradeLevelsScreen() {
  const query = useGradeLevels(true)
  const { createGradeLevel, updateGradeLevel, deleteGradeLevel } =
    useSchoolSetupMutations()
  const rows = query.data ?? []

  const columns: Array<DataTableColumn<GradeRow>> = [
    {
      id: 'seq',
      header: '#',
      align: 'end',
      cell: (row) => row.sequence,
      sortValue: (row) => row.sequence,
    },
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Grade level',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.sequence,
    },
    { id: 'stage', header: 'Stage', cell: (row) => row.stageCode },
    {
      id: 'age',
      header: 'Age range',
      cell: (row) =>
        row.minAge === null && row.maxAge === null
          ? '—'
          : `${row.minAge ?? '?'}–${row.maxAge ?? '?'}`,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<GradeValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    { key: 'nameAr', label: 'Name (Arabic)', kind: 'text' },
    {
      key: 'stageCode',
      label: 'Stage',
      kind: 'select',
      options: [
        { value: 'kindergarten', label: 'Kindergarten' },
        { value: 'primary', label: 'Primary' },
        { value: 'middle', label: 'Middle' },
        { value: 'secondary', label: 'Secondary' },
        { value: 'other', label: 'Other' },
      ],
    },
    {
      key: 'sequence',
      label: 'Sequence',
      kind: 'number',
      min: 1,
      max: 30,
      required: true,
    },
    { key: 'minAge', label: 'Minimum age', kind: 'number', min: 0, max: 30 },
    { key: 'maxAge', label: 'Maximum age', kind: 'number', min: 0, max: 30 },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<GradeRow, GradeValues>
      eyebrow="School setup"
      title="The grade ladder students climb."
      description="Sequence drives promotion: a promoted student moves to the next grade in this order."
      entityLabel="grade level"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Grade levels"
      panelDescription="Ordered by sequence — the promotion path."
      metrics={[
        {
          label: 'Grade levels',
          value: query.isLoading ? '—' : String(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Active',
          value: String(rows.filter((row) => row.isActive).length),
          hint: 'Accepting classes',
          tone: 'accent',
        },
        {
          label: 'Stages',
          value: String(new Set(rows.map((row) => row.stageCode)).size),
          hint: 'Distinct stages',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-grade-levels"
      fields={fields}
      emptyValues={{
        code: '',
        name: '',
        nameAr: null,
        stageCode: 'primary',
        sequence: rows.length + 1,
        minAge: null,
        maxAge: null,
        isActive: true,
      }}
      toFormValues={(row) => ({
        code: row.code,
        name: row.name,
        nameAr: row.nameAr,
        stageCode: row.stageCode as GradeValues['stageCode'],
        sequence: row.sequence,
        minAge: row.minAge,
        maxAge: row.maxAge,
        isActive: row.isActive,
      })}
      onCreate={(values) => createGradeLevel.mutateAsync({ input: values })}
      onUpdate={(id, values) =>
        updateGradeLevel.mutateAsync({ id, input: values })
      }
      onDelete={(row) => deleteGradeLevel.mutateAsync({ id: row.id })}
      isSaving={createGradeLevel.isPending || updateGradeLevel.isPending}
    />
  )
}

// --- Classes ----------------------------------------------------------------

type ClassRow = NonNullable<ReturnType<typeof useClasses>['data']>[number]
type ClassValues = {
  campusId: string
  gradeLevelId: string
  academicYearId: string
  code: string
  name: string
  capacity: number | null
  isActive: boolean
}

export function ClassesScreen() {
  const reference = useSchoolReferenceData()
  const [gradeLevelId, setGradeLevelId] = React.useState('')
  const query = useClasses({
    gradeLevelId: gradeLevelId || undefined,
    includeInactive: true,
  })
  const { createClass, updateClass, deleteClass } = useSchoolSetupMutations()
  const rows = query.data ?? []
  const campuses = reference.data?.campuses ?? []
  const grades = reference.data?.gradeLevels ?? []
  const years = reference.data?.academicYears ?? []
  const currentYearId =
    years.find((year) => year.isCurrent)?.id ?? years.at(0)?.id ?? ''

  const columns: Array<DataTableColumn<ClassRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Class',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    {
      id: 'grade',
      header: 'Grade',
      cell: (row) => nameById(grades, row.gradeLevelId, (grade) => grade.name),
    },
    {
      id: 'campus',
      header: 'Campus',
      cell: (row) => nameById(campuses, row.campusId, (campus) => campus.name),
    },
    {
      id: 'year',
      header: 'Year',
      cell: (row) => nameById(years, row.academicYearId, (year) => year.code),
    },
    {
      id: 'capacity',
      header: 'Capacity',
      align: 'end',
      cell: (row) => formatNumber(row.capacity),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<ClassValues>> = [
    {
      key: 'academicYearId',
      label: 'Academic year',
      kind: 'select',
      required: true,
      options: toOptions(years, (year) => year.name),
    },
    {
      key: 'campusId',
      label: 'Campus',
      kind: 'select',
      required: true,
      options: toOptions(campuses, (campus) => campus.name),
    },
    {
      key: 'gradeLevelId',
      label: 'Grade level',
      kind: 'select',
      required: true,
      options: toOptions(grades, (grade) => grade.name),
    },
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    { key: 'capacity', label: 'Capacity', kind: 'number', min: 0, max: 500 },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<ClassRow, ClassValues>
      eyebrow="School setup"
      title="Classes group students inside a grade."
      description="A class belongs to one grade level, one campus, and one academic year. Sections divide it into teachable groups."
      entityLabel="class"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Classes"
      panelDescription="Filtered to the selected grade level."
      toolbar={
        <SelectFilter
          label="Grade level"
          value={gradeLevelId}
          onChange={setGradeLevelId}
          options={toOptions(grades, (grade) => grade.name)}
          allLabel="All grades"
        />
      }
      metrics={[
        {
          label: 'Classes',
          value: query.isLoading ? '—' : String(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Seats',
          value: formatNumber(
            rows.reduce((total, row) => total + (row.capacity ?? 0), 0),
          ),
          hint: 'Declared capacity',
          tone: 'accent',
        },
        {
          label: 'Campuses used',
          value: String(new Set(rows.map((row) => row.campusId)).size),
          hint: 'Distinct campuses',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-classes"
      fields={fields}
      emptyValues={{
        campusId: campuses.at(0)?.id ?? '',
        gradeLevelId: gradeLevelId || (grades.at(0)?.id ?? ''),
        academicYearId: currentYearId,
        code: '',
        name: '',
        capacity: 30,
        isActive: true,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        gradeLevelId: row.gradeLevelId,
        academicYearId: row.academicYearId,
        code: row.code,
        name: row.name,
        capacity: row.capacity,
        isActive: row.isActive,
      })}
      onCreate={(values) => createClass.mutateAsync({ input: values })}
      onUpdate={(id, values) => updateClass.mutateAsync({ id, input: values })}
      onDelete={(row) => deleteClass.mutateAsync({ id: row.id })}
      isSaving={createClass.isPending || updateClass.isPending}
    />
  )
}

// --- Sections ---------------------------------------------------------------

type SectionRow = NonNullable<ReturnType<typeof useSections>['data']>[number]
type SectionValues = {
  classId: string
  roomId: string | null
  code: string
  name: string
  capacity: number | null
  isActive: boolean
}

export function SectionsScreen() {
  const reference = useSchoolReferenceData()
  const [classId, setClassId] = React.useState('')
  const query = useSections({
    classId: classId || undefined,
    includeInactive: true,
  })
  const { createSection, updateSection, deleteSection } =
    useSchoolSetupMutations()
  const rows = query.data ?? []
  const classes = reference.data?.classes ?? []
  const rooms = reference.data?.rooms ?? []

  const columns: Array<DataTableColumn<SectionRow>> = [
    {
      id: 'name',
      header: 'Section',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    {
      id: 'class',
      header: 'Class',
      cell: (row) => nameById(classes, row.classId, (klass) => klass.name),
    },
    {
      id: 'room',
      header: 'Room',
      cell: (row) => nameById(rooms, row.roomId, (room) => room.name),
    },
    {
      id: 'enrolled',
      header: 'Enrolled',
      align: 'end',
      cell: (row) =>
        row.capacity
          ? `${row.enrolledCount} / ${row.capacity}`
          : String(row.enrolledCount),
      sortValue: (row) => row.enrolledCount,
    },
    {
      id: 'fill',
      header: 'Fill',
      align: 'end',
      cell: (row) =>
        row.capacity && row.capacity > 0
          ? `${Math.round((row.enrolledCount / row.capacity) * 100)}%`
          : '—',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<SectionValues>> = [
    {
      key: 'classId',
      label: 'Class',
      kind: 'select',
      required: true,
      options: toOptions(classes, (klass) => klass.name),
    },
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'roomId',
      label: 'Home room',
      kind: 'select',
      options: toOptions(rooms, (room) => room.name),
    },
    { key: 'capacity', label: 'Capacity', kind: 'number', min: 0, max: 200 },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<SectionRow, SectionValues>
      eyebrow="School setup"
      title="Sections are where students actually sit."
      description="Attendance, timetables, and grade entry all target a section. Capacity is enforced at enrolment."
      entityLabel="section"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Sections"
      panelDescription="Occupancy updates automatically as students enrol or transfer."
      toolbar={
        <SelectFilter
          label="Class"
          value={classId}
          onChange={setClassId}
          options={toOptions(classes, (klass) => klass.name)}
          allLabel="All classes"
        />
      }
      metrics={[
        {
          label: 'Sections',
          value: query.isLoading ? '—' : String(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Enrolled',
          value: formatNumber(
            rows.reduce((total, row) => total + row.enrolledCount, 0),
          ),
          hint: 'Active placements',
          tone: 'accent',
        },
        {
          label: 'Seats free',
          value: formatNumber(
            rows.reduce(
              (total, row) =>
                total + Math.max(0, (row.capacity ?? 0) - row.enrolledCount),
              0,
            ),
          ),
          hint: 'Remaining capacity',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-sections"
      fields={fields}
      emptyValues={{
        classId: classId || (classes.at(0)?.id ?? ''),
        roomId: null,
        code: '',
        name: '',
        capacity: 30,
        isActive: true,
      }}
      toFormValues={(row) => ({
        classId: row.classId,
        roomId: row.roomId,
        code: row.code,
        name: row.name,
        capacity: row.capacity,
        isActive: row.isActive,
      })}
      onCreate={(values) => createSection.mutateAsync({ input: values })}
      onUpdate={(id, values) =>
        updateSection.mutateAsync({ id, input: values })
      }
      onDelete={(row) => deleteSection.mutateAsync({ id: row.id })}
      isSaving={createSection.isPending || updateSection.isPending}
    />
  )
}

// --- Subjects ---------------------------------------------------------------

type SubjectRow = NonNullable<ReturnType<typeof useSubjects>['data']>[number]
type SubjectValues = {
  gradeLevelId: string | null
  code: string
  name: string
  nameAr: string | null
  subjectType: 'core' | 'elective' | 'activity' | 'language'
  isElective: boolean
  maxMark: number
  passMark: number
  isActive: boolean
}

export function SubjectsScreen() {
  const reference = useSchoolReferenceData()
  const [gradeLevelId, setGradeLevelId] = React.useState('')
  const query = useSubjects({
    gradeLevelId: gradeLevelId || undefined,
    includeInactive: true,
  })
  const { createSubject, updateSubject, deleteSubject } =
    useSchoolSetupMutations()
  const rows = query.data ?? []
  const grades = reference.data?.gradeLevels ?? []

  const columns: Array<DataTableColumn<SubjectRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Subject',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    { id: 'type', header: 'Type', cell: (row) => row.subjectType },
    {
      id: 'grade',
      header: 'Grade',
      cell: (row) =>
        row.gradeLevelId
          ? nameById(grades, row.gradeLevelId, (grade) => grade.name)
          : 'All grades',
    },
    {
      id: 'elective',
      header: 'Elective',
      cell: (row) => (row.isElective ? 'Yes' : 'No'),
    },
    {
      id: 'marks',
      header: 'Pass / Max',
      align: 'end',
      cell: (row) => `${row.passMark} / ${row.maxMark}`,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<SubjectValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    { key: 'nameAr', label: 'Name (Arabic)', kind: 'text' },
    {
      key: 'gradeLevelId',
      label: 'Grade level',
      kind: 'select',
      hint: 'Leave empty to offer the subject in every grade',
      options: toOptions(grades, (grade) => grade.name),
    },
    {
      key: 'subjectType',
      label: 'Type',
      kind: 'select',
      options: [
        { value: 'core', label: 'Core' },
        { value: 'elective', label: 'Elective' },
        { value: 'activity', label: 'Activity' },
        { value: 'language', label: 'Language' },
      ],
    },
    {
      key: 'maxMark',
      label: 'Maximum mark',
      kind: 'number',
      min: 1,
      required: true,
    },
    {
      key: 'passMark',
      label: 'Pass mark',
      kind: 'number',
      min: 0,
      required: true,
    },
    { key: 'isElective', label: 'Elective subject', kind: 'checkbox' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<SubjectRow, SubjectValues>
      eyebrow="School setup"
      title="Subjects, marks, and pass thresholds."
      description="Maximum and pass marks default onto exams and assessments. Grade-specific subjects only appear for that grade."
      entityLabel="subject"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Subjects"
      panelDescription="Core, elective, and activity subjects."
      toolbar={
        <SelectFilter
          label="Grade level"
          value={gradeLevelId}
          onChange={setGradeLevelId}
          options={toOptions(grades, (grade) => grade.name)}
          allLabel="All grades"
        />
      }
      metrics={[
        {
          label: 'Subjects',
          value: query.isLoading ? '—' : String(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Core',
          value: String(rows.filter((row) => !row.isElective).length),
          hint: 'Mandatory subjects',
          tone: 'accent',
        },
        {
          label: 'Electives',
          value: String(rows.filter((row) => row.isElective).length),
          hint: 'Optional subjects',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-subjects"
      fields={fields}
      emptyValues={{
        gradeLevelId: gradeLevelId || null,
        code: '',
        name: '',
        nameAr: null,
        subjectType: 'core',
        isElective: false,
        maxMark: 100,
        passMark: 50,
        isActive: true,
      }}
      toFormValues={(row) => ({
        gradeLevelId: row.gradeLevelId,
        code: row.code,
        name: row.name,
        nameAr: row.nameAr,
        subjectType: row.subjectType as SubjectValues['subjectType'],
        isElective: row.isElective,
        maxMark: Number(row.maxMark),
        passMark: Number(row.passMark),
        isActive: row.isActive,
      })}
      onCreate={(values) => createSubject.mutateAsync({ input: values })}
      onUpdate={(id, values) =>
        updateSubject.mutateAsync({ id, input: values })
      }
      onDelete={(row) => deleteSubject.mutateAsync({ id: row.id })}
      isSaving={createSubject.isPending || updateSubject.isPending}
    />
  )
}

// --- Rooms ------------------------------------------------------------------

type RoomRow = NonNullable<ReturnType<typeof useRooms>['data']>[number]
type RoomValues = {
  campusId: string
  code: string
  name: string
  roomType:
    | 'classroom'
    | 'lab'
    | 'hall'
    | 'library'
    | 'office'
    | 'clinic'
    | 'other'
  building: string | null
  floorLabel: string | null
  capacity: number | null
  isBookable: boolean
  isActive: boolean
}

export function RoomsScreen() {
  const reference = useSchoolReferenceData()
  const [campusId, setCampusId] = React.useState('')
  const query = useRooms({
    campusId: campusId || undefined,
    includeInactive: true,
  })
  const { createRoom, updateRoom, deleteRoom } = useSchoolSetupMutations()
  const rows = query.data ?? []
  const campuses = reference.data?.campuses ?? []

  const columns: Array<DataTableColumn<RoomRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Room',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    { id: 'type', header: 'Type', cell: (row) => row.roomType },
    {
      id: 'campus',
      header: 'Campus',
      cell: (row) => nameById(campuses, row.campusId, (campus) => campus.name),
    },
    {
      id: 'location',
      header: 'Location',
      cell: (row) =>
        [row.building, row.floorLabel].filter(Boolean).join(' · ') || '—',
    },
    {
      id: 'capacity',
      header: 'Seats',
      align: 'end',
      cell: (row) => formatNumber(row.capacity),
    },
    {
      id: 'bookable',
      header: 'Bookable',
      cell: (row) => (row.isBookable ? 'Yes' : 'No'),
    },
  ]

  const fields: Array<FormFieldSpec<RoomValues>> = [
    {
      key: 'campusId',
      label: 'Campus',
      kind: 'select',
      required: true,
      options: toOptions(campuses, (campus) => campus.name),
    },
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'roomType',
      label: 'Type',
      kind: 'select',
      options: [
        { value: 'classroom', label: 'Classroom' },
        { value: 'lab', label: 'Laboratory' },
        { value: 'hall', label: 'Hall' },
        { value: 'library', label: 'Library' },
        { value: 'office', label: 'Office' },
        { value: 'clinic', label: 'Clinic' },
        { value: 'other', label: 'Other' },
      ],
    },
    { key: 'building', label: 'Building', kind: 'text' },
    { key: 'floorLabel', label: 'Floor', kind: 'text' },
    { key: 'capacity', label: 'Seats', kind: 'number', min: 0 },
    { key: 'isBookable', label: 'Bookable on the timetable', kind: 'checkbox' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<RoomRow, RoomValues>
      eyebrow="School setup"
      title="Rooms the timetable can book."
      description="A bookable room cannot hold two lessons in the same period — the timetable builder enforces it."
      entityLabel="room"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Rooms & facilities"
      panelDescription="Classrooms, labs, halls, and offices."
      toolbar={
        <SelectFilter
          label="Campus"
          value={campusId}
          onChange={setCampusId}
          options={toOptions(campuses, (campus) => campus.name)}
          allLabel="All campuses"
        />
      }
      metrics={[
        {
          label: 'Rooms',
          value: query.isLoading ? '—' : String(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Bookable',
          value: String(rows.filter((row) => row.isBookable).length),
          hint: 'Available to timetable',
          tone: 'accent',
        },
        {
          label: 'Total seats',
          value: formatNumber(
            rows.reduce((total, row) => total + (row.capacity ?? 0), 0),
          ),
          hint: 'Across all rooms',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-rooms"
      fields={fields}
      emptyValues={{
        campusId: campusId || (campuses.at(0)?.id ?? ''),
        code: '',
        name: '',
        roomType: 'classroom',
        building: null,
        floorLabel: null,
        capacity: 30,
        isBookable: true,
        isActive: true,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        code: row.code,
        name: row.name,
        roomType: row.roomType as RoomValues['roomType'],
        building: row.building,
        floorLabel: row.floorLabel,
        capacity: row.capacity,
        isBookable: row.isBookable,
        isActive: row.isActive,
      })}
      onCreate={(values) => createRoom.mutateAsync({ input: values })}
      onUpdate={(id, values) => updateRoom.mutateAsync({ id, input: values })}
      onDelete={(row) => deleteRoom.mutateAsync({ id: row.id })}
      isSaving={createRoom.isPending || updateRoom.isPending}
    />
  )
}

// --- Calendar + bell periods ------------------------------------------------

type CalendarRow = NonNullable<
  ReturnType<typeof useCalendarEvents>['data']
>[number]
type CalendarValues = {
  title: string
  eventType: 'holiday' | 'exam' | 'event' | 'meeting' | 'activity' | 'break'
  startDate: string
  endDate: string
  isHoliday: boolean
  audienceCode: 'all' | 'students' | 'staff' | 'guardians'
  description: string | null
}

type PeriodRow = NonNullable<ReturnType<typeof useBellPeriods>['data']>[number]
type PeriodValues = {
  code: string
  name: string
  sequence: number
  startTime: string
  endTime: string
  periodType: 'lesson' | 'break' | 'assembly' | 'activity'
  isInstructional: boolean
  isActive: boolean
}

export function CalendarScreen() {
  const [eventType, setEventType] = React.useState('')
  const events = useCalendarEvents({ eventType: eventType || undefined })
  const periods = useBellPeriods({ includeInactive: true })
  const {
    createCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    createBellPeriod,
    updateBellPeriod,
    deleteBellPeriod,
  } = useSchoolSetupMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [periodDialog, setPeriodDialog] = React.useState(false)
  const [periodEditingId, setPeriodEditingId] = React.useState<string | null>(
    null,
  )
  const [periodError, setPeriodError] = React.useState<string | null>(null)
  const [periodValues, setPeriodValues] = React.useState<PeriodValues>({
    code: '',
    name: '',
    sequence: 1,
    startTime: '08:00',
    endTime: '08:45',
    periodType: 'lesson',
    isInstructional: true,
    isActive: true,
  })

  const eventRows = events.data ?? []
  const periodRows = periods.data ?? []

  const eventColumns: Array<DataTableColumn<CalendarRow>> = [
    {
      id: 'title',
      header: 'Event',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.title}</span>,
      sortValue: (row) => row.title,
    },
    { id: 'type', header: 'Type', cell: (row) => row.eventType },
    { id: 'start', header: 'From', cell: (row) => formatDate(row.startDate) },
    { id: 'end', header: 'To', cell: (row) => formatDate(row.endDate) },
    {
      id: 'holiday',
      header: 'Holiday',
      cell: (row) => (row.isHoliday ? 'Yes' : 'No'),
    },
    { id: 'audience', header: 'Audience', cell: (row) => row.audienceCode },
  ]

  const eventFields: Array<FormFieldSpec<CalendarValues>> = [
    { key: 'title', label: 'Title', kind: 'text', required: true, span: 2 },
    {
      key: 'eventType',
      label: 'Type',
      kind: 'select',
      options: [
        { value: 'holiday', label: 'Holiday' },
        { value: 'exam', label: 'Exam' },
        { value: 'event', label: 'Event' },
        { value: 'meeting', label: 'Meeting' },
        { value: 'activity', label: 'Activity' },
        { value: 'break', label: 'Break' },
      ],
    },
    {
      key: 'audienceCode',
      label: 'Audience',
      kind: 'select',
      options: [
        { value: 'all', label: 'Everyone' },
        { value: 'students', label: 'Students' },
        { value: 'staff', label: 'Staff' },
        { value: 'guardians', label: 'Guardians' },
      ],
    },
    { key: 'startDate', label: 'From', kind: 'date', required: true },
    { key: 'endDate', label: 'To', kind: 'date', required: true },
    { key: 'isHoliday', label: 'Counts as a holiday', kind: 'checkbox' },
    { key: 'description', label: 'Description', kind: 'textarea', span: 2 },
  ]

  const submitPeriod = async () => {
    setPeriodError(null)
    try {
      if (periodEditingId) {
        await updateBellPeriod.mutateAsync({
          id: periodEditingId,
          input: {
            name: periodValues.name,
            sequence: periodValues.sequence,
            startTime: periodValues.startTime,
            endTime: periodValues.endTime,
            periodType: periodValues.periodType,
            isInstructional: periodValues.isInstructional,
            isActive: periodValues.isActive,
          },
        })
        notifySuccess('Period updated')
      } else {
        await createBellPeriod.mutateAsync({ input: periodValues })
        notifySuccess('Period created')
      }
      setPeriodDialog(false)
    } catch (caught) {
      setPeriodError(errorMessage(caught))
    }
  }

  const periodColumns: Array<DataTableColumn<PeriodRow>> = [
    { id: 'seq', header: '#', align: 'end', cell: (row) => row.sequence },
    {
      id: 'name',
      header: 'Period',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.sequence,
    },
    {
      id: 'time',
      header: 'Time',
      cell: (row) => `${row.startTime} – ${row.endTime}`,
    },
    { id: 'type', header: 'Type', cell: (row) => row.periodType },
    {
      id: 'teaching',
      header: 'Instructional',
      cell: (row) => (row.isInstructional ? 'Yes' : 'No'),
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <div className="flex justify-end gap-1.5">
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                setPeriodEditingId(row.id)
                setPeriodValues({
                  code: row.code,
                  name: row.name,
                  sequence: row.sequence,
                  startTime: row.startTime,
                  endTime: row.endTime,
                  periodType: row.periodType as PeriodValues['periodType'],
                  isInstructional: row.isInstructional,
                  isActive: row.isActive,
                })
                setPeriodError(null)
                setPeriodDialog(true)
              }}
            >
              Edit
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => {
                void deleteBellPeriod
                  .mutateAsync({ id: row.id })
                  .then(() => notifySuccess('Period removed'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Delete
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <>
      <SchoolCrudScreen<CalendarRow, CalendarValues>
        eyebrow="School setup"
        title="The school calendar and daily bell schedule."
        description="Holidays here are excluded from attendance expectations; bell periods define the slots the timetable can fill."
        entityLabel="calendar event"
        viewPermissions={VIEW}
        managePermissions={MANAGE}
        panelTitle="Calendar events"
        panelDescription="Holidays, exams, meetings, and activities."
        toolbar={
          <SelectFilter
            label="Event type"
            value={eventType}
            onChange={setEventType}
            options={[
              { value: 'holiday', label: 'Holiday' },
              { value: 'exam', label: 'Exam' },
              { value: 'event', label: 'Event' },
              { value: 'meeting', label: 'Meeting' },
              { value: 'activity', label: 'Activity' },
            ]}
            allLabel="All types"
          />
        }
        metrics={[
          {
            label: 'Events',
            value: events.isLoading ? '—' : String(eventRows.length),
            hint: 'On the calendar',
            tone: 'red',
          },
          {
            label: 'Holidays',
            value: String(eventRows.filter((row) => row.isHoliday).length),
            hint: 'Non-teaching days',
            tone: 'accent',
          },
          {
            label: 'Bell periods',
            value: String(periodRows.length),
            hint: 'Daily slots',
            tone: 'neutral',
          },
        ]}
        rows={eventRows}
        rowKey={(row) => row.id}
        columns={eventColumns}
        isLoading={events.isLoading}
        isError={events.isError}
        exportFileName="school-calendar"
        fields={eventFields}
        emptyValues={{
          title: '',
          eventType: 'event',
          startDate: '',
          endDate: '',
          isHoliday: false,
          audienceCode: 'all',
          description: null,
        }}
        toFormValues={(row) => ({
          title: row.title,
          eventType: row.eventType as CalendarValues['eventType'],
          startDate: toDateInputValue(row.startDate),
          endDate: toDateInputValue(row.endDate),
          isHoliday: row.isHoliday,
          audienceCode: row.audienceCode as CalendarValues['audienceCode'],
          description: row.description,
        })}
        onCreate={(values) =>
          createCalendarEvent.mutateAsync({
            input: {
              ...values,
              startDate: new Date(values.startDate),
              endDate: new Date(values.endDate),
            },
          })
        }
        onUpdate={(id, values) =>
          updateCalendarEvent.mutateAsync({
            id,
            input: {
              ...values,
              startDate: new Date(values.startDate),
              endDate: new Date(values.endDate),
            },
          })
        }
        onDelete={(row) => deleteCalendarEvent.mutateAsync({ id: row.id })}
        isSaving={
          createCalendarEvent.isPending || updateCalendarEvent.isPending
        }
      >
        <WorkspacePanel
          eyebrow="Bell schedule"
          title="Daily periods"
          description="Timetable slots are built from these periods; breaks are non-instructional."
        >
          {canManage ? (
            <div className="mb-3 flex justify-end">
              <Button
                size="sm"
                onClick={() => {
                  setPeriodEditingId(null)
                  setPeriodValues({
                    code: '',
                    name: '',
                    sequence: periodRows.length + 1,
                    startTime: '08:00',
                    endTime: '08:45',
                    periodType: 'lesson',
                    isInstructional: true,
                    isActive: true,
                  })
                  setPeriodError(null)
                  setPeriodDialog(true)
                }}
              >
                New period
              </Button>
            </div>
          ) : null}
          <SchoolPeriodTable
            rows={periodRows}
            columns={periodColumns}
            isLoading={periods.isLoading}
          />
        </WorkspacePanel>
      </SchoolCrudScreen>

      <RecordDialog
        open={periodDialog}
        onOpenChange={setPeriodDialog}
        title={periodEditingId ? 'Edit period' : 'New period'}
        fields={[
          { key: 'code', label: 'Code', kind: 'text', required: true },
          { key: 'name', label: 'Name', kind: 'text', required: true },
          {
            key: 'sequence',
            label: 'Sequence',
            kind: 'number',
            min: 1,
            max: 30,
          },
          {
            key: 'periodType',
            label: 'Type',
            kind: 'select',
            options: [
              { value: 'lesson', label: 'Lesson' },
              { value: 'break', label: 'Break' },
              { value: 'assembly', label: 'Assembly' },
              { value: 'activity', label: 'Activity' },
            ],
          },
          {
            key: 'startTime',
            label: 'Start time',
            kind: 'time',
            required: true,
          },
          { key: 'endTime', label: 'End time', kind: 'time', required: true },
          {
            key: 'isInstructional',
            label: 'Instructional period',
            kind: 'checkbox',
          },
          { key: 'isActive', label: 'Active', kind: 'checkbox' },
        ]}
        values={periodValues}
        onChange={setPeriodValues}
        onSubmit={submitPeriod}
        isPending={createBellPeriod.isPending || updateBellPeriod.isPending}
        error={periodError}
      />
    </>
  )
}

// Bell-schedule table lives in its own component so the calendar screen keeps a
// single JSX tree while still showing two tables.
function SchoolPeriodTable({
  rows,
  columns,
  isLoading,
}: {
  rows: Array<PeriodRow>
  columns: Array<DataTableColumn<PeriodRow>>
  isLoading: boolean
}) {
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      isLoading={isLoading}
      emptyTitle="No bell periods"
      emptyDescription="Add periods so the timetable has slots to fill."
      pageSize={20}
    />
  )
}

// --- Grading + promotion rules ----------------------------------------------

type BandValues = {
  gradeLabel: string
  minPercent: number
  maxPercent: number
  gpaPoint: number | null
  remark: string | null
  isPassing: boolean
}

export function GradingScreen() {
  const query = useGradingScales()
  const { saveGradingBand, deleteGradingBand } = useSchoolSetupMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)
  const scales = query.data ?? []
  const [activeScaleId, setActiveScaleId] = React.useState<string | null>(null)
  const [bandDialog, setBandDialog] = React.useState(false)
  const [bandError, setBandError] = React.useState<string | null>(null)
  const [bandValues, setBandValues] = React.useState<BandValues>({
    gradeLabel: '',
    minPercent: 0,
    maxPercent: 0,
    gpaPoint: null,
    remark: null,
    isPassing: true,
  })

  const scale =
    scales.find((row) => row.id === activeScaleId) ?? scales.at(0) ?? null

  const submitBand = async () => {
    if (!scale) return
    setBandError(null)
    try {
      await saveGradingBand.mutateAsync({
        input: { scaleId: scale.id, ...bandValues },
      })
      notifySuccess('Band saved')
      setBandDialog(false)
    } catch (caught) {
      setBandError(errorMessage(caught))
    }
  }

  return (
    <SchoolScreen
      eyebrow="School setup"
      title="Grading scales decide what a mark means."
      description="Bands map a percentage onto a letter grade and GPA point. Report cards, pass/fail, and promotion all read the scale configured here."
      viewPermissions={VIEW}
      metrics={[
        {
          label: 'Scales',
          value: query.isLoading ? '—' : String(scales.length),
          hint: 'Configured',
          tone: 'red',
        },
        {
          label: 'Default',
          value: scales.find((row) => row.isDefault)?.code ?? 'Not set',
          hint: 'Used when an exam names none',
          tone: 'accent',
        },
        {
          label: 'Bands',
          value: String(scale?.bands.length ?? 0),
          hint: 'In the selected scale',
          tone: 'neutral',
        },
      ]}
      actions={
        canManage && scale ? (
          <Button
            onClick={() => {
              setBandValues({
                gradeLabel: '',
                minPercent: 0,
                maxPercent: 0,
                gpaPoint: null,
                remark: null,
                isPassing: true,
              })
              setBandError(null)
              setBandDialog(true)
            }}
          >
            New band
          </Button>
        ) : null
      }
    >
      <WorkspacePanel
        eyebrow="Grading"
        title="Scales and bands"
        description="Select a scale to review its bands."
      >
        {scales.length === 0 ? (
          <WorkspaceEmptyState
            title="No grading scale yet"
            description="Run the setup wizard or create a scale to start recording marks."
          />
        ) : (
          <div className="space-y-4">
            <FilterBarRow>
              <div className="min-w-56">
                <Field label="Grading scale">
                  <select
                    className={selectClassName}
                    value={scale?.id ?? ''}
                    onChange={(event) => setActiveScaleId(event.target.value)}
                  >
                    {scales.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                        {row.isDefault ? ' (default)' : ''}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="text-xs text-muted-foreground">
                Pass mark {scale ? String(scale.passMark) : '—'}% · rounding{' '}
                {scale?.roundingMode ?? '—'} · {scale?.decimalPlaces ?? 2} dp
              </div>
            </FilterBarRow>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2">Grade</th>
                    <th className="py-2">Range</th>
                    <th className="py-2">GPA</th>
                    <th className="py-2">Remark</th>
                    <th className="py-2">Passing</th>
                    {canManage ? <th className="py-2" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {(scale?.bands ?? []).map((band) => (
                    <tr key={band.id} className="border-b border-border/60">
                      <td className="py-2 font-semibold">{band.gradeLabel}</td>
                      <td className="py-2">
                        {String(band.minPercent)}% – {String(band.maxPercent)}%
                      </td>
                      <td className="py-2">{band.gpaPoint ?? '—'}</td>
                      <td className="py-2 text-muted-foreground">
                        {band.remark ?? '—'}
                      </td>
                      <td className="py-2">
                        <StatusBadge
                          code={band.isPassing ? 'active' : 'failed'}
                        />
                      </td>
                      {canManage ? (
                        <td className="py-2 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => {
                                setBandValues({
                                  gradeLabel: band.gradeLabel,
                                  minPercent: Number(band.minPercent),
                                  maxPercent: Number(band.maxPercent),
                                  gpaPoint:
                                    band.gpaPoint === null
                                      ? null
                                      : Number(band.gpaPoint),
                                  remark: band.remark,
                                  isPassing: band.isPassing,
                                })
                                setBandError(null)
                                setBandDialog(true)
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="xs"
                              variant="destructive"
                              onClick={() => {
                                void deleteGradingBand
                                  .mutateAsync({ id: band.id })
                                  .then(() => notifySuccess('Band removed'))
                                  .catch((caught: unknown) =>
                                    notifyError(errorMessage(caught)),
                                  )
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </WorkspacePanel>

      <RecordDialog
        open={bandDialog}
        onOpenChange={setBandDialog}
        title="Grading band"
        description="Bands are inclusive on both ends. Overlaps resolve to the higher band."
        fields={[
          {
            key: 'gradeLabel',
            label: 'Grade label',
            kind: 'text',
            required: true,
          },
          {
            key: 'minPercent',
            label: 'Minimum %',
            kind: 'number',
            min: 0,
            max: 100,
            step: 0.01,
            required: true,
          },
          {
            key: 'maxPercent',
            label: 'Maximum %',
            kind: 'number',
            min: 0,
            max: 100,
            step: 0.01,
            required: true,
          },
          {
            key: 'gpaPoint',
            label: 'GPA point',
            kind: 'number',
            min: 0,
            max: 10,
            step: 0.1,
          },
          { key: 'remark', label: 'Remark', kind: 'text' },
          { key: 'isPassing', label: 'Counts as a pass', kind: 'checkbox' },
        ]}
        values={bandValues}
        onChange={setBandValues}
        onSubmit={submitBand}
        isPending={saveGradingBand.isPending}
        error={bandError}
      />
    </SchoolScreen>
  )
}

type PromotionRuleRow = NonNullable<
  ReturnType<typeof usePromotionRules>['data']
>[number]
type PromotionRuleValues = {
  gradeLevelId: string | null
  code: string
  name: string
  minAveragePercent: number
  minAttendancePercent: number
  maxFailedSubjects: number
  allowConditional: boolean
  requiresApproval: boolean
  isActive: boolean
}

export function PromotionRulesScreen() {
  const reference = useSchoolReferenceData()
  const query = usePromotionRules()
  const { createPromotionRule, updatePromotionRule, deletePromotionRule } =
    useSchoolSetupMutations()
  const rows = query.data ?? []
  const grades = reference.data?.gradeLevels ?? []

  const columns: Array<DataTableColumn<PromotionRuleRow>> = [
    {
      id: 'name',
      header: 'Rule',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    {
      id: 'grade',
      header: 'Applies to',
      cell: (row) =>
        row.gradeLevelId
          ? nameById(grades, row.gradeLevelId, (grade) => grade.name)
          : 'All grades',
    },
    {
      id: 'average',
      header: 'Min average',
      align: 'end',
      cell: (row) => `${String(row.minAveragePercent)}%`,
    },
    {
      id: 'attendance',
      header: 'Min attendance',
      align: 'end',
      cell: (row) => `${String(row.minAttendancePercent)}%`,
    },
    {
      id: 'failures',
      header: 'Max failures',
      align: 'end',
      cell: (row) => row.maxFailedSubjects,
    },
    {
      id: 'conditional',
      header: 'Conditional',
      cell: (row) => (row.allowConditional ? 'Allowed' : 'Blocked'),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<PromotionRuleValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'gradeLevelId',
      label: 'Grade level',
      kind: 'select',
      hint: 'Leave empty for a school-wide rule',
      options: toOptions(grades, (grade) => grade.name),
    },
    {
      key: 'minAveragePercent',
      label: 'Minimum average %',
      kind: 'number',
      min: 0,
      max: 100,
    },
    {
      key: 'minAttendancePercent',
      label: 'Minimum attendance %',
      kind: 'number',
      min: 0,
      max: 100,
    },
    {
      key: 'maxFailedSubjects',
      label: 'Maximum failed subjects',
      kind: 'number',
      min: 0,
      max: 20,
    },
    {
      key: 'allowConditional',
      label: 'Allow conditional promotion',
      kind: 'checkbox',
    },
    { key: 'requiresApproval', label: 'Require approval', kind: 'checkbox' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<PromotionRuleRow, PromotionRuleValues>
      eyebrow="School setup"
      title="Promotion rules decide who moves up."
      description="The promotion engine reads the rule for a student's grade — falling back to the school-wide rule — and proposes promoted, conditional, or retained."
      entityLabel="promotion rule"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Promotion rules"
      panelDescription="Grade-specific rules win over the school-wide default."
      metrics={[
        {
          label: 'Rules',
          value: query.isLoading ? '—' : String(rows.length),
          hint: 'Configured',
          tone: 'red',
        },
        {
          label: 'School-wide',
          value: String(rows.filter((row) => !row.gradeLevelId).length),
          hint: 'Fallback rules',
          tone: 'accent',
        },
        {
          label: 'Need approval',
          value: String(rows.filter((row) => row.requiresApproval).length),
          hint: 'Manual sign-off',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-promotion-rules"
      fields={fields}
      emptyValues={{
        gradeLevelId: null,
        code: '',
        name: '',
        minAveragePercent: 50,
        minAttendancePercent: 75,
        maxFailedSubjects: 2,
        allowConditional: true,
        requiresApproval: false,
        isActive: true,
      }}
      toFormValues={(row) => ({
        gradeLevelId: row.gradeLevelId,
        code: row.code,
        name: row.name,
        minAveragePercent: Number(row.minAveragePercent),
        minAttendancePercent: Number(row.minAttendancePercent),
        maxFailedSubjects: row.maxFailedSubjects,
        allowConditional: row.allowConditional,
        requiresApproval: row.requiresApproval,
        isActive: row.isActive,
      })}
      onCreate={(values) => createPromotionRule.mutateAsync({ input: values })}
      onUpdate={(id, values) =>
        updatePromotionRule.mutateAsync({ id, input: values })
      }
      onDelete={(row) => deletePromotionRule.mutateAsync({ id: row.id })}
      isSaving={createPromotionRule.isPending || updatePromotionRule.isPending}
    />
  )
}
