import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for the teaching schedule: timetable slots, daily
// substitutions, and continuous assessments (assignments / quizzes).

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Timetable --------------------------------------------------------------

export interface TimetableWriteInput {
  campusId: string
  academicYearId: string
  termId?: string | null
  classId: string
  sectionId: string
  subjectId: string
  teacherStaffId?: string | null
  roomId?: string | null
  bellPeriodId: string
  dayOfWeek: number
  startTime: string
  endTime: string
  effectiveFrom?: Date | null
  effectiveTo?: Date | null
  notes?: string | null
}

export interface TimetableFilters {
  academicYearId?: string
  termId?: string
  campusId?: string
  classId?: string
  sectionId?: string
  teacherStaffId?: string
  roomId?: string
  subjectId?: string
  dayOfWeek?: number
}

export function listTimetableSlots(
  tenantId: string,
  filters: TimetableFilters = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolTimetable.findMany({
    where: {
      ...alive(tenantId),
      isActive: true,
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.termId ? { termId: filters.termId } : {}),
      ...(filters.campusId ? { campusId: filters.campusId } : {}),
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.teacherStaffId
        ? { teacherStaffId: filters.teacherStaffId }
        : {}),
      ...(filters.roomId ? { roomId: filters.roomId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.dayOfWeek !== undefined
        ? { dayOfWeek: filters.dayOfWeek }
        : {}),
    },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  })
}

export function findTimetableSlotById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTimetable.findFirst({ where: { id, ...alive(tenantId) } })
}

// Rows that would collide with a candidate slot: the same section, teacher, or
// room already occupies that (day, period). One query keeps the conflict check
// to a single round trip; the service classifies which dimension clashed.
export function findSlotConflicts(
  tenantId: string,
  candidate: {
    academicYearId: string
    termId?: string | null
    dayOfWeek: number
    bellPeriodId: string
    sectionId: string
    teacherStaffId?: string | null
    roomId?: string | null
  },
  exceptId?: string,
  client: PrismaClientLike = prisma,
) {
  const dimensions: Array<Record<string, string>> = [
    { sectionId: candidate.sectionId },
  ]
  if (candidate.teacherStaffId) {
    dimensions.push({ teacherStaffId: candidate.teacherStaffId })
  }
  if (candidate.roomId) {
    dimensions.push({ roomId: candidate.roomId })
  }

  return client.schoolTimetable.findMany({
    where: {
      ...alive(tenantId),
      isActive: true,
      academicYearId: candidate.academicYearId,
      dayOfWeek: candidate.dayOfWeek,
      bellPeriodId: candidate.bellPeriodId,
      ...(candidate.termId ? { termId: candidate.termId } : {}),
      ...(exceptId ? { id: { not: exceptId } } : {}),
      OR: dimensions,
    },
  })
}

export function createTimetableSlot(
  tenantId: string,
  input: TimetableWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTimetable.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateTimetableSlot(
  tenantId: string,
  id: string,
  input: Partial<TimetableWriteInput> & { isActive?: boolean },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTimetable.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findTimetableSlotById(tenantId, id, client)
}

export async function softDeleteTimetableSlot(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTimetable.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

export function countTeacherPeriods(
  tenantId: string,
  academicYearId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTimetable.groupBy({
    by: ['teacherStaffId'],
    where: { ...alive(tenantId), isActive: true, academicYearId },
    _count: { _all: true },
  })
}

// --- Substitutions ----------------------------------------------------------

export interface SubstitutionWriteInput {
  timetableId: string
  substituteDate: Date
  originalStaffId?: string | null
  substituteStaffId: string
  roomId?: string | null
  reasonCode?: string | null
  reason?: string | null
  leaveRequestId?: string | null
}

export function listSubstitutions(
  tenantId: string,
  filters: {
    from?: Date
    to?: Date
    substituteStaffId?: string
    timetableId?: string
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolTimetableSubstitution.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.substituteStaffId
        ? { substituteStaffId: filters.substituteStaffId }
        : {}),
      ...(filters.timetableId ? { timetableId: filters.timetableId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from || filters.to
        ? {
            substituteDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { substituteDate: 'desc' },
    take: 500,
  })
}

export function findSubstitutionById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTimetableSubstitution.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// A substitute teacher must not already be covering another slot in the same
// period on that date.
export function findSubstituteClash(
  tenantId: string,
  substituteStaffId: string,
  substituteDate: Date,
  timetableIds: Array<string>,
  exceptId?: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTimetableSubstitution.findFirst({
    where: {
      ...alive(tenantId),
      substituteStaffId,
      substituteDate,
      timetableId: { in: timetableIds },
      statusCode: { not: 'cancelled' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  })
}

export function upsertSubstitution(
  tenantId: string,
  input: SubstitutionWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTimetableSubstitution.upsert({
    where: {
      tenantId_timetableId_substituteDate: {
        tenantId,
        timetableId: input.timetableId,
        substituteDate: input.substituteDate,
      },
    },
    update: { ...definedOnly(input), deletedAt: null, updatedBy: actorId },
    create: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateSubstitution(
  tenantId: string,
  id: string,
  input: Partial<SubstitutionWriteInput> & {
    statusCode?: string
    notifiedAt?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTimetableSubstitution.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findSubstitutionById(tenantId, id, client)
}

// --- Assessments ------------------------------------------------------------

export interface AssessmentWriteInput {
  academicYearId: string
  termId?: string | null
  classId?: string | null
  sectionId: string
  subjectId: string
  teacherStaffId?: string | null
  code: string
  title: string
  assessmentType?: string
  maxMark?: string | number
  passMark?: string | number
  weightPercent?: string | number
  assignedOn?: Date | null
  dueOn?: Date | null
  instructions?: string | null
  attachmentPath?: string | null
}

export function listAssessments(
  tenantId: string,
  filters: {
    academicYearId?: string
    termId?: string
    sectionId?: string
    subjectId?: string
    teacherStaffId?: string
    statusCode?: string
    assessmentType?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolAssessment.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.termId ? { termId: filters.termId } : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.teacherStaffId
        ? { teacherStaffId: filters.teacherStaffId }
        : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.assessmentType
        ? { assessmentType: filters.assessmentType }
        : {}),
    },
    orderBy: [{ dueOn: 'desc' }, { createdAt: 'desc' }],
    take: 500,
  })
}

export function findAssessmentById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAssessment.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createAssessment(
  tenantId: string,
  input: AssessmentWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAssessment.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateAssessment(
  tenantId: string,
  id: string,
  input: Partial<AssessmentWriteInput> & {
    statusCode?: string
    marksEntered?: boolean
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolAssessment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findAssessmentById(tenantId, id, client)
}

export async function softDeleteAssessment(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolAssessment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}
