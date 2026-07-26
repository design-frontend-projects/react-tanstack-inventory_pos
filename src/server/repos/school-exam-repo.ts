import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for assessment results: exams and their scheduled
// subjects, individual grade entries, generated report cards (+ subject lines),
// and promotion results.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Exams ------------------------------------------------------------------

export interface ExamWriteInput {
  campusId: string
  academicYearId: string
  termId?: string | null
  gradeLevelId?: string | null
  code: string
  name: string
  examType?: string
  gradingScaleId?: string | null
  weightPercent?: string | number
  startDate: Date
  endDate: Date
  instructions?: string | null
}

export function listExams(
  tenantId: string,
  filters: {
    academicYearId?: string
    termId?: string
    gradeLevelId?: string
    statusCode?: string
    examType?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolExam.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.termId ? { termId: filters.termId } : {}),
      ...(filters.gradeLevelId ? { gradeLevelId: filters.gradeLevelId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.examType ? { examType: filters.examType } : {}),
    },
    orderBy: { startDate: 'desc' },
  })
}

export function findExamById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolExam.findFirst({ where: { id, ...alive(tenantId) } })
}

export function createExam(
  tenantId: string,
  input: ExamWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolExam.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateExam(
  tenantId: string,
  id: string,
  input: Partial<ExamWriteInput> & {
    statusCode?: string
    resultsPublished?: boolean
    publishedAt?: Date | null
    publishedByProfileId?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolExam.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findExamById(tenantId, id, client)
}

export async function softDeleteExam(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolExam.updateMany({
    where: { id, ...alive(tenantId), resultsPublished: false },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Exam subjects ----------------------------------------------------------

export interface ExamSubjectWriteInput {
  examId: string
  subjectId: string
  classId?: string | null
  sectionId?: string | null
  roomId?: string | null
  examDate?: Date | null
  startTime?: string | null
  endTime?: string | null
  maxMark?: string | number
  passMark?: string | number
  weightPercent?: string | number
  invigilatorStaffId?: string | null
}

export function listExamSubjects(
  tenantId: string,
  filters: { examId?: string; sectionId?: string; subjectId?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolExamSubject.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.examId ? { examId: filters.examId } : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
    },
    orderBy: [{ examDate: 'asc' }, { startTime: 'asc' }],
  })
}

export function findExamSubjectById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolExamSubject.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createExamSubject(
  tenantId: string,
  input: ExamSubjectWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolExamSubject.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateExamSubject(
  tenantId: string,
  id: string,
  input: Partial<ExamSubjectWriteInput> & {
    statusCode?: string
    marksEntered?: boolean
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolExamSubject.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findExamSubjectById(tenantId, id, client)
}

export async function softDeleteExamSubject(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolExamSubject.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Grade entries ----------------------------------------------------------

export interface GradeEntryWriteInput {
  academicYearId: string
  termId?: string | null
  studentId: string
  enrollmentId?: string | null
  sectionId: string
  subjectId: string
  examSubjectId?: string | null
  assessmentId?: string | null
  sourceType?: string
  maxMark: string | number
  obtainedMark?: string | number | null
  percentage?: string | number | null
  gradeLabel?: string | null
  gpaPoint?: string | number | null
  weightPercent?: string | number
  isPassing?: boolean | null
  isAbsent?: boolean
  isExempt?: boolean
  statusCode?: string
  remark?: string | null
  enteredByStaffId?: string | null
}

export function listGradeEntries(
  tenantId: string,
  filters: {
    studentId?: string
    sectionId?: string
    subjectId?: string
    examSubjectId?: string
    assessmentId?: string
    academicYearId?: string
    termId?: string
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeEntry.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.examSubjectId
        ? { examSubjectId: filters.examSubjectId }
        : {}),
      ...(filters.assessmentId ? { assessmentId: filters.assessmentId } : {}),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.termId ? { termId: filters.termId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    },
    orderBy: { enteredAt: 'desc' },
    take: 2000,
  })
}

// Every mark tied to a set of exam subjects — the report-card generator input.
// Callers resolve the exam's subject ids first so this stays a single query.
export function listGradeEntriesByExamSubjectIds(
  tenantId: string,
  examSubjectIds: Array<string>,
  studentId?: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeEntry.findMany({
    where: {
      ...alive(tenantId),
      examSubjectId: { in: examSubjectIds },
      ...(studentId ? { studentId } : {}),
    },
    orderBy: { subjectId: 'asc' },
    take: 5000,
  })
}

// `examSubjectId` / `assessmentId` are nullable columns, so the paired unique
// indexes are not usable as Prisma compound-unique lookups — resolve the row
// first. Both helpers must run inside the caller's grade-entry transaction.
async function upsertGradeEntry(
  tenantId: string,
  scope: { examSubjectId: string } | { assessmentId: string },
  input: GradeEntryWriteInput,
  actorId: string | null,
  client: PrismaClientLike,
) {
  const existing = await client.schoolGradeEntry.findFirst({
    where: { ...alive(tenantId), studentId: input.studentId, ...scope },
    select: { id: true },
  })

  if (!existing) {
    return client.schoolGradeEntry.create({
      data: { tenantId, ...input, ...scope, ...auditCreate(actorId) },
    })
  }

  return client.schoolGradeEntry.update({
    where: { id: existing.id },
    data: { ...definedOnly(input), enteredAt: new Date(), updatedBy: actorId },
  })
}

export function upsertGradeEntryForExamSubject(
  tenantId: string,
  input: GradeEntryWriteInput & { examSubjectId: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const { examSubjectId, ...rest } = input
  return upsertGradeEntry(tenantId, { examSubjectId }, rest, actorId, client)
}

export function upsertGradeEntryForAssessment(
  tenantId: string,
  input: GradeEntryWriteInput & { assessmentId: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const { assessmentId, ...rest } = input
  return upsertGradeEntry(tenantId, { assessmentId }, rest, actorId, client)
}

export function publishGradeEntries(
  tenantId: string,
  examSubjectIds: Array<string>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeEntry.updateMany({
    where: { ...alive(tenantId), examSubjectId: { in: examSubjectIds } },
    data: {
      statusCode: 'published',
      publishedAt: new Date(),
      updatedBy: actorId,
    },
  })
}

export function averagePercentBySubject(
  tenantId: string,
  academicYearId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeEntry.groupBy({
    by: ['subjectId'],
    where: { ...alive(tenantId), academicYearId, isAbsent: false },
    _avg: { percentage: true },
    _count: { _all: true },
  })
}

export function countGradesByLabel(
  tenantId: string,
  academicYearId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeEntry.groupBy({
    by: ['gradeLabel'],
    where: { ...alive(tenantId), academicYearId, gradeLabel: { not: null } },
    _count: { _all: true },
  })
}

// --- Report cards -----------------------------------------------------------

export interface ReportCardWriteInput {
  academicYearId: string
  termId?: string | null
  examId?: string | null
  studentId: string
  enrollmentId?: string | null
  sectionId: string
  cardNumber: string
  gradingScaleId?: string | null
  totalMax: string | number
  totalObtained: string | number
  averagePercent: string | number
  gpa?: string | number | null
  gradeLabel?: string | null
  subjectsPassed?: number
  subjectsFailed?: number
  attendancePercent?: string | number | null
  daysPresent?: number | null
  daysAbsent?: number | null
  resultCode?: string | null
  teacherRemark?: string | null
  principalRemark?: string | null
}

export interface ReportCardLineWriteInput {
  reportCardId: string
  subjectId: string
  subjectName: string
  maxMark: string | number
  obtainedMark: string | number
  percentage: string | number
  gradeLabel?: string | null
  gpaPoint?: string | number | null
  isPassing?: boolean
  teacherRemark?: string | null
  displayOrder?: number
}

export function listReportCards(
  tenantId: string,
  filters: {
    studentId?: string
    sectionId?: string
    examId?: string
    academicYearId?: string
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolReportCard.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.examId ? { examId: filters.examId } : {}),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    },
    orderBy: [{ averagePercent: 'desc' }],
    take: 1000,
  })
}

export function findReportCardById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolReportCard.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function listReportCardLines(
  tenantId: string,
  reportCardId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolReportCardLine.findMany({
    where: { tenantId, reportCardId },
    orderBy: { displayOrder: 'asc' },
  })
}

// `examId` is nullable so the (student, exam) pair cannot be used as a Prisma
// compound-unique lookup — resolve the existing row first, then create/update.
export async function upsertReportCard(
  tenantId: string,
  input: ReportCardWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const existing = await client.schoolReportCard.findFirst({
    where: {
      ...alive(tenantId),
      studentId: input.studentId,
      examId: input.examId ?? null,
      termId: input.termId ?? null,
    },
    select: { id: true },
  })

  if (!existing) {
    return client.schoolReportCard.create({
      data: { tenantId, ...input, ...auditCreate(actorId) },
    })
  }

  return client.schoolReportCard.update({
    where: { id: existing.id },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
}

export async function replaceReportCardLines(
  tenantId: string,
  reportCardId: string,
  lines: Array<ReportCardLineWriteInput>,
  client: PrismaClientLike = prisma,
) {
  await client.schoolReportCardLine.deleteMany({
    where: { tenantId, reportCardId },
  })

  if (lines.length === 0) {
    return { count: 0 }
  }

  return client.schoolReportCardLine.createMany({
    data: lines.map((line) => ({ tenantId, ...line })),
  })
}

export function setReportCardRanks(
  tenantId: string,
  ranks: Array<{ id: string; rankInSection: number }>,
  client: PrismaClientLike = prisma,
) {
  return Promise.all(
    ranks.map((rank) =>
      client.schoolReportCard.updateMany({
        where: { id: rank.id, tenantId },
        data: { rankInSection: rank.rankInSection },
      }),
    ),
  )
}

export function publishReportCards(
  tenantId: string,
  ids: Array<string>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolReportCard.updateMany({
    where: { tenantId, id: { in: ids }, deletedAt: null },
    data: {
      statusCode: 'published',
      publishedAt: new Date(),
      updatedBy: actorId,
    },
  })
}

// --- Promotion results ------------------------------------------------------

export interface PromotionResultWriteInput {
  academicYearId: string
  studentId: string
  enrollmentId?: string | null
  fromGradeLevelId: string
  toGradeLevelId?: string | null
  fromSectionId?: string | null
  toSectionId?: string | null
  promotionRuleId?: string | null
  averagePercent?: string | number | null
  attendancePercent?: string | number | null
  subjectsFailed?: number
  decisionCode?: string
}

export function listPromotionResults(
  tenantId: string,
  filters: {
    academicYearId?: string
    decisionCode?: string
    fromSectionId?: string
    studentId?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolPromotionResult.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.decisionCode ? { decisionCode: filters.decisionCode } : {}),
      ...(filters.fromSectionId
        ? { fromSectionId: filters.fromSectionId }
        : {}),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 2000,
  })
}

export function findPromotionResultById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPromotionResult.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function upsertPromotionResult(
  tenantId: string,
  input: PromotionResultWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPromotionResult.upsert({
    where: {
      tenantId_studentId_academicYearId: {
        tenantId,
        studentId: input.studentId,
        academicYearId: input.academicYearId,
      },
    },
    update: { ...definedOnly(input), deletedAt: null, updatedBy: actorId },
    create: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updatePromotionResult(
  tenantId: string,
  id: string,
  input: {
    decisionCode?: string
    toGradeLevelId?: string | null
    toSectionId?: string | null
    isOverridden?: boolean
    overrideReason?: string | null
    decidedByProfileId?: string | null
    decidedAt?: Date | null
    appliedAt?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolPromotionResult.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findPromotionResultById(tenantId, id, client)
}

export function countPromotionDecisions(
  tenantId: string,
  academicYearId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPromotionResult.groupBy({
    by: ['decisionCode'],
    where: { ...alive(tenantId), academicYearId },
    _count: { _all: true },
  })
}
