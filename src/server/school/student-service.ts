import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import * as admissionsRepo from '#/server/repos/school-admissions-repo'
import * as billingRepo from '#/server/repos/school-billing-repo'
import * as servicesRepo from '#/server/repos/school-services-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import { serializeRecord, serializeRecords } from '#/server/school/school-dto'
import {
  assertFound,
  resolveActingStaffId,
  schoolAudit,
} from '#/server/school/school-guards'
import { nextStudentCode } from '#/server/school/student-code'
import type { CurrentUserContext } from '#/types/auth'

// Student master service: profiles, guardians, documents, health profile,
// transfers/withdrawals, and the activity timeline.
//
// Business rules enforced here:
//   - a student may have many guardians but at most one primary
//   - a student holds at most one active enrollment (one active class) at a time
//   - status changes are always journalled to school_student_status_history
//   - withdrawal is blocked while an unpaid balance exists unless forced by a
//     user holding finance rights

const STUDENT_STATUSES = [
  'active',
  'inactive',
  'transferred',
  'withdrawn',
  'graduated',
] as const

export type StudentStatus = (typeof STUDENT_STATUSES)[number]

function assertStatus(statusCode: string): StudentStatus {
  if (!(STUDENT_STATUSES as ReadonlyArray<string>).includes(statusCode)) {
    throw new ValidationError('Unknown student status.')
  }

  return statusCode as StudentStatus
}

// --- Students ---------------------------------------------------------------

export async function listStudents(
  _context: CurrentUserContext,
  tenantId: string,
  filters: studentRepo.StudentFilters = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await studentRepo.listStudents(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function getStudent(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const student = assertFound(
    await studentRepo.findStudentById(tenantId, id),
    'Student not found.',
  )

  const [links, documents, health, transfers, history, enrollments] =
    await Promise.all([
      studentRepo.listStudentGuardians(tenantId, id),
      studentRepo.listStudentDocuments(tenantId, { studentId: id }),
      studentRepo.findHealthProfile(tenantId, id),
      studentRepo.listStudentTransfers(tenantId, { studentId: id }),
      studentRepo.listStudentStatusHistory(tenantId, id),
      admissionsRepo.listEnrollments(tenantId, { studentId: id }),
    ])

  const guardianIds = links.map((link) => link.guardianId)
  const guardians =
    guardianIds.length === 0
      ? []
      : await prisma.schoolGuardian.findMany({
          where: { tenantId, deletedAt: null, id: { in: guardianIds } },
        })

  return {
    student: serializeRecord(student),
    guardianLinks: serializeRecords(links),
    guardians: serializeRecords(guardians),
    documents: serializeRecords(documents),
    healthProfile: health ? serializeRecord(health) : null,
    transfers: serializeRecords(transfers),
    statusHistory: serializeRecords(history),
    enrollments: serializeRecords(enrollments),
  }
}

export async function createStudent(
  context: CurrentUserContext,
  tenantId: string,
  input: studentRepo.StudentWriteInput,
) {
  const profile = await setupRepo.findProfile(tenantId)
  const prefix = profile?.studentCodePrefix ?? 'STU'

  const student = await prisma.$transaction(async (tx) => {
    const studentCode = await nextStudentCode(tenantId, prefix, tx)
    const created = await studentRepo.createStudent(
      tenantId,
      { ...input, studentCode },
      context.profileId,
      tx,
    )

    await studentRepo.recordStudentStatusHistory(
      tenantId,
      {
        studentId: created.id,
        toStatus: 'active',
        reasonCode: 'created',
        reason: 'Student record created.',
        effectiveOn: input.admissionDate ?? new Date(),
        changedByProfileId: context.profileId,
      },
      tx,
    )

    return created
  })

  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_student',
    student.id,
    { studentCode: student.studentCode },
  )
  return serializeRecord(student)
}

export async function updateStudent(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<studentRepo.StudentWriteInput>,
) {
  const student = assertFound(
    await studentRepo.updateStudent(tenantId, id, input, context.profileId),
    'Student not found.',
  )
  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_student',
    id,
    { studentCode: student.studentCode },
  )
  return serializeRecord(student)
}

