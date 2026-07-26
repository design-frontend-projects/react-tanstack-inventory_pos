import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import * as admissionsRepo from '#/server/repos/school-admissions-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import { serializeRecord, serializeRecords } from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import {
  assertFound,
  resolveActingStaffId,
  resolveSchoolScope,
  schoolAudit,
} from '#/server/school/school-guards'
import { nextStudentCode } from '#/server/school/student-code'
import type { CurrentUserContext } from '#/types/auth'

// Admissions service: inquiry → application → document verification →
// interview/test → decision → enrollment.
//
// Business rules enforced here:
//   - an inquiry converts into exactly one application and is then closed
//   - an application cannot be accepted while required documents are unverified
//   - enrollment creates the student master record and the enrollment row in one
//     transaction, and a student may hold only one active enrollment
//   - waitlist rank is assigned per (academic year, grade level)

const APPLICATION_STAGES = [
  'submitted',
  'under_review',
  'documents',
  'assessment',
  'decision',
  'enrolled',
] as const

const TERMINAL_STATUSES = ['enrolled', 'rejected', 'withdrawn'] as const

function assertNotTerminal(statusCode: string) {
  if ((TERMINAL_STATUSES as ReadonlyArray<string>).includes(statusCode)) {
    throw new ConflictError(
      `This application is already ${statusCode} and can no longer be changed.`,
    )
  }
}

// --- Inquiries --------------------------------------------------------------

export async function listInquirySources(
  _context: CurrentUserContext,
  tenantId: string,
) {
  return serializeRecords(await admissionsRepo.listInquirySources(tenantId))
}

export async function createInquirySource(
  context: CurrentUserContext,
  tenantId: string,
  input: admissionsRepo.InquirySourceWriteInput,
) {
  const created = await admissionsRepo.createInquirySource(
    tenantId,
    input,
    context.profileId,
  )
  return serializeRecord(created)
}

