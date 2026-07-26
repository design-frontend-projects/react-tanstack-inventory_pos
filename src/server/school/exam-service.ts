import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import * as academicsRepo from '#/server/repos/school-academics-repo'
import * as admissionsRepo from '#/server/repos/school-admissions-repo'
import * as configRepo from '#/server/repos/school-config-repo'
import * as examRepo from '#/server/repos/school-exam-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import { computeAttendancePercent } from '#/server/school/attendance-service'
import {
  aggregateSubjects,
  gradeSubject,
  rankByAverage,
} from '#/server/school/grading-engine'
import type {
  GradingScaleConfig,
  SubjectMark,
} from '#/server/school/grading-engine'
import { decidePromotion } from '#/server/school/promotion-engine'
import type { PromotionRuleConfig } from '#/server/school/promotion-engine'
import {
  serializeRecord,
  serializeRecords,
  toNumber,
} from '#/server/school/school-dto'
import {
  assertFound,
  requireTeachingScope,
  resolveActingStaffId,
  resolveSchoolScope,
  schoolAudit,
} from '#/server/school/school-guards'
import type { CurrentUserContext } from '#/types/auth'

// Exams, grade entry, report cards, result publishing, and promotion decisions.
//
// Business rules enforced here:
//   - teachers may only enter marks for their assigned section/subject
//   - marks must fall inside 0..maxMark and are rejected once results are
//     published (the exam is then read-only)
//   - report cards are generated from grade entries + attendance, never typed in
//   - publishing snapshots the grade rows and stamps the exam
//   - promotion decisions come from the configured rule; overrides are journalled

// Loads a grading scale plus its bands into the engine's config shape.
async function loadGradingScale(
  tenantId: string,
  scaleId: string | null,
): Promise<GradingScaleConfig> {
  const scale = scaleId
    ? await configRepo.findGradingScaleById(tenantId, scaleId)
    : await configRepo.findDefaultGradingScale(tenantId)

  if (!scale) {
    throw new ValidationError(
      'No grading scale is configured. Open School Setup → Grading Rules.',
    )
  }

  const bands = await configRepo.listGradingBands(tenantId, scale.id)

  return {
    passMark: toNumber(scale.passMark),
    decimalPlaces: scale.decimalPlaces,
    roundingMode: scale.roundingMode as GradingScaleConfig['roundingMode'],
    bands: bands.map((band) => ({
      gradeLabel: band.gradeLabel,
      minPercent: toNumber(band.minPercent),
      maxPercent: toNumber(band.maxPercent),
      gpaPoint: band.gpaPoint === null ? null : toNumber(band.gpaPoint),
      isPassing: band.isPassing,
      remark: band.remark,
    })),
  }
}

// --- Exams ------------------------------------------------------------------

export async function listExams(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    academicYearId?: string
    termId?: string
    gradeLevelId?: string
    statusCode?: string
    examType?: string
  } = {},
) {
  return serializeRecords(await examRepo.listExams(tenantId, filters))
}

export async function getExam(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const exam = assertFound(
    await examRepo.findExamById(tenantId, id),
    'Exam not found.',
  )
  const [examSubjects, subjects, sections] = await Promise.all([
    examRepo.listExamSubjects(tenantId, { examId: id }),
    setupRepo.listSubjects(tenantId),
    setupRepo.listSections(tenantId),
  ])

  return {
    exam: serializeRecord(exam),
    examSubjects: serializeRecords(examSubjects),
    subjects: serializeRecords(subjects),
    sections: serializeRecords(sections),
  }
}

export async function createExam(
  context: CurrentUserContext,
  tenantId: string,
  input: examRepo.ExamWriteInput,
) {
  if (input.endDate < input.startDate) {
    throw new ValidationError('Exam end date must not precede the start date.')
  }

  const scope = await resolveSchoolScope(tenantId, {
    academicYearId: input.academicYearId,
    termId: input.termId ?? undefined,
    campusId: input.campusId,
  })

  const exam = await examRepo.createExam(
    tenantId,
    { ...input, campusId: input.campusId || scope.campusId },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.exams.manage',
    'school_exam',
    exam.id,
    {
      code: exam.code,
    },
  )
  return serializeRecord(exam)
}

export async function updateExam(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<examRepo.ExamWriteInput> & { statusCode?: string },
) {
  const existing = assertFound(
    await examRepo.findExamById(tenantId, id),
    'Exam not found.',
  )
  if (existing.resultsPublished) {
    throw new ConflictError('Published exams are read-only.')
  }

  const exam = assertFound(
    await examRepo.updateExam(tenantId, id, input, context.profileId),
    'Exam not found.',
  )
  return serializeRecord(exam)
}

