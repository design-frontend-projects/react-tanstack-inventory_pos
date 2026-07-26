'use client'

import * as React from 'react'
import type { DataTableColumn } from '#/components/data/data-table'
import { StatCard } from '#/components/data/stat-card'
import { Button } from '#/components/ui/button'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  KpiRow,
  RecordDialog,
  SchoolCrudScreen,
  SchoolListScreen,
  SchoolScreen,
  SearchFilter,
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
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import {
  useAdmissionsMutations,
  useAdmissionsPipeline,
  useApplications,
  useEnrollments,
  useInquiries,
  useInquirySources,
  usePendingDocuments,
  useScheduledAssessments,
} from '#/features/school/use-school-people'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Admissions screens: pipeline dashboard, inquiries, applications, document
// verification, interview/test scheduling, decisions, and enrolled students.

const VIEW = ['school.admissions.view']
const CREATE = ['school.admissions.create']
const APPROVE = ['school.admissions.approve']

const STAGE_OPTIONS = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'documents', label: 'Documents' },
  { value: 'assessment', label: 'Assessment' },
  { value: 'decision', label: 'Decision' },
  { value: 'enrolled', label: 'Enrolled' },
]

const APPLICATION_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'waitlisted', label: 'Waitlisted' },
  { value: 'enrolled', label: 'Enrolled' },
]

// --- Pipeline ---------------------------------------------------------------

