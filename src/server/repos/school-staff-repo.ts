import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for the school staffing overlay on top of HR:
// staff profiles (linked to hr_employees), teaching assignments, contracts,
// leave requests, and the payroll link rows.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Staff profiles ---------------------------------------------------------

export interface StaffProfileWriteInput {
  employeeId?: string | null
  profileId?: string | null
  campusId?: string | null
  departmentId?: string | null
  staffCode: string
  firstName: string
  lastName: string
  nameAr?: string | null
  staffType?: string
  designation?: string | null
  email?: string | null
  phone?: string | null
  photoPath?: string | null
  qualification?: string | null
  specialization?: string | null
  experienceYears?: string | number | null
  joinedOn?: Date | null
  isTeaching?: boolean
  maxWeeklyPeriods?: number | null
  notes?: string | null
}

export async function listStaffProfiles(
  tenantId: string,
  filters: {
    staffType?: string
    campusId?: string
    statusCode?: string
    isTeaching?: boolean
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.staffType ? { staffType: filters.staffType } : {}),
    ...(filters.campusId ? { campusId: filters.campusId } : {}),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.isTeaching !== undefined
      ? { isTeaching: filters.isTeaching }
      : {}),
    ...(filters.search
      ? {
          OR: [
            {
              firstName: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              lastName: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              staffCode: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              designation: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolStaffProfile.findMany({
      where,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      skip: page.skip ?? 0,
      take: page.take ?? 100,
    }),
    client.schoolStaffProfile.count({ where }),
  ])
  return { rows, total }
}

export function findStaffProfileById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffProfile.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// The signed-in user's staff identity — the anchor for every teacher scope check.
export function findStaffProfileByProfileId(
  tenantId: string,
  profileId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffProfile.findFirst({
    where: { ...alive(tenantId), profileId },
  })
}

export function findStaffProfileByEmployeeId(
  tenantId: string,
  employeeId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffProfile.findFirst({
    where: { ...alive(tenantId), employeeId },
  })
}

export function findLatestStaffCode(
  tenantId: string,
  prefix: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffProfile.findFirst({
    where: { tenantId, staffCode: { startsWith: prefix } },
    orderBy: { staffCode: 'desc' },
    select: { staffCode: true },
  })
}

export function countStaffByType(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffProfile.groupBy({
    by: ['staffType'],
    where: { ...alive(tenantId), statusCode: 'active' },
    _count: { _all: true },
  })
}

export function createStaffProfile(
  tenantId: string,
  input: StaffProfileWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffProfile.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateStaffProfile(
  tenantId: string,
  id: string,
  input: Partial<StaffProfileWriteInput> & { statusCode?: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStaffProfile.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findStaffProfileById(tenantId, id, client)
}

export async function softDeleteStaffProfile(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStaffProfile.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, statusCode: 'inactive' },
  })
  return result.count > 0
}

// --- Teaching assignments ---------------------------------------------------

export interface TeacherAssignmentWriteInput {
  staffProfileId: string
  academicYearId: string
  termId?: string | null
  classId?: string | null
  sectionId?: string | null
  subjectId?: string | null
  assignmentType?: string
  weeklyPeriods?: number | null
  isClassTeacher?: boolean
  canEnterGrades?: boolean
  canMarkAttendance?: boolean
  effectiveFrom?: Date | null
  effectiveTo?: Date | null
}

export function listTeacherAssignments(
  tenantId: string,
  filters: {
    staffProfileId?: string
    academicYearId?: string
    sectionId?: string
    subjectId?: string
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolTeacherAssignment.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.staffProfileId
        ? { staffProfileId: filters.staffProfileId }
        : {}),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 1000,
  })
}

export function findTeacherAssignmentById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTeacherAssignment.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// Backs the teacher scope check: an active assignment covering the section and
// (optionally) the subject, carrying the capability the caller is exercising.
// A section-wide assignment (`subjectId: null`, e.g. class teacher) also grants
// access to every subject in that section.
export function findScopedAssignment(
  tenantId: string,
  args: {
    staffProfileId: string
    sectionId: string
    subjectId?: string | null
    capability: 'grades' | 'attendance'
  },
  client: PrismaClientLike = prisma,
) {
  return client.schoolTeacherAssignment.findFirst({
    where: {
      ...alive(tenantId),
      statusCode: 'active',
      staffProfileId: args.staffProfileId,
      sectionId: args.sectionId,
      ...(args.capability === 'grades'
        ? { canEnterGrades: true }
        : { canMarkAttendance: true }),
      ...(args.subjectId
        ? { OR: [{ subjectId: args.subjectId }, { subjectId: null }] }
        : {}),
    },
  })
}

export function createTeacherAssignment(
  tenantId: string,
  input: TeacherAssignmentWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTeacherAssignment.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateTeacherAssignment(
  tenantId: string,
  id: string,
  input: Partial<TeacherAssignmentWriteInput> & { statusCode?: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTeacherAssignment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findTeacherAssignmentById(tenantId, id, client)
}

export async function softDeleteTeacherAssignment(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTeacherAssignment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, statusCode: 'inactive' },
  })
  return result.count > 0
}

