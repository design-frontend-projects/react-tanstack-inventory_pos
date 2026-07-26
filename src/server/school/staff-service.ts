import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import * as academicsRepo from '#/server/repos/school-academics-repo'
import * as attendanceRepo from '#/server/repos/school-attendance-repo'
import * as staffRepo from '#/server/repos/school-staff-repo'
import {
  serializeRecord,
  serializeRecords,
  toNumber,
} from '#/server/school/school-dto'
import {
  assertFound,
  resolveSchoolScope,
  schoolAudit,
} from '#/server/school/school-guards'
import { nextStaffCode } from '#/server/school/student-code'
import type { CurrentUserContext } from '#/types/auth'

// School staffing service. HR owns the employee master (`hr_employees`); this
// layer adds the education overlay: who teaches what, contracts, leave, and the
// payroll link that carries teaching load into the HR payroll run.
//
// Business rules enforced here:
//   - teachers must be linked to the subjects/classes they teach before they can
//     enter grades or mark attendance (see school-guards.requireTeachingScope)
//   - weekly teaching load may not exceed the staff member's configured maximum
//   - one active contract per staff member; renewing supersedes the previous one
//   - approved leave feeds the substitution planner and staff attendance

// --- Staff profiles ---------------------------------------------------------

export async function listStaff(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    staffType?: string
    campusId?: string
    statusCode?: string
    isTeaching?: boolean
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await staffRepo.listStaffProfiles(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function getStaff(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const staff = assertFound(
    await staffRepo.findStaffProfileById(tenantId, id),
    'Staff member not found.',
  )
  const [assignments, contracts, leave, attendance] = await Promise.all([
    staffRepo.listTeacherAssignments(tenantId, { staffProfileId: id }),
    staffRepo.listStaffContracts(tenantId, { staffProfileId: id }),
    staffRepo.listSchoolLeaveRequests(tenantId, { staffProfileId: id }),
    attendanceRepo.listStaffAttendance(tenantId, { staffProfileId: id }),
  ])

  return {
    staff: serializeRecord(staff),
    assignments: serializeRecords(assignments),
    contracts: serializeRecords(contracts),
    leaveRequests: serializeRecords(leave),
    attendance: serializeRecords(attendance),
  }
}

export async function createStaff(
  context: CurrentUserContext,
  tenantId: string,
  input: Omit<staffRepo.StaffProfileWriteInput, 'staffCode'> & {
    staffCode?: string
  },
) {
  const staff = await prisma.$transaction(async (tx) => {
    const staffCode =
      input.staffCode ?? (await nextStaffCode(tenantId, 'STF', tx))
    return staffRepo.createStaffProfile(
      tenantId,
      { ...input, staffCode },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.hr.manage',
    'school_staff_profile',
    staff.id,
    { staffCode: staff.staffCode, staffType: staff.staffType },
  )
  return serializeRecord(staff)
}

export async function updateStaff(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<staffRepo.StaffProfileWriteInput> & { statusCode?: string },
) {
  const staff = assertFound(
    await staffRepo.updateStaffProfile(tenantId, id, input, context.profileId),
    'Staff member not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.hr.manage',
    'school_staff_profile',
    id,
    { staffCode: staff.staffCode },
  )
  return serializeRecord(staff)
}

export async function deactivateStaff(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const activeSlots = await academicsRepo.listTimetableSlots(tenantId, {
    teacherStaffId: id,
  })
  if (activeSlots.length > 0) {
    throw new ConflictError(
      `This teacher still has ${activeSlots.length} timetable slot(s). Reassign them first.`,
    )
  }

  await staffRepo.softDeleteStaffProfile(tenantId, id, context.profileId)
  await schoolAudit(
    context,
    tenantId,
    'school.hr.manage',
    'school_staff_profile',
    id,
    { deactivated: true },
  )
  return { id }
}

// --- Teaching assignments ---------------------------------------------------

export async function listAssignments(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    staffProfileId?: string
    academicYearId?: string
    sectionId?: string
    subjectId?: string
    statusCode?: string
  } = {},
) {
  return serializeRecords(
    await staffRepo.listTeacherAssignments(tenantId, filters),
  )
}

export async function assignTeacher(
  context: CurrentUserContext,
  tenantId: string,
  input: staffRepo.TeacherAssignmentWriteInput,
) {
  const staff = assertFound(
    await staffRepo.findStaffProfileById(tenantId, input.staffProfileId),
    'Staff member not found.',
  )
  if (staff.statusCode !== 'active') {
    throw new ValidationError('Only an active staff member can be assigned.')
  }
  if (!input.sectionId && !input.classId) {
    throw new ValidationError('Choose a class or a section for the assignment.')
  }

  // Respect the configured teaching-load ceiling.
  if (staff.maxWeeklyPeriods && input.weeklyPeriods) {
    const existing = await staffRepo.listTeacherAssignments(tenantId, {
      staffProfileId: input.staffProfileId,
      academicYearId: input.academicYearId,
      statusCode: 'active',
    })
    const currentLoad = existing.reduce(
      (total, row) => total + (row.weeklyPeriods ?? 0),
      0,
    )
    if (currentLoad + input.weeklyPeriods > staff.maxWeeklyPeriods) {
      throw new ConflictError(
        `This assignment would take ${staff.firstName} to ${currentLoad + input.weeklyPeriods} periods, above the ${staff.maxWeeklyPeriods}-period limit.`,
      )
    }
  }

  const assignment = await staffRepo.createTeacherAssignment(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.hr.manage',
    'school_teacher_assignment',
    assignment.id,
    {
      staffProfileId: input.staffProfileId,
      sectionId: input.sectionId ?? null,
      subjectId: input.subjectId ?? null,
    },
  )
  return serializeRecord(assignment)
}

export async function updateAssignment(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<staffRepo.TeacherAssignmentWriteInput> & {
    statusCode?: string
  },
) {
  const updated = assertFound(
    await staffRepo.updateTeacherAssignment(
      tenantId,
      id,
      input,
      context.profileId,
    ),
    'Assignment not found.',
  )
  return serializeRecord(updated)
}

export async function removeAssignment(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await staffRepo.softDeleteTeacherAssignment(tenantId, id, context.profileId)
  return { id }
}

// Teaching-load view: assignments and timetable periods per teacher.
export async function getTeachingLoad(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  const scope = await resolveSchoolScope(tenantId, filters)
  const [assignments, periods, staff] = await Promise.all([
    staffRepo.countAssignmentsByStaff(tenantId, scope.academicYearId),
    academicsRepo.countTeacherPeriods(tenantId, scope.academicYearId),
    staffRepo.listStaffProfiles(tenantId, { isTeaching: true }, { take: 500 }),
  ])

  const assignmentsByStaff = new Map(
    assignments.map((row) => [
      row.staffProfileId,
      { count: row._count._all, weeklyPeriods: row._sum.weeklyPeriods ?? 0 },
    ]),
  )
  const periodsByStaff = new Map(
    periods
      .filter((row) => row.teacherStaffId !== null)
      .map((row) => [row.teacherStaffId as string, row._count._all]),
  )

  return staff.rows.map((row) => {
    const assignment = assignmentsByStaff.get(row.id)
    return {
      staffProfileId: row.id,
      staffCode: row.staffCode,
      name: `${row.firstName} ${row.lastName}`,
      designation: row.designation,
      assignmentCount: assignment?.count ?? 0,
      assignedWeeklyPeriods: assignment?.weeklyPeriods ?? 0,
      scheduledPeriods: periodsByStaff.get(row.id) ?? 0,
      maxWeeklyPeriods: row.maxWeeklyPeriods,
      utilizationPercent:
        row.maxWeeklyPeriods && row.maxWeeklyPeriods > 0
          ? Math.round(
              ((periodsByStaff.get(row.id) ?? 0) / row.maxWeeklyPeriods) * 1000,
            ) / 10
          : null,
    }
  })
}

// --- Contracts --------------------------------------------------------------

export async function listContracts(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    staffProfileId?: string
    statusCode?: string
    expiringBefore?: Date
  } = {},
) {
  return serializeRecords(await staffRepo.listStaffContracts(tenantId, filters))
}

export async function createContract(
  context: CurrentUserContext,
  tenantId: string,
  input: Omit<staffRepo.StaffContractWriteInput, 'contractNumber'> & {
    contractNumber?: string
  },
) {
  assertFound(
    await staffRepo.findStaffProfileById(tenantId, input.staffProfileId),
    'Staff member not found.',
  )
  if (input.endDate && input.endDate <= input.startDate) {
    throw new ValidationError('Contract end date must be after the start date.')
  }

  const contract = await prisma.$transaction(async (tx) => {
    const contractNumber =
      input.contractNumber ??
      (await nextDocumentNumber(tx, {
        tenantId,
        documentType: 'SCHOOL_CONTRACT',
      }))

    // A new active contract supersedes the previous one.
    const previous = await staffRepo.findActiveContract(
      tenantId,
      input.staffProfileId,
      tx,
    )
    if (previous) {
      await staffRepo.updateStaffContract(
        tenantId,
        previous.id,
        { statusCode: 'superseded' },
        context.profileId,
        tx,
      )
    }

    return staffRepo.createStaffContract(
      tenantId,
      { ...input, contractNumber, renewedFromId: previous?.id ?? null },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.hr.manage',
    'school_staff_contract',
    contract.id,
    { contractNumber: contract.contractNumber },
  )
  return serializeRecord(contract)
}

export async function updateContract(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<staffRepo.StaffContractWriteInput> & {
    statusCode?: string
    terminatedOn?: Date | null
    terminationReason?: string | null
  },
) {
  const updated = assertFound(
    await staffRepo.updateStaffContract(tenantId, id, input, context.profileId),
    'Contract not found.',
  )
  return serializeRecord(updated)
}

// --- Leave ------------------------------------------------------------------

export async function listLeaveRequests(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    staffProfileId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
) {
  return serializeRecords(
    await staffRepo.listSchoolLeaveRequests(tenantId, filters),
  )
}

export async function requestLeave(
  context: CurrentUserContext,
  tenantId: string,
  input: Omit<
    staffRepo.SchoolLeaveWriteInput,
    'requestNumber' | 'daysCount'
  > & {
    daysCount?: number
  },
) {
  if (input.toDate < input.fromDate) {
    throw new ValidationError('Leave end date must not precede the start date.')
  }

  const days =
    input.daysCount ??
    Math.max(
      1,
      Math.round(
        (input.toDate.getTime() - input.fromDate.getTime()) /
          (24 * 60 * 60 * 1000),
      ) + 1,
    )

  const request = await prisma.$transaction(async (tx) => {
    const requestNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_LEAVE_REQUEST',
    })

    return staffRepo.createSchoolLeaveRequest(
      tenantId,
      { ...input, requestNumber, daysCount: days },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.hr.manage',
    'school_leave_request',
    request.id,
    { requestNumber: request.requestNumber, daysCount: days },
  )
  return serializeRecord(request)
}

// Approving leave also marks the covered days as staff absence so the
// substitution planner and payroll link both see it.
export async function decideLeave(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: { decision: 'approved' | 'rejected'; reason?: string | null },
) {
  const request = assertFound(
    await staffRepo.findSchoolLeaveRequestById(tenantId, id),
    'Leave request not found.',
  )
  if (request.statusCode !== 'pending') {
    throw new ConflictError('This leave request has already been decided.')
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = assertFound(
      await staffRepo.updateSchoolLeaveRequest(
        tenantId,
        id,
        {
          statusCode: input.decision,
          approvedByProfileId: context.profileId,
          approvedAt: new Date(),
          rejectionReason: input.decision === 'rejected' ? input.reason : null,
        },
        context.profileId,
        tx,
      ),
      'Leave request not found.',
    )

    if (input.decision === 'approved') {
      const cursor = new Date(request.fromDate.getTime())
      while (cursor <= request.toDate) {
        await attendanceRepo.upsertStaffAttendance(
          tenantId,
          {
            staffProfileId: request.staffProfileId,
            employeeId: request.employeeId,
            attendanceDate: new Date(cursor.getTime()),
            statusCode: 'on_leave',
            leaveRequestId: id,
            reason: request.leaveTypeCode,
          },
          context.profileId,
          tx,
        )
        cursor.setUTCDate(cursor.getUTCDate() + 1)
      }
    }

    return next
  })

  await schoolAudit(
    context,
    tenantId,
    'school.hr.manage',
    'school_leave_request',
    id,
    { decision: input.decision },
  )
  return serializeRecord(updated)
}

// --- Payroll link -----------------------------------------------------------

export async function listPayrollLinks(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { periodCode?: string; staffProfileId?: string } = {},
) {
  const [rows, totals] = await Promise.all([
    staffRepo.listPayrollLinks(tenantId, filters),
    filters.periodCode
      ? staffRepo.sumPayrollForPeriod(tenantId, filters.periodCode)
      : Promise.resolve(null),
  ])

  return {
    rows: serializeRecords(rows),
    totals: totals
      ? {
          headcount: totals._count._all,
          gross: toNumber(totals._sum.grossAmount),
          deductions: toNumber(totals._sum.deductionAmount),
          net: toNumber(totals._sum.netAmount),
        }
      : null,
  }
}

// Builds the period's payroll link rows from contracts + attendance so the HR
// payroll run has school-specific inputs (days present, periods taught).
export async function syncPayrollPeriod(
  context: CurrentUserContext,
  tenantId: string,
  input: { periodCode: string; from: Date; to: Date },
) {
  const staff = await staffRepo.listStaffProfiles(
    tenantId,
    { statusCode: 'active' },
    { take: 1000 },
  )
  const scope = await resolveSchoolScope(tenantId)
  const periods = await academicsRepo.countTeacherPeriods(
    tenantId,
    scope.academicYearId,
  )
  const periodsByStaff = new Map(
    periods
      .filter((row) => row.teacherStaffId !== null)
      .map((row) => [row.teacherStaffId as string, row._count._all]),
  )

  let synced = 0

  for (const row of staff.rows) {
    const [contract, tallies] = await Promise.all([
      staffRepo.findActiveContract(tenantId, row.id),
      attendanceRepo.countStaffAttendanceForPeriod(
        tenantId,
        row.id,
        input.from,
        input.to,
      ),
    ])

    const present = tallies
      .filter((tally) => tally.statusCode === 'present')
      .reduce((total, tally) => total + tally._count._all, 0)
    const absent = tallies
      .filter((tally) => tally.statusCode === 'absent')
      .reduce((total, tally) => total + tally._count._all, 0)

    await staffRepo.upsertPayrollLink(
      tenantId,
      {
        staffProfileId: row.id,
        employeeId: row.employeeId,
        periodCode: input.periodCode,
        currencyCode: contract?.currencyCode ?? 'USD',
        grossAmount: contract ? toNumber(contract.baseSalary) : 0,
        deductionAmount: 0,
        netAmount: contract ? toNumber(contract.baseSalary) : 0,
        periodsTaught: periodsByStaff.get(row.id) ?? 0,
        daysPresent: present,
        daysAbsent: absent,
        statusCode: 'synced',
      },
      context.profileId,
    )
    synced += 1
  }

  await schoolAudit(
    context,
    tenantId,
    'school.hr.manage',
    'school_payroll_link',
    input.periodCode,
    { synced, periodCode: input.periodCode },
  )

  return { periodCode: input.periodCode, synced }
}