export async function listInquiries(
  _context: CurrentUserContext,
  tenantId: string,
  filters: admissionsRepo.InquiryFilters = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await admissionsRepo.listInquiries(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function createInquiry(
  context: CurrentUserContext,
  tenantId: string,
  input: admissionsRepo.InquiryWriteInput,
) {
  const scope = await resolveSchoolScope(tenantId, {
    academicYearId: input.academicYearId ?? undefined,
    campusId: input.campusId ?? undefined,
  })

  const inquiry = await prisma.$transaction(async (tx) => {
    const inquiryNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_INQUIRY',
    })

    return admissionsRepo.createInquiry(
      tenantId,
      {
        ...input,
        campusId: input.campusId ?? scope.campusId,
        academicYearId: input.academicYearId ?? scope.academicYearId,
        inquiryNumber,
      },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.admissions.create',
    'school_inquiry',
    inquiry.id,
    { inquiryNumber: inquiry.inquiryNumber, studentName: inquiry.studentName },
  )
  return serializeRecord(inquiry)
}

export async function updateInquiry(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<admissionsRepo.InquiryWriteInput> & {
    lastContactedAt?: Date | null
    lostReason?: string | null
  },
) {
  const inquiry = assertFound(
    await admissionsRepo.updateInquiry(tenantId, id, input, context.profileId),
    'Inquiry not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.admissions.create',
    'school_inquiry',
    id,
    { statusCode: inquiry.statusCode },
  )
  return serializeRecord(inquiry)
}

export async function deleteInquiry(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await admissionsRepo.softDeleteInquiry(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) throw new ValidationError('Inquiry not found.')
  return { id }
}

// --- Applications -----------------------------------------------------------

export async function listApplications(
  _context: CurrentUserContext,
  tenantId: string,
  filters: admissionsRepo.ApplicationFilters = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await admissionsRepo.listApplications(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function getApplication(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const application = assertFound(
    await admissionsRepo.findApplicationById(tenantId, id),
    'Application not found.',
  )
  const [documents, interviews, tests, history] = await Promise.all([
    admissionsRepo.listApplicationDocuments(tenantId, id),
    admissionsRepo.listInterviews(tenantId, { applicationId: id }),
    admissionsRepo.listAdmissionTests(tenantId, { applicationId: id }),
    admissionsRepo.listApplicationHistory(tenantId, id),
  ])

  return {
    application: serializeRecord(application),
    documents: serializeRecords(documents),
    interviews: serializeRecords(interviews),
    tests: serializeRecords(tests),
    history: serializeRecords(history),
  }
}

export type ApplicationInput = Omit<
  admissionsRepo.ApplicationWriteInput,
  'formData'
> & { formData?: Record<string, unknown> }

export async function createApplication(
  context: CurrentUserContext,
  tenantId: string,
  input: ApplicationInput,
) {
  assertFound(
    await setupRepo.findGradeLevelById(tenantId, input.gradeLevelId),
    'Grade level not found.',
  )

  const application = await prisma.$transaction(async (tx) => {
    const applicationNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_APPLICATION',
    })
    const created = await admissionsRepo.createApplication(
      tenantId,
      {
        ...input,
        formData: input.formData as JsonInput | undefined,
        applicationNumber,
      },
      context.profileId,
      tx,
    )

    // Converting an inquiry closes it and points it at the new application.
    if (input.inquiryId) {
      await admissionsRepo.updateInquiry(
        tenantId,
        input.inquiryId,
        {
          statusCode: 'converted',
          convertedAt: new Date(),
          applicationId: created.id,
        },
        context.profileId,
        tx,
      )
    }

    await admissionsRepo.recordApplicationHistory(
      tenantId,
      {
        applicationId: created.id,
        toStatus: created.statusCode,
        toStage: created.stageCode,
        changedByProfileId: context.profileId,
        reason: 'Application created.',
      },
      tx,
    )

    return created
  })

  await schoolAudit(
    context,
    tenantId,
    'school.admissions.create',
    'school_application',
    application.id,
    { applicationNumber: application.applicationNumber },
  )
  return serializeRecord(application)
}

export async function updateApplication(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<ApplicationInput>,
) {
  const existing = assertFound(
    await admissionsRepo.findApplicationById(tenantId, id),
    'Application not found.',
  )
  assertNotTerminal(existing.statusCode)

  const updated = assertFound(
    await admissionsRepo.updateApplication(
      tenantId,
      id,
      { ...input, formData: input.formData as JsonInput | undefined },
      context.profileId,
    ),
    'Application not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.admissions.create',
    'school_application',
    id,
    { applicationNumber: updated.applicationNumber },
  )
  return serializeRecord(updated)
}

export async function submitApplication(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const existing = assertFound(
    await admissionsRepo.findApplicationById(tenantId, id),
    'Application not found.',
  )
  if (existing.statusCode !== 'draft') {
    throw new ConflictError('Only a draft application can be submitted.')
  }

  return transitionApplication(context, tenantId, id, {
    statusCode: 'submitted',
    stageCode: 'submitted',
    submittedAt: new Date(),
    reason: 'Application submitted for review.',
  })
}

export async function moveApplicationStage(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  stageCode: string,
) {
  if (!(APPLICATION_STAGES as ReadonlyArray<string>).includes(stageCode)) {
    throw new ValidationError('Unknown admissions stage.')
  }

  return transitionApplication(context, tenantId, id, {
    stageCode,
    reason: `Moved to ${stageCode}.`,
  })
}

async function transitionApplication(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  patch: admissionsRepo.ApplicationStatusPatch & { reason?: string },
) {
  const existing = assertFound(
    await admissionsRepo.findApplicationById(tenantId, id),
    'Application not found.',
  )
  assertNotTerminal(existing.statusCode)

  const { reason, ...data } = patch
  const updated = await prisma.$transaction(async (tx) => {
    const next = assertFound(
      await admissionsRepo.updateApplication(
        tenantId,
        id,
        data,
        context.profileId,
        tx,
      ),
      'Application not found.',
    )

    await admissionsRepo.recordApplicationHistory(
      tenantId,
      {
        applicationId: id,
        fromStatus: existing.statusCode,
        toStatus: next.statusCode,
        fromStage: existing.stageCode,
        toStage: next.stageCode,
        changedByProfileId: context.profileId,
        reason: reason ?? null,
      },
      tx,
    )

    return next
  })

  await schoolAudit(
    context,
    tenantId,
    'school.admissions.approve',
    'school_application',
    id,
    { statusCode: updated.statusCode, stageCode: updated.stageCode },
  )
  return serializeRecord(updated)
}

export type AdmissionDecision = 'accepted' | 'rejected' | 'waitlisted'

export async function decideApplication(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: { decision: AdmissionDecision; reason?: string | null },
) {
  const existing = assertFound(
    await admissionsRepo.findApplicationById(tenantId, id),
    'Application not found.',
  )
  assertNotTerminal(existing.statusCode)

  // Acceptance is gated on document verification so an offer is never issued
  // against an incomplete file.
  if (input.decision === 'accepted') {
    const outstanding = await admissionsRepo.countUnverifiedDocuments(
      tenantId,
      id,
    )
    if (outstanding > 0) {
      throw new ConflictError(
        `${outstanding} required document(s) are still unverified.`,
      )
    }
  }

  const waitlistRank =
    input.decision === 'waitlisted'
      ? (await admissionsRepo.nextWaitlistRank(
          tenantId,
          existing.academicYearId,
          existing.gradeLevelId,
        )) + 1
      : null

  const staffId = await resolveActingStaffId(context, tenantId)

  return transitionApplication(context, tenantId, id, {
    statusCode: input.decision,
    stageCode: input.decision === 'accepted' ? 'decision' : existing.stageCode,
    decisionCode: input.decision,
    decisionReason: input.reason ?? null,
    reviewedByStaffId: staffId,
    reviewedAt: new Date(),
    waitlistRank,
    reason: input.reason ?? `Decision recorded: ${input.decision}.`,
  })
}

// --- Documents --------------------------------------------------------------

export async function addApplicationDocument(
  context: CurrentUserContext,
  tenantId: string,
  input: admissionsRepo.ApplicationDocumentWriteInput,
) {
  assertFound(
    await admissionsRepo.findApplicationById(tenantId, input.applicationId),
    'Application not found.',
  )

  const document = await admissionsRepo.createApplicationDocument(
    tenantId,
    input,
    context.profileId,
  )
  return serializeRecord(document)
}

export async function listPendingDocuments(
  _context: CurrentUserContext,
  tenantId: string,
  page: { skip?: number; take?: number } = {},
) {
  return serializeRecords(
    await admissionsRepo.listPendingVerificationDocuments(tenantId, page),
  )
}

export async function verifyApplicationDocument(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: { isVerified: boolean; rejectionReason?: string | null },
) {
  const staffId = await resolveActingStaffId(context, tenantId)

  const document = await prisma.schoolApplicationDocument.findFirst({
    where: { id, tenantId, deletedAt: null },
    select: { applicationId: true },
  })
  if (!document) throw new ValidationError('Document not found.')

  await admissionsRepo.verifyApplicationDocument(
    tenantId,
    id,
    { ...input, verifiedByStaffId: staffId },
    context.profileId,
  )

  // Flip the application's aggregate flag once nothing required is outstanding.
  const outstanding = await admissionsRepo.countUnverifiedDocuments(
    tenantId,
    document.applicationId,
  )
  await admissionsRepo.updateApplication(
    tenantId,
    document.applicationId,
    { documentsVerified: outstanding === 0 },
    context.profileId,
  )

  await schoolAudit(
    context,
    tenantId,
    'school.admissions.create',
    'school_application_document',
    id,
    { isVerified: input.isVerified },
  )
  return { id, documentsVerified: outstanding === 0 }
}

// --- Interviews + tests -----------------------------------------------------

export async function listScheduledAssessments(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { from?: Date; to?: Date; statusCode?: string } = {},
) {
  const [interviews, tests] = await Promise.all([
    admissionsRepo.listInterviews(tenantId, filters),
    admissionsRepo.listAdmissionTests(tenantId, filters),
  ])

  return {
    interviews: serializeRecords(interviews),
    tests: serializeRecords(tests),
  }
}

export async function scheduleInterview(
  context: CurrentUserContext,
  tenantId: string,
  input: admissionsRepo.InterviewWriteInput,
) {
  assertFound(
    await admissionsRepo.findApplicationById(tenantId, input.applicationId),
    'Application not found.',
  )

  const interview = await admissionsRepo.createInterview(
    tenantId,
    input,
    context.profileId,
  )
  await admissionsRepo.updateApplication(
    tenantId,
    input.applicationId,
    { stageCode: 'assessment' },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.admissions.create',
    'school_interview',
    interview.id,
    { scheduledAt: interview.scheduledAt.toISOString() },
  )
  return serializeRecord(interview)
}

export async function recordInterviewOutcome(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: {
    statusCode?: string
    outcomeCode?: string | null
    score?: string | number | null
    notes?: string | null
  },
) {
  const updated = await admissionsRepo.updateInterview(
    tenantId,
    id,
    input,
    context.profileId,
  )
  if (updated.count === 0) throw new ValidationError('Interview not found.')
  return { id }
}

export async function scheduleAdmissionTest(
  context: CurrentUserContext,
  tenantId: string,
  input: admissionsRepo.AdmissionTestWriteInput,
) {
  assertFound(
    await admissionsRepo.findApplicationById(tenantId, input.applicationId),
    'Application not found.',
  )

  const test = await admissionsRepo.createAdmissionTest(
    tenantId,
    input,
    context.profileId,
  )
  await admissionsRepo.updateApplication(
    tenantId,
    input.applicationId,
    { stageCode: 'assessment' },
    context.profileId,
  )
  return serializeRecord(test)
}

export async function recordTestResult(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: { obtainedMark: string | number; notes?: string | null },
) {
  const test = await prisma.schoolTest.findFirst({
    where: { id, tenantId, deletedAt: null },
  })
  if (!test) throw new ValidationError('Admission test not found.')

  const obtained = Number(input.obtainedMark)
  const passMark = Number(test.passMark)

  await admissionsRepo.updateAdmissionTest(
    tenantId,
    id,
    {
      obtainedMark: input.obtainedMark,
      statusCode: 'completed',
      resultCode: obtained >= passMark ? 'pass' : 'fail',
      notes: input.notes ?? null,
    },
    context.profileId,
  )

  await schoolAudit(
    context,
    tenantId,
    'school.admissions.create',
    'school_test',
    id,
    { obtainedMark: obtained },
  )
  return { id, resultCode: obtained >= passMark ? 'pass' : 'fail' }
}

// --- Enrollment -------------------------------------------------------------

export interface EnrollApplicantInput {
  applicationId: string
  classId: string
  sectionId: string
  enrolledOn: Date
  rollNumber?: string | null
  feeStructureId?: string | null
}

// Turns an accepted application into a student + enrollment. Runs in one
// transaction so a partially created student can never be left behind.
export async function enrollApplicant(
  context: CurrentUserContext,
  tenantId: string,
  input: EnrollApplicantInput,
) {
  const application = assertFound(
    await admissionsRepo.findApplicationById(tenantId, input.applicationId),
    'Application not found.',
  )
  if (application.statusCode !== 'accepted') {
    throw new ConflictError('Only an accepted application can be enrolled.')
  }
  if (application.studentId) {
    throw new ConflictError('This application is already enrolled.')
  }

  const section = assertFound(
    await setupRepo.findSectionById(tenantId, input.sectionId),
    'Section not found.',
  )
  if (section.classId !== input.classId) {
    throw new ValidationError('The section does not belong to that class.')
  }
  if (section.capacity !== null && section.enrolledCount >= section.capacity) {
    throw new ConflictError(
      `Section ${section.name} is full (${section.enrolledCount}/${section.capacity}).`,
    )
  }

  const profile = await setupRepo.findProfile(tenantId)
  const codePrefix = profile?.studentCodePrefix ?? 'STU'

  const result = await prisma.$transaction(async (tx) => {
    const studentCode = await nextStudentCode(tenantId, codePrefix, tx)

    const student = await studentRepo.createStudent(
      tenantId,
      {
        campusId: application.campusId,
        studentCode,
        admissionNumber: application.applicationNumber,
        firstName: application.firstName,
        middleName: application.middleName,
        lastName: application.lastName,
        nameAr: application.nameAr,
        dateOfBirth: application.dateOfBirth,
        genderCode: application.genderCode,
        nationality: application.nationality,
        nationalId: application.nationalId,
        bloodGroup: application.bloodGroup,
        religion: application.religion,
        addressLine: application.addressLine,
        city: application.city,
        admissionDate: input.enrolledOn,
      },
      context.profileId,
      tx,
    )

    const enrollment = await admissionsRepo.createEnrollment(
      tenantId,
      {
        studentId: student.id,
        applicationId: application.id,
        academicYearId: application.academicYearId,
        campusId: application.campusId,
        gradeLevelId: application.gradeLevelId,
        classId: input.classId,
        sectionId: input.sectionId,
        rollNumber: input.rollNumber ?? null,
        enrollmentType: application.applicationType,
        enrolledOn: input.enrolledOn,
        feeStructureId: input.feeStructureId ?? null,
      },
      context.profileId,
      tx,
    )

    await studentRepo.updateStudent(
      tenantId,
      student.id,
      {
        currentEnrollmentId: enrollment.id,
        currentClassId: input.classId,
        currentSectionId: input.sectionId,
        statusCode: 'active',
      },
      context.profileId,
      tx,
    )

    await studentRepo.recordStudentStatusHistory(
      tenantId,
      {
        studentId: student.id,
        toStatus: 'active',
        reasonCode: 'enrolled',
        reason: `Enrolled from application ${application.applicationNumber}.`,
        effectiveOn: input.enrolledOn,
        changedByProfileId: context.profileId,
      },
      tx,
    )

    await setupRepo.adjustSectionEnrolledCount(tenantId, input.sectionId, 1, tx)

    await admissionsRepo.updateApplication(
      tenantId,
      application.id,
      {
        statusCode: 'enrolled',
        stageCode: 'enrolled',
        enrolledAt: new Date(),
        studentId: student.id,
      },
      context.profileId,
      tx,
    )

    await admissionsRepo.recordApplicationHistory(
      tenantId,
      {
        applicationId: application.id,
        fromStatus: application.statusCode,
        toStatus: 'enrolled',
        fromStage: application.stageCode,
        toStage: 'enrolled',
        changedByProfileId: context.profileId,
        reason: `Enrolled as ${student.studentCode}.`,
      },
      tx,
    )

    return { student, enrollment }
  })

  await schoolAudit(
    context,
    tenantId,
    'school.admissions.approve',
    'school_enrollment',
    result.enrollment.id,
    {
      studentCode: result.student.studentCode,
      applicationNumber: application.applicationNumber,
    },
  )

  return {
    student: serializeRecord(result.student),
    enrollment: serializeRecord(result.enrollment),
  }
}

export async function listEnrollments(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    academicYearId?: string
    sectionId?: string
    classId?: string
    statusCode?: string
  } = {},
) {
  return serializeRecords(
    await admissionsRepo.listEnrollments(tenantId, filters),
  )
}

// --- Pipeline dashboard -----------------------------------------------------

export async function getAdmissionsPipeline(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  const scope = await resolveSchoolScope(tenantId, filters)
  const [byStage, byStatus, inquiriesByStatus, inquiriesBySource, sources] =
    await Promise.all([
      admissionsRepo.countApplicationsByStage(tenantId, {
        academicYearId: scope.academicYearId,
      }),
      admissionsRepo.countApplicationsByStatus(tenantId, {
        academicYearId: scope.academicYearId,
      }),
      admissionsRepo.countInquiriesByStatus(tenantId),
      admissionsRepo.countInquiriesBySource(tenantId),
      admissionsRepo.listInquirySources(tenantId),
    ])

  const stageCounts = byStage.map((row) => ({
    stageCode: row.stageCode,
    count: row._count._all,
  }))
  const statusCounts = byStatus.map((row) => ({
    statusCode: row.statusCode,
    count: row._count._all,
  }))
  const totalInquiries = inquiriesByStatus.reduce(
    (total, row) => total + row._count._all,
    0,
  )
  const enrolled =
    statusCounts.find((row) => row.statusCode === 'enrolled')?.count ?? 0
  const totalApplications = statusCounts.reduce(
    (total, row) => total + row.count,
    0,
  )

  const sourceNameById = new Map(
    sources.map((source) => [source.id, source.name]),
  )

  return {
    academicYearId: scope.academicYearId,
    stageCounts,
    statusCounts,
    inquiryCounts: inquiriesByStatus.map((row) => ({
      statusCode: row.statusCode,
      count: row._count._all,
    })),
    sourceCounts: inquiriesBySource.map((row) => ({
      sourceId: row.sourceId,
      sourceName: row.sourceId
        ? (sourceNameById.get(row.sourceId) ?? 'Unknown')
        : 'Direct',
      count: row._count._all,
    })),
    totals: {
      inquiries: totalInquiries,
      applications: totalApplications,
      enrolled,
      // Inquiry → enrolled conversion, the headline admissions funnel metric.
      conversionPercent:
        totalInquiries === 0
          ? 0
          : Math.round((enrolled / totalInquiries) * 1000) / 10,
    },
  }
}
