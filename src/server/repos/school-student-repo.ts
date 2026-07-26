import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for the student master: students, guardians and the
// student↔guardian link, documents, health profile, transfers, and the status
// history trail.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Students ---------------------------------------------------------------

export interface StudentWriteInput {
  campusId: string
  admissionNumber?: string | null
  profileId?: string | null
  crmCustomerId?: string | null
  firstName: string
  middleName?: string | null
  lastName: string
  nameAr?: string | null
  dateOfBirth: Date
  genderCode: string
  nationality?: string | null
  nationalId?: string | null
  bloodGroup?: string | null
  religion?: string | null
  photoPath?: string | null
  email?: string | null
  phone?: string | null
  addressLine?: string | null
  city?: string | null
  country?: string | null
  admissionDate?: Date | null
  transportRequired?: boolean
  medicalAlert?: string | null
  notes?: string | null
}

export interface StudentFilters {
  statusCode?: string
  campusId?: string
  classId?: string
  sectionId?: string
  gradeLevelId?: string
  search?: string
}

function studentWhere(tenantId: string, filters: StudentFilters) {
  return {
    ...alive(tenantId),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.campusId ? { campusId: filters.campusId } : {}),
    ...(filters.classId ? { currentClassId: filters.classId } : {}),
    ...(filters.sectionId ? { currentSectionId: filters.sectionId } : {}),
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
              studentCode: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              admissionNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              phone: { contains: filters.search, mode: 'insensitive' as const },
            },
          ],
        }
      : {}),
  }
}

export async function listStudents(
  tenantId: string,
  filters: StudentFilters = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = studentWhere(tenantId, filters)
  const [rows, total] = await Promise.all([
    client.schoolStudent.findMany({
      where,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolStudent.count({ where }),
  ])
  return { rows, total }
}

export function listStudentsBySection(
  tenantId: string,
  sectionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudent.findMany({
    where: {
      ...alive(tenantId),
      currentSectionId: sectionId,
      statusCode: 'active',
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  })
}

export function findStudentById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudent.findFirst({ where: { id, ...alive(tenantId) } })
}

export function findStudentByCode(
  tenantId: string,
  studentCode: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudent.findFirst({
    where: { ...alive(tenantId), studentCode },
  })
}

export function findStudentByProfileId(
  tenantId: string,
  profileId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudent.findFirst({
    where: { ...alive(tenantId), profileId },
  })
}

export function countStudentsByStatus(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudent.groupBy({
    by: ['statusCode'],
    where: alive(tenantId),
    _count: { _all: true },
  })
}

export function countStudentsByGender(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudent.groupBy({
    by: ['genderCode'],
    where: { ...alive(tenantId), statusCode: 'active' },
    _count: { _all: true },
  })
}

export function createStudent(
  tenantId: string,
  input: StudentWriteInput & { studentCode: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudent.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export interface StudentPlacementPatch {
  currentEnrollmentId?: string | null
  currentClassId?: string | null
  currentSectionId?: string | null
  statusCode?: string
  hasPortalAccess?: boolean
}

export async function updateStudent(
  tenantId: string,
  id: string,
  input: Partial<StudentWriteInput> & StudentPlacementPatch,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStudent.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findStudentById(tenantId, id, client)
}

export async function softDeleteStudent(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStudent.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, statusCode: 'inactive' },
  })
  return result.count > 0
}

// Highest existing student code suffix, used to mint the next sequential code.
export function findLatestStudentCode(
  tenantId: string,
  prefix: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudent.findFirst({
    where: { tenantId, studentCode: { startsWith: prefix } },
    orderBy: { studentCode: 'desc' },
    select: { studentCode: true },
  })
}

// --- Guardians --------------------------------------------------------------

export interface GuardianWriteInput {
  guardianCode?: string | null
  profileId?: string | null
  crmCustomerId?: string | null
  firstName: string
  lastName: string
  nameAr?: string | null
  relationCode?: string
  nationalId?: string | null
  occupation?: string | null
  employer?: string | null
  email?: string | null
  phone?: string | null
  altPhone?: string | null
  whatsappPhone?: string | null
  addressLine?: string | null
  city?: string | null
  preferredLanguage?: string
  preferredChannel?: string
  hasPortalAccess?: boolean
  isActive?: boolean
}

export async function listGuardians(
  tenantId: string,
  filters: { search?: string } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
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
              phone: { contains: filters.search, mode: 'insensitive' as const },
            },
            {
              email: { contains: filters.search, mode: 'insensitive' as const },
            },
          ],
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolGuardian.findMany({
      where,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolGuardian.count({ where }),
  ])
  return { rows, total }
}

export function findGuardianById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGuardian.findFirst({ where: { id, ...alive(tenantId) } })
}

export function findGuardianByProfileId(
  tenantId: string,
  profileId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGuardian.findFirst({
    where: { ...alive(tenantId), profileId },
  })
}

