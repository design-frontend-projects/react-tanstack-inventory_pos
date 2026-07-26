'use client'

import * as React from 'react'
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
  formatNumber,
  nameById,
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import {
  useGuardians,
  useStudent,
  useStudentDocuments,
  useStudentMutations,
  useStudentTimeline,
  useStudents,
  useTransfers,
} from '#/features/school/use-school-people'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Student master screens: the directory (with a 360 drawer), guardians and their
// links, the document vault, and transfers/withdrawals.

const VIEW = ['school.students.view']
const MANAGE = ['school.students.manage']

const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
]

const STUDENT_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'transferred', label: 'Transferred' },
  { value: 'withdrawn', label: 'Withdrawn' },
  { value: 'graduated', label: 'Graduated' },
]

const RELATION_OPTIONS = [
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
  { value: 'guardian', label: 'Guardian' },
  { value: 'sibling', label: 'Sibling' },
  { value: 'other', label: 'Other' },
]

// --- Student directory ------------------------------------------------------

type StudentRow = NonNullable<
  ReturnType<typeof useStudents>['data']
>['rows'][number]

type StudentValues = {
  campusId: string
  admissionNumber: string | null
  firstName: string
  middleName: string | null
  lastName: string
  dateOfBirth: string
  genderCode: 'male' | 'female' | 'other'
  nationality: string | null
  nationalId: string | null
  bloodGroup: string | null
  email: string | null
  phone: string | null
  addressLine: string | null
  city: string | null
  admissionDate: string | null
  transportRequired: boolean
  medicalAlert: string | null
  notes: string | null
}

