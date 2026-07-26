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
import { Input } from '#/components/ui/input'
import { usePermissions } from '#/features/auth/use-permissions'
import {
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
  formatPercent,
  nameById,
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import {
  useExam,
  useExamMutations,
  useExamScoreSheet,
  useExams,
  usePromotionResults,
  useReportCard,
  useReportCards,
} from '#/features/school/use-school-academics'
import {
  useSchoolStaff,
  useStudents,
} from '#/features/school/use-school-people'
import {
  useGradingScales,
  useSchoolReferenceData,
} from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Exams and grades: the exam register with its subject schedule, the grade-entry
// score sheet, result publishing, report cards, and promotion decisions.

const EXAMS_MANAGE = ['school.exams.manage']
const GRADES_ENTER = ['school.grades.enter']
const GRADES_PUBLISH = ['school.grades.publish']

const EXAM_TYPE_OPTIONS = [
  { value: 'midterm', label: 'Midterm' },
  { value: 'final', label: 'Final' },
  { value: 'unit', label: 'Unit test' },
  { value: 'mock', label: 'Mock' },
  { value: 'entrance', label: 'Entrance' },
  { value: 'other', label: 'Other' },
]

// --- Exam register ----------------------------------------------------------

type ExamRow = NonNullable<ReturnType<typeof useExams>['data']>[number]

type ExamValues = {
  campusId: string
  academicYearId: string
  termId: string | null
  gradeLevelId: string | null
  code: string
  name: string
  examType: 'midterm' | 'final' | 'unit' | 'mock' | 'entrance' | 'other'
  gradingScaleId: string | null
  weightPercent: number
  startDate: string
  endDate: string
  instructions: string | null
}

export function ExamsScreen() {
  const reference = useSchoolReferenceData()
  const scales = useGradingScales()
  const [statusCode, setStatusCode] = React.useState('')
  const [examType, setExamType] = React.useState('')
  const query = useExams({
    statusCode: statusCode || undefined,
    examType: examType || undefined,
  })
  const { createExam, updateExam, deleteExam } = useExamMutations()
  const [subjectsFor, setSubjectsFor] = React.useState<string | null>(null)

  const rows = query.data ?? []
  const campuses = reference.data?.campuses ?? []
  const years = reference.data?.academicYears ?? []
  const terms = reference.data?.terms ?? []
  const grades = reference.data?.gradeLevels ?? []
  const scaleRows = scales.data ?? []
  const currentYearId =
    years.find((year) => year.isCurrent)?.id ?? years.at(0)?.id ?? ''

  const columns: Array<DataTableColumn<ExamRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Exam',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    { id: 'type', header: 'Type', cell: (row) => row.examType },
    {
      id: 'grade',
      header: 'Grade',
      cell: (row) => nameById(grades, row.gradeLevelId, (grade) => grade.name),
    },
    {
      id: 'window',
      header: 'Window',
      cell: (row) =>
        `${formatDate(row.startDate)} → ${formatDate(row.endDate)}`,
      sortValue: (row) => formatDate(row.startDate),
    },
    {
      id: 'weight',
      header: 'Weight',
      align: 'end',
      cell: (row) => `${row.weightPercent}%`,
    },
    {
      id: 'published',
      header: 'Results',
      cell: (row) => (
        <StatusBadge
          code={row.resultsPublished ? 'published' : row.statusCode}
        />
      ),
    },
    {
      id: 'subjects',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) => (
        <Button
          size="xs"
          variant="outline"
          onClick={() => setSubjectsFor(row.id)}
        >
          Schedule
        </Button>
      ),
    },
  ]

  const fields: Array<FormFieldSpec<ExamValues>> = [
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
      key: 'gradeLevelId',
      label: 'Grade level',
      kind: 'select',
      options: toOptions(grades, (grade) => grade.name),
      hint: 'Leave blank for a whole-school exam.',
    },
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'examType',
      label: 'Type',
      kind: 'select',
      options: EXAM_TYPE_OPTIONS,
    },
    {
      key: 'gradingScaleId',
      label: 'Grading scale',
      kind: 'select',
      options: toOptions(scaleRows, (scale) => scale.name),
      hint: 'Defaults to the tenant default scale.',
    },
    {
      key: 'weightPercent',
      label: 'Weight (%)',
      kind: 'number',
      min: 0,
      max: 100,
    },
    { key: 'startDate', label: 'Starts', kind: 'date', required: true },
    { key: 'endDate', label: 'Ends', kind: 'date', required: true },
    { key: 'instructions', label: 'Instructions', kind: 'textarea', span: 2 },
  ]

  return (
    <SchoolCrudScreen<ExamRow, ExamValues>
      eyebrow="Exams"
      title="The exam register."
      description="Create the exam, schedule its subjects, then enter marks. Once results are published the exam becomes read-only — reopening is deliberate, not incidental."
      entityLabel="exam"
      viewPermissions={EXAMS_MANAGE}
      managePermissions={EXAMS_MANAGE}
      panelTitle="Exams"
      panelDescription="Open Schedule to add the subject papers."
      toolbar={
        <>
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'published', label: 'Published' },
            ]}
            allLabel="All statuses"
          />
          <SelectFilter
            label="Type"
            value={examType}
            onChange={setExamType}
            options={EXAM_TYPE_OPTIONS}
            allLabel="All types"
          />
        </>
      }
      metrics={[
        {
          label: 'Exams',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Published',
          value: String(rows.filter((row) => row.resultsPublished).length),
          hint: 'Results released',
          tone: 'accent',
        },
        {
          label: 'In progress',
          value: String(rows.filter((row) => !row.resultsPublished).length),
          hint: 'Still editable',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-exams"
      fields={fields}
      emptyValues={{
        campusId: campuses.at(0)?.id ?? '',
        academicYearId: currentYearId,
        termId: terms.find((term) => term.isCurrent)?.id ?? null,
        gradeLevelId: null,
        code: '',
        name: '',
        examType: 'final',
        gradingScaleId: scaleRows.find((scale) => scale.isDefault)?.id ?? null,
        weightPercent: 100,
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
        instructions: null,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        academicYearId: row.academicYearId,
        termId: row.termId,
        gradeLevelId: row.gradeLevelId,
        code: row.code,
        name: row.name,
        examType: row.examType as ExamValues['examType'],
        gradingScaleId: row.gradingScaleId,
        weightPercent: Number(row.weightPercent),
        startDate: toDateInputValue(row.startDate),
        endDate: toDateInputValue(row.endDate),
        instructions: row.instructions,
      })}
      onCreate={(values) =>
        createExam.mutateAsync({
          input: {
            ...values,
            startDate: new Date(values.startDate),
            endDate: new Date(values.endDate),
          },
        })
      }
      onUpdate={(id, values) =>
        updateExam.mutateAsync({
          id,
          input: {
            ...values,
            startDate: new Date(values.startDate),
            endDate: new Date(values.endDate),
          },
        })
      }
      onDelete={(row) => deleteExam.mutateAsync({ id: row.id })}
      isSaving={createExam.isPending || updateExam.isPending}
    >
      <ExamScheduleDialog
        examId={subjectsFor}
        onClose={() => setSubjectsFor(null)}
      />
    </SchoolCrudScreen>
  )
}

