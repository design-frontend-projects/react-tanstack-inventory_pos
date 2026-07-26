import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for school fee setup: categories, structures and
// their lines, discount rules, penalty rules, and scholarships. Billing
// documents (invoices, payments, refunds) live in school-billing-repo.ts.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Fee categories ---------------------------------------------------------

export interface FeeCategoryWriteInput {
  code: string
  name: string
  nameAr?: string | null
  categoryType?: string
  frequencyCode?: string
  isRefundable?: boolean
  isMandatory?: boolean
  isTaxable?: boolean
  taxRateId?: string | null
  revenueAccountId?: string | null
  receivableAccountId?: string | null
  displayOrder?: number
  isActive?: boolean
}

export function listFeeCategories(
  tenantId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeCategory.findMany({
    where: {
      ...alive(tenantId),
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { displayOrder: 'asc' },
  })
}

export function findFeeCategoryById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeCategory.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createFeeCategory(
  tenantId: string,
  input: FeeCategoryWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeCategory.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateFeeCategory(
  tenantId: string,
  id: string,
  input: Partial<FeeCategoryWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolFeeCategory.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findFeeCategoryById(tenantId, id, client)
}

export async function softDeleteFeeCategory(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolFeeCategory.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Fee structures + lines -------------------------------------------------

export interface FeeStructureWriteInput {
  campusId?: string | null
  academicYearId: string
  gradeLevelId?: string | null
  code: string
  name: string
  currencyCode?: string
  billingCycle?: string
  installmentCount?: number
  dueDayOfMonth?: number | null
  effectiveFrom?: Date | null
  effectiveTo?: Date | null
  isDefault?: boolean
  isActive?: boolean
}

export interface FeeStructureLineWriteInput {
  feeStructureId: string
  feeCategoryId: string
  termId?: string | null
  amount: string | number
  frequencyCode?: string
  isMandatory?: boolean
  isProrated?: boolean
  dueOffsetDays?: number
  displayOrder?: number
}

export function listFeeStructures(
  tenantId: string,
  filters: {
    academicYearId?: string
    gradeLevelId?: string
    campusId?: string
    statusCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeStructure.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
      ...(filters.gradeLevelId ? { gradeLevelId: filters.gradeLevelId } : {}),
      ...(filters.campusId ? { campusId: filters.campusId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    },
    orderBy: { name: 'asc' },
  })
}

export function findFeeStructureById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeStructure.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// Grade-specific structure wins; the tenant-wide default is the fallback.
export function findApplicableFeeStructure(
  tenantId: string,
  academicYearId: string,
  gradeLevelId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeStructure.findFirst({
    where: {
      ...alive(tenantId),
      isActive: true,
      academicYearId,
      OR: [{ gradeLevelId }, { gradeLevelId: null }],
    },
    orderBy: [{ gradeLevelId: 'desc' }, { isDefault: 'desc' }],
  })
}

export function listFeeStructureLines(
  tenantId: string,
  feeStructureId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeStructureLine.findMany({
    where: { ...alive(tenantId), feeStructureId },
    orderBy: { displayOrder: 'asc' },
  })
}

export function createFeeStructure(
  tenantId: string,
  input: FeeStructureWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeStructure.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateFeeStructure(
  tenantId: string,
  id: string,
  input: Partial<FeeStructureWriteInput> & {
    statusCode?: string
    totalAmount?: string | number
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolFeeStructure.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findFeeStructureById(tenantId, id, client)
}

export function createFeeStructureLine(
  tenantId: string,
  input: FeeStructureLineWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeStructureLine.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateFeeStructureLine(
  tenantId: string,
  id: string,
  input: Partial<FeeStructureLineWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolFeeStructureLine.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  return result.count > 0
}

export async function softDeleteFeeStructureLine(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolFeeStructureLine.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

export function sumFeeStructureLines(
  tenantId: string,
  feeStructureId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeStructureLine.aggregate({
    where: { ...alive(tenantId), feeStructureId },
    _sum: { amount: true },
  })
}

// --- Discount rules ---------------------------------------------------------

export interface DiscountRuleWriteInput {
  code: string
  name: string
  discountType?: string
  valueType?: string
  valueAmount: string | number
  maxAmount?: string | number | null
  appliesToCategoryId?: string | null
  gradeLevelId?: string | null
  minSiblings?: number | null
  conditionJson?: JsonInput
  priority?: number
  isStackable?: boolean
  requiresApproval?: boolean
  validFrom?: Date | null
  validTo?: Date | null
  isActive?: boolean
}

export function listDiscountRules(
  tenantId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolDiscountRule.findMany({
    where: {
      ...alive(tenantId),
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ priority: 'desc' }, { name: 'asc' }],
  })
}

export function findDiscountRuleById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolDiscountRule.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// Rules in force on the invoice date, highest priority first — the discount
// engine walks this list and stops at the first non-stackable match.
export function listApplicableDiscountRules(
  tenantId: string,
  onDate: Date,
  gradeLevelId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolDiscountRule.findMany({
    where: {
      ...alive(tenantId),
      isActive: true,
      AND: [
        { OR: [{ validFrom: null }, { validFrom: { lte: onDate } }] },
        { OR: [{ validTo: null }, { validTo: { gte: onDate } }] },
        {
          OR: [
            { gradeLevelId: null },
            ...(gradeLevelId ? [{ gradeLevelId }] : []),
          ],
        },
      ],
    },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
  })
}

export function createDiscountRule(
  tenantId: string,
  input: DiscountRuleWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolDiscountRule.create({
    data: {
      tenantId,
      ...input,
      conditionJson: input.conditionJson ?? {},
      ...auditCreate(actorId),
    },
  })
}

export async function updateDiscountRule(
  tenantId: string,
  id: string,
  input: Partial<DiscountRuleWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolDiscountRule.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findDiscountRuleById(tenantId, id, client)
}

export async function softDeleteDiscountRule(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolDiscountRule.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Penalty rules ----------------------------------------------------------

export interface PenaltyRuleWriteInput {
  code: string
  name: string
  appliesToCategoryId?: string | null
  graceDays?: number
  valueType?: string
  valueAmount: string | number
  chargeFrequency?: string
  maxAmount?: string | number | null
  isAutomatic?: boolean
  isActive?: boolean
}

export function listPenaltyRules(
  tenantId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeePenaltyRule.findMany({
    where: {
      ...alive(tenantId),
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: { name: 'asc' },
  })
}

export function findPenaltyRuleById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeePenaltyRule.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function listAutomaticPenaltyRules(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeePenaltyRule.findMany({
    where: { ...alive(tenantId), isActive: true, isAutomatic: true },
    orderBy: { graceDays: 'asc' },
  })
}

export function createPenaltyRule(
  tenantId: string,
  input: PenaltyRuleWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeePenaltyRule.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updatePenaltyRule(
  tenantId: string,
  id: string,
  input: Partial<PenaltyRuleWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolFeePenaltyRule.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findPenaltyRuleById(tenantId, id, client)
}

export async function softDeletePenaltyRule(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolFeePenaltyRule.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Scholarships -----------------------------------------------------------

export interface ScholarshipWriteInput {
  studentId?: string | null
  academicYearId?: string | null
  code: string
  name: string
  scholarshipType?: string
  sponsorName?: string | null
  valueType?: string
  valueAmount: string | number
  maxAmount?: string | number | null
  appliesToCategoryId?: string | null
  validFrom?: Date | null
  validTo?: Date | null
  documentPath?: string | null
  notes?: string | null
}

export function listScholarships(
  tenantId: string,
  filters: {
    studentId?: string
    statusCode?: string
    academicYearId?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolScholarship.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  })
}

export function findScholarshipById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolScholarship.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

// Approved awards in force for a student on the invoice date.
export function listActiveScholarshipsForStudent(
  tenantId: string,
  studentId: string,
  onDate: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolScholarship.findMany({
    where: {
      ...alive(tenantId),
      studentId,
      statusCode: 'approved',
      AND: [
        { OR: [{ validFrom: null }, { validFrom: { lte: onDate } }] },
        { OR: [{ validTo: null }, { validTo: { gte: onDate } }] },
      ],
    },
  })
}

export function createScholarship(
  tenantId: string,
  input: ScholarshipWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolScholarship.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateScholarship(
  tenantId: string,
  id: string,
  input: Partial<ScholarshipWriteInput> & {
    statusCode?: string
    approvalRequestId?: string | null
    approvedByProfileId?: string | null
    approvedAt?: Date | null
    rejectionReason?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolScholarship.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findScholarshipById(tenantId, id, client)
}

export function countScholarshipsByStatus(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolScholarship.groupBy({
    by: ['statusCode'],
    where: alive(tenantId),
    _count: { _all: true },
    _sum: { valueAmount: true },
  })
}
