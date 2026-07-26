import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import * as servicesRepo from '#/server/repos/school-services-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import {
  daysBetween,
  serializeRecord,
  serializeRecords,
  startOfUtcDay,
  toNumber,
} from '#/server/school/school-dto'
import {
  assertFound,
  resolveActingStaffId,
  schoolAudit,
} from '#/server/school/school-guards'
import type { CurrentUserContext } from '#/types/auth'

// Optional student-service extensions: transport, library, health, discipline.
// Each is gated by its own permission and can be switched off per tenant from
// School Settings without touching the rest of the module.
//
// Business rules enforced here:
//   - transport: a student holds one active route assignment; route capacity is
//     respected and the assigned counter stays in step
//   - library: a copy can only be issued when one is available (atomic decrement);
//     returning computes the late fee from the loan window
//   - health/discipline: parent notification is journalled, and confidential
//     records are flagged so list screens can mask them

// --- Transport --------------------------------------------------------------

export async function listRoutes(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { campusId?: string; includeInactive?: boolean } = {},
) {
  const routes = await servicesRepo.listTransportRoutes(tenantId, filters)
  const stops = await servicesRepo.listTransportStops(tenantId)
  const stopsByRoute = new Map<string, typeof stops>()
  for (const stop of stops) {
    const bucket = stopsByRoute.get(stop.routeId) ?? []
    bucket.push(stop)
    stopsByRoute.set(stop.routeId, bucket)
  }

  return routes.map((route) => ({
    ...serializeRecord(route),
    stops: serializeRecords(stopsByRoute.get(route.id) ?? []),
  }))
}

export async function createRoute(
  context: CurrentUserContext,
  tenantId: string,
  input: servicesRepo.TransportRouteWriteInput,
) {
  const created = await servicesRepo.createTransportRoute(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.transport.manage',
    'school_transport_route',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateRoute(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<servicesRepo.TransportRouteWriteInput> & {
    statusCode?: string
  },
) {
  const updated = assertFound(
    await servicesRepo.updateTransportRoute(
      tenantId,
      id,
      input,
      context.profileId,
    ),
    'Route not found.',
  )
  return serializeRecord(updated)
}

export async function deleteRoute(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const assignments = await servicesRepo.listTransportAssignments(tenantId, {
    routeId: id,
    statusCode: 'active',
  })
  if (assignments.length > 0) {
    throw new ConflictError(
      `${assignments.length} student(s) are still assigned to this route.`,
    )
  }

  await servicesRepo.softDeleteTransportRoute(tenantId, id, context.profileId)
  return { id }
}

export async function createStop(
  context: CurrentUserContext,
  tenantId: string,
  input: servicesRepo.TransportStopWriteInput,
) {
  assertFound(
    await servicesRepo.findTransportRouteById(tenantId, input.routeId),
    'Route not found.',
  )

  const created = await servicesRepo.createTransportStop(
    tenantId,
    input,
    context.profileId,
  )
  return serializeRecord(created)
}

export async function updateStop(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<servicesRepo.TransportStopWriteInput>,
) {
  const updated = await servicesRepo.updateTransportStop(
    tenantId,
    id,
    input,
    context.profileId,
  )
  if (!updated) throw new ValidationError('Stop not found.')
  return { id }
}

export async function deleteStop(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await servicesRepo.softDeleteTransportStop(tenantId, id, context.profileId)
  return { id }
}

export async function listBuses(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    routeId?: string
    statusCode?: string
    includeInactive?: boolean
  } = {},
) {
  return serializeRecords(await servicesRepo.listBuses(tenantId, filters))
}

export async function createBus(
  context: CurrentUserContext,
  tenantId: string,
  input: servicesRepo.BusWriteInput,
) {
  const created = await servicesRepo.createBus(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.transport.manage',
    'school_bus',
    created.id,
    { busCode: created.busCode, plateNumber: created.plateNumber },
  )
  return serializeRecord(created)
}

export async function updateBus(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<servicesRepo.BusWriteInput> & { statusCode?: string },
) {
  const updated = assertFound(
    await servicesRepo.updateBus(tenantId, id, input, context.profileId),
    'Bus not found.',
  )
  return serializeRecord(updated)
}

export async function listTransportAssignments(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    routeId?: string
    studentId?: string
    statusCode?: string
    busId?: string
  } = {},
) {
  return serializeRecords(
    await servicesRepo.listTransportAssignments(tenantId, filters),
  )
}

