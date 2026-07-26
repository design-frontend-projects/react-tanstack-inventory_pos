import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import * as attendanceRepo from '#/server/repos/school-attendance-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import { attendancePercent } from '#/server/school/grading-engine'
import {
  serializeRecord,
  serializeRecords,
  startOfUtcDay,
} from '#/server/school/school-dto'
import {
  assertFound,
  requireTeachingScope,
  resolveActingStaffId,
  resolveSchoolScope,
  schoolAudit,
} from '#/server/school/school-guards'
import type { CurrentUserContext } from '#/types/auth'

// Attendance service: opens the daily or period register for a section, records
// student and staff marks, and drives the parent-alert queue.
//
// Business rules enforced here:
//   - a teacher may only mark sections they are assigned to (scope check)
//   - one session per (section, date, period); reopening returns the same row
//   - a locked session rejects further marks
//   - an approved absence exception auto-flags the mark as excused
//   - session tallies are recomputed from the marks, never trusted from input

const ATTENDANCE_STATUSES = [
  'present',
  'absent',
  'late',
  'excused',
  'half_day',
] as const

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

function assertAttendanceStatus(statusCode: string): AttendanceStatus {
  if (!(ATTENDANCE_STATUSES as ReadonlyArray<string>).includes(statusCode)) {
    throw new ValidationError('Unknown attendance status.')
  }

  return statusCode as AttendanceStatus
}

export interface OpenSessionInput {
  sectionId: string
  sessionDate: Date
  bellPeriodId?: string | null
  subjectId?: string | null
  sessionType?: string
  academicYearId?: string
  termId?: string
}

// Idempotent: returns the existing register for that (section, date, period)
// together with the roster so the UI can render immediately.
export async function openSession(
  context: CurrentUserContext,
  tenantId: string,
  input: OpenSessionInput,
) {
  await requireTeachingScope(context, tenantId, {
    sectionId: input.sectionId,
    subjectId: input.subjectId,
    capability: 'attendance',
  })

  const section = assertFound(
    await setupRepo.findSectionById(tenantId, input.sectionId),
    'Section not found.',
  )
  const klass = assertFound(
    await setupRepo.findClassById(tenantId, section.classId),
    'Class not found.',
  )
  const scope = await resolveSchoolScope(tenantId, {
    academicYearId: input.academicYearId ?? klass.academicYearId,
    termId: input.termId,
    campusId: klass.campusId,
  })

  const sessionDate = startOfUtcDay(input.sessionDate)
  const bellPeriodId = input.bellPeriodId ?? null

  const existing = await attendanceRepo.findAttendanceSession(
    tenantId,
    input.sectionId,
    sessionDate,
    bellPeriodId,
  )

  const staffId = await resolveActingStaffId(context, tenantId)
  const session =
    existing ??
    (await attendanceRepo.createAttendanceSession(
      tenantId,
      {
        campusId: klass.campusId,
        academicYearId: scope.academicYearId,
        termId: scope.termId,
        classId: section.classId,
        sectionId: input.sectionId,
        subjectId: input.subjectId ?? null,
        bellPeriodId,
        sessionDate,
        sessionType: input.sessionType ?? (bellPeriodId ? 'period' : 'daily'),
        takenByStaffId: staffId,
      },
      context.profileId,
    ))

  const [roster, marks] = await Promise.all([
    studentRepo.listStudentsBySection(tenantId, input.sectionId),
    attendanceRepo.listSessionAttendance(tenantId, session.id),
  ])

  return {
    session: serializeRecord(session),
    roster: serializeRecords(roster),
    marks: serializeRecords(marks),
  }
}

export interface MarkAttendanceInput {
  sessionId: string
  marks: Array<{
    studentId: string
    statusCode: string
    minutesLate?: number | null
    reasonCode?: string | null
    reason?: string | null
  }>
}

