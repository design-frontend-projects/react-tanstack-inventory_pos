import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for the admissions funnel: inquiry sources,
// inquiries, applications (+ documents, interviews, tests, status history), and
// enrollment rows.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Inquiry sources --------------------------------------------------------

export interface InquirySourceWriteInput {
  code: string
  name: string
  channelCode?: string
  crmCampaignId?: string | null
  displayOrder?: number
  isActive?: boolean
}

export function listInquirySources(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInquirySource.findMany({
    where: alive(tenantId),
    orderBy: { displayOrder: 'asc' },
  })
}

export function createInquirySource(
  tenantId: string,
  input: InquirySourceWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInquirySource.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export function updateInquirySource(
  tenantId: string,
  id: string,
  input: Partial<InquirySourceWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInquirySource.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
}

// --- Inquiries --------------------------------------------------------------

export interface InquiryWriteInput {
  campusId?: string | null
  sourceId?: string | null
  crmCustomerId?: string | null
  guardianName: string
  guardianPhone?: string | null
  guardianEmail?: string | null
  studentName: string
  studentDateOfBirth?: Date | null
  genderCode?: string | null
  gradeLevelId?: string | null
  academicYearId?: string | null
  statusCode?: string
  priorityCode?: string
  assignedStaffId?: string | null
  followUpAt?: Date | null
  notes?: string | null
}

export interface InquiryFilters {
  statusCode?: string
  sourceId?: string
  gradeLevelId?: string
  academicYearId?: string
  assignedStaffId?: string
  search?: string
  from?: Date
  to?: Date
}

function inquiryWhere(tenantId: string, filters: InquiryFilters) {
  return {
    ...alive(tenantId),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.sourceId ? { sourceId: filters.sourceId } : {}),
    ...(filters.gradeLevelId ? { gradeLevelId: filters.gradeLevelId } : {}),
    ...(filters.academicYearId
      ? { academicYearId: filters.academicYearId }
      : {}),
    ...(filters.assignedStaffId
      ? { assignedStaffId: filters.assignedStaffId }
      : {}),
    ...(filters.from ? { createdAt: { gte: filters.from } } : {}),
    ...(filters.to ? { createdAt: { lte: filters.to } } : {}),
    ...(filters.search
      ? {
          OR: [
            {
              studentName: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              guardianName: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              guardianPhone: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              inquiryNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
}

export async function listInquiries(
  tenantId: string,
  filters: InquiryFilters = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = inquiryWhere(tenantId, filters)
  const [rows, total] = await Promise.all([
    client.schoolInquiry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolInquiry.count({ where }),
  ])
  return { rows, total }
}

export function countInquiriesByStatus(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInquiry.groupBy({
    by: ['statusCode'],
    where: alive(tenantId),
    _count: { _all: true },
  })
}

export function countInquiriesBySource(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInquiry.groupBy({
    by: ['sourceId'],
    where: alive(tenantId),
    _count: { _all: true },
  })
}

export function findInquiryById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInquiry.findFirst({ where: { id, ...alive(tenantId) } })
}

export function createInquiry(
  tenantId: string,
  input: InquiryWriteInput & { inquiryNumber: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInquiry.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateInquiry(
  tenantId: string,
  id: string,
  input: Partial<InquiryWriteInput> & {
    lastContactedAt?: Date | null
    convertedAt?: Date | null
    applicationId?: string | null
    lostReason?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolInquiry.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findInquiryById(tenantId, id, client)
}

export async function softDeleteInquiry(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolInquiry.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Applications -----------------------------------------------------------

export interface ApplicationWriteInput {
  campusId: string
  inquiryId?: string | null
  sourceId?: string | null
  academicYearId: string
  gradeLevelId: string
  preferredSectionId?: string | null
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
  previousSchool?: string | null
  applicationType?: string
  guardianName: string
  guardianRelation?: string | null
  guardianPhone?: string | null
  guardianEmail?: string | null
  addressLine?: string | null
  city?: string | null
  formData?: JsonInput
}

export interface ApplicationFilters {
  statusCode?: string
  stageCode?: string
  academicYearId?: string
  gradeLevelId?: string
  campusId?: string
  documentsVerified?: boolean
  search?: string
}

function applicationWhere(tenantId: string, filters: ApplicationFilters) {
  return {
    ...alive(tenantId),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.stageCode ? { stageCode: filters.stageCode } : {}),
    ...(filters.academicYearId
      ? { academicYearId: filters.academicYearId }
      : {}),
    ...(filters.gradeLevelId ? { gradeLevelId: filters.gradeLevelId } : {}),
    ...(filters.campusId ? { campusId: filters.campusId } : {}),
    ...(filters.documentsVerified !== undefined
      ? { documentsVerified: filters.documentsVerified }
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
              guardianName: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              applicationNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
}

export async function listApplications(
  tenantId: string,
  filters: ApplicationFilters = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = applicationWhere(tenantId, filters)
  const [rows, total] = await Promise.all([
    client.schoolApplication.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolApplication.count({ where }),
  ])
  return { rows, total }
}

export function countApplicationsByStage(
  tenantId: string,
  filters: { academicYearId?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplication.groupBy({
    by: ['stageCode'],
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
    },
    _count: { _all: true },
  })
}

export function countApplicationsByStatus(
  tenantId: string,
  filters: { academicYearId?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplication.groupBy({
    by: ['statusCode'],
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
    },
    _count: { _all: true },
  })
}

export function findApplicationById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplication.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createApplication(
  tenantId: string,
  input: ApplicationWriteInput & { applicationNumber: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplication.create({
    data: {
      tenantId,
      ...input,
      formData: input.formData ?? {},
      ...auditCreate(actorId),
    },
  })
}

export interface ApplicationStatusPatch {
  statusCode?: string
  stageCode?: string
  documentsVerified?: boolean
  reviewedByStaffId?: string | null
  reviewedAt?: Date | null
  decisionCode?: string | null
  decisionReason?: string | null
  waitlistRank?: number | null
  submittedAt?: Date | null
  enrolledAt?: Date | null
  studentId?: string | null
}

export async function updateApplication(
  tenantId: string,
  id: string,
  input: Partial<ApplicationWriteInput> & ApplicationStatusPatch,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolApplication.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findApplicationById(tenantId, id, client)
}

export async function softDeleteApplication(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolApplication.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

export function nextWaitlistRank(
  tenantId: string,
  academicYearId: string,
  gradeLevelId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplication.count({
    where: {
      ...alive(tenantId),
      academicYearId,
      gradeLevelId,
      statusCode: 'waitlisted',
    },
  })
}

// --- Application documents --------------------------------------------------

export interface ApplicationDocumentWriteInput {
  applicationId: string
  documentType: string
  documentName: string
  filePath?: string | null
  fileSizeBytes?: number | null
  mimeType?: string | null
  isRequired?: boolean
  expiresAt?: Date | null
}

export function listApplicationDocuments(
  tenantId: string,
  applicationId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplicationDocument.findMany({
    where: { ...alive(tenantId), applicationId },
    orderBy: { createdAt: 'asc' },
  })
}

export function listPendingVerificationDocuments(
  tenantId: string,
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplicationDocument.findMany({
    where: { ...alive(tenantId), isVerified: false },
    orderBy: { createdAt: 'asc' },
    skip: page.skip ?? 0,
    take: page.take ?? 100,
  })
}

export function createApplicationDocument(
  tenantId: string,
  input: ApplicationDocumentWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplicationDocument.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export function verifyApplicationDocument(
  tenantId: string,
  id: string,
  input: {
    isVerified: boolean
    verifiedByStaffId?: string | null
    rejectionReason?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplicationDocument.updateMany({
    where: { id, ...alive(tenantId) },
    data: {
      isVerified: input.isVerified,
      verifiedByStaffId: input.verifiedByStaffId ?? null,
      verifiedAt: input.isVerified ? new Date() : null,
      rejectionReason: input.rejectionReason ?? null,
      updatedBy: actorId,
    },
  })
}

export async function countUnverifiedDocuments(
  tenantId: string,
  applicationId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplicationDocument.count({
    where: {
      ...alive(tenantId),
      applicationId,
      isRequired: true,
      isVerified: false,
    },
  })
}

export async function softDeleteApplicationDocument(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolApplicationDocument.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Interviews + admission tests -------------------------------------------

export interface InterviewWriteInput {
  applicationId: string
  interviewType?: string
  scheduledAt: Date
  durationMinutes?: number
  roomId?: string | null
  interviewerStaffId?: string | null
  notes?: string | null
}

export function listInterviews(
  tenantId: string,
  filters: {
    applicationId?: string
    from?: Date
    to?: Date
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolInterview.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.applicationId
        ? { applicationId: filters.applicationId }
        : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from || filters.to
        ? {
            scheduledAt: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { scheduledAt: 'asc' },
  })
}

export function createInterview(
  tenantId: string,
  input: InterviewWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInterview.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export function updateInterview(
  tenantId: string,
  id: string,
  input: Partial<InterviewWriteInput> & {
    statusCode?: string
    outcomeCode?: string | null
    score?: string | number | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolInterview.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
}

export interface AdmissionTestWriteInput {
  applicationId: string
  testName: string
  subjectId?: string | null
  scheduledAt: Date
  roomId?: string | null
  invigilatorStaffId?: string | null
  maxMark?: string | number
  passMark?: string | number
  notes?: string | null
}

export function listAdmissionTests(
  tenantId: string,
  filters: {
    applicationId?: string
    from?: Date
    to?: Date
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolTest.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.applicationId
        ? { applicationId: filters.applicationId }
        : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from || filters.to
        ? {
            scheduledAt: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { scheduledAt: 'asc' },
  })
}

export function createAdmissionTest(
  tenantId: string,
  input: AdmissionTestWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTest.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export function updateAdmissionTest(
  tenantId: string,
  id: string,
  input: Partial<AdmissionTestWriteInput> & {
    statusCode?: string
    obtainedMark?: string | number | null
    resultCode?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTest.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
}

// --- Enrollment -------------------------------------------------------------

export interface EnrollmentWriteInput {
  studentId: string
  applicationId?: string | null
  academicYearId: string
  campusId: string
  gradeLevelId: string
  classId: string
  sectionId: string
  rollNumber?: string | null
  enrollmentType?: string
  enrolledOn: Date
  feeStructureId?: string | null
}

export function listEnrollments(
  tenantId: string,
  filters: {
    academicYearId?: string
    sectionId?: string
    classId?: string
    studentId?: string
    statusCode?: string
    isCurrent?: boolean
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolEnrollment.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.isCurrent !== undefined
        ? { isCurrent: filters.isCurrent }
        : {}),
    },
    orderBy: { enrolledOn: 'desc' },
  })
}

export function findEnrollmentById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolEnrollment.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function findCurrentEnrollment(
  tenantId: string,
  studentId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolEnrollment.findFirst({
    where: { ...alive(tenantId), studentId, isCurrent: true },
  })
}

// Guards the "one active class per student" rule: any other live, active
// enrollment row for the same student blocks a new one.
export function findConflictingEnrollment(
  tenantId: string,
  studentId: string,
  exceptId?: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolEnrollment.findFirst({
    where: {
      ...alive(tenantId),
      studentId,
      statusCode: 'active',
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  })
}

export function createEnrollment(
  tenantId: string,
  input: EnrollmentWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolEnrollment.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateEnrollment(
  tenantId: string,
  id: string,
  input: Partial<EnrollmentWriteInput> & {
    statusCode?: string
    isCurrent?: boolean
    leftOn?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolEnrollment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findEnrollmentById(tenantId, id, client)
}

export function countEnrollmentsBySection(
  tenantId: string,
  academicYearId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolEnrollment.groupBy({
    by: ['sectionId'],
    where: { ...alive(tenantId), academicYearId, statusCode: 'active' },
    _count: { _all: true },
  })
}

// --- Status history ---------------------------------------------------------

export function listApplicationHistory(
  tenantId: string,
  applicationId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplicationStatusHistory.findMany({
    where: { tenantId, applicationId },
    orderBy: { occurredAt: 'desc' },
  })
}

export function recordApplicationHistory(
  tenantId: string,
  input: {
    applicationId: string
    fromStatus?: string | null
    toStatus: string
    fromStage?: string | null
    toStage?: string | null
    changedByProfileId?: string | null
    reason?: string | null
  },
  client: PrismaClientLike = prisma,
) {
  return client.schoolApplicationStatusHistory.create({
    data: { tenantId, ...input },
  })
}
