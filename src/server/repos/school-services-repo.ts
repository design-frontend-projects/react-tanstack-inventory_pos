import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for the optional student-service extensions:
// transport (routes, stops, buses, assignments), library (catalog, issues),
// health notes, and discipline records.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Transport routes + stops -----------------------------------------------

export interface TransportRouteWriteInput {
  campusId?: string | null
  code: string
  name: string
  directionCode?: string
  distanceKm?: string | number | null
  estimatedMinutes?: number | null
  departureTime?: string | null
  returnTime?: string | null
  monthlyFee?: string | number | null
  feeCategoryId?: string | null
  capacity?: number | null
  isActive?: boolean
}

export interface TransportStopWriteInput {
  routeId: string
  code: string
  name: string
  sequence?: number
  landmark?: string | null
  latitude?: string | number | null
  longitude?: string | number | null
  pickupTime?: string | null
  dropTime?: string | null
  monthlyFee?: string | number | null
  isActive?: boolean
}

export function listTransportRoutes(
  tenantId: string,
  filters: { campusId?: string; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportRoute.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.campusId ? { campusId: filters.campusId } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { name: 'asc' },
  })
}

export function findTransportRouteById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportRoute.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createTransportRoute(
  tenantId: string,
  input: TransportRouteWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportRoute.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateTransportRoute(
  tenantId: string,
  id: string,
  input: Partial<TransportRouteWriteInput> & {
    statusCode?: string
    assignedCount?: number
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTransportRoute.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findTransportRouteById(tenantId, id, client)
}

export async function softDeleteTransportRoute(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTransportRoute.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

export function adjustRouteAssignedCount(
  tenantId: string,
  id: string,
  delta: number,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportRoute.updateMany({
    where: { id, ...alive(tenantId) },
    data: { assignedCount: { increment: delta } },
  })
}

export function listTransportStops(
  tenantId: string,
  filters: { routeId?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportStop.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.routeId ? { routeId: filters.routeId } : {}),
    },
    orderBy: [{ routeId: 'asc' }, { sequence: 'asc' }],
  })
}