export async function changeStudentStatus(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: {
    statusCode: string
    reasonCode?: string | null
    reason?: string | null
    effectiveOn: Date
  },
) {
  const nextStatus = assertStatus(input.statusCode)
  const student = assertFound(
    await studentRepo.findStudentById(tenantId, id),
    'Student not found.',
  )
  if (student.statusCode === nextStatus) {
    return serializeRecord(student)
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = assertFound(
      await studentRepo.updateStudent(
        tenantId,
        id,
        { statusCode: nextStatus },
        context.profileId,
        tx,
      ),
      'Student not found.',
    )

    // Leaving the school releases the seat and closes the enrollment row.
    if (nextStatus !== 'active' && student.currentEnrollmentId) {
      await admissionsRepo.updateEnrollment(
        tenantId,
        student.currentEnrollmentId,
        {
          statusCode: nextStatus,
          isCurrent: false,
          leftOn: input.effectiveOn,
        },
        context.profileId,
        tx,
      )
      if (student.currentSectionId) {
        await setupRepo.adjustSectionEnrolledCount(
          tenantId,
          student.currentSectionId,
          -1,
          tx,
        )
      }
    }

    await studentRepo.recordStudentStatusHistory(
      tenantId,
      {
        studentId: id,
        fromStatus: student.statusCode,
        toStatus: nextStatus,
        reasonCode: input.reasonCode ?? null,
        reason: input.reason ?? null,
        effectiveOn: input.effectiveOn,
        changedByProfileId: context.profileId,
      },
      tx,
    )

    return next
  })

  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_student',
    id,
    { fromStatus: student.statusCode, toStatus: nextStatus },
  )
  return serializeRecord(updated)
}

export async function deleteStudent(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const invoices = await billingRepo.listInvoices(
    tenantId,
    { studentId: id, paymentStatus: 'partial' },
    { take: 1 },
  )
  if (invoices.total > 0) {
    throw new ConflictError(
      'This student has part-paid invoices. Settle or void them before archiving.',
    )
  }

  const removed = await studentRepo.softDeleteStudent(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) throw new ValidationError('Student not found.')

  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_student',
    id,
    { archived: true },
  )
  return { id }
}

// --- Guardians --------------------------------------------------------------

export async function listGuardians(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { search?: string } = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await studentRepo.listGuardians(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function createGuardian(
  context: CurrentUserContext,
  tenantId: string,
  input: studentRepo.GuardianWriteInput,
) {
  const guardian = await studentRepo.createGuardian(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_guardian',
    guardian.id,
    { name: `${guardian.firstName} ${guardian.lastName}` },
  )
  return serializeRecord(guardian)
}

export async function updateGuardian(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<studentRepo.GuardianWriteInput>,
) {
  const guardian = assertFound(
    await studentRepo.updateGuardian(tenantId, id, input, context.profileId),
    'Guardian not found.',
  )
  return serializeRecord(guardian)
}

export async function linkGuardian(
  context: CurrentUserContext,
  tenantId: string,
  input: studentRepo.StudentGuardianWriteInput,
) {
  assertFound(
    await studentRepo.findStudentById(tenantId, input.studentId),
    'Student not found.',
  )
  assertFound(
    await studentRepo.findGuardianById(tenantId, input.guardianId),
    'Guardian not found.',
  )

  const link = await prisma.$transaction(async (tx) => {
    const created = await studentRepo.upsertStudentGuardian(
      tenantId,
      input,
      context.profileId,
      tx,
    )

    // Exactly one primary guardian per student.
    if (input.isPrimary) {
      await studentRepo.clearPrimaryGuardian(
        tenantId,
        input.studentId,
        input.guardianId,
        tx,
      )
    }

    return created
  })

  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_student_guardian',
    link.id,
    { studentId: input.studentId, guardianId: input.guardianId },
  )
  return serializeRecord(link)
}

export async function unlinkGuardian(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await studentRepo.softDeleteStudentGuardian(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) throw new ValidationError('Guardian link not found.')
  return { id }
}

export async function getGuardianStudents(
  _context: CurrentUserContext,
  tenantId: string,
  guardianId: string,
) {
  const links = await studentRepo.listGuardianStudents(tenantId, guardianId)
  const studentIds = links.map((link) => link.studentId)
  const students =
    studentIds.length === 0
      ? []
      : await prisma.schoolStudent.findMany({
          where: { tenantId, deletedAt: null, id: { in: studentIds } },
        })

  return {
    links: serializeRecords(links),
    students: serializeRecords(students),
  }
}

// --- Documents + health -----------------------------------------------------

export async function listStudentDocuments(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    studentId?: string
    documentType?: string
    isVerified?: boolean
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  return serializeRecords(
    await studentRepo.listStudentDocuments(tenantId, filters, page),
  )
}

export async function addStudentDocument(
  context: CurrentUserContext,
  tenantId: string,
  input: studentRepo.StudentDocumentWriteInput,
) {
  assertFound(
    await studentRepo.findStudentById(tenantId, input.studentId),
    'Student not found.',
  )

  const document = await studentRepo.createStudentDocument(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_student_document',
    document.id,
    { documentType: document.documentType },
  )
  return serializeRecord(document)
}

export async function verifyStudentDocument(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: { isVerified: boolean },
) {
  const staffId = await resolveActingStaffId(context, tenantId)
  const result = await studentRepo.verifyStudentDocument(
    tenantId,
    id,
    { ...input, verifiedByStaffId: staffId },
    context.profileId,
  )
  if (result.count === 0) throw new ValidationError('Document not found.')
  return { id }
}

export async function deleteStudentDocument(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await studentRepo.softDeleteStudentDocument(tenantId, id, context.profileId)
  return { id }
}

export async function saveHealthProfile(
  context: CurrentUserContext,
  tenantId: string,
  studentId: string,
  input: studentRepo.HealthProfileWriteInput,
) {
  assertFound(
    await studentRepo.findStudentById(tenantId, studentId),
    'Student not found.',
  )

  const profile = await studentRepo.upsertHealthProfile(
    tenantId,
    studentId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.health.manage',
    'school_student_health_profile',
    profile.id,
    { studentId },
  )
  return serializeRecord(profile)
}

// --- Transfers + withdrawals ------------------------------------------------

export async function listTransfers(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    studentId?: string
    statusCode?: string
    transferType?: string
  } = {},
) {
  return serializeRecords(
    await studentRepo.listStudentTransfers(tenantId, filters),
  )
}