export async function deleteExam(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await examRepo.softDeleteExam(tenantId, id, context.profileId)
  if (!removed) {
    throw new ConflictError('Only an unpublished exam can be deleted.')
  }
  return { id }
}

export async function addExamSubject(
  context: CurrentUserContext,
  tenantId: string,
  input: examRepo.ExamSubjectWriteInput,
) {
  const exam = assertFound(
    await examRepo.findExamById(tenantId, input.examId),
    'Exam not found.',
  )
  if (exam.resultsPublished) {
    throw new ConflictError('Published exams are read-only.')
  }
  assertFound(
    await setupRepo.findSubjectById(tenantId, input.subjectId),
    'Subject not found.',
  )

  const examSubject = await examRepo.createExamSubject(
    tenantId,
    input,
    context.profileId,
  )
  return serializeRecord(examSubject)
}

export async function updateExamSubject(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<examRepo.ExamSubjectWriteInput> & { statusCode?: string },
) {
  const updated = assertFound(
    await examRepo.updateExamSubject(tenantId, id, input, context.profileId),
    'Exam subject not found.',
  )
  return serializeRecord(updated)
}

export async function deleteExamSubject(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const existing = assertFound(
    await examRepo.findExamSubjectById(tenantId, id),
    'Exam subject not found.',
  )
  if (existing.marksEntered) {
    throw new ConflictError('Marks have already been entered for this subject.')
  }

  await examRepo.softDeleteExamSubject(tenantId, id, context.profileId)
  return { id }
}

// --- Grade entry ------------------------------------------------------------

export interface GradeEntryRow {
  studentId: string
  obtainedMark?: number | null
  isAbsent?: boolean
  isExempt?: boolean
  remark?: string | null
}

// Score sheet for one exam subject: the roster plus any marks already entered.
export async function getExamScoreSheet(
  context: CurrentUserContext,
  tenantId: string,
  examSubjectId: string,
) {
  const examSubject = assertFound(
    await examRepo.findExamSubjectById(tenantId, examSubjectId),
    'Exam subject not found.',
  )
  if (!examSubject.sectionId) {
    throw new ValidationError(
      'This exam subject is not tied to a section; assign one first.',
    )
  }

  await requireTeachingScope(context, tenantId, {
    sectionId: examSubject.sectionId,
    subjectId: examSubject.subjectId,
    capability: 'grades',
  })

  const [roster, entries, exam] = await Promise.all([
    studentRepo.listStudentsBySection(tenantId, examSubject.sectionId),
    examRepo.listGradeEntries(tenantId, { examSubjectId }),
    examRepo.findExamById(tenantId, examSubject.examId),
  ])

  return {
    examSubject: serializeRecord(examSubject),
    exam: exam ? serializeRecord(exam) : null,
    roster: serializeRecords(roster),
    entries: serializeRecords(entries),
    isLocked: exam?.resultsPublished ?? false,
  }
}

