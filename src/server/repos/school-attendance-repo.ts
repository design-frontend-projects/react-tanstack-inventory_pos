import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for attendance: the per-section/period session
// header, student marks, staff attendance, and approved exception windows
// (excused absences) that suppress alerts.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Sessions ---------------------------------------------------------------

export interface AttendanceSessionWriteInput {
  campusId: string
  academicYearId: string
  termId?: string | null
  classId: string
  sectionId: string
  subjectId?: string | null
  bellPeriodId?: string | null
  timetableId?: string | null
  sessionDate: Date
  sessionType?: string
  takenByStaffId?: string | null
  notes?: string | null
}

export function listAttendanceSessions(
  tenantId: string,
  filters: {
    sectionId?: string
    classId?: string
    from?: Date
    to?: Date
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolAttendanceSession.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from || filters.to
        ? {
            sessionDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
  })
}

export function findAttendanceSessionById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAttendanceSession.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// One session per (section, date, period) — `bellPeriodId: null` is the daily
// register, so a daily and a period session can coexist on the same date.
export function findAttendanceSession(
  tenantId: string,
  sectionId: string,
  sessionDate: Date,
  bellPeriodId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAttendanceSession.findFirst({
    where: { ...alive(tenantId), sectionId, sessionDate, bellPeriodId },
  })
}