// --- Exam subject schedule --------------------------------------------------

type ExamSubjectValues = {
  subjectId: string
  sectionId: string | null
  roomId: string | null
  examDate: string | null
  startTime: string | null
  endTime: string | null
  maxMark: number
  passMark: number
  weightPercent: number
  invigilatorStaffId: string | null
}

function ExamScheduleDialog({
  examId,
  onClose,
}: {
  examId: string | null
  onClose: () => void
}) {
  const detail = useExam(examId)
  const reference = useSchoolReferenceData()
  const staff = useSchoolStaff({ isTeaching: true }, { take: 300 })
  const { addExamSubject, updateExamSubject, deleteExamSubject } =
    useExamMutations()
  const { can } = usePermissions()
  const canManage = can(EXAMS_MANAGE)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState<ExamSubjectValues>({
    subjectId: '',
    sectionId: null,
    roomId: null,
    examDate: null,
    startTime: null,
    endTime: null,
    maxMark: 100,
    passMark: 50,
    weightPercent: 100,
    invigilatorStaffId: null,
  })

  const exam = detail.data?.exam
  const examSubjects = detail.data?.examSubjects ?? []
  const subjects = detail.data?.subjects ?? []
  const sections = detail.data?.sections ?? []
  const rooms = reference.data?.rooms ?? []
  const invigilators = staff.data?.rows ?? []
  const isPublished = exam?.resultsPublished ?? false

  const submit = async () => {
    if (!examId) return
    setError(null)
    try {
      const payload = {
        ...values,
        examDate: values.examDate ? new Date(values.examDate) : null,
      }
      if (editingId) {
        await updateExamSubject.mutateAsync({ id: editingId, input: payload })
        notifySuccess('Paper updated')
      } else {
        await addExamSubject.mutateAsync({ input: { ...payload, examId } })
        notifySuccess('Paper scheduled')
      }
      setFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      open={examId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{exam?.name ?? 'Exam schedule'}</DialogTitle>
          <DialogDescription>
            {isPublished
              ? 'Results are published — the schedule is read-only.'
              : 'One paper per subject and section. Marks are entered against a paper.'}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading schedule…</p>
        ) : (
          <>
            {canManage && !isPublished ? (
              <div className="flex justify-end">
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingId(null)
                    setError(null)
                    setValues({
                      subjectId: subjects.at(0)?.id ?? '',
                      sectionId: sections.at(0)?.id ?? null,
                      roomId: null,
                      examDate: toDateInputValue(exam?.startDate),
                      startTime: null,
                      endTime: null,
                      maxMark: 100,
                      passMark: 50,
                      weightPercent: 100,
                      invigilatorStaffId: null,
                    })
                    setFormOpen(true)
                  }}
                >
                  Schedule paper
                </Button>
              </div>
            ) : null}

            {examSubjects.length === 0 ? (
              <WorkspaceEmptyState
                title="No papers scheduled"
                description="Add a subject paper before marks can be entered."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-2">Subject</th>
                      <th className="py-2">Section</th>
                      <th className="py-2">Date</th>
                      <th className="py-2">Time</th>
                      <th className="py-2 text-right">Max</th>
                      <th className="py-2">Marks</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {examSubjects.map((paper) => (
                      <tr key={paper.id} className="border-b border-border/60">
                        <td className="py-2 font-medium">
                          {nameById(
                            subjects,
                            paper.subjectId,
                            (subject) => subject.name,
                          )}
                        </td>
                        <td className="py-2">
                          {nameById(
                            sections,
                            paper.sectionId,
                            (section) => section.name,
                          )}
                        </td>
                        <td className="py-2">{formatDate(paper.examDate)}</td>
                        <td className="py-2">
                          {paper.startTime && paper.endTime
                            ? `${paper.startTime}–${paper.endTime}`
                            : '—'}
                        </td>
                        <td className="py-2 text-right">
                          {Number(paper.maxMark)}
                        </td>
                        <td className="py-2">
                          <StatusBadge
                            code={paper.marksEntered ? 'marked' : 'pending'}
                          />
                        </td>
                        <td className="py-2 text-right">
                          {canManage && !isPublished ? (
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  setEditingId(paper.id)
                                  setError(null)
                                  setValues({
                                    subjectId: paper.subjectId,
                                    sectionId: paper.sectionId,
                                    roomId: paper.roomId,
                                    examDate: toDateInputValue(paper.examDate),
                                    startTime: paper.startTime,
                                    endTime: paper.endTime,
                                    maxMark: Number(paper.maxMark),
                                    passMark: Number(paper.passMark),
                                    weightPercent: Number(paper.weightPercent),
                                    invigilatorStaffId:
                                      paper.invigilatorStaffId,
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
                                  void deleteExamSubject
                                    .mutateAsync({ id: paper.id })
                                    .then(() => notifySuccess('Paper removed'))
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
          </>
        )}

        <RecordDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          title={editingId ? 'Edit paper' : 'Schedule paper'}
          fields={[
            {
              key: 'subjectId',
              label: 'Subject',
              kind: 'select',
              required: true,
              options: toOptions(subjects, (subject) => subject.name),
            },
            {
              key: 'sectionId',
              label: 'Section',
              kind: 'select',
              options: toOptions(sections, (section) => section.name),
              hint: 'A paper must name a section before marks can be entered.',
            },
            { key: 'examDate', label: 'Date', kind: 'date' },
            {
              key: 'roomId',
              label: 'Room',
              kind: 'select',
              options: toOptions(rooms, (room) => room.name),
            },
            { key: 'startTime', label: 'Start time', kind: 'time' },
            { key: 'endTime', label: 'End time', kind: 'time' },
            { key: 'maxMark', label: 'Maximum mark', kind: 'number', min: 1 },
            { key: 'passMark', label: 'Pass mark', kind: 'number', min: 0 },
            {
              key: 'weightPercent',
              label: 'Weight (%)',
              kind: 'number',
              min: 0,
              max: 100,
            },
            {
              key: 'invigilatorStaffId',
              label: 'Invigilator',
              kind: 'select',
              options: invigilators.map((row) => ({
                value: row.id,
                label: `${row.firstName} ${row.lastName}`,
              })),
            },
          ]}
          values={values}
          onChange={setValues}
          onSubmit={submit}
          isPending={addExamSubject.isPending || updateExamSubject.isPending}
          error={error}
          submitLabel={editingId ? 'Save' : 'Schedule'}
        />
      </DialogContent>
    </Dialog>
  )
}

// --- Grade entry ------------------------------------------------------------

type GradeDraft = {
  obtainedMark: number | null
  isAbsent: boolean
  isExempt: boolean
  remark: string | null
}
type GradeDrafts = Record<string, GradeDraft | undefined>

export function GradeEntryScreen() {
  const exams = useExams({})
  const [examId, setExamId] = React.useState('')
  const detail = useExam(examId || null)
  const [examSubjectId, setExamSubjectId] = React.useState('')
  const sheet = useExamScoreSheet(examSubjectId || null)
  const { saveGrades } = useExamMutations()
  const { can } = usePermissions()
  const canEnter = can(GRADES_ENTER)

  const [drafts, setDrafts] = React.useState<GradeDrafts>({})
  const [error, setError] = React.useState<string | null>(null)

  const examRows = exams.data ?? []
  const papers = detail.data?.examSubjects ?? []
  const subjects = detail.data?.subjects ?? []
  const sections = detail.data?.sections ?? []
  const roster = sheet.data?.roster ?? []
  const paper = sheet.data?.examSubject
  const isLocked = sheet.data?.isLocked ?? false
  const maxMark = paper ? Number(paper.maxMark) : 100
  const passMark = paper ? Number(paper.passMark) : 50

  React.useEffect(() => {
    if (!sheet.data) return
    const seeded: GradeDrafts = {}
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
        isExempt: entry?.isExempt ?? false,
        remark: entry?.remark ?? null,
      }
    }
    setDrafts(seeded)
  }, [sheet.data])

  const save = async () => {
    if (!examSubjectId) return
    setError(null)
    try {
      await saveGrades.mutateAsync({
        id: examSubjectId,
        input: {
          rows: roster.map((student) => ({
            studentId: student.id,
            obtainedMark: drafts[student.id]?.obtainedMark ?? null,
            isAbsent: drafts[student.id]?.isAbsent ?? false,
            isExempt: drafts[student.id]?.isExempt ?? false,
            remark: drafts[student.id]?.remark ?? null,
          })),
        },
      })
      notifySuccess('Marks saved')
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const marked = roster.filter(
    (student) => drafts[student.id]?.obtainedMark !== null,
  ).length
  const passing = roster.filter((student) => {
    const mark = drafts[student.id]?.obtainedMark
    return mark !== null && mark !== undefined && mark >= passMark
  }).length

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="Exams"
      title="Enter the marks."
      description="Pick an exam, then a paper. Marks outside 0 to the paper maximum are rejected, and the grade label plus GPA are derived from the exam's grading scale — never typed in."
      viewPermissions={GRADES_ENTER}
      metrics={[
        {
          label: 'On the sheet',
          value: examSubjectId ? formatNumber(roster.length) : '—',
          hint: 'Students in the section',
          tone: 'red',
        },
        {
          label: 'Marked',
          value: examSubjectId ? formatNumber(marked) : '—',
          hint: `${formatNumber(roster.length - marked)} still blank`,
          tone: 'accent',
        },
        {
          label: 'Passing',
          value: examSubjectId ? formatNumber(passing) : '—',
          hint: `Pass mark ${passMark}`,
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Select"
        title="Choose the paper"
        description="Only papers tied to a section can be marked."
      >
        <FilterBarRow>
          <SelectFilter
            label="Exam"
            value={examId}
            onChange={(value) => {
              setExamId(value)
              setExamSubjectId('')
            }}
            options={examRows.map((row) => ({
              value: row.id,
              label: `${row.code} — ${row.name}`,
            }))}
            allLabel="Choose an exam"
          />
          <SelectFilter
            label="Paper"
            value={examSubjectId}
            onChange={setExamSubjectId}
            options={papers
              .filter((row) => row.sectionId)
              .map((row) => ({
                value: row.id,
                label: `${nameById(subjects, row.subjectId, (subject) => subject.name)} · ${nameById(
                  sections,
                  row.sectionId,
                  (section) => section.name,
                )}`,
              }))}
            allLabel="Choose a paper"
          />
        </FilterBarRow>

        {isLocked ? (
          <p className="rounded-lg border border-amber-300/50 bg-amber-500/10 px-3 py-2 text-xs">
            Results for this exam are published, so the sheet is read-only.
            Reopen the exam to change marks.
          </p>
        ) : null}
      </WorkspacePanel>

      {examSubjectId ? (
        <WorkspacePanel
          eyebrow="Score sheet"
          title={
            paper
              ? nameById(subjects, paper.subjectId, (subject) => subject.name)
              : 'Score sheet'
          }
          description={`Out of ${maxMark}. Absent scores zero; exempt is excluded from the average.`}
        >
          {sheet.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading roster…</p>
          ) : roster.length === 0 ? (
            <WorkspaceEmptyState
              title="No students in this section"
              description="Enrol students before entering marks."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-2">Student</th>
                      <th className="py-2">Mark</th>
                      <th className="py-2">Absent</th>
                      <th className="py-2">Exempt</th>
                      <th className="py-2">Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map((student) => {
                      const draft = drafts[student.id]
                      const mark = draft?.obtainedMark
                      const failing =
                        mark !== null && mark !== undefined && mark < passMark

                      return (
                        <tr
                          key={student.id}
                          className="border-b border-border/60"
                        >
                          <td className="py-2">
                            <span className="font-medium">
                              {student.firstName} {student.lastName}
                            </span>
                            <span className="ml-2 font-mono text-xs text-muted-foreground">
                              {student.studentCode}
                            </span>
                          </td>
                          <td className="py-2">
                            <Input
                              type="number"
                              min={0}
                              max={maxMark}
                              className={`w-24 ${failing ? 'border-destructive/50' : ''}`}
                              disabled={
                                !canEnter ||
                                isLocked ||
                                draft?.isAbsent ||
                                draft?.isExempt
                              }
                              value={draft?.obtainedMark ?? ''}
                              onChange={(event) =>
                                setDrafts((current) => ({
                                  ...current,
                                  [student.id]: {
                                    ...(current[student.id] ?? {
                                      isAbsent: false,
                                      isExempt: false,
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
                              disabled={!canEnter || isLocked}
                              checked={draft?.isAbsent ?? false}
                              onChange={(event) =>
                                setDrafts((current) => ({
                                  ...current,
                                  [student.id]: {
                                    ...(current[student.id] ?? {
                                      obtainedMark: null,
                                      isExempt: false,
                                      remark: null,
                                    }),
                                    isAbsent: event.target.checked,
                                  },
                                }))
                              }
                            />
                          </td>
                          <td className="py-2">
                            <input
                              type="checkbox"
                              disabled={!canEnter || isLocked}
                              checked={draft?.isExempt ?? false}
                              onChange={(event) =>
                                setDrafts((current) => ({
                                  ...current,
                                  [student.id]: {
                                    ...(current[student.id] ?? {
                                      obtainedMark: null,
                                      isAbsent: false,
                                      remark: null,
                                    }),
                                    isExempt: event.target.checked,
                                  },
                                }))
                              }
                            />
                          </td>
                          <td className="py-2">
                            <Input
                              className="min-w-40"
                              disabled={!canEnter || isLocked}
                              value={draft?.remark ?? ''}
                              onChange={(event) =>
                                setDrafts((current) => ({
                                  ...current,
                                  [student.id]: {
                                    ...(current[student.id] ?? {
                                      obtainedMark: null,
                                      isAbsent: false,
                                      isExempt: false,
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
                <p className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </p>
              ) : null}

              {canEnter && !isLocked ? (
                <div className="mt-4 flex justify-end">
                  <Button
                    onClick={() => void save()}
                    disabled={saveGrades.isPending}
                  >
                    {saveGrades.isPending ? 'Saving…' : 'Save marks'}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </WorkspacePanel>
      ) : null}
    </SchoolScreen>
  )
}

// --- Results + publishing ---------------------------------------------------

export function ExamResultsScreen() {
  const exams = useExams({})
  const reference = useSchoolReferenceData()
  const [examId, setExamId] = React.useState('')
  const [sectionId, setSectionId] = React.useState('')
  const detail = useExam(examId || null)
  const cards = useReportCards({
    examId: examId || undefined,
    sectionId: sectionId || undefined,
  })
  const { generateReportCards, publishResults } = useExamMutations()
  const { can } = usePermissions()
  const canPublish = can(GRADES_PUBLISH)

  const examRows = exams.data ?? []
  const sections = reference.data?.sections ?? []
  const papers = detail.data?.examSubjects ?? []
  const exam = detail.data?.exam
  const cardRows = cards.data ?? []
  const unmarked = papers.filter((paper) => !paper.marksEntered)

  const averages = cardRows.map((card) => Number(card.averagePercent))
  const meanAverage =
    averages.length === 0
      ? null
      : Math.round(
          (averages.reduce((total, value) => total + value, 0) /
            averages.length) *
            10,
        ) / 10

  const bandSeries = Object.entries(
    cardRows.reduce<Record<string, number | undefined>>((accumulator, card) => {
      const label = card.gradeLabel ?? 'Ungraded'
      return { ...accumulator, [label]: (accumulator[label] ?? 0) + 1 }
    }, {}),
  ).map(([grade, count]) => ({ grade, count: count ?? 0 }))

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="Exams"
      title="Generate and publish results."
      description="Report cards are built from the stored marks plus the attendance window — never typed. Publishing needs every paper marked and at least one card generated, and it releases the whole cohort in one transaction."
      viewPermissions={GRADES_PUBLISH}
      metrics={[
        {
          label: 'Report cards',
          value: cards.isLoading ? '—' : formatNumber(cardRows.length),
          hint: 'Generated for this exam',
          tone: 'red',
        },
        {
          label: 'Cohort average',
          value: meanAverage === null ? '—' : formatPercent(meanAverage),
          hint: 'Mean of the averages',
          tone: 'accent',
        },
        {
          label: 'Papers unmarked',
          value: formatNumber(unmarked.length),
          hint: 'Blocks publishing',
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Select"
        title="Choose the exam"
        description="Generate report cards, then publish."
      >
        <FilterBarRow>
          <SelectFilter
            label="Exam"
            value={examId}
            onChange={setExamId}
            options={examRows.map((row) => ({
              value: row.id,
              label: `${row.code} — ${row.name}`,
            }))}
            allLabel="Choose an exam"
          />
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="All sections"
          />
        </FilterBarRow>

        {examId && canPublish ? (
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                void generateReportCards
                  .mutateAsync({
                    input: { examId, sectionId: sectionId || undefined },
                  })
                  .then((result) =>
                    notifySuccess(
                      `${result.generated} report card(s) generated`,
                    ),
                  )
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
              disabled={generateReportCards.isPending}
            >
              {generateReportCards.isPending
                ? 'Generating…'
                : 'Generate report cards'}
            </Button>
            <Button
              variant="outline"
              disabled={
                publishResults.isPending ||
                exam?.resultsPublished ||
                cardRows.length === 0 ||
                unmarked.length > 0
              }
              onClick={() => {
                void publishResults
                  .mutateAsync({ id: examId })
                  .then((result) =>
                    notifySuccess(
                      `Published ${result.publishedCards} report card(s)`,
                    ),
                  )
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              {exam?.resultsPublished ? 'Already published' : 'Publish results'}
            </Button>
          </div>
        ) : null}

        {unmarked.length > 0 ? (
          <p className="mt-3 rounded-lg border border-amber-300/50 bg-amber-500/10 px-3 py-2 text-xs">
            {unmarked.length} paper(s) still have no marks. Publishing is
            blocked until every paper is marked.
          </p>
        ) : null}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Distribution"
        title="Grade spread"
        description="How the cohort landed across the grading bands."
      >
        {bandSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="Nothing to chart"
            description="Generate report cards to see the distribution."
          />
        ) : (
          <SimpleBarChart
            data={bandSeries}
            xKey="grade"
            series={[{ key: 'count', label: 'Students' }]}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Papers"
        title="Mark-entry progress"
        description="Every paper must be marked before results can be released."
      >
        {papers.length === 0 ? (
          <WorkspaceEmptyState
            title="No papers scheduled"
            description="Schedule the exam's subject papers first."
          />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {papers.map((paper) => (
              <div
                key={paper.id}
                className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-sm"
              >
                <span>
                  {nameById(
                    detail.data?.subjects ?? [],
                    paper.subjectId,
                    (subject) => subject.name,
                  )}
                </span>
                <StatusBadge code={paper.marksEntered ? 'marked' : 'pending'} />
              </div>
            ))}
          </div>
        )}
      </WorkspacePanel>
    </SchoolScreen>
  )
}

// --- Report cards -----------------------------------------------------------

type ReportCardRow = NonNullable<
  ReturnType<typeof useReportCards>['data']
>[number]

export function ReportCardsScreen() {
  const reference = useSchoolReferenceData()
  const students = useStudents({}, { take: 300 })
  const [sectionId, setSectionId] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('')
  const query = useReportCards({
    sectionId: sectionId || undefined,
    statusCode: statusCode || undefined,
  })
  const [detailFor, setDetailFor] = React.useState<string | null>(null)

  const rows = query.data ?? []
  const sections = reference.data?.sections ?? []
  const studentRows = students.data?.rows ?? []

  const studentLabel = (id: string) => {
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const columns: Array<DataTableColumn<ReportCardRow>> = [
    {
      id: 'number',
      header: 'Card',
      cell: (row) => (
        <span className="font-mono text-xs">{row.cardNumber}</span>
      ),
    },
    {
      id: 'student',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => (
        <button
          type="button"
          className="text-left font-medium underline-offset-2 hover:underline"
          onClick={() => setDetailFor(row.id)}
        >
          {studentLabel(row.studentId)}
        </button>
      ),
    },
    {
      id: 'section',
      header: 'Section',
      cell: (row) =>
        nameById(sections, row.sectionId, (section) => section.name),
    },
    {
      id: 'average',
      header: 'Average',
      align: 'end',
      cell: (row) => formatPercent(Number(row.averagePercent)),
      sortValue: (row) => Number(row.averagePercent),
    },
    {
      id: 'grade',
      header: 'Grade',
      cell: (row) => row.gradeLabel ?? '—',
    },
    {
      id: 'gpa',
      header: 'GPA',
      align: 'end',
      cell: (row) => (row.gpa === null ? '—' : Number(row.gpa)),
    },
    {
      id: 'rank',
      header: 'Rank',
      align: 'end',
      cell: (row) => row.rankInSection ?? '—',
      sortValue: (row) => row.rankInSection ?? 9999,
    },
    {
      id: 'subjects',
      header: 'Passed / failed',
      cell: (row) => `${row.subjectsPassed} / ${row.subjectsFailed}`,
    },
    {
      id: 'attendance',
      header: 'Attendance',
      align: 'end',
      cell: (row) =>
        row.attendancePercent === null
          ? '—'
          : formatPercent(Number(row.attendancePercent)),
    },
    {
      id: 'result',
      header: 'Result',
      cell: (row) => <StatusBadge code={row.resultCode ?? row.statusCode} />,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Exams"
      title="Report cards."
      description="Rank is dense within the section, so students on the same average share a position. Click a name to read the full card with its per-subject lines."
      viewPermissions={GRADES_PUBLISH}
      panelTitle="Report cards"
      panelDescription="Generated cards across every exam."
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
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'published', label: 'Published' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Cards',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Passing',
          value: String(rows.filter((row) => row.resultCode === 'pass').length),
          hint: 'Cleared every subject',
          tone: 'accent',
        },
        {
          label: 'Published',
          value: String(
            rows.filter((row) => row.statusCode === 'published').length,
          ),
          hint: 'Visible to parents',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No report cards"
      emptyDescription="Generate them from the results screen."
      exportFileName="school-report-cards"
    >
      <ReportCardDialog
        reportCardId={detailFor}
        onClose={() => setDetailFor(null)}
      />
    </SchoolListScreen>
  )
}

function ReportCardDialog({
  reportCardId,
  onClose,
}: {
  reportCardId: string | null
  onClose: () => void
}) {
  const detail = useReportCard(reportCardId)
  const { saveRemarks } = useExamMutations()
  const { can } = usePermissions()
  const [remarks, setRemarks] = React.useState({
    teacherRemark: null as string | null,
    principalRemark: null as string | null,
  })
  const [error, setError] = React.useState<string | null>(null)

  const card = detail.data?.reportCard
  const lines = detail.data?.lines ?? []
  const student = detail.data?.student
  const isPublished = card?.statusCode === 'published'

  React.useEffect(() => {
    if (!detail.data) return
    setRemarks({
      teacherRemark: detail.data.reportCard.teacherRemark,
      principalRemark: detail.data.reportCard.principalRemark,
    })
  }, [detail.data])

  const save = async () => {
    if (!reportCardId) return
    setError(null)
    try {
      await saveRemarks.mutateAsync({ id: reportCardId, input: remarks })
      notifySuccess('Remarks saved')
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      open={reportCardId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {student
              ? `${student.firstName} ${student.lastName}`
              : 'Report card'}
          </DialogTitle>
          <DialogDescription>
            {card
              ? `${card.cardNumber} · ${isPublished ? 'published' : 'draft'}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading card…</p>
        ) : card ? (
          <div className="space-y-4">
            <KpiRow>
              <StatCard
                label="Average"
                value={formatPercent(Number(card.averagePercent))}
                hint={card.gradeLabel ?? 'Ungraded'}
                tone={card.resultCode === 'pass' ? 'success' : 'danger'}
              />
              <StatCard
                label="Rank in section"
                value={card.rankInSection ?? '—'}
                hint="Dense ranking"
              />
              <StatCard
                label="Subjects"
                value={`${card.subjectsPassed} / ${card.subjectsPassed + card.subjectsFailed}`}
                hint="Passed of counted"
              />
              <StatCard
                label="Attendance"
                value={
                  card.attendancePercent === null
                    ? '—'
                    : formatPercent(Number(card.attendancePercent))
                }
                hint={`${card.daysPresent ?? 0} present · ${card.daysAbsent ?? 0} absent`}
              />
            </KpiRow>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2">Subject</th>
                    <th className="py-2 text-right">Obtained</th>
                    <th className="py-2 text-right">Max</th>
                    <th className="py-2 text-right">%</th>
                    <th className="py-2">Grade</th>
                    <th className="py-2">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => (
                    <tr key={line.id} className="border-b border-border/60">
                      <td className="py-2 font-medium">{line.subjectName}</td>
                      <td className="py-2 text-right">
                        {Number(line.obtainedMark)}
                      </td>
                      <td className="py-2 text-right">
                        {Number(line.maxMark)}
                      </td>
                      <td className="py-2 text-right">
                        {formatPercent(Number(line.percentage))}
                      </td>
                      <td className="py-2">{line.gradeLabel ?? '—'}</td>
                      <td className="py-2">
                        <StatusBadge
                          code={line.isPassing ? 'approved' : 'failed'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  Teacher remark
                </span>
                <Input
                  disabled={isPublished || !can(GRADES_ENTER)}
                  value={remarks.teacherRemark ?? ''}
                  onChange={(event) =>
                    setRemarks((current) => ({
                      ...current,
                      teacherRemark: event.target.value || null,
                    }))
                  }
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  Principal remark
                </span>
                <Input
                  disabled={isPublished || !can(GRADES_PUBLISH)}
                  value={remarks.principalRemark ?? ''}
                  onChange={(event) =>
                    setRemarks((current) => ({
                      ...current,
                      principalRemark: event.target.value || null,
                    }))
                  }
                />
              </label>
            </div>

            {error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              {!isPublished && can(GRADES_ENTER) ? (
                <Button
                  onClick={() => void save()}
                  disabled={saveRemarks.isPending}
                >
                  {saveRemarks.isPending ? 'Saving…' : 'Save remarks'}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

// --- Promotion --------------------------------------------------------------

type PromotionRow = NonNullable<
  ReturnType<typeof usePromotionResults>['data']
>[number]

export function PromotionScreen() {
  const reference = useSchoolReferenceData()
  const students = useStudents({}, { take: 300 })
  const [decisionCode, setDecisionCode] = React.useState('')
  const [fromSectionId, setFromSectionId] = React.useState('')
  const query = usePromotionResults({
    decisionCode: decisionCode || undefined,
    fromSectionId: fromSectionId || undefined,
  })
  const { evaluatePromotions, overridePromotion } = useExamMutations()
  const { can } = usePermissions()
  const canPublish = can(GRADES_PUBLISH)

  const [overrideFor, setOverrideFor] = React.useState<PromotionRow | null>(
    null,
  )
  const [overrideError, setOverrideError] = React.useState<string | null>(null)
  const [overrideValues, setOverrideValues] = React.useState({
    decisionCode: 'promoted' as
      | 'promoted'
      | 'promoted_conditional'
      | 'retained'
      | 'pending',
    toGradeLevelId: null as string | null,
    toSectionId: null as string | null,
    overrideReason: '',
  })

  const rows = query.data ?? []
  const grades = reference.data?.gradeLevels ?? []
  const sections = reference.data?.sections ?? []
  const studentRows = students.data?.rows ?? []

  const studentLabel = (id: string) => {
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const countOf = (code: string) =>
    rows.filter((row) => row.decisionCode === code).length

  const submitOverride = async () => {
    if (!overrideFor) return
    setOverrideError(null)
    try {
      await overridePromotion.mutateAsync({
        id: overrideFor.id,
        input: overrideValues,
      })
      notifySuccess('Decision overridden')
      setOverrideFor(null)
    } catch (caught) {
      setOverrideError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<PromotionRow>> = [
    {
      id: 'student',
      header: 'Student',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    {
      id: 'from',
      header: 'From grade',
      cell: (row) =>
        nameById(grades, row.fromGradeLevelId, (grade) => grade.name),
    },
    {
      id: 'to',
      header: 'To grade',
      cell: (row) =>
        nameById(grades, row.toGradeLevelId, (grade) => grade.name),
    },
    {
      id: 'average',
      header: 'Average',
      align: 'end',
      cell: (row) =>
        row.averagePercent === null
          ? '—'
          : formatPercent(Number(row.averagePercent)),
      sortValue: (row) => Number(row.averagePercent ?? 0),
    },
    {
      id: 'attendance',
      header: 'Attendance',
      align: 'end',
      cell: (row) =>
        row.attendancePercent === null
          ? '—'
          : formatPercent(Number(row.attendancePercent)),
    },
    {
      id: 'failed',
      header: 'Failed',
      align: 'end',
      cell: (row) => row.subjectsFailed,
    },
    {
      id: 'decision',
      header: 'Decision',
      cell: (row) => <StatusBadge code={row.decisionCode} />,
    },
    {
      id: 'override',
      header: 'Overridden',
      cell: (row) =>
        row.isOverridden ? (
          <span title={row.overrideReason ?? undefined}>Yes</span>
        ) : (
          'No'
        ),
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canPublish ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setOverrideValues({
                decisionCode:
                  row.decisionCode as (typeof overrideValues)['decisionCode'],
                toGradeLevelId: row.toGradeLevelId,
                toSectionId: row.toSectionId,
                overrideReason: '',
              })
              setOverrideError(null)
              setOverrideFor(row)
            }}
          >
            Override
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Exams"
      title="Promotion decisions."
      description="Each student is judged against the promotion rule for their grade: minimum average, minimum attendance, and how many subjects may be failed. A conditional pass always needs a human sign-off, and every override is journalled with its reason."
      viewPermissions={GRADES_PUBLISH}
      actions={
        canPublish ? (
          <Button
            onClick={() => {
              void evaluatePromotions
                .mutateAsync({
                  input: { sectionId: fromSectionId || undefined },
                })
                .then((result) =>
                  notifySuccess(`${result.evaluated} student(s) evaluated`),
                )
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
            disabled={evaluatePromotions.isPending}
          >
            {evaluatePromotions.isPending ? 'Evaluating…' : 'Evaluate cohort'}
          </Button>
        ) : null
      }
      panelTitle="Decisions"
      panelDescription="Proposed by the promotion engine; override where the school decides otherwise."
      toolbar={
        <>
          <SelectFilter
            label="Decision"
            value={decisionCode}
            onChange={setDecisionCode}
            options={[
              { value: 'promoted', label: 'Promoted' },
              { value: 'promoted_conditional', label: 'Conditional' },
              { value: 'retained', label: 'Retained' },
              { value: 'pending', label: 'Pending' },
            ]}
            allLabel="All decisions"
          />
          <SelectFilter
            label="Section"
            value={fromSectionId}
            onChange={setFromSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="All sections"
          />
        </>
      }
      metrics={[
        {
          label: 'Promoted',
          value: query.isLoading ? '—' : formatNumber(countOf('promoted')),
          hint: 'Met every criterion',
          tone: 'red',
        },
        {
          label: 'Conditional',
          value: formatNumber(countOf('promoted_conditional')),
          hint: 'Needs sign-off',
          tone: 'accent',
        },
        {
          label: 'Retained',
          value: formatNumber(countOf('retained')),
          hint: `${formatNumber(countOf('pending'))} still pending`,
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No promotion decisions"
      emptyDescription="Run the evaluation once results are published."
      exportFileName="school-promotions"
    >
      <RecordDialog
        open={overrideFor !== null}
        onOpenChange={(next) => {
          if (!next) setOverrideFor(null)
        }}
        title={
          overrideFor
            ? `Override — ${studentLabel(overrideFor.studentId)}`
            : 'Override decision'
        }
        description="The reason is stored on the record and shown in the audit trail."
        fields={[
          {
            key: 'decisionCode',
            label: 'Decision',
            kind: 'select',
            required: true,
            options: [
              { value: 'promoted', label: 'Promoted' },
              {
                value: 'promoted_conditional',
                label: 'Promoted (conditional)',
              },
              { value: 'retained', label: 'Retained' },
              { value: 'pending', label: 'Pending' },
            ],
          },
          {
            key: 'toGradeLevelId',
            label: 'To grade',
            kind: 'select',
            options: toOptions(grades, (grade) => grade.name),
          },
          {
            key: 'toSectionId',
            label: 'To section',
            kind: 'select',
            options: toOptions(sections, (section) => section.name),
          },
          {
            key: 'overrideReason',
            label: 'Reason',
            kind: 'textarea',
            required: true,
            span: 2,
            hint: 'At least three characters.',
          },
        ]}
        values={overrideValues}
        onChange={setOverrideValues}
        onSubmit={submitOverride}
        isPending={overridePromotion.isPending}
        error={overrideError}
        submitLabel="Override"
      />
    </SchoolListScreen>
  )
}