// Bulk-marks a register in one transaction and recomputes the header tallies
// from the persisted rows so the counters can never drift.
export async function markAttendance(
  context: CurrentUserContext,
  tenantId: string,
  input: MarkAttendanceInput,
) {
  const session = assertFound(
    await attendanceRepo.findAttendanceSessionById(tenantId, input.sessionId),
    'Attendance session not found.',
  )
  if (session.lockedAt) {
    throw new ConflictError(
      'This register is locked. Ask an academic manager to reopen it.',
    )
  }

  await requireTeachingScope(context, tenantId, {
    sectionId: session.sectionId,
    subjectId: session.subjectId,
    capability: 'attendance',
  })

  const staffId = await resolveActingStaffId(context, tenantId)
  const statuses = input.marks.map((mark) => ({
    ...mark,
    statusCode: assertAttendanceStatus(mark.statusCode),
  }))

  // Approved exception windows turn an absence into an excused absence.
  const exceptions = await Promise.all(
    statuses.map((mark) =>
      mark.statusCode === 'absent' || mark.statusCode === 'late'
        ? attendanceRepo.findCoveringException(
            tenantId,
            mark.studentId,
            session.sessionDate,
          )
        : Promise.resolve(null),
    ),
  )

  const updated = await prisma.$transaction(async (tx) => {
    for (const [index, mark] of statuses.entries()) {
      await attendanceRepo.upsertStudentAttendance(
        tenantId,
        {
          sessionId: session.id,
          studentId: mark.studentId,
          sectionId: session.sectionId,
          sessionDate: session.sessionDate,
          statusCode: mark.statusCode,
          isExcused: exceptions[index] !== null,
          minutesLate: mark.minutesLate ?? null,
          reasonCode: mark.reasonCode ?? exceptions[index]?.reasonCode ?? null,
          reason: mark.reason ?? null,
          markedByStaffId: staffId,
        },
        context.profileId,
        tx,
      )
    }

    const rows = await attendanceRepo.listSessionAttendance(
      tenantId,
      session.id,
      tx,
    )
    const tally = rows.reduce(
      (accumulator, row) => ({
        present: accumulator.present + (row.statusCode === 'present' ? 1 : 0),
        absent: accumulator.absent + (row.statusCode === 'absent' ? 1 : 0),
        late: accumulator.late + (row.statusCode === 'late' ? 1 : 0),
        excused:
          accumulator.excused +
          (row.statusCode === 'excused' || row.isExcused ? 1 : 0),
      }),
      { present: 0, absent: 0, late: 0, excused: 0 },
    )

    return attendanceRepo.updateAttendanceSession(
      tenantId,
      session.id,
      {
        statusCode: 'submitted',
        presentCount: tally.present,
        absentCount: tally.absent,
        lateCount: tally.late,
        excusedCount: tally.excused,
        totalCount: rows.length,
        takenByStaffId: staffId,
      },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.attendance.mark',
    'school_attendance_session',
    session.id,
    { marked: statuses.length, sessionDate: session.sessionDate.toISOString() },
  )

  return updated ? serializeRecord(updated) : null
}

export async function lockSession(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const updated = assertFound(
    await attendanceRepo.updateAttendanceSession(
      tenantId,
      id,
      { statusCode: 'locked', lockedAt: new Date() },
      context.profileId,
    ),
    'Attendance session not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.attendance.mark',
    'school_attendance_session',
    id,
    { locked: true },
  )
  return serializeRecord(updated)
}

export async function reopenSession(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const updated = assertFound(
    await attendanceRepo.updateAttendanceSession(
      tenantId,
      id,
      { statusCode: 'open', lockedAt: null },
      context.profileId,
    ),
    'Attendance session not found.',
  )
  return serializeRecord(updated)
}

export async function listSessions(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    sectionId?: string
    classId?: string
    from?: Date
    to?: Date
    statusCode?: string
  } = {},
) {
  return serializeRecords(
    await attendanceRepo.listAttendanceSessions(tenantId, filters),
  )
}

export async function getStudentAttendanceHistory(
  _context: CurrentUserContext,
  tenantId: string,
  studentId: string,
  filters: { from?: Date; to?: Date } = {},
) {
  const [rows, tallies] = await Promise.all([
    attendanceRepo.listStudentAttendance(tenantId, { studentId, ...filters }),
    attendanceRepo.countAttendanceForStudent(
      tenantId,
      studentId,
      filters.from ?? new Date(0),
      filters.to ?? new Date(),
    ),
  ])

  const counts = tallyToCounts(tallies)

  return {
    rows: serializeRecords(rows),
    counts,
    attendancePercent: attendancePercent(counts),
  }
}

function tallyToCounts(
  tallies: Array<{ statusCode: string; _count: { _all: number } }>,
): { present: number; late: number; excused: number; absent: number } {
  return tallies.reduce(
    (accumulator, row) => ({
      present:
        accumulator.present +
        (row.statusCode === 'present' ? row._count._all : 0),
      late:
        accumulator.late + (row.statusCode === 'late' ? row._count._all : 0),
      excused:
        accumulator.excused +
        (row.statusCode === 'excused' ? row._count._all : 0),
      absent:
        accumulator.absent +
        (row.statusCode === 'absent' ? row._count._all : 0),
    }),
    { present: 0, late: 0, excused: 0, absent: 0 },
  )
}

// Attendance percentage for one student over a window — used by report cards
// and the promotion engine.
export async function computeAttendancePercent(
  tenantId: string,
  studentId: string,
  from: Date,
  to: Date,
): Promise<{ percent: number; daysPresent: number; daysAbsent: number }> {
  const tallies = await attendanceRepo.countAttendanceForStudent(
    tenantId,
    studentId,
    from,
    to,
  )
  const counts = tallyToCounts(tallies)

  return {
    percent: attendancePercent(counts),
    daysPresent: counts.present + counts.late,
    daysAbsent: counts.absent,
  }
}

// --- Staff attendance -------------------------------------------------------

export async function listStaffAttendance(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    staffProfileId?: string
    from?: Date
    to?: Date
    statusCode?: string
  } = {},
) {
  return serializeRecords(
    await attendanceRepo.listStaffAttendance(tenantId, filters),
  )
}