export function StudentsScreen() {
  const reference = useSchoolReferenceData()
  const [statusCode, setStatusCode] = React.useState('active')
  const [sectionId, setSectionId] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useStudents(
    {
      statusCode: statusCode || undefined,
      sectionId: sectionId || undefined,
      search: search || undefined,
    },
    { take: 100 },
  )
  const { createStudent, updateStudent, changeStatus, deleteStudent } =
    useStudentMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [detailFor, setDetailFor] = React.useState<StudentRow | null>(null)
  const [statusFor, setStatusFor] = React.useState<StudentRow | null>(null)
  const [statusError, setStatusError] = React.useState<string | null>(null)
  const [statusValues, setStatusValues] = React.useState({
    statusCode: 'inactive' as StudentValues['genderCode'] extends never
      ? never
      : 'active' | 'inactive' | 'transferred' | 'withdrawn' | 'graduated',
    reasonCode: null as string | null,
    reason: null as string | null,
    effectiveOn: new Date().toISOString().slice(0, 10),
  })

  const rows = query.data?.rows ?? []
  const campuses = reference.data?.campuses ?? []
  const classes = reference.data?.classes ?? []
  const sections = reference.data?.sections ?? []

  const submitStatus = async () => {
    if (!statusFor) return
    setStatusError(null)
    try {
      await changeStatus.mutateAsync({
        id: statusFor.id,
        input: {
          statusCode: statusValues.statusCode,
          reasonCode: statusValues.reasonCode,
          reason: statusValues.reason,
          effectiveOn: new Date(statusValues.effectiveOn),
        },
      })
      notifySuccess('Student status updated')
      setStatusFor(null)
    } catch (caught) {
      setStatusError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<StudentRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => (
        <span className="font-mono text-xs">{row.studentCode}</span>
      ),
      sortValue: (row) => row.studentCode,
    },
    {
      id: 'name',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => (
        <button
          type="button"
          className="text-left font-medium underline-offset-2 hover:underline"
          onClick={() => setDetailFor(row)}
        >
          {row.firstName} {row.lastName}
        </button>
      ),
      sortValue: (row) => `${row.lastName} ${row.firstName}`,
    },
    { id: 'gender', header: 'Gender', cell: (row) => row.genderCode },
    {
      id: 'dob',
      header: 'Date of birth',
      cell: (row) => formatDate(row.dateOfBirth),
      defaultHidden: true,
    },
    {
      id: 'class',
      header: 'Class',
      cell: (row) =>
        nameById(classes, row.currentClassId, (klass) => klass.name),
    },
    {
      id: 'section',
      header: 'Section',
      cell: (row) =>
        nameById(sections, row.currentSectionId, (section) => section.name),
    },
    { id: 'phone', header: 'Phone', cell: (row) => row.phone ?? '—' },
    {
      id: 'transport',
      header: 'Transport',
      cell: (row) => (row.transportRequired ? 'Yes' : 'No'),
      defaultHidden: true,
    },
    {
      id: 'alert',
      header: 'Medical alert',
      cell: (row) =>
        row.medicalAlert ? (
          <span className="text-destructive">{row.medicalAlert}</span>
        ) : (
          '—'
        ),
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'statusAction',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setStatusValues({
                statusCode: 'inactive',
                reasonCode: null,
                reason: null,
                effectiveOn: new Date().toISOString().slice(0, 10),
              })
              setStatusError(null)
              setStatusFor(row)
            }}
          >
            Status
          </Button>
        ) : null,
    },
  ]

  const fields: Array<FormFieldSpec<StudentValues>> = [
    {
      key: 'campusId',
      label: 'Campus',
      kind: 'select',
      required: true,
      options: toOptions(campuses, (campus) => campus.name),
    },
    { key: 'admissionNumber', label: 'Admission number', kind: 'text' },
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
      options: GENDER_OPTIONS,
    },
    { key: 'nationality', label: 'Nationality', kind: 'text' },
    { key: 'nationalId', label: 'National ID', kind: 'text' },
    { key: 'bloodGroup', label: 'Blood group', kind: 'text' },
    { key: 'email', label: 'Email', kind: 'text' },
    { key: 'phone', label: 'Phone', kind: 'text' },
    { key: 'city', label: 'City', kind: 'text' },
    { key: 'admissionDate', label: 'Admission date', kind: 'date' },
    {
      key: 'transportRequired',
      label: 'Needs school transport',
      kind: 'checkbox',
    },
    {
      key: 'medicalAlert',
      label: 'Medical alert',
      kind: 'text',
      hint: 'Shown in red on the register and the clinic screen.',
    },
    { key: 'addressLine', label: 'Address', kind: 'textarea', span: 2 },
    { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
  ]

  return (
    <SchoolCrudScreen<StudentRow, StudentValues>
      eyebrow="Students"
      title="The student master record."
      description="One row per child. Placement (class and section) comes from the enrolment, so it is read-only here — move a student with a transfer."
      entityLabel="student"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Student directory"
      panelDescription="Click a name to open the full record."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Name, code, admission number, or phone"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={STUDENT_STATUS_OPTIONS}
            allLabel="All statuses"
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
          label: 'Students',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'On transport',
          value: String(rows.filter((row) => row.transportRequired).length),
          hint: 'Need a route seat',
          tone: 'accent',
        },
        {
          label: 'Medical alerts',
          value: String(rows.filter((row) => row.medicalAlert).length),
          hint: 'Flagged for the clinic',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-students"
      fields={fields}
      emptyValues={{
        campusId: campuses.at(0)?.id ?? '',
        admissionNumber: null,
        firstName: '',
        middleName: null,
        lastName: '',
        dateOfBirth: '',
        genderCode: 'male',
        nationality: null,
        nationalId: null,
        bloodGroup: null,
        email: null,
        phone: null,
        addressLine: null,
        city: null,
        admissionDate: new Date().toISOString().slice(0, 10),
        transportRequired: false,
        medicalAlert: null,
        notes: null,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        admissionNumber: row.admissionNumber,
        firstName: row.firstName,
        middleName: row.middleName,
        lastName: row.lastName,
        dateOfBirth: toDateInputValue(row.dateOfBirth),
        genderCode: row.genderCode as StudentValues['genderCode'],
        nationality: row.nationality,
        nationalId: row.nationalId,
        bloodGroup: row.bloodGroup,
        email: row.email,
        phone: row.phone,
        addressLine: row.addressLine,
        city: row.city,
        admissionDate: toDateInputValue(row.admissionDate),
        transportRequired: row.transportRequired,
        medicalAlert: row.medicalAlert,
        notes: row.notes,
      })}
      onCreate={(values) =>
        createStudent.mutateAsync({
          input: {
            ...values,
            dateOfBirth: new Date(values.dateOfBirth),
            admissionDate: values.admissionDate
              ? new Date(values.admissionDate)
              : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateStudent.mutateAsync({
          id,
          input: {
            ...values,
            dateOfBirth: new Date(values.dateOfBirth),
            admissionDate: values.admissionDate
              ? new Date(values.admissionDate)
              : null,
          },
        })
      }
      onDelete={(row) => deleteStudent.mutateAsync({ id: row.id })}
      isSaving={createStudent.isPending || updateStudent.isPending}
    >
      <StudentDetailDialog
        studentId={detailFor?.id ?? null}
        onClose={() => setDetailFor(null)}
      />

      <RecordDialog
        open={statusFor !== null}
        onOpenChange={(next) => {
          if (!next) setStatusFor(null)
        }}
        title={
          statusFor
            ? `Change status — ${statusFor.firstName} ${statusFor.lastName}`
            : 'Change status'
        }
        description="Leaving the school releases the section seat and closes the enrolment."
        fields={[
          {
            key: 'statusCode',
            label: 'New status',
            kind: 'select',
            required: true,
            options: STUDENT_STATUS_OPTIONS,
          },
          {
            key: 'effectiveOn',
            label: 'Effective on',
            kind: 'date',
            required: true,
          },
          { key: 'reasonCode', label: 'Reason code', kind: 'text' },
          { key: 'reason', label: 'Reason', kind: 'textarea', span: 2 },
        ]}
        values={statusValues}
        onChange={setStatusValues}
        onSubmit={submitStatus}
        isPending={changeStatus.isPending}
        error={statusError}
        submitLabel="Change status"
      />
    </SchoolCrudScreen>
  )
}

// --- Student 360 ------------------------------------------------------------

function StudentDetailDialog({
  studentId,
  onClose,
}: {
  studentId: string | null
  onClose: () => void
}) {
  const detail = useStudent(studentId)
  const timeline = useStudentTimeline(studentId)
  const reference = useSchoolReferenceData()

  const student = detail.data?.student
  const guardians = detail.data?.guardians ?? []
  const links = detail.data?.guardianLinks ?? []
  const documents = detail.data?.documents ?? []
  const health = detail.data?.healthProfile
  const enrollments = detail.data?.enrollments ?? []
  const sections = reference.data?.sections ?? []

  return (
    <Dialog
      open={studentId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {student
              ? `${student.firstName} ${student.lastName}`
              : 'Student record'}
          </DialogTitle>
          <DialogDescription>
            {student
              ? `${student.studentCode} · ${student.genderCode} · born ${formatDate(student.dateOfBirth)}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading record…</p>
        ) : (
          <div className="space-y-5">
            <KpiRow>
              <StatCard
                label="Status"
                value={student?.statusCode ?? '—'}
                hint="Current standing"
                tone={student?.statusCode === 'active' ? 'success' : 'warning'}
              />
              <StatCard
                label="Guardians"
                value={formatNumber(guardians.length)}
                hint="Linked contacts"
              />
              <StatCard
                label="Documents"
                value={formatNumber(documents.length)}
                hint={`${documents.filter((row) => row.isVerified).length} verified`}
              />
              <StatCard
                label="Enrolments"
                value={formatNumber(enrollments.length)}
                hint="Across all years"
              />
            </KpiRow>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Guardians
              </h3>
              {guardians.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No guardian is linked to this student yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {guardians.map((guardian) => {
                    const link = links.find(
                      (candidate) => candidate.guardianId === guardian.id,
                    )
                    return (
                      <li
                        key={guardian.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
                      >
                        <span className="font-medium">
                          {guardian.firstName} {guardian.lastName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {link?.relationCode ?? guardian.relationCode}
                          {link?.isPrimary ? ' · primary' : ''}
                          {link?.isFeePayer ? ' · fee payer' : ''}
                          {guardian.phone ? ` · ${guardian.phone}` : ''}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Placement history
              </h3>
              {enrollments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No enrolment recorded.
                </p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {enrollments.map((enrollment) => (
                    <li
                      key={enrollment.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <span>
                        {nameById(
                          sections,
                          enrollment.sectionId,
                          (section) => section.name,
                        )}
                        {enrollment.rollNumber
                          ? ` · roll ${enrollment.rollNumber}`
                          : ''}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDate(enrollment.enrolledOn)} →{' '}
                        {enrollment.leftOn
                          ? formatDate(enrollment.leftOn)
                          : 'present'}{' '}
                        · {enrollment.statusCode}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {health ? (
              <section className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Health profile
                </h3>
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <HealthRow label="Blood group" value={health.bloodGroup} />
                  <HealthRow label="Allergies" value={health.allergies} />
                  <HealthRow
                    label="Chronic conditions"
                    value={health.chronicConditions}
                  />
                  <HealthRow label="Medications" value={health.medications} />
                  <HealthRow
                    label="Emergency contact"
                    value={health.emergencyContactName}
                  />
                  <HealthRow
                    label="Emergency phone"
                    value={health.emergencyContactPhone}
                  />
                </dl>
              </section>
            ) : null}

            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Activity
              </h3>
              {(timeline.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nothing recorded yet.
                </p>
              ) : (
                <ol className="space-y-2 border-l border-border pl-4">
                  {(timeline.data ?? []).slice(0, 25).map((event) => (
                    <li key={`${event.kind}-${event.id}`} className="relative">
                      <span className="absolute -left-[1.32rem] top-1.5 size-2 rounded-full bg-primary" />
                      <p className="text-sm font-medium">{event.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(event.occurredAt)} · {event.kind}
                        {event.detail ? ` · ${event.detail}` : ''}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function HealthRow({
  label,
  value,
}: {
  label: string
  value: string | null | undefined
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>{value ?? '—'}</dd>
    </div>
  )
}

// --- Guardians --------------------------------------------------------------

type GuardianRow = NonNullable<
  ReturnType<typeof useGuardians>['data']
>['rows'][number]

type GuardianValues = {
  firstName: string
  lastName: string
  relationCode: 'father' | 'mother' | 'guardian' | 'sibling' | 'other'
  nationalId: string | null
  occupation: string | null
  employer: string | null
  email: string | null
  phone: string | null
  altPhone: string | null
  whatsappPhone: string | null
  addressLine: string | null
  city: string | null
  preferredLanguage: 'en' | 'ar'
  preferredChannel: 'email' | 'sms' | 'whatsapp' | 'in_app'
  hasPortalAccess: boolean
  isActive: boolean
}

export function GuardiansScreen() {
  const [search, setSearch] = React.useState('')
  const query = useGuardians(search || undefined, { take: 100 })
  const students = useStudents({ statusCode: 'active' }, { take: 200 })
  const { createGuardian, updateGuardian, linkGuardian } = useStudentMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [linkFor, setLinkFor] = React.useState<GuardianRow | null>(null)
  const [linkError, setLinkError] = React.useState<string | null>(null)
  const [linkValues, setLinkValues] = React.useState({
    studentId: '',
    relationCode: 'father' as GuardianValues['relationCode'],
    isPrimary: false,
    isEmergencyContact: false,
    isFeePayer: false,
    canPickup: true,
    receivesNotifications: true,
  })

  const rows = query.data?.rows ?? []
  const studentRows = students.data?.rows ?? []

  const submitLink = async () => {
    if (!linkFor) return
    setLinkError(null)
    try {
      await linkGuardian.mutateAsync({
        input: { ...linkValues, guardianId: linkFor.id },
      })
      notifySuccess('Guardian linked to student')
      setLinkFor(null)
    } catch (caught) {
      setLinkError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<GuardianRow>> = [
    {
      id: 'name',
      header: 'Guardian',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">
          {row.firstName} {row.lastName}
        </span>
      ),
      sortValue: (row) => `${row.lastName} ${row.firstName}`,
    },
    { id: 'relation', header: 'Relation', cell: (row) => row.relationCode },
    { id: 'phone', header: 'Phone', cell: (row) => row.phone ?? '—' },
    { id: 'email', header: 'Email', cell: (row) => row.email ?? '—' },
    {
      id: 'occupation',
      header: 'Occupation',
      cell: (row) => row.occupation ?? '—',
      defaultHidden: true,
    },
    {
      id: 'channel',
      header: 'Prefers',
      cell: (row) => `${row.preferredChannel} · ${row.preferredLanguage}`,
    },
    {
      id: 'portal',
      header: 'Portal',
      cell: (row) => (row.hasPortalAccess ? 'Yes' : 'No'),
    },
    {
      id: 'active',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
    {
      id: 'link',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setLinkValues({
                studentId: studentRows.at(0)?.id ?? '',
                relationCode:
                  row.relationCode as GuardianValues['relationCode'],
                isPrimary: false,
                isEmergencyContact: false,
                isFeePayer: false,
                canPickup: true,
                receivesNotifications: true,
              })
              setLinkError(null)
              setLinkFor(row)
            }}
          >
            Link student
          </Button>
        ) : null,
    },
  ]

  const fields: Array<FormFieldSpec<GuardianValues>> = [
    { key: 'firstName', label: 'First name', kind: 'text', required: true },
    { key: 'lastName', label: 'Last name', kind: 'text', required: true },
    {
      key: 'relationCode',
      label: 'Relation',
      kind: 'select',
      options: RELATION_OPTIONS,
    },
    { key: 'nationalId', label: 'National ID', kind: 'text' },
    { key: 'phone', label: 'Phone', kind: 'text' },
    { key: 'altPhone', label: 'Alternate phone', kind: 'text' },
    { key: 'whatsappPhone', label: 'WhatsApp', kind: 'text' },
    { key: 'email', label: 'Email', kind: 'text' },
    { key: 'occupation', label: 'Occupation', kind: 'text' },
    { key: 'employer', label: 'Employer', kind: 'text' },
    { key: 'city', label: 'City', kind: 'text' },
    {
      key: 'preferredLanguage',
      label: 'Language',
      kind: 'select',
      options: [
        { value: 'en', label: 'English' },
        { value: 'ar', label: 'Arabic' },
      ],
    },
    {
      key: 'preferredChannel',
      label: 'Preferred channel',
      kind: 'select',
      options: [
        { value: 'email', label: 'Email' },
        { value: 'sms', label: 'SMS' },
        { value: 'whatsapp', label: 'WhatsApp' },
        { value: 'in_app', label: 'In-app' },
      ],
    },
    { key: 'hasPortalAccess', label: 'Parent portal access', kind: 'checkbox' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
    { key: 'addressLine', label: 'Address', kind: 'textarea', span: 2 },
  ]

  return (
    <SchoolCrudScreen<GuardianRow, GuardianValues>
      eyebrow="Students"
      title="Parents and guardians."
      description="A student may have several guardians but only one primary. The preferred channel and the notification opt-in drive every parent message."
      entityLabel="guardian"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Guardians"
      panelDescription="Link a guardian to each child from the row action."
      toolbar={
        <SearchFilter
          value={search}
          onChange={setSearch}
          placeholder="Name, phone, or email"
        />
      }
      metrics={[
        {
          label: 'Guardians',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'On record',
          tone: 'red',
        },
        {
          label: 'Portal enabled',
          value: String(rows.filter((row) => row.hasPortalAccess).length),
          hint: 'Can sign in',
          tone: 'accent',
        },
        {
          label: 'On WhatsApp',
          value: String(rows.filter((row) => row.whatsappPhone).length),
          hint: 'Reachable on WhatsApp',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-guardians"
      fields={fields}
      emptyValues={{
        firstName: '',
        lastName: '',
        relationCode: 'father',
        nationalId: null,
        occupation: null,
        employer: null,
        email: null,
        phone: null,
        altPhone: null,
        whatsappPhone: null,
        addressLine: null,
        city: null,
        preferredLanguage: 'en',
        preferredChannel: 'email',
        hasPortalAccess: false,
        isActive: true,
      }}
      toFormValues={(row) => ({
        firstName: row.firstName,
        lastName: row.lastName,
        relationCode: row.relationCode as GuardianValues['relationCode'],
        nationalId: row.nationalId,
        occupation: row.occupation,
        employer: row.employer,
        email: row.email,
        phone: row.phone,
        altPhone: row.altPhone,
        whatsappPhone: row.whatsappPhone,
        addressLine: row.addressLine,
        city: row.city,
        preferredLanguage:
          row.preferredLanguage as GuardianValues['preferredLanguage'],
        preferredChannel:
          row.preferredChannel as GuardianValues['preferredChannel'],
        hasPortalAccess: row.hasPortalAccess,
        isActive: row.isActive,
      })}
      onCreate={(values) => createGuardian.mutateAsync({ input: values })}
      onUpdate={(id, values) =>
        updateGuardian.mutateAsync({ id, input: values })
      }
      isSaving={createGuardian.isPending || updateGuardian.isPending}
    >
      <RecordDialog
        open={linkFor !== null}
        onOpenChange={(next) => {
          if (!next) setLinkFor(null)
        }}
        title={
          linkFor
            ? `Link ${linkFor.firstName} ${linkFor.lastName} to a student`
            : 'Link guardian'
        }
        description="Marking this guardian primary clears the flag from any other guardian of the same student."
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
            key: 'relationCode',
            label: 'Relation',
            kind: 'select',
            options: RELATION_OPTIONS,
          },
          { key: 'isPrimary', label: 'Primary guardian', kind: 'checkbox' },
          {
            key: 'isEmergencyContact',
            label: 'Emergency contact',
            kind: 'checkbox',
          },
          { key: 'isFeePayer', label: 'Fee payer', kind: 'checkbox' },
          { key: 'canPickup', label: 'Allowed to collect', kind: 'checkbox' },
          {
            key: 'receivesNotifications',
            label: 'Receives notifications',
            kind: 'checkbox',
          },
        ]}
        values={linkValues}
        onChange={setLinkValues}
        onSubmit={submitLink}
        isPending={linkGuardian.isPending}
        error={linkError}
        submitLabel="Link"
      />
    </SchoolCrudScreen>
  )
}

// --- Student documents ------------------------------------------------------

type StudentDocumentRow = NonNullable<
  ReturnType<typeof useStudentDocuments>['data']
>[number]

const DOCUMENT_TYPE_OPTIONS = [
  { value: 'birth_certificate', label: 'Birth certificate' },
  { value: 'national_id', label: 'National ID' },
  { value: 'passport', label: 'Passport' },
  { value: 'transfer_certificate', label: 'Transfer certificate' },
  { value: 'report_card', label: 'Previous report card' },
  { value: 'vaccination', label: 'Vaccination record' },
  { value: 'photo', label: 'Photograph' },
  { value: 'other', label: 'Other' },
]

export function StudentDocumentsScreen() {
  const [studentId, setStudentId] = React.useState('')
  const [documentType, setDocumentType] = React.useState('')
  const [verified, setVerified] = React.useState('')
  const students = useStudents({}, { take: 200 })
  const query = useStudentDocuments(
    {
      studentId: studentId || undefined,
      documentType: documentType || undefined,
      isVerified: verified === '' ? undefined : verified === 'yes',
    },
    { take: 200 },
  )
  const { addDocument, verifyDocument, deleteDocument } = useStudentMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [addOpen, setAddOpen] = React.useState(false)
  const [addError, setAddError] = React.useState<string | null>(null)
  const [addValues, setAddValues] = React.useState({
    studentId: '',
    documentType: 'birth_certificate',
    documentName: '',
    documentNumber: null as string | null,
    filePath: null as string | null,
    issuedOn: null as string | null,
    expiresAt: null as string | null,
    isConfidential: false,
  })

  const rows = query.data ?? []
  const studentRows = students.data?.rows ?? []

  const studentLabel = (id: string) => {
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const decide = (id: string, isVerified: boolean) => {
    void verifyDocument
      .mutateAsync({ id, isVerified })
      .then(() =>
        notifySuccess(
          isVerified ? 'Document verified' : 'Verification cleared',
        ),
      )
      .catch((caught: unknown) => notifyError(errorMessage(caught)))
  }

  const submitAdd = async () => {
    setAddError(null)
    try {
      await addDocument.mutateAsync({
        input: {
          ...addValues,
          issuedOn: addValues.issuedOn ? new Date(addValues.issuedOn) : null,
          expiresAt: addValues.expiresAt ? new Date(addValues.expiresAt) : null,
        },
      })
      notifySuccess('Document added')
      setAddOpen(false)
    } catch (caught) {
      setAddError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<StudentDocumentRow>> = [
    {
      id: 'student',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    { id: 'name', header: 'Document', cell: (row) => row.documentName },
    { id: 'type', header: 'Type', cell: (row) => row.documentType },
    {
      id: 'number',
      header: 'Number',
      cell: (row) => row.documentNumber ?? '—',
      defaultHidden: true,
    },
    {
      id: 'issued',
      header: 'Issued',
      cell: (row) => formatDate(row.issuedOn),
      defaultHidden: true,
    },
    {
      id: 'expires',
      header: 'Expires',
      cell: (row) => formatDate(row.expiresAt),
    },
    {
      id: 'confidential',
      header: 'Confidential',
      cell: (row) => (row.isConfidential ? 'Yes' : 'No'),
    },
    {
      id: 'verified',
      header: 'Verified',
      cell: (row) => (
        <StatusBadge code={row.isVerified ? 'approved' : 'pending'} />
      ),
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage ? (
          <div className="flex justify-end gap-1.5">
            {row.isVerified ? (
              <Button
                size="xs"
                variant="outline"
                onClick={() => decide(row.id, false)}
              >
                Unverify
              </Button>
            ) : (
              <Button size="xs" onClick={() => decide(row.id, true)}>
                Verify
              </Button>
            )}
            <Button
              size="xs"
              variant="destructive"
              onClick={() => {
                void deleteDocument
                  .mutateAsync({ id: row.id })
                  .then(() => notifySuccess('Document removed'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Remove
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Students"
      title="The document vault."
      description="Certificates, IDs, and medical records per student. Confidential items are flagged so only staff with student rights should open them."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setAddValues((current) => ({
                ...current,
                studentId: studentId || (studentRows.at(0)?.id ?? ''),
              }))
              setAddError(null)
              setAddOpen(true)
            }}
          >
            Add document
          </Button>
        ) : null
      }
      panelTitle="Documents"
      panelDescription="Filter by verification state to work the queue."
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
            value={documentType}
            onChange={setDocumentType}
            options={DOCUMENT_TYPE_OPTIONS}
            allLabel="All types"
          />
          <SelectFilter
            label="Verified"
            value={verified}
            onChange={setVerified}
            options={[
              { value: 'yes', label: 'Verified' },
              { value: 'no', label: 'Not verified' },
            ]}
            allLabel="Any"
          />
        </>
      }
      metrics={[
        {
          label: 'Documents',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Awaiting check',
          value: String(rows.filter((row) => !row.isVerified).length),
          hint: 'Unverified uploads',
          tone: 'accent',
        },
        {
          label: 'Confidential',
          value: String(rows.filter((row) => row.isConfidential).length),
          hint: 'Restricted items',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No documents"
      emptyDescription="Add a document against a student to see it here."
      exportFileName="school-student-documents"
    >
      <RecordDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        title="Add student document"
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
            key: 'documentType',
            label: 'Type',
            kind: 'select',
            required: true,
            options: DOCUMENT_TYPE_OPTIONS,
          },
          {
            key: 'documentName',
            label: 'Document name',
            kind: 'text',
            required: true,
          },
          { key: 'documentNumber', label: 'Document number', kind: 'text' },
          {
            key: 'filePath',
            label: 'File path',
            kind: 'text',
            hint: 'Path in the document store.',
          },
          { key: 'issuedOn', label: 'Issued on', kind: 'date' },
          { key: 'expiresAt', label: 'Expires on', kind: 'date' },
          {
            key: 'isConfidential',
            label: 'Confidential',
            kind: 'checkbox',
          },
        ]}
        values={addValues}
        onChange={setAddValues}
        onSubmit={submitAdd}
        isPending={addDocument.isPending}
        error={addError}
        submitLabel="Add"
      />
    </SchoolListScreen>
  )
}

// --- Transfers + withdrawals ------------------------------------------------

type TransferRow = NonNullable<ReturnType<typeof useTransfers>['data']>[number]

export function StudentTransfersScreen() {
  const reference = useSchoolReferenceData()
  const [statusCode, setStatusCode] = React.useState('')
  const query = useTransfers({ statusCode: statusCode || undefined })
  const students = useStudents({ statusCode: 'active' }, { take: 200 })
  const { requestTransfer, approveTransfer, rejectTransfer } =
    useStudentMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [requestOpen, setRequestOpen] = React.useState(false)
  const [requestError, setRequestError] = React.useState<string | null>(null)
  const [requestValues, setRequestValues] = React.useState({
    studentId: '',
    transferType: 'internal' as 'internal' | 'campus' | 'external',
    toCampusId: null as string | null,
    toClassId: null as string | null,
    toSectionId: null as string | null,
    externalSchoolName: null as string | null,
    effectiveOn: new Date().toISOString().slice(0, 10),
    reason: null as string | null,
  })

  const rows = query.data ?? []
  const studentRows = students.data?.rows ?? []
  const campuses = reference.data?.campuses ?? []
  const classes = reference.data?.classes ?? []
  const sections = reference.data?.sections ?? []

  const studentLabel = (id: string) => {
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const submitRequest = async () => {
    setRequestError(null)
    try {
      await requestTransfer.mutateAsync({
        input: {
          ...requestValues,
          effectiveOn: new Date(requestValues.effectiveOn),
        },
      })
      notifySuccess('Transfer requested')
      setRequestOpen(false)
    } catch (caught) {
      setRequestError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<TransferRow>> = [
    {
      id: 'student',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    { id: 'type', header: 'Type', cell: (row) => row.transferType },
    {
      id: 'from',
      header: 'From',
      cell: (row) =>
        nameById(sections, row.fromSectionId, (section) => section.name),
    },
    {
      id: 'to',
      header: 'To',
      cell: (row) =>
        row.transferType === 'external'
          ? (row.externalSchoolName ?? 'External school')
          : nameById(sections, row.toSectionId, (section) => section.name),
    },
    {
      id: 'effective',
      header: 'Effective',
      cell: (row) => formatDate(row.effectiveOn),
      sortValue: (row) => formatDate(row.effectiveOn),
    },
    {
      id: 'reason',
      header: 'Reason',
      cell: (row) => row.reason ?? '—',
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
        canManage && row.statusCode === 'pending' ? (
          <div className="flex justify-end gap-1.5">
            <Button
              size="xs"
              onClick={() => {
                void approveTransfer
                  .mutateAsync({ id: row.id })
                  .then(() => notifySuccess('Transfer applied'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Approve
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => {
                const reason = window.prompt('Reason for rejection', '')
                if (reason === null || reason.trim().length < 3) return
                void rejectTransfer
                  .mutateAsync({ id: row.id, reason })
                  .then(() => notifySuccess('Transfer rejected'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Reject
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Students"
      title="Transfers and withdrawals."
      description="An internal move needs a free seat in the destination section. Approving applies the move: it shifts the seat, updates the enrolment, and journals the status change."
      viewPermissions={VIEW}
      actions={
        canManage ? (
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
            Request transfer
          </Button>
        ) : null
      }
      panelTitle="Transfer requests"
      panelDescription="Pending requests can be approved or rejected."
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
          label: 'Awaiting approval',
          value: String(
            rows.filter((row) => row.statusCode === 'pending').length,
          ),
          hint: 'Needs a decision',
          tone: 'accent',
        },
        {
          label: 'Leaving the school',
          value: String(
            rows.filter((row) => row.transferType === 'external').length,
          ),
          hint: 'External transfers',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No transfer requests"
      emptyDescription="Raise a request to move or withdraw a student."
      exportFileName="school-transfers"
    >
      <WorkspacePanel
        eyebrow="Capacity"
        title="Destination seats"
        description="Free seats per section — an internal transfer is rejected when the target is full."
      >
        {sections.length === 0 ? (
          <WorkspaceEmptyState
            title="No sections configured"
            description="Create classes and sections in School Setup first."
          />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {sections.map((section) => {
              const free =
                section.capacity === null
                  ? null
                  : section.capacity - section.enrolledCount
              return (
                <div
                  key={section.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-sm"
                >
                  <span className="font-medium">{section.name}</span>
                  <span
                    className={
                      free !== null && free <= 0
                        ? 'text-xs text-destructive'
                        : 'text-xs text-muted-foreground'
                    }
                  >
                    {section.enrolledCount}
                    {section.capacity === null
                      ? ' enrolled'
                      : ` / ${section.capacity} · ${free} free`}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </WorkspacePanel>

      <RecordDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        title="Request transfer"
        description="Choose 'external' to withdraw the student from the school."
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
            key: 'transferType',
            label: 'Transfer type',
            kind: 'select',
            options: [
              { value: 'internal', label: 'Internal (section)' },
              { value: 'campus', label: 'Between campuses' },
              { value: 'external', label: 'External (leaving)' },
            ],
          },
          {
            key: 'effectiveOn',
            label: 'Effective on',
            kind: 'date',
            required: true,
          },
          {
            key: 'toCampusId',
            label: 'To campus',
            kind: 'select',
            options: toOptions(campuses, (campus) => campus.name),
          },
          {
            key: 'toClassId',
            label: 'To class',
            kind: 'select',
            options: toOptions(classes, (klass) => klass.name),
          },
          {
            key: 'toSectionId',
            label: 'To section',
            kind: 'select',
            options: toOptions(
              sections.filter(
                (section) =>
                  !requestValues.toClassId ||
                  section.classId === requestValues.toClassId,
              ),
              (section) => section.name,
            ),
          },
          {
            key: 'externalSchoolName',
            label: 'Receiving school',
            kind: 'text',
            hint: 'External transfers only.',
          },
          { key: 'reason', label: 'Reason', kind: 'textarea', span: 2 },
        ]}
        values={requestValues}
        onChange={setRequestValues}
        onSubmit={submitRequest}
        isPending={requestTransfer.isPending}
        error={requestError}
        submitLabel="Request"
      />
    </SchoolListScreen>
  )
}