export async function assignTransport(
  context: CurrentUserContext,
  tenantId: string,
  input: servicesRepo.TransportAssignmentWriteInput,
) {
  assertFound(
    await studentRepo.findStudentById(tenantId, input.studentId),
    'Student not found.',
  )
  const route = assertFound(
    await servicesRepo.findTransportRouteById(tenantId, input.routeId),
    'Route not found.',
  )

  const existing = await servicesRepo.findActiveTransportAssignment(
    tenantId,
    input.studentId,
  )
  if (existing) {
    throw new ConflictError(
      'This student already has an active transport assignment.',
    )
  }
  if (route.capacity !== null && route.assignedCount >= route.capacity) {
    throw new ConflictError(
      `Route ${route.name} is full (${route.assignedCount}/${route.capacity}).`,
    )
  }

  const assignment = await prisma.$transaction(async (tx) => {
    const created = await servicesRepo.createTransportAssignment(
      tenantId,
      { ...input, startDate: startOfUtcDay(input.startDate) },
      context.profileId,
      tx,
    )
    await servicesRepo.adjustRouteAssignedCount(tenantId, input.routeId, 1, tx)
    await studentRepo.updateStudent(
      tenantId,
      input.studentId,
      { transportRequired: true },
      context.profileId,
      tx,
    )
    return created
  })

  await schoolAudit(
    context,
    tenantId,
    'school.transport.manage',
    'school_transport_assignment',
    assignment.id,
    { studentId: input.studentId, routeId: input.routeId },
  )
  return serializeRecord(assignment)
}

export async function endTransportAssignment(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  endDate: Date,
) {
  const assignment = assertFound(
    await servicesRepo.findTransportAssignmentById(tenantId, id),
    'Transport assignment not found.',
  )
  if (assignment.statusCode !== 'active') {
    throw new ConflictError('This assignment is not active.')
  }

  await prisma.$transaction(async (tx) => {
    await servicesRepo.updateTransportAssignment(
      tenantId,
      id,
      { statusCode: 'ended', endDate: startOfUtcDay(endDate) },
      context.profileId,
      tx,
    )
    await servicesRepo.adjustRouteAssignedCount(
      tenantId,
      assignment.routeId,
      -1,
      tx,
    )
  })

  return { id, statusCode: 'ended' }
}

export async function recordBoarding(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const updated = assertFound(
    await servicesRepo.updateTransportAssignment(
      tenantId,
      id,
      { lastBoardedAt: new Date() },
      context.profileId,
    ),
    'Transport assignment not found.',
  )
  return serializeRecord(updated)
}

// --- Library ----------------------------------------------------------------