// Bulk-saves a score sheet. Each mark is validated, graded against the exam's
// scale, and written in one transaction so a partial sheet is never persisted.
export async function saveExamGrades(
  context: CurrentUserContext,
  tenantId: string,
  examSubjectId: string,
  rows: Array<GradeEntryRow>,
) {
  const examSubject = assertFound(
    await examRepo.findExamSubjectById(tenantId, examSubjectId),
    'Exam subject not found.',
  )
  if (!examSubject.sectionId) {
    throw new ValidationError('This exam subject is not tied to a section.')
  }

  const exam = assertFound(
    await examRepo.findExamById(tenantId, examSubject.examId),
    'Exam not found.',
  )
  if (exam.resultsPublished) {
    throw new ConflictError(
      'Results are already published; reopen the exam to change marks.',
    )
  }

  await requireTeachingScope(context, tenantId, {
    sectionId: examSubject.sectionId,
    subjectId: examSubject.subjectId,
    capability: 'grades',
  })

  const scale = await loadGradingScale(tenantId, exam.gradingScaleId)
  const maxMark = toNumber(examSubject.maxMark)
  const staffId = await resolveActingStaffId(context, tenantId)

  for (const row of rows) {
    if (row.obtainedMark === null || row.obtainedMark === undefined) continue
    if (row.obtainedMark < 0 || row.obtainedMark > maxMark) {
      throw new ValidationError(
        `Mark ${row.obtainedMark} is outside the valid range 0–${maxMark}.`,
      )
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const row of rows) {
      const graded = gradeSubject(
        {
          subjectId: examSubject.subjectId,
          subjectName: '',
          maxMark,
          obtainedMark: row.obtainedMark ?? null,
          weightPercent: toNumber(examSubject.weightPercent),
          isAbsent: row.isAbsent,
          isExempt: row.isExempt,
        },
        scale,
      )

      await examRepo.upsertGradeEntryForExamSubject(
        tenantId,
        {
          examSubjectId,
          academicYearId: exam.academicYearId,
          termId: exam.termId,
          studentId: row.studentId,
          sectionId: examSubject.sectionId as string,
          subjectId: examSubject.subjectId,
          sourceType: 'exam',
          maxMark,
          obtainedMark: row.obtainedMark ?? null,
          percentage: graded.percentage,
          gradeLabel: graded.gradeLabel,
          gpaPoint: graded.gpaPoint,
          weightPercent: toNumber(examSubject.weightPercent),
          isPassing: graded.isPassing,
          isAbsent: row.isAbsent ?? false,
          isExempt: row.isExempt ?? false,
          statusCode: 'entered',
          remark: row.remark ?? null,
          enteredByStaffId: staffId,
        },
        context.profileId,
        tx,
      )
    }

    await examRepo.updateExamSubject(
      tenantId,
      examSubjectId,
      { marksEntered: true, statusCode: 'marked' },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.grades.enter',
    'school_exam_subject',
    examSubjectId,
    { entered: rows.length, examId: exam.id },
  )

  return { examSubjectId, saved: rows.length }
}

// Continuous-assessment marks (assignments, quizzes) share the grade-entry table
// but hang off an assessment rather than an exam subject.
export async function saveAssessmentGrades(
  context: CurrentUserContext,
  tenantId: string,
  assessmentId: string,
  rows: Array<GradeEntryRow>,
) {
  const assessment = assertFound(
    await academicsRepo.findAssessmentById(tenantId, assessmentId),
    'Assessment not found.',
  )
  await requireTeachingScope(context, tenantId, {
    sectionId: assessment.sectionId,
    subjectId: assessment.subjectId,
    capability: 'grades',
  })

  const scale = await loadGradingScale(tenantId, null)
  const maxMark = toNumber(assessment.maxMark)
  const staffId = await resolveActingStaffId(context, tenantId)

  for (const row of rows) {
    if (row.obtainedMark === null || row.obtainedMark === undefined) continue
    if (row.obtainedMark < 0 || row.obtainedMark > maxMark) {
      throw new ValidationError(
        `Mark ${row.obtainedMark} is outside the valid range 0–${maxMark}.`,
      )
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const row of rows) {
      const graded = gradeSubject(
        {
          subjectId: assessment.subjectId,
          subjectName: '',
          maxMark,
          obtainedMark: row.obtainedMark ?? null,
          weightPercent: toNumber(assessment.weightPercent),
          isAbsent: row.isAbsent,
          isExempt: row.isExempt,
        },
        scale,
      )

      await examRepo.upsertGradeEntryForAssessment(
        tenantId,
        {
          assessmentId,
          academicYearId: assessment.academicYearId,
          termId: assessment.termId,
          studentId: row.studentId,
          sectionId: assessment.sectionId,
          subjectId: assessment.subjectId,
          sourceType: 'assessment',
          maxMark,
          obtainedMark: row.obtainedMark ?? null,
          percentage: graded.percentage,
          gradeLabel: graded.gradeLabel,
          gpaPoint: graded.gpaPoint,
          weightPercent: toNumber(assessment.weightPercent),
          isPassing: graded.isPassing,
          isAbsent: row.isAbsent ?? false,
          isExempt: row.isExempt ?? false,
          statusCode: 'entered',
          remark: row.remark ?? null,
          enteredByStaffId: staffId,
        },
        context.profileId,
        tx,
      )
    }

    await academicsRepo.updateAssessment(
      tenantId,
      assessmentId,
      { marksEntered: true, statusCode: 'marked' },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.grades.enter',
    'school_assessment',
    assessmentId,
    { entered: rows.length },
  )
  return { assessmentId, saved: rows.length }
}

export async function getAssessmentScoreSheet(
  context: CurrentUserContext,
  tenantId: string,
  assessmentId: string,
) {
  const assessment = assertFound(
    await academicsRepo.findAssessmentById(tenantId, assessmentId),
    'Assessment not found.',
  )
  await requireTeachingScope(context, tenantId, {
    sectionId: assessment.sectionId,
    subjectId: assessment.subjectId,
    capability: 'grades',
  })

  const [roster, entries] = await Promise.all([
    studentRepo.listStudentsBySection(tenantId, assessment.sectionId),
    examRepo.listGradeEntries(tenantId, { assessmentId }),
  ])

  return {
    assessment: serializeRecord(assessment),
    roster: serializeRecords(roster),
    entries: serializeRecords(entries),
  }
}

// --- Report cards -----------------------------------------------------------

// Builds (or rebuilds) a report card per student in the exam's sections from the
// stored grade entries plus the attendance window, then ranks the cohort.
export async function generateReportCards(
  context: CurrentUserContext,
  tenantId: string,
  examId: string,
  options: { sectionId?: string } = {},
) {
  const exam = assertFound(
    await examRepo.findExamById(tenantId, examId),
    'Exam not found.',
  )
  const year = assertFound(
    await setupRepo.findAcademicYearById(tenantId, exam.academicYearId),
    'Academic year not found.',
  )

  const examSubjects = await examRepo.listExamSubjects(tenantId, {
    examId,
    ...(options.sectionId ? { sectionId: options.sectionId } : {}),
  })
  if (examSubjects.length === 0) {
    throw new ValidationError('This exam has no scheduled subjects.')
  }

  const [scale, subjects, entries] = await Promise.all([
    loadGradingScale(tenantId, exam.gradingScaleId),
    setupRepo.listSubjects(tenantId, {}, prisma),
    examRepo.listGradeEntriesByExamSubjectIds(
      tenantId,
      examSubjects.map((row) => row.id),
    ),
  ])

  const subjectNameById = new Map(
    subjects.map((subject) => [subject.id, subject.name]),
  )
  const entriesByStudent = new Map<string, typeof entries>()
  for (const entry of entries) {
    const bucket = entriesByStudent.get(entry.studentId) ?? []
    bucket.push(entry)
    entriesByStudent.set(entry.studentId, bucket)
  }

  const generated: Array<{ id: string; averagePercent: number }> = []

  for (const [studentId, studentEntries] of entriesByStudent) {
    const marks: Array<SubjectMark> = studentEntries.map((entry) => ({
      subjectId: entry.subjectId,
      subjectName: subjectNameById.get(entry.subjectId) ?? 'Subject',
      maxMark: toNumber(entry.maxMark),
      obtainedMark:
        entry.obtainedMark === null ? null : toNumber(entry.obtainedMark),
      weightPercent: toNumber(entry.weightPercent),
      isAbsent: entry.isAbsent,
      isExempt: entry.isExempt,
    }))

    const aggregate = aggregateSubjects(marks, scale)
    const attendance = await computeAttendancePercent(
      tenantId,
      studentId,
      year.startDate,
      year.endDate,
    )
    const enrollment = await admissionsRepo.findCurrentEnrollment(
      tenantId,
      studentId,
    )
    const sectionId = enrollment?.sectionId ?? studentEntries[0].sectionId

    const card = await prisma.$transaction(async (tx) => {
      const cardNumber = await nextDocumentNumber(tx, {
        tenantId,
        documentType: 'SCHOOL_REPORT_CARD',
      })

      const saved = await examRepo.upsertReportCard(
        tenantId,
        {
          academicYearId: exam.academicYearId,
          termId: exam.termId,
          examId,
          studentId,
          enrollmentId: enrollment?.id ?? null,
          sectionId,
          cardNumber,
          gradingScaleId: exam.gradingScaleId,
          totalMax: aggregate.totalMax,
          totalObtained: aggregate.totalObtained,
          averagePercent: aggregate.averagePercent,
          gpa: aggregate.gpa,
          gradeLabel: aggregate.gradeLabel,
          subjectsPassed: aggregate.subjectsPassed,
          subjectsFailed: aggregate.subjectsFailed,
          attendancePercent: attendance.percent,
          daysPresent: attendance.daysPresent,
          daysAbsent: attendance.daysAbsent,
          resultCode: aggregate.isPassing ? 'pass' : 'fail',
        },
        context.profileId,
        tx,
      )

      await examRepo.replaceReportCardLines(
        tenantId,
        saved.id,
        aggregate.subjects.map((subject, index) => ({
          reportCardId: saved.id,
          subjectId: subject.subjectId,
          subjectName: subject.subjectName,
          maxMark: subject.maxMark,
          obtainedMark: subject.obtainedMark ?? 0,
          percentage: subject.percentage,
          gradeLabel: subject.gradeLabel,
          gpaPoint: subject.gpaPoint,
          isPassing: subject.isPassing,
          displayOrder: index,
        })),
        tx,
      )

      return saved
    })

    generated.push({ id: card.id, averagePercent: aggregate.averagePercent })
  }

  // Rank within each section rather than across the whole exam.
  const cards = await examRepo.listReportCards(tenantId, { examId })
  const bySection = new Map<
    string,
    Array<{ id: string; averagePercent: number }>
  >()
  for (const card of cards) {
    const bucket = bySection.get(card.sectionId) ?? []
    bucket.push({ id: card.id, averagePercent: toNumber(card.averagePercent) })
    bySection.set(card.sectionId, bucket)
  }
  for (const bucket of bySection.values()) {
    await examRepo.setReportCardRanks(tenantId, rankByAverage(bucket))
  }

  await schoolAudit(
    context,
    tenantId,
    'school.grades.publish',
    'school_exam',
    examId,
    { reportCardsGenerated: generated.length },
  )

  return { examId, generated: generated.length }
}

export async function listReportCards(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    examId?: string
    sectionId?: string
    studentId?: string
    academicYearId?: string
    statusCode?: string
  } = {},
) {
  return serializeRecords(await examRepo.listReportCards(tenantId, filters))
}

export async function getReportCard(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const card = assertFound(
    await examRepo.findReportCardById(tenantId, id),
    'Report card not found.',
  )
  const [lines, student] = await Promise.all([
    examRepo.listReportCardLines(tenantId, id),
    studentRepo.findStudentById(tenantId, card.studentId),
  ])

  return {
    reportCard: serializeRecord(card),
    lines: serializeRecords(lines),
    student: student ? serializeRecord(student) : null,
  }
}

export async function saveReportCardRemarks(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: { teacherRemark?: string | null; principalRemark?: string | null },
) {
  const card = assertFound(
    await examRepo.findReportCardById(tenantId, id),
    'Report card not found.',
  )
  if (card.statusCode === 'published') {
    throw new ConflictError('Published report cards are read-only.')
  }

  const updated = await prisma.schoolReportCard.update({
    where: { id },
    data: { ...input, updatedBy: context.profileId },
  })
  return serializeRecord(updated)
}

// Publishing flips the exam, the grade rows, and every generated card in one
// transaction so parents never see a half-released result set.
export async function publishResults(
  context: CurrentUserContext,
  tenantId: string,
  examId: string,
) {
  const exam = assertFound(
    await examRepo.findExamById(tenantId, examId),
    'Exam not found.',
  )
  if (exam.resultsPublished) {
    throw new ConflictError('Results are already published.')
  }

  const [examSubjects, cards] = await Promise.all([
    examRepo.listExamSubjects(tenantId, { examId }),
    examRepo.listReportCards(tenantId, { examId }),
  ])
  if (cards.length === 0) {
    throw new ValidationError(
      'Generate report cards before publishing the results.',
    )
  }

  const unmarked = examSubjects.filter((row) => !row.marksEntered)
  if (unmarked.length > 0) {
    throw new ConflictError(
      `${unmarked.length} exam subject(s) still have no marks entered.`,
    )
  }

  await prisma.$transaction(async (tx) => {
    await examRepo.publishGradeEntries(
      tenantId,
      examSubjects.map((row) => row.id),
      context.profileId,
      tx,
    )
    await examRepo.publishReportCards(
      tenantId,
      cards.map((card) => card.id),
      context.profileId,
      tx,
    )
    await examRepo.updateExam(
      tenantId,
      examId,
      {
        statusCode: 'published',
        resultsPublished: true,
        publishedAt: new Date(),
        publishedByProfileId: context.profileId,
      },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.grades.publish',
    'school_exam',
    examId,
    { published: true, reportCards: cards.length },
  )

  return { examId, publishedCards: cards.length }
}

// --- Promotion --------------------------------------------------------------

// Evaluates every active student in a section (or the whole year) against the
// applicable promotion rule and stores the proposed decision for review.
export async function evaluatePromotions(
  context: CurrentUserContext,
  tenantId: string,
  input: { academicYearId?: string; sectionId?: string },
) {
  const scope = await resolveSchoolScope(tenantId, {
    academicYearId: input.academicYearId,
  })
  const year = assertFound(
    await setupRepo.findAcademicYearById(tenantId, scope.academicYearId),
    'Academic year not found.',
  )

  const enrollments = await admissionsRepo.listEnrollments(tenantId, {
    academicYearId: scope.academicYearId,
    statusCode: 'active',
    ...(input.sectionId ? { sectionId: input.sectionId } : {}),
  })
  if (enrollments.length === 0) {
    return { evaluated: 0, outcomes: [] }
  }

  const gradeLevels = await setupRepo.listGradeLevels(tenantId)
  const gradeById = new Map(gradeLevels.map((grade) => [grade.id, grade]))

  const outcomes: Array<{
    studentId: string
    decisionCode: string
    reasons: Array<string>
  }> = []

  for (const enrollment of enrollments) {
    const rule = await configRepo.findPromotionRuleForGrade(
      tenantId,
      enrollment.gradeLevelId,
    )
    const ruleConfig: PromotionRuleConfig = rule
      ? {
          minAveragePercent: toNumber(rule.minAveragePercent),
          minAttendancePercent: toNumber(rule.minAttendancePercent),
          maxFailedSubjects: rule.maxFailedSubjects,
          allowConditional: rule.allowConditional,
          requiresApproval: rule.requiresApproval,
        }
      : {
          minAveragePercent: 50,
          minAttendancePercent: 75,
          maxFailedSubjects: 2,
          allowConditional: true,
          requiresApproval: false,
        }

    // Year performance comes from the published report cards; the latest card
    // carries the cumulative average the school ranks on.
    const cards = await examRepo.listReportCards(tenantId, {
      studentId: enrollment.studentId,
      academicYearId: scope.academicYearId,
    })
    const latest = cards.at(0) ?? null
    const attendance = await computeAttendancePercent(
      tenantId,
      enrollment.studentId,
      year.startDate,
      year.endDate,
    )

    const outcome = decidePromotion(
      {
        studentId: enrollment.studentId,
        averagePercent: latest ? toNumber(latest.averagePercent) : null,
        attendancePercent: attendance.percent,
        subjectsFailed: latest?.subjectsFailed ?? 0,
      },
      ruleConfig,
    )

    const currentGrade = gradeById.get(enrollment.gradeLevelId)
    const nextGrade =
      currentGrade && outcome.decisionCode.startsWith('promoted')
        ? await setupRepo.findNextGradeLevel(tenantId, currentGrade.sequence)
        : null

    await examRepo.upsertPromotionResult(
      tenantId,
      {
        academicYearId: scope.academicYearId,
        studentId: enrollment.studentId,
        enrollmentId: enrollment.id,
        fromGradeLevelId: enrollment.gradeLevelId,
        toGradeLevelId: nextGrade?.id ?? null,
        fromSectionId: enrollment.sectionId,
        promotionRuleId: rule?.id ?? null,
        averagePercent: latest ? toNumber(latest.averagePercent) : null,
        attendancePercent: attendance.percent,
        subjectsFailed: latest?.subjectsFailed ?? 0,
        decisionCode: outcome.decisionCode,
      },
      context.profileId,
    )

    outcomes.push({
      studentId: enrollment.studentId,
      decisionCode: outcome.decisionCode,
      reasons: outcome.reasons,
    })
  }

  await schoolAudit(
    context,
    tenantId,
    'school.grades.publish',
    'school_promotion_result',
    scope.academicYearId,
    { evaluated: outcomes.length },
  )

  return { evaluated: outcomes.length, outcomes }
}

export async function listPromotionResults(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    academicYearId?: string
    decisionCode?: string
    fromSectionId?: string
  } = {},
) {
  return serializeRecords(
    await examRepo.listPromotionResults(tenantId, filters),
  )
}

export async function overridePromotion(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: {
    decisionCode: string
    toGradeLevelId?: string | null
    toSectionId?: string | null
    overrideReason: string
  },
) {
  const updated = assertFound(
    await examRepo.updatePromotionResult(
      tenantId,
      id,
      {
        decisionCode: input.decisionCode,
        toGradeLevelId: input.toGradeLevelId ?? null,
        toSectionId: input.toSectionId ?? null,
        isOverridden: true,
        overrideReason: input.overrideReason,
        decidedByProfileId: context.profileId,
        decidedAt: new Date(),
      },
      context.profileId,
    ),
    'Promotion result not found.',
  )

  await schoolAudit(
    context,
    tenantId,
    'school.grades.publish',
    'school_promotion_result',
    id,
    { decisionCode: input.decisionCode, overridden: true },
  )
  return serializeRecord(updated)
}