export function AdmissionsPipelineScreen() {
  const pipeline = useAdmissionsPipeline()
  const data = pipeline.data

  const stageByCode = new Map(
    (data?.stageCounts ?? []).map((row) => [row.stageCode, row.count]),
  )

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="Admissions"
      title="Move applicants from first contact to enrolled."
      description="Every card is a live count. Inquiries convert to applications; applications clear documents and assessment before a decision, and enrolment creates the student record."
      viewPermissions={VIEW}
      metrics={[
        {
          label: 'Inquiries',
          value: pipeline.isLoading
            ? '—'
            : formatNumber(data?.totals.inquiries),
          hint: 'Captured to date',
          tone: 'red',
        },
        {
          label: 'Applications',
          value: formatNumber(data?.totals.applications),
          hint: 'This academic year',
          tone: 'accent',
        },
        {
          label: 'Conversion',
          value: formatPercent(data?.totals.conversionPercent),
          hint: `${formatNumber(data?.totals.enrolled)} enrolled`,
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Pipeline"
        title="Applications by stage"
        description="Where each applicant currently sits."
      >
        <KpiRow>
          {STAGE_OPTIONS.map((stage) => (
            <StatCard
              key={stage.value}
              label={stage.label}
              value={formatNumber(stageByCode.get(stage.value) ?? 0)}
              hint="Applications"
              isLoading={pipeline.isLoading}
              tone={stage.value === 'enrolled' ? 'success' : 'neutral'}
            />
          ))}
        </KpiRow>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Decisions"
        title="Application status mix"
        description="Accepted, rejected, and waitlisted counts."
      >
        <div className="flex flex-wrap gap-3">
          {(data?.statusCounts ?? []).map((row) => (
            <div
              key={row.statusCode}
              className="rounded-xl border border-border bg-card px-4 py-3"
            >
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {row.statusCode.replace(/_/g, ' ')}
              </p>
              <p className="text-lg font-semibold">{formatNumber(row.count)}</p>
            </div>
          ))}
          {(data?.statusCounts ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No applications yet — capture an inquiry to begin.
            </p>
          ) : null}
        </div>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Sources"
        title="Inquiry sources"
        description="Which channels bring families in."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2">Source</th>
                <th className="py-2 text-right">Inquiries</th>
              </tr>
            </thead>
            <tbody>
              {(data?.sourceCounts ?? []).map((row) => (
                <tr
                  key={row.sourceId ?? 'direct'}
                  className="border-b border-border/60"
                >
                  <td className="py-2 font-medium">{row.sourceName}</td>
                  <td className="py-2 text-right">{formatNumber(row.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </WorkspacePanel>
    </SchoolScreen>
  )
}

// --- Inquiries --------------------------------------------------------------

type InquiryRow = NonNullable<
  ReturnType<typeof useInquiries>['data']
>['rows'][number]
type InquiryValues = {
  guardianName: string
  guardianPhone: string | null
  guardianEmail: string | null
  studentName: string
  genderCode: 'male' | 'female' | 'other' | null
  gradeLevelId: string | null
  sourceId: string | null
  statusCode: 'new' | 'contacted' | 'qualified' | 'converted' | 'lost'
  priorityCode: 'low' | 'normal' | 'high'
  followUpAt: string | null
  notes: string | null
}

export function InquiriesScreen() {
  const reference = useSchoolReferenceData()
  const sources = useInquirySources()
  const [statusCode, setStatusCode] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useInquiries({
    statusCode: statusCode || undefined,
    search: search || undefined,
  })
  const { createInquiry, updateInquiry, deleteInquiry } =
    useAdmissionsMutations()

  const rows = query.data?.rows ?? []
  const grades = reference.data?.gradeLevels ?? []
  const sourceRows = sources.data ?? []

  const columns: Array<DataTableColumn<InquiryRow>> = [
    {
      id: 'number',
      header: 'Inquiry',
      cell: (row) => (
        <span className="font-mono text-xs">{row.inquiryNumber}</span>
      ),
    },
    {
      id: 'student',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.studentName}</span>,
      sortValue: (row) => row.studentName,
    },
    { id: 'guardian', header: 'Guardian', cell: (row) => row.guardianName },
    { id: 'phone', header: 'Phone', cell: (row) => row.guardianPhone ?? '—' },
    {
      id: 'grade',
      header: 'Grade',
      cell: (row) => nameById(grades, row.gradeLevelId, (grade) => grade.name),
    },
    {
      id: 'source',
      header: 'Source',
      cell: (row) =>
        nameById(sourceRows, row.sourceId, (source) => source.name),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'followUp',
      header: 'Follow up',
      cell: (row) => formatDate(row.followUpAt),
      sortValue: (row) => formatDate(row.followUpAt),
    },
  ]

  const fields: Array<FormFieldSpec<InquiryValues>> = [
    { key: 'studentName', label: 'Student name', kind: 'text', required: true },
    {
      key: 'genderCode',
      label: 'Gender',
      kind: 'select',
      options: [
        { value: 'male', label: 'Male' },
        { value: 'female', label: 'Female' },
        { value: 'other', label: 'Other' },
      ],
    },
    {
      key: 'guardianName',
      label: 'Guardian name',
      kind: 'text',
      required: true,
    },
    { key: 'guardianPhone', label: 'Guardian phone', kind: 'text' },
    { key: 'guardianEmail', label: 'Guardian email', kind: 'text' },
    {
      key: 'gradeLevelId',
      label: 'Grade of interest',
      kind: 'select',
      options: toOptions(grades, (grade) => grade.name),
    },
    {
      key: 'sourceId',
      label: 'Source',
      kind: 'select',
      options: toOptions(sourceRows, (source) => source.name),
    },
    {
      key: 'statusCode',
      label: 'Status',
      kind: 'select',
      options: [
        { value: 'new', label: 'New' },
        { value: 'contacted', label: 'Contacted' },
        { value: 'qualified', label: 'Qualified' },
        { value: 'lost', label: 'Lost' },
      ],
    },
    {
      key: 'priorityCode',
      label: 'Priority',
      kind: 'select',
      options: [
        { value: 'low', label: 'Low' },
        { value: 'normal', label: 'Normal' },
        { value: 'high', label: 'High' },
      ],
    },
    { key: 'followUpAt', label: 'Follow up on', kind: 'date' },
    { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
  ]

  return (
    <SchoolCrudScreen<InquiryRow, InquiryValues>
      eyebrow="Admissions"
      title="Capture every family that asks about a place."
      description="An inquiry is the top of the funnel. Qualify it, then convert it into an application — the inquiry closes automatically when you do."
      entityLabel="inquiry"
      viewPermissions={VIEW}
      managePermissions={CREATE}
      panelTitle="Inquiries"
      panelDescription="Newest first. Use the follow-up date to work your queue."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Student, guardian, phone, or number"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'new', label: 'New' },
              { value: 'contacted', label: 'Contacted' },
              { value: 'qualified', label: 'Qualified' },
              { value: 'converted', label: 'Converted' },
              { value: 'lost', label: 'Lost' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Inquiries',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Open',
          value: String(
            rows.filter(
              (row) => !['converted', 'lost'].includes(row.statusCode),
            ).length,
          ),
          hint: 'Still workable',
          tone: 'accent',
        },
        {
          label: 'Converted',
          value: String(
            rows.filter((row) => row.statusCode === 'converted').length,
          ),
          hint: 'Became applications',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-inquiries"
      fields={fields}
      emptyValues={{
        guardianName: '',
        guardianPhone: null,
        guardianEmail: null,
        studentName: '',
        genderCode: null,
        gradeLevelId: null,
        sourceId: null,
        statusCode: 'new',
        priorityCode: 'normal',
        followUpAt: null,
        notes: null,
      }}
      toFormValues={(row) => ({
        guardianName: row.guardianName,
        guardianPhone: row.guardianPhone,
        guardianEmail: row.guardianEmail,
        studentName: row.studentName,
        genderCode: row.genderCode as InquiryValues['genderCode'],
        gradeLevelId: row.gradeLevelId,
        sourceId: row.sourceId,
        statusCode: row.statusCode as InquiryValues['statusCode'],
        priorityCode: row.priorityCode as InquiryValues['priorityCode'],
        followUpAt: toDateInputValue(row.followUpAt),
        notes: row.notes,
      })}
      onCreate={(values) =>
        createInquiry.mutateAsync({
          input: {
            ...values,
            followUpAt: values.followUpAt ? new Date(values.followUpAt) : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateInquiry.mutateAsync({
          id,
          input: {
            ...values,
            followUpAt: values.followUpAt ? new Date(values.followUpAt) : null,
          },
        })
      }
      onDelete={(row) => deleteInquiry.mutateAsync({ id: row.id })}
      isSaving={createInquiry.isPending || updateInquiry.isPending}
    />
  )
}

// --- Applications -----------------------------------------------------------

type ApplicationRow = NonNullable<
  ReturnType<typeof useApplications>['data']
>['rows'][number]

type ApplicationValues = {
  campusId: string
  academicYearId: string
  gradeLevelId: string
  firstName: string
  middleName: string | null
  lastName: string
  dateOfBirth: string
  genderCode: 'male' | 'female' | 'other'
  nationality: string | null
  previousSchool: string | null
  applicationType: 'new' | 'transfer_in' | 'readmission'
  guardianName: string
  guardianRelation: string | null
  guardianPhone: string | null
  guardianEmail: string | null
  addressLine: string | null
  city: string | null
}

function useApplicationColumns(
  grades: Array<{ id: string; name: string }>,
): Array<DataTableColumn<ApplicationRow>> {
  return [
    {
      id: 'number',
      header: 'Application',
      cell: (row) => (
        <span className="font-mono text-xs">{row.applicationNumber}</span>
      ),
    },
    {
      id: 'name',
      header: 'Applicant',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">
          {row.firstName} {row.lastName}
        </span>
      ),
      sortValue: (row) => `${row.lastName} ${row.firstName}`,
    },
    {
      id: 'grade',
      header: 'Grade',
      cell: (row) => nameById(grades, row.gradeLevelId, (grade) => grade.name),
    },
    { id: 'guardian', header: 'Guardian', cell: (row) => row.guardianName },
    {
      id: 'stage',
      header: 'Stage',
      cell: (row) => <StatusBadge code={row.stageCode} />,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'documents',
      header: 'Documents',
      cell: (row) => (row.documentsVerified ? 'Verified' : 'Outstanding'),
    },
    {
      id: 'submitted',
      header: 'Submitted',
      cell: (row) => formatDate(row.submittedAt),
    },
  ]
}

export function ApplicationsScreen() {
  const reference = useSchoolReferenceData()
  const [statusCode, setStatusCode] = React.useState('')
  const [stageCode, setStageCode] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useApplications({
    statusCode: statusCode || undefined,
    stageCode: stageCode || undefined,
    search: search || undefined,
  })
  const { createApplication, updateApplication, submitApplication } =
    useAdmissionsMutations()
  const { can } = usePermissions()

  const rows = query.data?.rows ?? []
  const grades = reference.data?.gradeLevels ?? []
  const campuses = reference.data?.campuses ?? []
  const years = reference.data?.academicYears ?? []
  const currentYearId =
    years.find((year) => year.isCurrent)?.id ?? years.at(0)?.id ?? ''

  const baseColumns = useApplicationColumns(grades)
  const columns: Array<DataTableColumn<ApplicationRow>> = [
    ...baseColumns,
    {
      id: 'submit',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        can(CREATE) && row.statusCode === 'draft' ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              void submitApplication
                .mutateAsync({ id: row.id })
                .then(() => notifySuccess('Application submitted'))
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
          >
            Submit
          </Button>
        ) : null,
    },
  ]

  const fields: Array<FormFieldSpec<ApplicationValues>> = [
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
      label: 'Applying for grade',
      kind: 'select',
      required: true,
      options: toOptions(grades, (grade) => grade.name),
    },
    {
      key: 'applicationType',
      label: 'Application type',
      kind: 'select',
      options: [
        { value: 'new', label: 'New admission' },
        { value: 'transfer_in', label: 'Transfer in' },
        { value: 'readmission', label: 'Readmission' },
      ],
    },
    { key: 'firstName', label: 'First name', kind: 'text', required: true },
    { key: 'middleName', label: 'Middle name', kind: 'text' },
    { key: 'lastName', label: 'Last name', kind: 'text', required: true },
    {
      key: 'dateOfBirth',
      label: 'Date of birth',
      kind: 'date',
      required: true,
    },
    {
      key: 'genderCode',
      label: 'Gender',
      kind: 'select',
      required: true,
      options: [
        { value: 'male', label: 'Male' },
        { value: 'female', label: 'Female' },
        { value: 'other', label: 'Other' },
      ],
    },
    { key: 'nationality', label: 'Nationality', kind: 'text' },
    { key: 'previousSchool', label: 'Previous school', kind: 'text' },
    {
      key: 'guardianName',
      label: 'Guardian name',
      kind: 'text',
      required: true,
    },
    { key: 'guardianRelation', label: 'Relation', kind: 'text' },
    { key: 'guardianPhone', label: 'Guardian phone', kind: 'text' },
    { key: 'guardianEmail', label: 'Guardian email', kind: 'text' },
    { key: 'city', label: 'City', kind: 'text' },
    { key: 'addressLine', label: 'Address', kind: 'textarea', span: 2 },
  ]

  return (
    <SchoolCrudScreen<ApplicationRow, ApplicationValues>
      eyebrow="Admissions"
      title="The applicant file, start to finish."
      description="Create or edit an application, then move it through documents and assessment. Terminal applications (enrolled, rejected, withdrawn) become read-only."
      entityLabel="application"
      viewPermissions={VIEW}
      managePermissions={CREATE}
      panelTitle="Applications"
      panelDescription="Filter by stage to work one step of the funnel at a time."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Name, guardian, or number"
          />
          <SelectFilter
            label="Stage"
            value={stageCode}
            onChange={setStageCode}
            options={STAGE_OPTIONS}
            allLabel="All stages"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={APPLICATION_STATUS_OPTIONS}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Applications',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Awaiting decision',
          value: String(
            rows.filter((row) =>
              ['submitted', 'under_review'].includes(row.statusCode),
            ).length,
          ),
          hint: 'In review',
          tone: 'accent',
        },
        {
          label: 'Docs outstanding',
          value: String(rows.filter((row) => !row.documentsVerified).length),
          hint: 'Blocking acceptance',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-applications"
      fields={fields}
      emptyValues={{
        campusId: campuses.at(0)?.id ?? '',
        academicYearId: currentYearId,
        gradeLevelId: grades.at(0)?.id ?? '',
        firstName: '',
        middleName: null,
        lastName: '',
        dateOfBirth: '',
        genderCode: 'male',
        nationality: null,
        previousSchool: null,
        applicationType: 'new',
        guardianName: '',
        guardianRelation: null,
        guardianPhone: null,
        guardianEmail: null,
        addressLine: null,
        city: null,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        academicYearId: row.academicYearId,
        gradeLevelId: row.gradeLevelId,
        firstName: row.firstName,
        middleName: row.middleName,
        lastName: row.lastName,
        dateOfBirth: toDateInputValue(row.dateOfBirth),
        genderCode: row.genderCode as ApplicationValues['genderCode'],
        nationality: row.nationality,
        previousSchool: row.previousSchool,
        applicationType:
          row.applicationType as ApplicationValues['applicationType'],
        guardianName: row.guardianName,
        guardianRelation: row.guardianRelation,
        guardianPhone: row.guardianPhone,
        guardianEmail: row.guardianEmail,
        addressLine: row.addressLine,
        city: row.city,
      })}
      onCreate={(values) =>
        createApplication.mutateAsync({
          input: { ...values, dateOfBirth: new Date(values.dateOfBirth) },
        })
      }
      onUpdate={(id, values) =>
        updateApplication.mutateAsync({
          id,
          input: { ...values, dateOfBirth: new Date(values.dateOfBirth) },
        })
      }
      isSaving={createApplication.isPending || updateApplication.isPending}
    />
  )
}

// --- Document verification --------------------------------------------------

type PendingDocumentRow = NonNullable<
  ReturnType<typeof usePendingDocuments>['data']
>[number]

export function DocumentVerificationScreen() {
  const query = usePendingDocuments({ take: 100 })
  const { verifyDocument } = useAdmissionsMutations()
  const { can } = usePermissions()
  const canManage = can(CREATE)
  const rows = query.data ?? []

  const decide = (id: string, isVerified: boolean) => {
    void verifyDocument
      .mutateAsync({
        id,
        input: {
          isVerified,
          rejectionReason: isVerified ? null : 'Rejected during verification.',
        },
      })
      .then(() =>
        notifySuccess(isVerified ? 'Document verified' : 'Document rejected'),
      )
      .catch((caught: unknown) => notifyError(errorMessage(caught)))
  }

  const columns: Array<DataTableColumn<PendingDocumentRow>> = [
    {
      id: 'name',
      header: 'Document',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.documentName}</span>,
      sortValue: (row) => row.documentName,
    },
    { id: 'type', header: 'Type', cell: (row) => row.documentType },
    {
      id: 'required',
      header: 'Required',
      cell: (row) => (row.isRequired ? 'Yes' : 'No'),
    },
    {
      id: 'uploaded',
      header: 'Uploaded',
      cell: (row) => formatDate(row.createdAt),
    },
    {
      id: 'expires',
      header: 'Expires',
      cell: (row) => formatDate(row.expiresAt),
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" onClick={() => decide(row.id, true)}>
              Verify
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => decide(row.id, false)}
            >
              Reject
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Admissions"
      title="Clear the document queue before offers go out."
      description="An application cannot be accepted while a required document is unverified — this is the gate."
      viewPermissions={VIEW}
      panelTitle="Documents awaiting verification"
      panelDescription="Required documents block acceptance; optional ones do not."
      metrics={[
        {
          label: 'Awaiting review',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Unverified uploads',
          tone: 'red',
        },
        {
          label: 'Required',
          value: String(rows.filter((row) => row.isRequired).length),
          hint: 'Blocking acceptance',
          tone: 'accent',
        },
        {
          label: 'Optional',
          value: String(rows.filter((row) => !row.isRequired).length),
          hint: 'Nice to have',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="Nothing to verify"
      emptyDescription="Every uploaded document has been checked."
      exportFileName="school-admission-documents"
    />
  )
}

// --- Interviews + tests -----------------------------------------------------

type InterviewRow = NonNullable<
  ReturnType<typeof useScheduledAssessments>['data']
>['interviews'][number]
type TestRow = NonNullable<
  ReturnType<typeof useScheduledAssessments>['data']
>['tests'][number]

export function AdmissionSchedulingScreen() {
  const query = useScheduledAssessments()
  const applications = useApplications({}, { take: 200 })
  const reference = useSchoolReferenceData()
  const {
    scheduleInterview,
    recordInterviewOutcome,
    scheduleTest,
    recordTestResult,
  } = useAdmissionsMutations()
  const { can } = usePermissions()
  const canManage = can(CREATE)

  const [interviewDialog, setInterviewDialog] = React.useState(false)
  const [testDialog, setTestDialog] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [interviewValues, setInterviewValues] = React.useState({
    applicationId: '',
    interviewType: 'parent' as 'parent' | 'student' | 'joint',
    scheduledAt: '',
    durationMinutes: 30,
    roomId: null as string | null,
    notes: null as string | null,
  })
  const [testValues, setTestValues] = React.useState({
    applicationId: '',
    testName: '',
    subjectId: null as string | null,
    scheduledAt: '',
    maxMark: 100,
    passMark: 50,
    notes: null as string | null,
  })

  const interviews = query.data?.interviews ?? []
  const tests = query.data?.tests ?? []
  const applicationRows = applications.data?.rows ?? []
  const rooms = reference.data?.rooms ?? []
  const subjects = reference.data?.subjects ?? []

  const applicantLabel = (applicationId: string) => {
    const row = applicationRows.find(
      (candidate) => candidate.id === applicationId,
    )
    return row
      ? `${row.firstName} ${row.lastName} (${row.applicationNumber})`
      : '—'
  }

  const applicationOptions = applicationRows.map((row) => ({
    value: row.id,
    label: `${row.applicationNumber} — ${row.firstName} ${row.lastName}`,
  }))

  const submitInterview = async () => {
    setError(null)
    try {
      await scheduleInterview.mutateAsync({
        input: {
          ...interviewValues,
          scheduledAt: new Date(interviewValues.scheduledAt),
        },
      })
      notifySuccess('Interview scheduled')
      setInterviewDialog(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const submitTest = async () => {
    setError(null)
    try {
      await scheduleTest.mutateAsync({
        input: { ...testValues, scheduledAt: new Date(testValues.scheduledAt) },
      })
      notifySuccess('Test scheduled')
      setTestDialog(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const interviewColumns: Array<DataTableColumn<InterviewRow>> = [
    {
      id: 'applicant',
      header: 'Applicant',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{applicantLabel(row.applicationId)}</span>
      ),
    },
    { id: 'type', header: 'Type', cell: (row) => row.interviewType },
    {
      id: 'when',
      header: 'Scheduled',
      cell: (row) => formatDateTime(row.scheduledAt),
      sortValue: (row) => formatDateTime(row.scheduledAt),
    },
    {
      id: 'room',
      header: 'Room',
      cell: (row) => nameById(rooms, row.roomId, (room) => room.name),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'outcome',
      header: 'Outcome',
      cell: (row) => row.outcomeCode ?? '—',
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage && row.statusCode === 'scheduled' ? (
          <div className="flex justify-end gap-1.5">
            <Button
              size="xs"
              onClick={() => {
                void recordInterviewOutcome
                  .mutateAsync({
                    id: row.id,
                    input: { statusCode: 'completed', outcomeCode: 'pass' },
                  })
                  .then(() => notifySuccess('Outcome recorded'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Pass
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => {
                void recordInterviewOutcome
                  .mutateAsync({
                    id: row.id,
                    input: { statusCode: 'completed', outcomeCode: 'fail' },
                  })
                  .then(() => notifySuccess('Outcome recorded'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Fail
            </Button>
          </div>
        ) : null,
    },
  ]

  const testColumns: Array<DataTableColumn<TestRow>> = [
    {
      id: 'applicant',
      header: 'Applicant',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{applicantLabel(row.applicationId)}</span>
      ),
    },
    { id: 'test', header: 'Test', cell: (row) => row.testName },
    {
      id: 'subject',
      header: 'Subject',
      cell: (row) =>
        nameById(subjects, row.subjectId, (subject) => subject.name),
    },
    {
      id: 'when',
      header: 'Scheduled',
      cell: (row) => formatDateTime(row.scheduledAt),
    },
    {
      id: 'marks',
      header: 'Mark',
      align: 'end',
      cell: (row) =>
        row.obtainedMark === null
          ? `— / ${row.maxMark}`
          : `${row.obtainedMark} / ${row.maxMark}`,
    },
    {
      id: 'result',
      header: 'Result',
      cell: (row) => <StatusBadge code={row.resultCode ?? row.statusCode} />,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage && row.statusCode === 'scheduled' ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              const entered = window.prompt(
                `Mark obtained (out of ${row.maxMark})`,
                '',
              )
              if (entered === null) return
              void recordTestResult
                .mutateAsync({
                  id: row.id,
                  input: { obtainedMark: Number(entered), notes: null },
                })
                .then(() => notifySuccess('Result recorded'))
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
          >
            Record mark
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Admissions"
      title="Interviews and entrance tests."
      description="Schedule the assessment step, then record the outcome — both feed the acceptance decision."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <div className="flex gap-2">
            <Button
              onClick={() => {
                setInterviewValues((current) => ({
                  ...current,
                  applicationId: applicationRows.at(0)?.id ?? '',
                }))
                setError(null)
                setInterviewDialog(true)
              }}
            >
              Schedule interview
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setTestValues((current) => ({
                  ...current,
                  applicationId: applicationRows.at(0)?.id ?? '',
                }))
                setError(null)
                setTestDialog(true)
              }}
            >
              Schedule test
            </Button>
          </div>
        ) : null
      }
      metrics={[
        {
          label: 'Interviews',
          value: query.isLoading ? '—' : String(interviews.length),
          hint: 'Scheduled or completed',
          tone: 'red',
        },
        {
          label: 'Tests',
          value: String(tests.length),
          hint: 'Entrance assessments',
          tone: 'accent',
        },
        {
          label: 'Awaiting outcome',
          value: String(
            interviews.filter((row) => row.statusCode === 'scheduled').length +
              tests.filter((row) => row.statusCode === 'scheduled').length,
          ),
          hint: 'Needs a result',
          tone: 'neutral',
        },
      ]}
      panelTitle="Interviews"
      panelDescription="Parent, student, or joint interviews."
      rows={interviews}
      columns={interviewColumns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No interviews scheduled"
      emptyDescription="Schedule an interview from an application."
      exportFileName="school-interviews"
    >
      <WorkspacePanel
        eyebrow="Assessments"
        title="Entrance tests"
        description="Marks are compared against the test's pass mark."
      >
        {tests.length === 0 ? (
          <WorkspaceEmptyState
            title="No tests scheduled"
            description="Schedule an entrance test for an applicant."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  {testColumns.map((column) => (
                    <th key={column.id} className="py-2">
                      {column.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tests.map((row) => (
                  <tr key={row.id} className="border-b border-border/60">
                    {testColumns.map((column) => (
                      <td key={column.id} className="py-2">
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

      <RecordDialog
        open={interviewDialog}
        onOpenChange={setInterviewDialog}
        title="Schedule interview"
        fields={[
          {
            key: 'applicationId',
            label: 'Application',
            kind: 'select',
            required: true,
            options: applicationOptions,
            span: 2,
          },
          {
            key: 'interviewType',
            label: 'Type',
            kind: 'select',
            options: [
              { value: 'parent', label: 'Parent' },
              { value: 'student', label: 'Student' },
              { value: 'joint', label: 'Joint' },
            ],
          },
          {
            key: 'durationMinutes',
            label: 'Duration (minutes)',
            kind: 'number',
            min: 5,
            max: 240,
          },
          {
            key: 'scheduledAt',
            label: 'Scheduled at',
            kind: 'text',
            required: true,
            hint: 'YYYY-MM-DDTHH:MM',
          },
          {
            key: 'roomId',
            label: 'Room',
            kind: 'select',
            options: toOptions(rooms, (room) => room.name),
          },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={interviewValues}
        onChange={setInterviewValues}
        onSubmit={submitInterview}
        isPending={scheduleInterview.isPending}
        error={error}
        submitLabel="Schedule"
      />

      <RecordDialog
        open={testDialog}
        onOpenChange={setTestDialog}
        title="Schedule entrance test"
        fields={[
          {
            key: 'applicationId',
            label: 'Application',
            kind: 'select',
            required: true,
            options: applicationOptions,
            span: 2,
          },
          { key: 'testName', label: 'Test name', kind: 'text', required: true },
          {
            key: 'subjectId',
            label: 'Subject',
            kind: 'select',
            options: toOptions(subjects, (subject) => subject.name),
          },
          {
            key: 'scheduledAt',
            label: 'Scheduled at',
            kind: 'text',
            required: true,
            hint: 'YYYY-MM-DDTHH:MM',
          },
          { key: 'maxMark', label: 'Maximum mark', kind: 'number', min: 1 },
          { key: 'passMark', label: 'Pass mark', kind: 'number', min: 0 },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={testValues}
        onChange={setTestValues}
        onSubmit={submitTest}
        isPending={scheduleTest.isPending}
        error={error}
        submitLabel="Schedule"
      />
    </SchoolListScreen>
  )
}

// --- Review + decisions -----------------------------------------------------

export function AdmissionReviewScreen() {
  const reference = useSchoolReferenceData()
  const query = useApplications({ statusCode: 'submitted' }, { take: 100 })
  const { decideApplication, enrollApplicant } = useAdmissionsMutations()
  const { can } = usePermissions()
  const canApprove = can(APPROVE)

  const [enrollFor, setEnrollFor] = React.useState<ApplicationRow | null>(null)
  const [enrollError, setEnrollError] = React.useState<string | null>(null)
  const [enrollValues, setEnrollValues] = React.useState({
    classId: '',
    sectionId: '',
    enrolledOn: new Date().toISOString().slice(0, 10),
    rollNumber: null as string | null,
  })

  const rows = query.data?.rows ?? []
  const grades = reference.data?.gradeLevels ?? []
  const classes = reference.data?.classes ?? []
  const sections = reference.data?.sections ?? []

  const decide = (
    row: ApplicationRow,
    decision: 'accepted' | 'rejected' | 'waitlisted',
  ) => {
    void decideApplication
      .mutateAsync({ id: row.id, input: { decision, reason: null } })
      .then(() => notifySuccess(`Application ${decision}`))
      .catch((caught: unknown) => notifyError(errorMessage(caught)))
  }

  const submitEnrollment = async () => {
    if (!enrollFor) return
    setEnrollError(null)
    try {
      await enrollApplicant.mutateAsync({
        input: {
          applicationId: enrollFor.id,
          classId: enrollValues.classId,
          sectionId: enrollValues.sectionId,
          enrolledOn: new Date(enrollValues.enrolledOn),
          rollNumber: enrollValues.rollNumber,
        },
      })
      notifySuccess('Student enrolled')
      setEnrollFor(null)
    } catch (caught) {
      setEnrollError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<ApplicationRow>> = [
    ...useApplicationColumns(grades),
    {
      id: 'decide',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canApprove ? (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" onClick={() => decide(row, 'accepted')}>
              Accept
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => decide(row, 'waitlisted')}
            >
              Waitlist
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => decide(row, 'rejected')}
            >
              Reject
            </Button>
          </div>
        ) : null,
    },
  ]

  const accepted = useApplications({ statusCode: 'accepted' }, { take: 100 })
  const acceptedRows = accepted.data?.rows ?? []

  return (
    <SchoolListScreen
      eyebrow="Admissions"
      title="Decide, then enrol."
      description="Acceptance is blocked while required documents are unverified. Enrolling an accepted applicant creates the student record and takes a seat in the chosen section."
      viewPermissions={VIEW}
      panelTitle="Awaiting decision"
      panelDescription="Submitted applications that still need a call."
      metrics={[
        {
          label: 'Awaiting decision',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Submitted applications',
          tone: 'red',
        },
        {
          label: 'Accepted, not enrolled',
          value: formatNumber(acceptedRows.length),
          hint: 'Ready to place',
          tone: 'accent',
        },
        {
          label: 'Docs outstanding',
          value: String(rows.filter((row) => !row.documentsVerified).length),
          hint: 'Cannot be accepted yet',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="Nothing awaiting a decision"
      emptyDescription="Submitted applications appear here."
      exportFileName="school-admission-review"
    >
      <WorkspacePanel
        eyebrow="Enrolment"
        title="Accepted applicants"
        description="Place each accepted applicant into a class and section."
      >
        {acceptedRows.length === 0 ? (
          <WorkspaceEmptyState
            title="No accepted applicants waiting"
            description="Accept an application to enrol it."
          />
        ) : (
          <div className="space-y-2">
            {acceptedRows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium">
                    {row.firstName} {row.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {row.applicationNumber} ·{' '}
                    {nameById(grades, row.gradeLevelId, (grade) => grade.name)}
                  </p>
                </div>
                {canApprove ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEnrollValues({
                        classId: classes.at(0)?.id ?? '',
                        sectionId: sections.at(0)?.id ?? '',
                        enrolledOn: new Date().toISOString().slice(0, 10),
                        rollNumber: null,
                      })
                      setEnrollError(null)
                      setEnrollFor(row)
                    }}
                  >
                    Enrol
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </WorkspacePanel>

      <RecordDialog
        open={enrollFor !== null}
        onOpenChange={(next) => {
          if (!next) setEnrollFor(null)
        }}
        title={
          enrollFor
            ? `Enrol ${enrollFor.firstName} ${enrollFor.lastName}`
            : 'Enrol applicant'
        }
        description="The section must have a free seat."
        fields={[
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
                (section) =>
                  !enrollValues.classId ||
                  section.classId === enrollValues.classId,
              ),
              (section) => section.name,
            ),
          },
          {
            key: 'enrolledOn',
            label: 'Enrolled on',
            kind: 'date',
            required: true,
          },
          { key: 'rollNumber', label: 'Roll number', kind: 'text' },
        ]}
        values={enrollValues}
        onChange={setEnrollValues}
        onSubmit={submitEnrollment}
        isPending={enrollApplicant.isPending}
        error={enrollError}
        submitLabel="Enrol student"
      />
    </SchoolListScreen>
  )
}

// --- Enrolled students ------------------------------------------------------

type EnrollmentRow = NonNullable<
  ReturnType<typeof useEnrollments>['data']
>[number]

export function EnrolledStudentsScreen() {
  const reference = useSchoolReferenceData()
  const [sectionId, setSectionId] = React.useState('')
  const query = useEnrollments({
    sectionId: sectionId || undefined,
    statusCode: 'active',
  })
  const rows = query.data ?? []
  const sections = reference.data?.sections ?? []
  const classes = reference.data?.classes ?? []
  const grades = reference.data?.gradeLevels ?? []

  const columns: Array<DataTableColumn<EnrollmentRow>> = [
    {
      id: 'roll',
      header: 'Roll',
      cell: (row) => (
        <span className="font-mono text-xs">{row.rollNumber ?? '—'}</span>
      ),
    },
    {
      id: 'grade',
      header: 'Grade',
      alwaysVisible: true,
      cell: (row) => nameById(grades, row.gradeLevelId, (grade) => grade.name),
    },
    {
      id: 'class',
      header: 'Class',
      cell: (row) => nameById(classes, row.classId, (klass) => klass.name),
    },
    {
      id: 'section',
      header: 'Section',
      cell: (row) =>
        nameById(sections, row.sectionId, (section) => section.name),
    },
    { id: 'type', header: 'Type', cell: (row) => row.enrollmentType },
    {
      id: 'enrolled',
      header: 'Enrolled on',
      cell: (row) => formatDate(row.enrolledOn),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Admissions"
      title="Who has actually taken a seat."
      description="Enrolment rows are the authoritative placement record — attendance, timetables, and fees all read them."
      viewPermissions={VIEW}
      panelTitle="Enrolled students"
      panelDescription="Active placements for the current academic year."
      toolbar={
        <SelectFilter
          label="Section"
          value={sectionId}
          onChange={setSectionId}
          options={toOptions(sections, (section) => section.name)}
          allLabel="All sections"
        />
      }
      metrics={[
        {
          label: 'Enrolled',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: sectionId ? 'In selected section' : 'Across the school',
          tone: 'red',
        },
        {
          label: 'Transfers in',
          value: String(
            rows.filter((row) => row.enrollmentType === 'transfer_in').length,
          ),
          hint: 'Joined from elsewhere',
          tone: 'accent',
        },
        {
          label: 'Sections used',
          value: String(new Set(rows.map((row) => row.sectionId)).size),
          hint: 'Distinct sections',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No enrolments yet"
      emptyDescription="Enrol an accepted applicant to see them here."
      exportFileName="school-enrolled"
    />
  )
}
