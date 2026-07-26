import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for the school academic structure: profile, campuses,
// academic years, terms, grade levels, classes, sections, subjects, and rooms.
// The configurable layer (bell periods, calendar, grading, promotion) lives in
// school-config-repo.ts.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- School profile ---------------------------------------------------------

export interface SchoolProfileWriteInput {
  schoolName: string
  schoolNameAr?: string | null
  schoolType?: string
  curriculum?: string | null
  boardAffiliation?: string | null
  registrationNumber?: string | null
  principalStaffId?: string | null
  email?: string | null
  phone?: string | null
  website?: string | null
  addressLine?: string | null
  city?: string | null
  country?: string | null
  logoPath?: string | null
  currencyCode?: string
  weekStartDay?: number
  workingDays?: JsonInput
  gradingSystem?: string
  studentCodePrefix?: string
  settings?: JsonInput
}

export function findProfile(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTenantProfile.findFirst({ where: alive(tenantId) })
}

export async function upsertProfile(
  tenantId: string,
  input: SchoolProfileWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const existing = await findProfile(tenantId, client)
  const data = definedOnly({
    ...input,
    workingDays: input.workingDays ?? undefined,
    settings: input.settings ?? undefined,
  })

  if (!existing) {
    return client.schoolTenantProfile.create({
      data: {
        tenantId,
        schoolName: input.schoolName,
        ...data,
        ...auditCreate(actorId),
      },
    })
  }

  return client.schoolTenantProfile.update({
    where: { id: existing.id },
    data: { ...data, updatedBy: actorId },
  })
}

// --- Campuses ---------------------------------------------------------------

export interface CampusWriteInput {
  code: string
  name: string
  nameAr?: string | null
  campusType?: string
  principalStaffId?: string | null
  locationId?: string | null
  addressLine?: string | null
  city?: string | null
  phone?: string | null
  email?: string | null
  timezone?: string
  capacity?: number | null
  isPrimary?: boolean
  isActive?: boolean
}

export function listCampuses(
  tenantId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolCampus.findMany({
    where: {
      ...alive(tenantId),
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
  })
}

export function findCampusById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolCampus.findFirst({ where: { id, ...alive(tenantId) } })
}

export function findPrimaryCampus(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolCampus.findFirst({
    where: { ...alive(tenantId), isActive: true },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  })
}