export function createAttendanceSession(
  tenantId: string,
  input: AttendanceSessionWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAttendanceSession.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateAttendanceSession(
  tenantId: string,
  id: string,
  input: {
    statusCode?: string
    presentCount?: number
    absentCount?: number
    lateCount?: number
    excusedCount?: number
    totalCount?: number
    takenByStaffId?: string | null
    lockedAt?: Date | null
    notes?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolAttendanceSession.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findAttendanceSessionById(tenantId, id, client)
}

// --- Student marks ----------------------------------------------------------

export interface StudentAttendanceWriteInput {
  sessionId: string
  studentId: string
  enrollmentId?: string | null
  sectionId: string
  sessionDate: Date
  statusCode: string
  isExcused?: boolean
  minutesLate?: number | null
  reasonCode?: string | null
  reason?: string | null
  markedByStaffId?: string | null
}

export function listSessionAttendance(
  tenantId: string,
  sessionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.findMany({
    where: { ...alive(tenantId), sessionId },
    orderBy: { createdAt: 'asc' },
  })
}

export function listStudentAttendance(
  tenantId: string,
  filters: {
    studentId?: string
    sectionId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from || filters.to
        ? {
            sessionDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { sessionDate: 'desc' },
    skip: page.skip ?? 0,
    take: page.take ?? 200,
  })
}

export function upsertStudentAttendance(
  tenantId: string,
  input: StudentAttendanceWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.upsert({
    where: {
      tenantId_sessionId_studentId: {
        tenantId,
        sessionId: input.sessionId,
        studentId: input.studentId,
      },
    },
    update: {
      ...definedOnly(input),
      markedAt: new Date(),
      deletedAt: null,
      updatedBy: actorId,
    },
    create: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export function markAttendanceNotified(
  tenantId: string,
  ids: Array<string>,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.updateMany({
    where: { tenantId, id: { in: ids } },
    data: { notifiedAt: new Date() },
  })
}

// Un-notified absences inside the window — the input to the parent-alert job.
export function listUnnotifiedAbsences(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.findMany({
    where: {
      ...alive(tenantId),
      notifiedAt: null,
      isExcused: false,
      statusCode: { in: ['absent', 'late'] },
      sessionDate: { gte: from, lte: to },
    },
    orderBy: { sessionDate: 'asc' },
    take: 500,
  })
}

export function countAttendanceByStatus(
  tenantId: string,
  filters: { from?: Date; to?: Date; sectionId?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.groupBy({
    by: ['statusCode'],
    where: {
      ...alive(tenantId),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.from || filters.to
        ? {
            sessionDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    _count: { _all: true },
  })
}

export function countAttendanceByDate(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.groupBy({
    by: ['sessionDate', 'statusCode'],
    where: { ...alive(tenantId), sessionDate: { gte: from, lte: to } },
    _count: { _all: true },
    orderBy: { sessionDate: 'asc' },
  })
}

export function countAttendanceBySection(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.groupBy({
    by: ['sectionId', 'statusCode'],
    where: { ...alive(tenantId), sessionDate: { gte: from, lte: to } },
    _count: { _all: true },
  })
}

// Per-student status tallies for one window — the report-card attendance block.
export function countAttendanceForStudent(
  tenantId: string,
  studentId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentAttendance.groupBy({
    by: ['statusCode'],
    where: {
      ...alive(tenantId),
      studentId,
      sessionDate: { gte: from, lte: to },
    },
    _count: { _all: true },
  })
}

// --- Staff attendance -------------------------------------------------------

export interface StaffAttendanceWriteInput {
  staffProfileId: string
  employeeId?: string | null
  campusId?: string | null
  attendanceDate: Date
  statusCode: string
  checkInAt?: Date | null
  checkOutAt?: Date | null
  minutesLate?: number | null
  workedMinutes?: number | null
  leaveRequestId?: string | null
  hrDailyId?: string | null
  reason?: string | null
}

export function listStaffAttendance(
  tenantId: string,
  filters: {
    staffProfileId?: string
    from?: Date
    to?: Date
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffAttendance.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.staffProfileId
        ? { staffProfileId: filters.staffProfileId }
        : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from || filters.to
        ? {
            attendanceDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { attendanceDate: 'desc' },
    take: 500,
  })
}

export function upsertStaffAttendance(
  tenantId: string,
  input: StaffAttendanceWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffAttendance.upsert({
    where: {
      tenantId_staffProfileId_attendanceDate: {
        tenantId,
        staffProfileId: input.staffProfileId,
        attendanceDate: input.attendanceDate,
      },
    },
    update: { ...definedOnly(input), deletedAt: null, updatedBy: actorId },
    create: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export function countStaffAttendanceForPeriod(
  tenantId: string,
  staffProfileId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffAttendance.groupBy({
    by: ['statusCode'],
    where: {
      ...alive(tenantId),
      staffProfileId,
      attendanceDate: { gte: from, lte: to },
    },
    _count: { _all: true },
  })
}

// --- Exceptions -------------------------------------------------------------

export interface AttendanceExceptionWriteInput {
  studentId?: string | null
  staffProfileId?: string | null
  sectionId?: string | null
  exceptionType?: string
  fromDate: Date
  toDate: Date
  reasonCode?: string | null
  reason?: string | null
  documentPath?: string | null
}

export function listAttendanceExceptions(
  tenantId: string,
  filters: {
    studentId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolAttendanceException.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from ? { toDate: { gte: filters.from } } : {}),
      ...(filters.to ? { fromDate: { lte: filters.to } } : {}),
    },
    orderBy: { fromDate: 'desc' },
    take: 500,
  })
}

export function findAttendanceExceptionById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAttendanceException.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// Approved window covering a date, used to auto-flag a mark as excused.
export function findCoveringException(
  tenantId: string,
  studentId: string,
  onDate: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAttendanceException.findFirst({
    where: {
      ...alive(tenantId),
      studentId,
      statusCode: 'approved',
      fromDate: { lte: onDate },
      toDate: { gte: onDate },
    },
  })
}

export function createAttendanceException(
  tenantId: string,
  input: AttendanceExceptionWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAttendanceException.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateAttendanceException(
  tenantId: string,
  id: string,
  input: Partial<AttendanceExceptionWriteInput> & {
    statusCode?: string
    approvedByProfileId?: string | null
    approvedAt?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolAttendanceException.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findAttendanceExceptionById(tenantId, id, client)
}