export async function recordStaffAttendance(
  context: CurrentUserContext,
  tenantId: string,
  input: attendanceRepo.StaffAttendanceWriteInput,
) {
  const row = await attendanceRepo.upsertStaffAttendance(
    tenantId,
    { ...input, attendanceDate: startOfUtcDay(input.attendanceDate) },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.attendance.mark',
    'school_staff_attendance',
    row.id,
    { staffProfileId: input.staffProfileId, statusCode: input.statusCode },
  )
  return serializeRecord(row)
}

// --- Exceptions -------------------------------------------------------------

export async function listExceptions(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    studentId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
) {
  return serializeRecords(
    await attendanceRepo.listAttendanceExceptions(tenantId, filters),
  )
}

export async function requestException(
  context: CurrentUserContext,
  tenantId: string,
  input: attendanceRepo.AttendanceExceptionWriteInput,
) {
  if (input.toDate < input.fromDate) {
    throw new ValidationError('The end date must not precede the start date.')
  }

  const exception = await attendanceRepo.createAttendanceException(
    tenantId,
    input,
    context.profileId,
  )
  return serializeRecord(exception)
}

// Approving retro-flags any marks already recorded inside the window so the
// student's attendance rate reflects the excuse.
export async function decideException(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  decision: 'approved' | 'rejected',
) {
  const exception = assertFound(
    await attendanceRepo.findAttendanceExceptionById(tenantId, id),
    'Absence request not found.',
  )

  const updated = await prisma.$transaction(async (tx) => {
    const next = assertFound(
      await attendanceRepo.updateAttendanceException(
        tenantId,
        id,
        {
          statusCode: decision,
          approvedByProfileId: context.profileId,
          approvedAt: new Date(),
        },
        context.profileId,
        tx,
      ),
      'Absence request not found.',
    )

    if (decision === 'approved' && exception.studentId) {
      await tx.schoolStudentAttendance.updateMany({
        where: {
          tenantId,
          deletedAt: null,
          studentId: exception.studentId,
          sessionDate: { gte: exception.fromDate, lte: exception.toDate },
        },
        data: { isExcused: true, reasonCode: exception.reasonCode },
      })
    }

    return next
  })

  await schoolAudit(
    context,
    tenantId,
    'school.attendance.mark',
    'school_attendance_exception',
    id,
    { decision },
  )
  return serializeRecord(updated)
}

// --- Analytics --------------------------------------------------------------

export async function getAttendanceAnalytics(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { from?: Date; to?: Date; sectionId?: string } = {},
) {
  const to = filters.to ?? new Date()
  const from = filters.from ?? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [byStatus, byDate, bySection, sections] = await Promise.all([
    attendanceRepo.countAttendanceByStatus(tenantId, { from, to, ...filters }),
    attendanceRepo.countAttendanceByDate(tenantId, from, to),
    attendanceRepo.countAttendanceBySection(tenantId, from, to),
    setupRepo.listSections(tenantId),
  ])

  const counts = tallyToCounts(byStatus)
  const sectionNameById = new Map(
    sections.map((section) => [section.id, section.name]),
  )

  const dailyMap = new Map<
    string,
    { present: number; late: number; excused: number; absent: number }
  >()
  for (const row of byDate) {
    const key = row.sessionDate.toISOString().slice(0, 10)
    const current = dailyMap.get(key) ?? {
      present: 0,
      late: 0,
      excused: 0,
      absent: 0,
    }
    const next = { ...current }
    if (row.statusCode === 'present') next.present += row._count._all
    if (row.statusCode === 'late') next.late += row._count._all
    if (row.statusCode === 'excused') next.excused += row._count._all
    if (row.statusCode === 'absent') next.absent += row._count._all
    dailyMap.set(key, next)
  }

  const sectionMap = new Map<
    string,
    { present: number; late: number; excused: number; absent: number }
  >()
  for (const row of bySection) {
    const current = sectionMap.get(row.sectionId) ?? {
      present: 0,
      late: 0,
      excused: 0,
      absent: 0,
    }
    const next = { ...current }
    if (row.statusCode === 'present') next.present += row._count._all
    if (row.statusCode === 'late') next.late += row._count._all
    if (row.statusCode === 'excused') next.excused += row._count._all
    if (row.statusCode === 'absent') next.absent += row._count._all
    sectionMap.set(row.sectionId, next)
  }

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    counts,
    overallPercent: attendancePercent(counts),
    daily: [...dailyMap.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, tally]) => ({
        date,
        ...tally,
        percent: attendancePercent(tally),
      })),
    bySection: [...sectionMap.entries()]
      .map(([sectionId, tally]) => ({
        sectionId,
        sectionName: sectionNameById.get(sectionId) ?? 'Unknown',
        ...tally,
        percent: attendancePercent(tally),
      }))
      .sort((left, right) => left.percent - right.percent),
  }
}