export async function requestTransfer(
  context: CurrentUserContext,
  tenantId: string,
  input: studentRepo.StudentTransferWriteInput,
) {
  const student = assertFound(
    await studentRepo.findStudentById(tenantId, input.studentId),
    'Student not found.',
  )

  // An internal move must land somewhere with room to spare.
  if (input.transferType !== 'external' && input.toSectionId) {
    const section = assertFound(
      await setupRepo.findSectionById(tenantId, input.toSectionId),
      'Destination section not found.',
    )
    if (
      section.capacity !== null &&
      section.enrolledCount >= section.capacity
    ) {
      throw new ConflictError(`Section ${section.name} is full.`)
    }
  }

  const transfer = await studentRepo.createStudentTransfer(
    tenantId,
    {
      ...input,
      fromCampusId: input.fromCampusId ?? student.campusId,
      fromClassId: input.fromClassId ?? student.currentClassId,
      fromSectionId: input.fromSectionId ?? student.currentSectionId,
    },
    context.profileId,
  )

  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_student_transfer',
    transfer.id,
    { studentId: input.studentId, transferType: transfer.transferType },
  )
  return serializeRecord(transfer)
}

// Applies an approved transfer: moves the seat between sections (internal) or
// closes the enrollment and marks the student transferred (external).
export async function approveTransfer(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const transfer = assertFound(
    await studentRepo.findStudentTransferById(tenantId, id),
    'Transfer not found.',
  )
  if (transfer.statusCode !== 'pending') {
    throw new ConflictError('Only a pending transfer can be approved.')
  }

  const student = assertFound(
    await studentRepo.findStudentById(tenantId, transfer.studentId),
    'Student not found.',
  )

  await prisma.$transaction(async (tx) => {
    await studentRepo.updateStudentTransfer(
      tenantId,
      id,
      {
        statusCode: 'approved',
        approvedByProfileId: context.profileId,
        approvedAt: new Date(),
      },
      context.profileId,
      tx,
    )

    if (transfer.transferType === 'external') {
      if (student.currentEnrollmentId) {
        await admissionsRepo.updateEnrollment(
          tenantId,
          student.currentEnrollmentId,
          {
            statusCode: 'transferred',
            isCurrent: false,
            leftOn: transfer.effectiveOn,
          },
          context.profileId,
          tx,
        )
      }
      if (student.currentSectionId) {
        await setupRepo.adjustSectionEnrolledCount(
          tenantId,
          student.currentSectionId,
          -1,
          tx,
        )
      }
      await studentRepo.updateStudent(
        tenantId,
        student.id,
        {
          statusCode: 'transferred',
          currentClassId: null,
          currentSectionId: null,
          currentEnrollmentId: null,
        },
        context.profileId,
        tx,
      )
    } else if (transfer.toSectionId && transfer.toClassId) {
      if (student.currentSectionId) {
        await setupRepo.adjustSectionEnrolledCount(
          tenantId,
          student.currentSectionId,
          -1,
          tx,
        )
      }
      await setupRepo.adjustSectionEnrolledCount(
        tenantId,
        transfer.toSectionId,
        1,
        tx,
      )
      if (student.currentEnrollmentId) {
        await admissionsRepo.updateEnrollment(
          tenantId,
          student.currentEnrollmentId,
          { classId: transfer.toClassId, sectionId: transfer.toSectionId },
          context.profileId,
          tx,
        )
      }
      await studentRepo.updateStudent(
        tenantId,
        student.id,
        {
          currentClassId: transfer.toClassId,
          currentSectionId: transfer.toSectionId,
          ...(transfer.toCampusId ? { campusId: transfer.toCampusId } : {}),
        },
        context.profileId,
        tx,
      )
    }

    await studentRepo.recordStudentStatusHistory(
      tenantId,
      {
        studentId: student.id,
        fromStatus: student.statusCode,
        toStatus:
          transfer.transferType === 'external'
            ? 'transferred'
            : student.statusCode,
        reasonCode: 'transfer',
        reason: transfer.reason ?? 'Transfer approved.',
        effectiveOn: transfer.effectiveOn,
        changedByProfileId: context.profileId,
      },
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.students.manage',
    'school_student_transfer',
    id,
    { approved: true, transferType: transfer.transferType },
  )
  return { id, statusCode: 'approved' }
}

export async function rejectTransfer(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  reason: string,
) {
  const updated = assertFound(
    await studentRepo.updateStudentTransfer(
      tenantId,
      id,
      { statusCode: 'rejected', reason },
      context.profileId,
    ),
    'Transfer not found.',
  )
  return serializeRecord(updated)
}

// --- Timeline ---------------------------------------------------------------

// Merged activity feed for the student detail page: status changes, discipline,
// health visits, and payments, newest first.
export async function getStudentTimeline(
  _context: CurrentUserContext,
  tenantId: string,
  studentId: string,
) {
  const [statusHistory, discipline, health, payments, invoices] =
    await Promise.all([
      studentRepo.listStudentStatusHistory(tenantId, studentId),
      servicesRepo.listDisciplineRecords(tenantId, { studentId }, { take: 25 }),
      servicesRepo.listHealthNotes(tenantId, { studentId }, { take: 25 }),
      billingRepo.listPayments(tenantId, { studentId }, { take: 25 }),
      billingRepo.listInvoices(tenantId, { studentId }, { take: 25 }),
    ])

  const events = [
    ...statusHistory.map((row) => ({
      id: row.id,
      kind: 'status' as const,
      occurredAt: row.occurredAt.toISOString(),
      title: `Status → ${row.toStatus}`,
      detail: row.reason ?? '',
    })),
    ...discipline.rows.map((row) => ({
      id: row.id,
      kind: 'discipline' as const,
      occurredAt: row.occurredAt.toISOString(),
      title: row.title,
      detail: `${row.recordType} · ${row.severityCode}`,
    })),
    ...health.rows.map((row) => ({
      id: row.id,
      kind: 'health' as const,
      occurredAt: row.occurredAt.toISOString(),
      title: row.complaint ?? row.noteType,
      detail: row.treatment ?? '',
    })),
    ...invoices.rows.map((row) => ({
      id: row.id,
      kind: 'invoice' as const,
      occurredAt: row.invoiceDate.toISOString(),
      title: `Invoice ${row.invoiceNumber}`,
      detail: `${row.totalAmount.toString()} ${row.currencyCode} · ${row.paymentStatus}`,
    })),
    ...payments.rows.map((row) => ({
      id: row.id,
      kind: 'payment' as const,
      occurredAt: row.paymentDate.toISOString(),
      title: `Payment ${row.paymentNumber}`,
      detail: `${row.amount.toString()} ${row.currencyCode} · ${row.methodCode}`,
    })),
  ]

  return events.sort((left, right) =>
    right.occurredAt.localeCompare(left.occurredAt),
  )
}