export function countAssignmentsByStaff(
  tenantId: string,
  academicYearId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTeacherAssignment.groupBy({
    by: ['staffProfileId'],
    where: { ...alive(tenantId), academicYearId, statusCode: 'active' },
    _count: { _all: true },
    _sum: { weeklyPeriods: true },
  })
}

// --- Contracts --------------------------------------------------------------

export interface StaffContractWriteInput {
  staffProfileId: string
  employeeId?: string | null
  contractNumber: string
  contractType?: string
  startDate: Date
  endDate?: Date | null
  probationEndDate?: Date | null
  currencyCode?: string
  baseSalary?: string | number | null
  weeklyHours?: string | number | null
  noticePeriodDays?: number | null
  documentPath?: string | null
  renewedFromId?: string | null
}

export function listStaffContracts(
  tenantId: string,
  filters: {
    staffProfileId?: string
    statusCode?: string
    expiringBefore?: Date
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffContract.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.staffProfileId
        ? { staffProfileId: filters.staffProfileId }
        : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.expiringBefore
        ? { endDate: { not: null, lte: filters.expiringBefore } }
        : {}),
    },
    orderBy: { startDate: 'desc' },
    take: 500,
  })
}

export function findStaffContractById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffContract.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function findActiveContract(
  tenantId: string,
  staffProfileId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffContract.findFirst({
    where: { ...alive(tenantId), staffProfileId, statusCode: 'active' },
    orderBy: { startDate: 'desc' },
  })
}

export function createStaffContract(
  tenantId: string,
  input: StaffContractWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStaffContract.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateStaffContract(
  tenantId: string,
  id: string,
  input: Partial<StaffContractWriteInput> & {
    statusCode?: string
    terminatedOn?: Date | null
    terminationReason?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStaffContract.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findStaffContractById(tenantId, id, client)
}

// --- Leave requests ---------------------------------------------------------

export interface SchoolLeaveWriteInput {
  staffProfileId: string
  employeeId?: string | null
  hrLeaveRequestId?: string | null
  requestNumber: string
  leaveTypeCode: string
  fromDate: Date
  toDate: Date
  daysCount: string | number
  reason?: string | null
  documentPath?: string | null
}

export function listSchoolLeaveRequests(
  tenantId: string,
  filters: {
    staffProfileId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolLeaveRequest.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.staffProfileId
        ? { staffProfileId: filters.staffProfileId }
        : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from ? { toDate: { gte: filters.from } } : {}),
      ...(filters.to ? { fromDate: { lte: filters.to } } : {}),
    },
    orderBy: { fromDate: 'desc' },
    take: 500,
  })
}

export function findSchoolLeaveRequestById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolLeaveRequest.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// Approved leave overlapping a date — drives substitution suggestions.
export function listApprovedLeaveOn(
  tenantId: string,
  onDate: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolLeaveRequest.findMany({
    where: {
      ...alive(tenantId),
      statusCode: 'approved',
      fromDate: { lte: onDate },
      toDate: { gte: onDate },
    },
  })
}

export function createSchoolLeaveRequest(
  tenantId: string,
  input: SchoolLeaveWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolLeaveRequest.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateSchoolLeaveRequest(
  tenantId: string,
  id: string,
  input: {
    statusCode?: string
    approvalRequestId?: string | null
    approvedByProfileId?: string | null
    approvedAt?: Date | null
    rejectionReason?: string | null
    substitutionArranged?: boolean
    hrLeaveRequestId?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolLeaveRequest.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findSchoolLeaveRequestById(tenantId, id, client)
}

// --- Payroll link -----------------------------------------------------------

export interface PayrollLinkWriteInput {
  staffProfileId: string
  employeeId?: string | null
  hrPayrollRunId?: string | null
  hrPayrollDetailId?: string | null
  periodCode: string
  currencyCode?: string
  grossAmount?: string | number
  deductionAmount?: string | number
  netAmount?: string | number
  periodsTaught?: number | null
  daysPresent?: string | number | null
  daysAbsent?: string | number | null
  statusCode?: string
}

export function listPayrollLinks(
  tenantId: string,
  filters: {
    periodCode?: string
    staffProfileId?: string
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolPayrollLink.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.periodCode ? { periodCode: filters.periodCode } : {}),
      ...(filters.staffProfileId
        ? { staffProfileId: filters.staffProfileId }
        : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    },
    orderBy: { periodCode: 'desc' },
    take: 1000,
  })
}

export function upsertPayrollLink(
  tenantId: string,
  input: PayrollLinkWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPayrollLink.upsert({
    where: {
      tenantId_staffProfileId_periodCode: {
        tenantId,
        staffProfileId: input.staffProfileId,
        periodCode: input.periodCode,
      },
    },
    update: {
      ...definedOnly(input),
      syncedAt: new Date(),
      deletedAt: null,
      updatedBy: actorId,
    },
    create: {
      tenantId,
      ...input,
      syncedAt: new Date(),
      ...auditCreate(actorId),
    },
  })
}

export function sumPayrollForPeriod(
  tenantId: string,
  periodCode: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPayrollLink.aggregate({
    where: { ...alive(tenantId), periodCode },
    _sum: { grossAmount: true, deductionAmount: true, netAmount: true },
    _count: { _all: true },
  })
}