export function createGuardian(
  tenantId: string,
  input: GuardianWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGuardian.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateGuardian(
  tenantId: string,
  id: string,
  input: Partial<GuardianWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolGuardian.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findGuardianById(tenantId, id, client)
}

export async function softDeleteGuardian(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolGuardian.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Student ↔ guardian links -----------------------------------------------

export interface StudentGuardianWriteInput {
  studentId: string
  guardianId: string
  relationCode?: string
  isPrimary?: boolean
  isEmergencyContact?: boolean
  isFeePayer?: boolean
  canPickup?: boolean
  receivesNotifications?: boolean
  priorityOrder?: number
}

export function listStudentGuardians(
  tenantId: string,
  studentId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentGuardian.findMany({
    where: { ...alive(tenantId), studentId },
    orderBy: [{ isPrimary: 'desc' }, { priorityOrder: 'asc' }],
  })
}

export function listGuardianStudents(
  tenantId: string,
  guardianId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentGuardian.findMany({
    where: { ...alive(tenantId), guardianId },
    orderBy: { createdAt: 'asc' },
  })
}

export function listNotifiableGuardianLinks(
  tenantId: string,
  studentIds: Array<string>,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentGuardian.findMany({
    where: {
      ...alive(tenantId),
      studentId: { in: studentIds },
      receivesNotifications: true,
    },
  })
}

export function upsertStudentGuardian(
  tenantId: string,
  input: StudentGuardianWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentGuardian.upsert({
    where: {
      tenantId_studentId_guardianId: {
        tenantId,
        studentId: input.studentId,
        guardianId: input.guardianId,
      },
    },
    update: { ...definedOnly(input), deletedAt: null, updatedBy: actorId },
    create: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

// A student has at most one primary guardian; callers clear the rest in-tx.
export function clearPrimaryGuardian(
  tenantId: string,
  studentId: string,
  exceptGuardianId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentGuardian.updateMany({
    where: {
      ...alive(tenantId),
      studentId,
      isPrimary: true,
      guardianId: { not: exceptGuardianId },
    },
    data: { isPrimary: false },
  })
}

export async function softDeleteStudentGuardian(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStudentGuardian.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Student documents ------------------------------------------------------

export interface StudentDocumentWriteInput {
  studentId: string
  documentType: string
  documentName: string
  documentNumber?: string | null
  filePath?: string | null
  fileSizeBytes?: number | null
  mimeType?: string | null
  issuedOn?: Date | null
  expiresAt?: Date | null
  isConfidential?: boolean
}

export function listStudentDocuments(
  tenantId: string,
  filters: {
    studentId?: string
    documentType?: string
    isVerified?: boolean
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentDocument.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.documentType ? { documentType: filters.documentType } : {}),
      ...(filters.isVerified !== undefined
        ? { isVerified: filters.isVerified }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    skip: page.skip ?? 0,
    take: page.take ?? 100,
  })
}

export function createStudentDocument(
  tenantId: string,
  input: StudentDocumentWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentDocument.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export function verifyStudentDocument(
  tenantId: string,
  id: string,
  input: { isVerified: boolean; verifiedByStaffId?: string | null },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentDocument.updateMany({
    where: { id, ...alive(tenantId) },
    data: {
      isVerified: input.isVerified,
      verifiedByStaffId: input.verifiedByStaffId ?? null,
      verifiedAt: input.isVerified ? new Date() : null,
      updatedBy: actorId,
    },
  })
}

export async function softDeleteStudentDocument(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStudentDocument.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Health profile ---------------------------------------------------------

export interface HealthProfileWriteInput {
  bloodGroup?: string | null
  heightCm?: string | number | null
  weightKg?: string | number | null
  allergies?: string | null
  chronicConditions?: string | null
  medications?: string | null
  disabilities?: string | null
  dietaryRestrictions?: string | null
  physicianName?: string | null
  physicianPhone?: string | null
  insuranceProvider?: string | null
  insuranceNumber?: string | null
  emergencyContactName?: string | null
  emergencyContactPhone?: string | null
  vaccinationStatus?: string | null
  lastCheckupOn?: Date | null
  notes?: string | null
}

export function findHealthProfile(
  tenantId: string,
  studentId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentHealthProfile.findFirst({
    where: { ...alive(tenantId), studentId },
  })
}

export function upsertHealthProfile(
  tenantId: string,
  studentId: string,
  input: HealthProfileWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentHealthProfile.upsert({
    where: { studentId },
    update: { ...definedOnly(input), deletedAt: null, updatedBy: actorId },
    create: { tenantId, studentId, ...input, ...auditCreate(actorId) },
  })
}

// --- Transfers + withdrawals ------------------------------------------------

export interface StudentTransferWriteInput {
  studentId: string
  transferType?: string
  fromCampusId?: string | null
  toCampusId?: string | null
  fromClassId?: string | null
  toClassId?: string | null
  fromSectionId?: string | null
  toSectionId?: string | null
  externalSchoolName?: string | null
  effectiveOn: Date
  reason?: string | null
  documentPath?: string | null
}

export function listStudentTransfers(
  tenantId: string,
  filters: {
    studentId?: string
    statusCode?: string
    transferType?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentTransfer.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.transferType ? { transferType: filters.transferType } : {}),
    },
    orderBy: { effectiveOn: 'desc' },
  })
}

export function findStudentTransferById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentTransfer.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createStudentTransfer(
  tenantId: string,
  input: StudentTransferWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentTransfer.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateStudentTransfer(
  tenantId: string,
  id: string,
  input: Partial<StudentTransferWriteInput> & {
    statusCode?: string
    approvalRequestId?: string | null
    approvedByProfileId?: string | null
    approvedAt?: Date | null
    clearanceComplete?: boolean
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStudentTransfer.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findStudentTransferById(tenantId, id, client)
}

// --- Status history ---------------------------------------------------------

export function listStudentStatusHistory(
  tenantId: string,
  studentId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentStatusHistory.findMany({
    where: { tenantId, studentId },
    orderBy: { occurredAt: 'desc' },
  })
}

export function recordStudentStatusHistory(
  tenantId: string,
  input: {
    studentId: string
    fromStatus?: string | null
    toStatus: string
    reasonCode?: string | null
    reason?: string | null
    effectiveOn: Date
    changedByProfileId?: string | null
  },
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentStatusHistory.create({
    data: { tenantId, ...input },
  })
}