export async function listBooks(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { categoryCode?: string; statusCode?: string; search?: string } = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await servicesRepo.listLibraryBooks(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function createBook(
  context: CurrentUserContext,
  tenantId: string,
  input: servicesRepo.LibraryBookWriteInput,
) {
  const created = await servicesRepo.createLibraryBook(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.library.manage',
    'school_library_book',
    created.id,
    { accessionNumber: created.accessionNumber, title: created.title },
  )
  return serializeRecord(created)
}

export async function updateBook(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<servicesRepo.LibraryBookWriteInput> & { statusCode?: string },
) {
  const updated = assertFound(
    await servicesRepo.updateLibraryBook(
      tenantId,
      id,
      input,
      context.profileId,
    ),
    'Book not found.',
  )
  return serializeRecord(updated)
}

export async function listLibraryIssues(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    bookId?: string
    studentId?: string
    statusCode?: string
    overdueOn?: Date
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await servicesRepo.listLibraryIssues(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

// Issues a copy. The availability decrement is conditional inside the update so
// two concurrent issues cannot both take the last copy.
export async function issueBook(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    bookId: string
    borrowerType?: string
    studentId?: string | null
    staffProfileId?: string | null
    issuedOn?: Date
    dueOn?: Date
    isReservation?: boolean
    notes?: string | null
  },
) {
  const book = assertFound(
    await servicesRepo.findLibraryBookById(tenantId, input.bookId),
    'Book not found.',
  )
  if (book.isReferenceOnly && !input.isReservation) {
    throw new ConflictError('Reference-only titles cannot be taken out.')
  }
  if (!input.studentId && !input.staffProfileId) {
    throw new ValidationError(
      'Choose the student or staff member borrowing this.',
    )
  }

  const issuedOn = startOfUtcDay(input.issuedOn ?? new Date())
  const dueOn =
    input.dueOn ??
    new Date(issuedOn.getTime() + book.loanDays * 24 * 60 * 60 * 1000)
  if (dueOn <= issuedOn) {
    throw new ValidationError('The due date must be after the issue date.')
  }

  const staffId = await resolveActingStaffId(context, tenantId)

  const issue = await prisma.$transaction(async (tx) => {
    const claimed = await servicesRepo.adjustBookCopies(
      tenantId,
      input.bookId,
      { available: -1, issued: 1 },
      tx,
    )
    if (claimed.count === 0) {
      throw new ConflictError(
        'No copies of this title are currently available.',
      )
    }

    const issueNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_LIBRARY_ISSUE',
    })

    return servicesRepo.createLibraryIssue(
      tenantId,
      {
        bookId: input.bookId,
        borrowerType:
          input.borrowerType ?? (input.studentId ? 'student' : 'staff'),
        studentId: input.studentId ?? null,
        staffProfileId: input.staffProfileId ?? null,
        issueNumber,
        issuedOn,
        dueOn: startOfUtcDay(dueOn),
        isReservation: input.isReservation ?? false,
        issuedByStaffId: staffId,
        notes: input.notes ?? null,
      },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.library.manage',
    'school_library_issue',
    issue.id,
    { issueNumber: issue.issueNumber, bookId: input.bookId },
  )
  return serializeRecord(issue)
}

export interface ReturnBookInput {
  returnedOn?: Date
  conditionOnReturn?: string | null
  isDamaged?: boolean
  isLost?: boolean
  // Per-day late fee; falls back to 0 when the tenant does not charge for it.
  lateFeePerDay?: number
  damageFeeAmount?: number
  feeWaived?: boolean
}

export async function returnBook(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: ReturnBookInput = {},
) {
  const issue = assertFound(
    await servicesRepo.findLibraryIssueById(tenantId, id),
    'Library issue not found.',
  )
  if (issue.statusCode !== 'issued') {
    throw new ConflictError('This copy is not currently on loan.')
  }

  const returnedOn = startOfUtcDay(input.returnedOn ?? new Date())
  const lateDays = Math.max(0, daysBetween(issue.dueOn, returnedOn))
  const lateFeeAmount = input.feeWaived
    ? 0
    : Math.round(lateDays * (input.lateFeePerDay ?? 0) * 100) / 100

  const updated = await prisma.$transaction(async (tx) => {
    const next = await servicesRepo.updateLibraryIssue(
      tenantId,
      id,
      {
        statusCode: input.isLost ? 'lost' : 'returned',
        returnedOn,
        conditionOnReturn: input.conditionOnReturn ?? null,
        lateDays,
        lateFeeAmount,
        damageFeeAmount: input.feeWaived ? 0 : (input.damageFeeAmount ?? 0),
        feeWaived: input.feeWaived ?? false,
      },
      context.profileId,
      tx,
    )

    // A lost copy leaves circulation; a returned one becomes available again.
    await servicesRepo.adjustBookCopies(
      tenantId,
      issue.bookId,
      { available: input.isLost ? 0 : 1, issued: -1 },
      tx,
    )
    if (input.isLost || input.isDamaged) {
      const book = await servicesRepo.findLibraryBookById(
        tenantId,
        issue.bookId,
        tx,
      )
      if (book) {
        await servicesRepo.updateLibraryBook(
          tenantId,
          issue.bookId,
          input.isLost
            ? { lostCopies: book.lostCopies + 1 }
            : { damagedCopies: book.damagedCopies + 1 },
          context.profileId,
          tx,
        )
      }
    }

    return next
  })

  await schoolAudit(
    context,
    tenantId,
    'school.library.manage',
    'school_library_issue',
    id,
    { returned: true, lateDays, lateFeeAmount, isLost: input.isLost ?? false },
  )

  return updated ? serializeRecord(updated) : null
}

export async function getLibrarySummary(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const [byStatus, overdue] = await Promise.all([
    servicesRepo.countLibraryIssuesByStatus(tenantId),
    servicesRepo.listLibraryIssues(
      tenantId,
      { overdueOn: startOfUtcDay(new Date()) },
      { take: 1 },
    ),
  ])

  return {
    byStatus: byStatus.map((row) => ({
      statusCode: row.statusCode,
      count: row._count._all,
    })),
    overdueCount: overdue.total,
  }
}

// --- Health -----------------------------------------------------------------

export async function listHealthNotes(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    studentId?: string
    noteType?: string
    severityCode?: string
    from?: Date
    to?: Date
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await servicesRepo.listHealthNotes(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function createHealthNote(
  context: CurrentUserContext,
  tenantId: string,
  input: Omit<servicesRepo.HealthNoteWriteInput, 'noteNumber'>,
) {
  if (!input.studentId && !input.staffProfileId) {
    throw new ValidationError('Link the note to a student or staff member.')
  }

  const staffId =
    input.attendedByStaffId ?? (await resolveActingStaffId(context, tenantId))

  const note = await prisma.$transaction(async (tx) => {
    const noteNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_HEALTH_NOTE',
    })

    return servicesRepo.createHealthNote(
      tenantId,
      { ...input, noteNumber, attendedByStaffId: staffId },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.health.manage',
    'school_health_note',
    note.id,
    {
      noteNumber: note.noteNumber,
      noteType: note.noteType,
      severityCode: note.severityCode,
    },
  )
  return serializeRecord(note)
}

export async function updateHealthNote(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<servicesRepo.HealthNoteWriteInput>,
) {
  const updated = assertFound(
    await servicesRepo.updateHealthNote(tenantId, id, input, context.profileId),
    'Health note not found.',
  )
  return serializeRecord(updated)
}

export async function markHealthParentNotified(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const updated = assertFound(
    await servicesRepo.updateHealthNote(
      tenantId,
      id,
      { parentNotified: true, parentNotifiedAt: new Date() },
      context.profileId,
    ),
    'Health note not found.',
  )
  return serializeRecord(updated)
}

// --- Discipline -------------------------------------------------------------

export async function listDisciplineRecords(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    studentId?: string
    sectionId?: string
    recordType?: string
    severityCode?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await servicesRepo.listDisciplineRecords(
    tenantId,
    filters,
    page,
  )
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function createDisciplineRecord(
  context: CurrentUserContext,
  tenantId: string,
  input: Omit<servicesRepo.DisciplineRecordWriteInput, 'recordNumber'>,
) {
  const student = assertFound(
    await studentRepo.findStudentById(tenantId, input.studentId),
    'Student not found.',
  )
  const staffId =
    input.reportedByStaffId ?? (await resolveActingStaffId(context, tenantId))

  const record = await prisma.$transaction(async (tx) => {
    const recordNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_DISCIPLINE',
    })

    return servicesRepo.createDisciplineRecord(
      tenantId,
      {
        ...input,
        recordNumber,
        reportedByStaffId: staffId,
        sectionId: input.sectionId ?? student.currentSectionId,
        campusId: input.campusId ?? student.campusId,
      },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.discipline.manage',
    'school_discipline_record',
    record.id,
    {
      recordNumber: record.recordNumber,
      recordType: record.recordType,
      severityCode: record.severityCode,
    },
  )
  return serializeRecord(record)
}

export async function updateDisciplineRecord(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<servicesRepo.DisciplineRecordWriteInput> & {
    statusCode?: string
    parentAcknowledged?: boolean
  },
) {
  const patch =
    input.statusCode === 'resolved'
      ? { ...input, resolvedAt: new Date() }
      : input

  const updated = assertFound(
    await servicesRepo.updateDisciplineRecord(
      tenantId,
      id,
      patch,
      context.profileId,
    ),
    'Discipline record not found.',
  )
  return serializeRecord(updated)
}

export async function markDisciplineParentNotified(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const updated = assertFound(
    await servicesRepo.updateDisciplineRecord(
      tenantId,
      id,
      { parentNotified: true, parentNotifiedAt: new Date() },
      context.profileId,
    ),
    'Discipline record not found.',
  )
  return serializeRecord(updated)
}

export async function getBehaviorSummary(
  _context: CurrentUserContext,
  tenantId: string,
  studentId: string,
) {
  const [points, records] = await Promise.all([
    servicesRepo.sumBehaviorPoints(tenantId, studentId),
    servicesRepo.listDisciplineRecords(tenantId, { studentId }, { take: 50 }),
  ])

  return {
    netPoints: points._sum.pointsDelta ?? 0,
    recordCount: points._count._all,
    incidents: records.rows.filter((row) => row.recordType === 'incident')
      .length,
    rewards: records.rows.filter((row) => row.recordType === 'reward').length,
    rows: serializeRecords(records.rows),
  }
}

export async function getDisciplineAnalytics(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { from?: Date; to?: Date } = {},
) {
  const to = filters.to ?? new Date()
  const from = filters.from ?? new Date(to.getTime() - 90 * 24 * 60 * 60 * 1000)

  const [discipline, health] = await Promise.all([
    servicesRepo.countDisciplineByCategory(tenantId, from, to),
    servicesRepo.countHealthNotesByType(tenantId, from, to),
  ])

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    discipline: discipline.map((row) => ({
      categoryCode: row.categoryCode,
      severityCode: row.severityCode,
      count: row._count._all,
    })),
    health: health.map((row) => ({
      noteType: row.noteType,
      count: row._count._all,
    })),
  }
}

// Transport occupancy for the dashboard: assigned vs capacity per route.
export async function getTransportSummary(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const [routes, counts] = await Promise.all([
    servicesRepo.listTransportRoutes(tenantId),
    servicesRepo.countTransportByRoute(tenantId),
  ])
  const countByRoute = new Map(
    counts.map((row) => [row.routeId, row._count._all]),
  )

  return routes.map((route) => ({
    routeId: route.id,
    code: route.code,
    name: route.name,
    capacity: route.capacity,
    assigned: countByRoute.get(route.id) ?? 0,
    monthlyFee: toNumber(route.monthlyFee),
    occupancyPercent:
      route.capacity && route.capacity > 0
        ? Math.round(
            ((countByRoute.get(route.id) ?? 0) / route.capacity) * 1000,
          ) / 10
        : null,
  }))
}
