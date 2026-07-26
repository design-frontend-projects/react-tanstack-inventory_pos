import * as admissionsRepo from '#/server/repos/school-admissions-repo'
import * as attendanceRepo from '#/server/repos/school-attendance-repo'
import * as billingRepo from '#/server/repos/school-billing-repo'
import * as examRepo from '#/server/repos/school-exam-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import * as staffRepo from '#/server/repos/school-staff-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import { attendancePercent } from '#/server/school/grading-engine'
import { startOfUtcDay, toNumber } from '#/server/school/school-dto'
import { resolveSchoolScope } from '#/server/school/school-guards'
import type { CurrentUserContext } from '#/types/auth'

// Dashboard and analytics aggregates. Every function returns one pre-aggregated
// payload built from `groupBy`/`count`/`aggregate` queries — no row hydration —
// so a dashboard is a single round trip regardless of school size.

// --- Executive dashboard ----------------------------------------------------

export async function getSchoolDashboard(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  const scope = await resolveSchoolScope(tenantId, filters)
  const now = new Date()
  const today = startOfUtcDay(now)
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  )

  const [
    studentsByStatus,
    studentsByGender,
    staffByType,
    applicationsByStatus,
    inquiriesByStatus,
    attendanceToday,
    invoiceTotals,
    sections,
    enrollmentsBySection,
    paymentsThisMonth,
  ] = await Promise.all([
    studentRepo.countStudentsByStatus(tenantId),
    studentRepo.countStudentsByGender(tenantId),
    staffRepo.countStaffByType(tenantId),
    admissionsRepo.countApplicationsByStatus(tenantId, {
      academicYearId: scope.academicYearId,
    }),
    admissionsRepo.countInquiriesByStatus(tenantId),
    attendanceRepo.countAttendanceByStatus(tenantId, { from: today, to: now }),
    billingRepo.sumInvoiceTotals(tenantId, {
      academicYearId: scope.academicYearId,
    }),
    setupRepo.listSections(tenantId),
    admissionsRepo.countEnrollmentsBySection(tenantId, scope.academicYearId),
    billingRepo.sumPaymentsByMethod(tenantId, monthStart, now),
  ])

  const activeStudents =
    studentsByStatus.find((row) => row.statusCode === 'active')?._count._all ??
    0
  const totalStudents = studentsByStatus.reduce(
    (total, row) => total + row._count._all,
    0,
  )
  const activeStaff = staffByType.reduce(
    (total, row) => total + row._count._all,
    0,
  )
  const teachers =
    staffByType.find((row) => row.staffType === 'teacher')?._count._all ?? 0

  const todayTally = attendanceToday.reduce(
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

  const enrolledBySection = new Map(
    enrollmentsBySection.map((row) => [row.sectionId, row._count._all]),
  )
  const capacity = sections.reduce(
    (total, section) => total + (section.capacity ?? 0),
    0,
  )
  const filled = sections.reduce(
    (total, section) => total + (enrolledBySection.get(section.id) ?? 0),
    0,
  )

  const billed = toNumber(invoiceTotals._sum.totalAmount)
  const collected = toNumber(invoiceTotals._sum.paidAmount)
  const collectedThisMonth = paymentsThisMonth.reduce(
    (total, row) => total + toNumber(row._sum.amount),
    0,
  )

  return {
    academicYearId: scope.academicYearId,
    students: {
      total: totalStudents,
      active: activeStudents,
      byStatus: studentsByStatus.map((row) => ({
        statusCode: row.statusCode,
        count: row._count._all,
      })),
      byGender: studentsByGender.map((row) => ({
        genderCode: row.genderCode,
        count: row._count._all,
      })),
    },
    staff: {
      total: activeStaff,
      teachers,
      byType: staffByType.map((row) => ({
        staffType: row.staffType,
        count: row._count._all,
      })),
      studentTeacherRatio:
        teachers === 0
          ? null
          : Math.round((activeStudents / teachers) * 10) / 10,
    },
    admissions: {
      inquiries: inquiriesByStatus.reduce(
        (total, row) => total + row._count._all,
        0,
      ),
      applications: applicationsByStatus.reduce(
        (total, row) => total + row._count._all,
        0,
      ),
      enrolled:
        applicationsByStatus.find((row) => row.statusCode === 'enrolled')
          ?._count._all ?? 0,
      byStatus: applicationsByStatus.map((row) => ({
        statusCode: row.statusCode,
        count: row._count._all,
      })),
    },
    attendanceToday: {
      ...todayTally,
      percent: attendancePercent(todayTally),
      marked:
        todayTally.present +
        todayTally.late +
        todayTally.excused +
        todayTally.absent,
    },
    capacity: {
      seats: capacity,
      filled,
      utilizationPercent:
        capacity === 0 ? null : Math.round((filled / capacity) * 1000) / 10,
    },
    finance: {
      billed,
      collected,
      outstanding: toNumber(invoiceTotals._sum.balanceAmount),
      collectedThisMonth,
      collectionPercent:
        billed === 0 ? 0 : Math.round((collected / billed) * 1000) / 10,
    },
  }
}

// --- Admissions funnel ------------------------------------------------------

