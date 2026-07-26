import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for the configurable side of school setup: bell
// periods (timetable slots), the school calendar and holidays, grading scales
// with their bands, and promotion rules.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Bell periods -----------------------------------------------------------

export interface BellPeriodWriteInput {
  campusId?: string | null
  code: string
  name: string
  sequence?: number
  startTime: string
  endTime: string
  periodType?: string
  appliesToDays?: JsonInput
  isInstructional?: boolean
  isActive?: boolean
}

export function listBellPeriods(
  tenantId: string,
  filters: { campusId?: string; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolBellPeriod.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.campusId
        ? { OR: [{ campusId: filters.campusId }, { campusId: null }] }
        : {}),
      ...(filters.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { sequence: 'asc' },
  })
}

export function findBellPeriodById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolBellPeriod.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createBellPeriod(
  tenantId: string,
  input: BellPeriodWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolBellPeriod.create({
    data: {
      tenantId,
      ...input,
      appliesToDays: input.appliesToDays ?? [1, 2, 3, 4, 5],
      ...auditCreate(actorId),
    },
  })
}

export async function updateBellPeriod(
  tenantId: string,
  id: string,
  input: Partial<BellPeriodWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolBellPeriod.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findBellPeriodById(tenantId, id, client)
}

export async function softDeleteBellPeriod(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolBellPeriod.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Calendar events --------------------------------------------------------

export interface CalendarEventWriteInput {
  campusId?: string | null
  academicYearId?: string | null
  termId?: string | null
  title: string
  description?: string | null
  eventType?: string
  startDate: Date
  endDate: Date
  isAllDay?: boolean
  isHoliday?: boolean
  audienceCode?: string
  colorHex?: string | null
}

export function listCalendarEvents(
  tenantId: string,
  filters: {
    academicYearId?: string
    campusId?: string
    eventType?: string
    from?: Date
    to?: Date
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolCalendarEvent.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.campusId
        ? { OR: [{ campusId: filters.campusId }, { campusId: null }] }
        : {}),
      ...(filters.eventType ? { eventType: filters.eventType } : {}),
      ...(filters.from ? { endDate: { gte: filters.from } } : {}),
      ...(filters.to ? { startDate: { lte: filters.to } } : {}),
    },
    orderBy: { startDate: 'asc' },
  })
}

export function listHolidaysBetween(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolCalendarEvent.findMany({
    where: {
      ...alive(tenantId),
      isHoliday: true,
      endDate: { gte: from },
      startDate: { lte: to },
    },
    orderBy: { startDate: 'asc' },
  })
}

export function findCalendarEventById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolCalendarEvent.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createCalendarEvent(
  tenantId: string,
  input: CalendarEventWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolCalendarEvent.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateCalendarEvent(
  tenantId: string,
  id: string,
  input: Partial<CalendarEventWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolCalendarEvent.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findCalendarEventById(tenantId, id, client)
}

export async function softDeleteCalendarEvent(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolCalendarEvent.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Grading scales + bands -------------------------------------------------

export interface GradingScaleWriteInput {
  gradeLevelId?: string | null
  code: string
  name: string
  scaleType?: string
  passMark?: string | number
  maxGpa?: string | number | null
  roundingMode?: string
  decimalPlaces?: number
  isDefault?: boolean
  isActive?: boolean
}

export interface GradingBandWriteInput {
  scaleId: string
  gradeLabel: string
  minPercent: string | number
  maxPercent: string | number
  gpaPoint?: string | number | null
  remark?: string | null
  isPassing?: boolean
  displayOrder?: number
}

export function listGradingScales(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradingScale.findMany({
    where: alive(tenantId),
    orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
  })
}

export function findGradingScaleById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradingScale.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function findDefaultGradingScale(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradingScale.findFirst({
    where: { ...alive(tenantId), isActive: true },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  })
}

export function listGradingBands(
  tenantId: string,
  scaleId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradingBand.findMany({
    where: { ...alive(tenantId), scaleId },
    orderBy: { minPercent: 'desc' },
  })
}

export function createGradingScale(
  tenantId: string,
  input: GradingScaleWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradingScale.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateGradingScale(
  tenantId: string,
  id: string,
  input: Partial<GradingScaleWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolGradingScale.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findGradingScaleById(tenantId, id, client)
}

export function upsertGradingBand(
  tenantId: string,
  input: GradingBandWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolGradingBand.upsert({
    where: {
      tenantId_scaleId_gradeLabel: {
        tenantId,
        scaleId: input.scaleId,
        gradeLabel: input.gradeLabel,
      },
    },
    update: { ...definedOnly(input), deletedAt: null, updatedBy: actorId },
    create: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function softDeleteGradingBand(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolGradingBand.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Promotion rules --------------------------------------------------------

export interface PromotionRuleWriteInput {
  gradeLevelId?: string | null
  code: string
  name: string
  minAveragePercent?: string | number
  minAttendancePercent?: string | number
  maxFailedSubjects?: number
  allowConditional?: boolean
  requiresApproval?: boolean
  isActive?: boolean
}

export function listPromotionRules(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPromotionRule.findMany({
    where: alive(tenantId),
    orderBy: { name: 'asc' },
  })
}

export function findPromotionRuleById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPromotionRule.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// Grade-specific rule wins over the tenant-wide fallback.
export function findPromotionRuleForGrade(
  tenantId: string,
  gradeLevelId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPromotionRule.findFirst({
    where: {
      ...alive(tenantId),
      isActive: true,
      OR: [{ gradeLevelId }, { gradeLevelId: null }],
    },
    orderBy: { gradeLevelId: 'desc' },
  })
}

export function createPromotionRule(
  tenantId: string,
  input: PromotionRuleWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPromotionRule.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updatePromotionRule(
  tenantId: string,
  id: string,
  input: Partial<PromotionRuleWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolPromotionRule.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findPromotionRuleById(tenantId, id, client)
}

export async function softDeletePromotionRule(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolPromotionRule.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}