export function createTransportStop(
  tenantId: string,
  input: TransportStopWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportStop.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateTransportStop(
  tenantId: string,
  id: string,
  input: Partial<TransportStopWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTransportStop.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  return result.count > 0
}

export async function softDeleteTransportStop(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTransportStop.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Buses ------------------------------------------------------------------

export interface BusWriteInput {
  campusId?: string | null
  routeId?: string | null
  busCode: string
  plateNumber: string
  model?: string | null
  manufactureYear?: number | null
  seatCapacity?: number
  driverStaffId?: string | null
  attendantStaffId?: string | null
  assetId?: string | null
  gpsDeviceId?: string | null
  insuranceExpiry?: Date | null
  licenseExpiry?: Date | null
  lastServiceOn?: Date | null
  nextServiceOn?: Date | null
  isActive?: boolean
}

export function listBuses(
  tenantId: string,
  filters: {
    routeId?: string
    statusCode?: string
    includeInactive?: boolean
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolBus.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.routeId ? { routeId: filters.routeId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { busCode: 'asc' },
  })
}

export function findBusById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolBus.findFirst({ where: { id, ...alive(tenantId) } })
}

export function createBus(
  tenantId: string,
  input: BusWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolBus.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateBus(
  tenantId: string,
  id: string,
  input: Partial<BusWriteInput> & { statusCode?: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolBus.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findBusById(tenantId, id, client)
}

// --- Transport assignments --------------------------------------------------

export interface TransportAssignmentWriteInput {
  studentId: string
  academicYearId?: string | null
  routeId: string
  stopId?: string | null
  busId?: string | null
  directionCode?: string
  seatNumber?: string | null
  monthlyFee?: string | number | null
  startDate: Date
  endDate?: Date | null
}

export function listTransportAssignments(
  tenantId: string,
  filters: {
    routeId?: string
    studentId?: string
    statusCode?: string
    busId?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportAssignment.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.routeId ? { routeId: filters.routeId } : {}),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.busId ? { busId: filters.busId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    },
    orderBy: { startDate: 'desc' },
    take: 1000,
  })
}

export function findTransportAssignmentById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportAssignment.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function findActiveTransportAssignment(
  tenantId: string,
  studentId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportAssignment.findFirst({
    where: { ...alive(tenantId), studentId, statusCode: 'active' },
  })
}

export function createTransportAssignment(
  tenantId: string,
  input: TransportAssignmentWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportAssignment.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateTransportAssignment(
  tenantId: string,
  id: string,
  input: Partial<TransportAssignmentWriteInput> & {
    statusCode?: string
    lastBoardedAt?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolTransportAssignment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findTransportAssignmentById(tenantId, id, client)
}

export function countTransportByRoute(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolTransportAssignment.groupBy({
    by: ['routeId'],
    where: { ...alive(tenantId), statusCode: 'active' },
    _count: { _all: true },
  })
}

// --- Library ----------------------------------------------------------------

export interface LibraryBookWriteInput {
  campusId?: string | null
  productId?: string | null
  accessionNumber: string
  isbn?: string | null
  title: string
  author?: string | null
  publisher?: string | null
  edition?: string | null
  publishedYear?: number | null
  languageCode?: string
  categoryCode?: string
  deweyCode?: string | null
  shelfLocation?: string | null
  totalCopies?: number
  availableCopies?: number
  unitPrice?: string | number | null
  loanDays?: number
  isReferenceOnly?: boolean
  coverPath?: string | null
  isActive?: boolean
}

export async function listLibraryBooks(
  tenantId: string,
  filters: { categoryCode?: string; statusCode?: string; search?: string } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.categoryCode ? { categoryCode: filters.categoryCode } : {}),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.search
      ? {
          OR: [
            {
              title: { contains: filters.search, mode: 'insensitive' as const },
            },
            {
              author: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              isbn: { contains: filters.search, mode: 'insensitive' as const },
            },
            {
              accessionNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolLibraryBook.findMany({
      where,
      orderBy: { title: 'asc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolLibraryBook.count({ where }),
  ])
  return { rows, total }
}

export function findLibraryBookById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolLibraryBook.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createLibraryBook(
  tenantId: string,
  input: LibraryBookWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolLibraryBook.create({
    data: {
      tenantId,
      ...input,
      availableCopies: input.availableCopies ?? input.totalCopies ?? 1,
      ...auditCreate(actorId),
    },
  })
}

export async function updateLibraryBook(
  tenantId: string,
  id: string,
  input: Partial<LibraryBookWriteInput> & {
    statusCode?: string
    issuedCopies?: number
    lostCopies?: number
    damagedCopies?: number
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolLibraryBook.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findLibraryBookById(tenantId, id, client)
}

// Atomic availability move — guards against issuing the last copy twice.
export function adjustBookCopies(
  tenantId: string,
  id: string,
  deltas: { available: number; issued: number },
  client: PrismaClientLike = prisma,
) {
  return client.schoolLibraryBook.updateMany({
    where: {
      id,
      ...alive(tenantId),
      ...(deltas.available < 0
        ? { availableCopies: { gte: Math.abs(deltas.available) } }
        : {}),
    },
    data: {
      availableCopies: { increment: deltas.available },
      issuedCopies: { increment: deltas.issued },
    },
  })
}

export interface LibraryIssueWriteInput {
  bookId: string
  borrowerType?: string
  studentId?: string | null
  staffProfileId?: string | null
  issueNumber: string
  issuedOn: Date
  dueOn: Date
  isReservation?: boolean
  issuedByStaffId?: string | null
  notes?: string | null
}

export async function listLibraryIssues(
  tenantId: string,
  filters: {
    bookId?: string
    studentId?: string
    statusCode?: string
    overdueOn?: Date
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.bookId ? { bookId: filters.bookId } : {}),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.overdueOn
      ? { statusCode: 'issued', dueOn: { lt: filters.overdueOn } }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolLibraryIssue.findMany({
      where,
      orderBy: { issuedOn: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolLibraryIssue.count({ where }),
  ])
  return { rows, total }
}

export function findLibraryIssueById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolLibraryIssue.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createLibraryIssue(
  tenantId: string,
  input: LibraryIssueWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolLibraryIssue.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateLibraryIssue(
  tenantId: string,
  id: string,
  input: {
    statusCode?: string
    returnedOn?: Date | null
    renewCount?: number
    dueOn?: Date
    conditionOnReturn?: string | null
    lateDays?: number
    lateFeeAmount?: string | number
    damageFeeAmount?: string | number
    feeWaived?: boolean
    invoiceId?: string | null
    notes?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolLibraryIssue.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findLibraryIssueById(tenantId, id, client)
}

export function countLibraryIssuesByStatus(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolLibraryIssue.groupBy({
    by: ['statusCode'],
    where: alive(tenantId),
    _count: { _all: true },
  })
}

// --- Health notes -----------------------------------------------------------

export interface HealthNoteWriteInput {
  campusId?: string | null
  studentId?: string | null
  staffProfileId?: string | null
  noteNumber: string
  noteType?: string
  occurredAt: Date
  complaint?: string | null
  diagnosis?: string | null
  treatment?: string | null
  medicationGiven?: string | null
  dosage?: string | null
  temperatureC?: string | number | null
  bloodPressure?: string | null
  pulseRate?: number | null
  severityCode?: string
  attendedByStaffId?: string | null
  outcomeCode?: string
  referredTo?: string | null
  followUpOn?: Date | null
  sentHome?: boolean
  documentPath?: string | null
  isConfidential?: boolean
  notes?: string | null
}

export async function listHealthNotes(
  tenantId: string,
  filters: {
    studentId?: string
    noteType?: string
    severityCode?: string
    from?: Date
    to?: Date
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.noteType ? { noteType: filters.noteType } : {}),
    ...(filters.severityCode ? { severityCode: filters.severityCode } : {}),
    ...(filters.from || filters.to
      ? {
          occurredAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolHealthNote.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolHealthNote.count({ where }),
  ])
  return { rows, total }
}

export function findHealthNoteById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolHealthNote.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createHealthNote(
  tenantId: string,
  input: HealthNoteWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolHealthNote.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateHealthNote(
  tenantId: string,
  id: string,
  input: Partial<HealthNoteWriteInput> & {
    parentNotified?: boolean
    parentNotifiedAt?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolHealthNote.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findHealthNoteById(tenantId, id, client)
}

export function countHealthNotesByType(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolHealthNote.groupBy({
    by: ['noteType'],
    where: { ...alive(tenantId), occurredAt: { gte: from, lte: to } },
    _count: { _all: true },
  })
}

// --- Discipline records -----------------------------------------------------

export interface DisciplineRecordWriteInput {
  campusId?: string | null
  studentId: string
  sectionId?: string | null
  academicYearId?: string | null
  recordNumber: string
  recordType?: string
  categoryCode?: string
  severityCode?: string
  occurredAt: Date
  location?: string | null
  title: string
  description?: string | null
  pointsDelta?: number
  reportedByStaffId?: string | null
  witnessNames?: string | null
  actionCode?: string | null
  actionDetail?: string | null
  actionFromDate?: Date | null
  actionToDate?: Date | null
  counselingNotes?: string | null
  counselorStaffId?: string | null
  documentPath?: string | null
  isConfidential?: boolean
}

export async function listDisciplineRecords(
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
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
    ...(filters.recordType ? { recordType: filters.recordType } : {}),
    ...(filters.severityCode ? { severityCode: filters.severityCode } : {}),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.from || filters.to
      ? {
          occurredAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolDisciplineRecord.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolDisciplineRecord.count({ where }),
  ])
  return { rows, total }
}

export function findDisciplineRecordById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolDisciplineRecord.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createDisciplineRecord(
  tenantId: string,
  input: DisciplineRecordWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolDisciplineRecord.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateDisciplineRecord(
  tenantId: string,
  id: string,
  input: Partial<DisciplineRecordWriteInput> & {
    statusCode?: string
    parentNotified?: boolean
    parentNotifiedAt?: Date | null
    parentAcknowledged?: boolean
    resolvedAt?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolDisciplineRecord.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findDisciplineRecordById(tenantId, id, client)
}

export function sumBehaviorPoints(
  tenantId: string,
  studentId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolDisciplineRecord.aggregate({
    where: { ...alive(tenantId), studentId },
    _sum: { pointsDelta: true },
    _count: { _all: true },
  })
}

export function countDisciplineByCategory(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolDisciplineRecord.groupBy({
    by: ['categoryCode', 'severityCode'],
    where: { ...alive(tenantId), occurredAt: { gte: from, lte: to } },
    _count: { _all: true },
  })
}