export async function getAdmissionsAnalytics(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  const scope = await resolveSchoolScope(tenantId, filters)
  const [byStage, byStatus, bySource, sources, grades] = await Promise.all([
    admissionsRepo.countApplicationsByStage(tenantId, {
      academicYearId: scope.academicYearId,
    }),
    admissionsRepo.countApplicationsByStatus(tenantId, {
      academicYearId: scope.academicYearId,
    }),
    admissionsRepo.countInquiriesBySource(tenantId),
    admissionsRepo.listInquirySources(tenantId),
    setupRepo.listGradeLevels(tenantId),
  ])

  const sourceNameById = new Map(
    sources.map((source) => [source.id, source.name]),
  )
  const statusCount = (code: string) =>
    byStatus.find((row) => row.statusCode === code)?._count._all ?? 0

  const submitted = byStatus.reduce((total, row) => total + row._count._all, 0)
  const accepted = statusCount('accepted') + statusCount('enrolled')

  return {
    academicYearId: scope.academicYearId,
    gradeLevels: grades.map((grade) => ({ id: grade.id, name: grade.name })),
    funnel: [
      {
        stage: 'Inquiries',
        count: bySource.reduce((total, row) => total + row._count._all, 0),
      },
      { stage: 'Applications', count: submitted },
      {
        stage: 'Under review',
        count: statusCount('submitted') + statusCount('under_review'),
      },
      { stage: 'Accepted', count: accepted },
      { stage: 'Enrolled', count: statusCount('enrolled') },
    ],
    byStage: byStage.map((row) => ({
      stageCode: row.stageCode,
      count: row._count._all,
    })),
    bySource: bySource.map((row) => ({
      sourceId: row.sourceId,
      sourceName: row.sourceId
        ? (sourceNameById.get(row.sourceId) ?? 'Unknown')
        : 'Direct',
      count: row._count._all,
    })),
    conversion: {
      acceptancePercent:
        submitted === 0 ? 0 : Math.round((accepted / submitted) * 1000) / 10,
      enrollmentPercent:
        accepted === 0
          ? 0
          : Math.round((statusCount('enrolled') / accepted) * 1000) / 10,
      rejectedCount: statusCount('rejected'),
      waitlistedCount: statusCount('waitlisted'),
    },
  }
}

// --- Academic analytics -----------------------------------------------------

export async function getAcademicAnalytics(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  const scope = await resolveSchoolScope(tenantId, filters)
  const [bySubject, byGradeLabel, promotions, subjects] = await Promise.all([
    examRepo.averagePercentBySubject(tenantId, scope.academicYearId),
    examRepo.countGradesByLabel(tenantId, scope.academicYearId),
    examRepo.countPromotionDecisions(tenantId, scope.academicYearId),
    setupRepo.listSubjects(tenantId),
  ])

  const subjectNameById = new Map(
    subjects.map((subject) => [subject.id, subject.name]),
  )

  return {
    academicYearId: scope.academicYearId,
    subjectAverages: bySubject
      .map((row) => ({
        subjectId: row.subjectId,
        subjectName: subjectNameById.get(row.subjectId) ?? 'Subject',
        averagePercent: Math.round(toNumber(row._avg.percentage) * 10) / 10,
        entries: row._count._all,
      }))
      .sort((left, right) => right.averagePercent - left.averagePercent),
    gradeDistribution: byGradeLabel
      .filter((row) => row.gradeLabel !== null)
      .map((row) => ({
        gradeLabel: row.gradeLabel as string,
        count: row._count._all,
      })),
    promotions: promotions.map((row) => ({
      decisionCode: row.decisionCode,
      count: row._count._all,
    })),
  }
}

// --- Attendance analytics (school-wide, 30 days) ----------------------------

export async function getAttendanceReport(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { from?: Date; to?: Date } = {},
) {
  const to = filters.to ?? new Date()
  const from = filters.from ?? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [byDate, bySection, sections] = await Promise.all([
    attendanceRepo.countAttendanceByDate(tenantId, from, to),
    attendanceRepo.countAttendanceBySection(tenantId, from, to),
    setupRepo.listSections(tenantId),
  ])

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

// --- Student progression ----------------------------------------------------

// Enrolment headcount by grade level for the current year, with capacity
// utilisation — the "student progression" view schools use for planning.
export async function getProgressionReport(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  const scope = await resolveSchoolScope(tenantId, filters)
  const [grades, classes, sections, enrollmentsBySection] = await Promise.all([
    setupRepo.listGradeLevels(tenantId),
    setupRepo.listClasses(tenantId, { academicYearId: scope.academicYearId }),
    setupRepo.listSections(tenantId),
    admissionsRepo.countEnrollmentsBySection(tenantId, scope.academicYearId),
  ])

  const enrolledBySection = new Map(
    enrollmentsBySection.map((row) => [row.sectionId, row._count._all]),
  )
  const classById = new Map(classes.map((klass) => [klass.id, klass]))

  const byGrade = new Map<
    string,
    { enrolled: number; capacity: number; sections: number }
  >()
  for (const section of sections) {
    const klass = classById.get(section.classId)
    if (!klass) continue
    const current = byGrade.get(klass.gradeLevelId) ?? {
      enrolled: 0,
      capacity: 0,
      sections: 0,
    }
    byGrade.set(klass.gradeLevelId, {
      enrolled: current.enrolled + (enrolledBySection.get(section.id) ?? 0),
      capacity: current.capacity + (section.capacity ?? 0),
      sections: current.sections + 1,
    })
  }

  return {
    academicYearId: scope.academicYearId,
    rows: grades.map((grade) => {
      const tally = byGrade.get(grade.id) ?? {
        enrolled: 0,
        capacity: 0,
        sections: 0,
      }
      return {
        gradeLevelId: grade.id,
        gradeName: grade.name,
        stageCode: grade.stageCode,
        sequence: grade.sequence,
        ...tally,
        utilizationPercent:
          tally.capacity === 0
            ? null
            : Math.round((tally.enrolled / tally.capacity) * 1000) / 10,
      }
    }),
  }
}