export function createCampus(
  tenantId: string,
  input: CampusWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolCampus.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateCampus(
  tenantId: string,
  id: string,
  input: Partial<CampusWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolCampus.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findCampusById(tenantId, id, client)
}

export async function softDeleteCampus(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolCampus.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Academic years ---------------------------------------------------------

export interface AcademicYearWriteInput {
  campusId?: string | null
  code: string
  name: string
  startDate: Date
  endDate: Date
  statusCode?: string
  isCurrent?: boolean
  resultsLocked?: boolean
}

export function listAcademicYears(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAcademicYear.findMany({
    where: alive(tenantId),
    orderBy: { startDate: 'desc' },
  })
}

export function findAcademicYearById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAcademicYear.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function findCurrentAcademicYear(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAcademicYear.findFirst({
    where: { ...alive(tenantId), isCurrent: true },
  })
}

export function createAcademicYear(
  tenantId: string,
  input: AcademicYearWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAcademicYear.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateAcademicYear(
  tenantId: string,
  id: string,
  input: Partial<AcademicYearWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolAcademicYear.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findAcademicYearById(tenantId, id, client)
}

// Only one year may carry `isCurrent`; callers flip the rest inside the same tx.
export function clearCurrentAcademicYear(
  tenantId: string,
  exceptId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAcademicYear.updateMany({
    where: { ...alive(tenantId), isCurrent: true, id: { not: exceptId } },
    data: { isCurrent: false },
  })
}

export async function softDeleteAcademicYear(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolAcademicYear.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Terms ------------------------------------------------------------------

export interface TermWriteInput {
  academicYearId: string
  code: string
  name: string
  sequence?: number
  startDate: Date
  endDate: Date
  statusCode?: string
  isCurrent?: boolean
  weightPercent?: string | number | null
}

export function listTerms(
  tenantId: string,
  filters: { academicYearId?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolTerm.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
    },
    orderBy: [{ startDate: 'asc' }, { sequence: 'asc' }],
  })
}

export function findTermById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTerm.findFirst({ where: { id, ...alive(tenantId) } })
}

export function findCurrentTerm(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTerm.findFirst({
    where: { ...alive(tenantId), isCurrent: true },
  })
}

export function createTerm(
  tenantId: string,
  input: TermWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTerm.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateTerm(
  tenantId: string,
  id: string,
  input: Partial<TermWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTerm.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findTermById(tenantId, id, client)
}

export function clearCurrentTerm(
  tenantId: string,
  exceptId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTerm.updateMany({
    where: { ...alive(tenantId), isCurrent: true, id: { not: exceptId } },
    data: { isCurrent: false },
  })
}

export async function softDeleteTerm(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTerm.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Grade levels -----------------------------------------------------------

export interface GradeLevelWriteInput {
  code: string
  name: string
  nameAr?: string | null
  stageCode?: string
  sequence?: number
  minAge?: number | null
  maxAge?: number | null
  isActive?: boolean
}

export function listGradeLevels(
  tenantId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeLevel.findMany({
    where: {
      ...alive(tenantId),
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { sequence: 'asc' },
  })
}

export function findGradeLevelById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeLevel.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// Next grade in the ladder — the promotion engine's target grade.
export function findNextGradeLevel(
  tenantId: string,
  sequence: number,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeLevel.findFirst({
    where: { ...alive(tenantId), isActive: true, sequence: { gt: sequence } },
    orderBy: { sequence: 'asc' },
  })
}

export function createGradeLevel(
  tenantId: string,
  input: GradeLevelWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradeLevel.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateGradeLevel(
  tenantId: string,
  id: string,
  input: Partial<GradeLevelWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolGradeLevel.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findGradeLevelById(tenantId, id, client)
}

export async function softDeleteGradeLevel(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolGradeLevel.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Classes ----------------------------------------------------------------

export interface ClassWriteInput {
  campusId: string
  gradeLevelId: string
  academicYearId: string
  code: string
  name: string
  capacity?: number | null
  classTeacherStaffId?: string | null
  statusCode?: string
  isActive?: boolean
}

export function listClasses(
  tenantId: string,
  filters: {
    academicYearId?: string
    campusId?: string
    gradeLevelId?: string
    includeInactive?: boolean
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolClass.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.campusId ? { campusId: filters.campusId } : {}),
      ...(filters.gradeLevelId ? { gradeLevelId: filters.gradeLevelId } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { name: 'asc' },
  })
}

export function findClassById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolClass.findFirst({ where: { id, ...alive(tenantId) } })
}

export function createClass(
  tenantId: string,
  input: ClassWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolClass.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateClass(
  tenantId: string,
  id: string,
  input: Partial<ClassWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolClass.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findClassById(tenantId, id, client)
}

export async function softDeleteClass(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolClass.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Sections ---------------------------------------------------------------

export interface SectionWriteInput {
  classId: string
  roomId?: string | null
  code: string
  name: string
  capacity?: number | null
  classTeacherStaffId?: string | null
  isActive?: boolean
}

export function listSections(
  tenantId: string,
  filters: { classId?: string; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolSection.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { name: 'asc' },
  })
}

export function findSectionById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolSection.findFirst({ where: { id, ...alive(tenantId) } })
}

export function createSection(
  tenantId: string,
  input: SectionWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolSection.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateSection(
  tenantId: string,
  id: string,
  input: Partial<SectionWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolSection.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findSectionById(tenantId, id, client)
}

export async function softDeleteSection(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolSection.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

export function adjustSectionEnrolledCount(
  tenantId: string,
  id: string,
  delta: number,
  client: PrismaClientLike = prisma,
) {
  return client.schoolSection.updateMany({
    where: { id, ...alive(tenantId) },
    data: { enrolledCount: { increment: delta } },
  })
}

// --- Subjects ---------------------------------------------------------------

export interface SubjectWriteInput {
  gradeLevelId?: string | null
  departmentId?: string | null
  code: string
  name: string
  nameAr?: string | null
  subjectType?: string
  isElective?: boolean
  creditHours?: string | number | null
  maxMark?: string | number
  passMark?: string | number
  weightPercent?: string | number | null
  isActive?: boolean
}

export function listSubjects(
  tenantId: string,
  filters: { gradeLevelId?: string; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolSubject.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.gradeLevelId
        ? {
            OR: [
              { gradeLevelId: filters.gradeLevelId },
              { gradeLevelId: null },
            ],
          }
        : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { name: 'asc' },
  })
}

export function findSubjectById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolSubject.findFirst({ where: { id, ...alive(tenantId) } })
}

export function createSubject(
  tenantId: string,
  input: SubjectWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolSubject.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateSubject(
  tenantId: string,
  id: string,
  input: Partial<SubjectWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolSubject.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findSubjectById(tenantId, id, client)
}

export async function softDeleteSubject(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolSubject.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Rooms ------------------------------------------------------------------

export interface RoomWriteInput {
  campusId: string
  code: string
  name: string
  roomType?: string
  floorLabel?: string | null
  building?: string | null
  capacity?: number | null
  isBookable?: boolean
  isActive?: boolean
}

export function listRooms(
  tenantId: string,
  filters: { campusId?: string; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolRoom.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.campusId ? { campusId: filters.campusId } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { name: 'asc' },
  })
}

export function findRoomById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolRoom.findFirst({ where: { id, ...alive(tenantId) } })
}

export function createRoom(
  tenantId: string,
  input: RoomWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolRoom.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateRoom(
  tenantId: string,
  id: string,
  input: Partial<RoomWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolRoom.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findRoomById(tenantId, id, client)
}

export async function softDeleteRoom(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolRoom.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}
