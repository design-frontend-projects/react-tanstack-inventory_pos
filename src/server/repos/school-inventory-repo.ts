import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for the school view of inventory: issue documents
// (books / uniforms / stationery handed to a student or staff member), the item
// usage ledger, asset assignments, and purchase-request links. Stock quantities
// stay in the inventory module — these rows only record the school context.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Stock issues -----------------------------------------------------------

export interface StockIssueWriteInput {
  campusId?: string | null
  issueNumber: string
  issueDate: Date
  recipientType?: string
  studentId?: string | null
  staffProfileId?: string | null
  sectionId?: string | null
  warehouseId?: string | null
  locationId?: string | null
  purposeCode?: string
  isChargeable?: boolean
  notes?: string | null
}

export async function listStockIssues(
  tenantId: string,
  filters: {
    studentId?: string
    staffProfileId?: string
    sectionId?: string
    statusCode?: string
    recipientType?: string
    from?: Date
    to?: Date
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.staffProfileId
      ? { staffProfileId: filters.staffProfileId }
      : {}),
    ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.recipientType ? { recipientType: filters.recipientType } : {}),
    ...(filters.from || filters.to
      ? {
          issueDate: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
    ...(filters.search
      ? {
          issueNumber: {
            contains: filters.search,
            mode: 'insensitive' as const,
          },
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolStockIssue.findMany({
      where,
      orderBy: { issueDate: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolStockIssue.count({ where }),
  ])
  return { rows, total }
}

export function findStockIssueById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStockIssue.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createStockIssue(
  tenantId: string,
  input: StockIssueWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStockIssue.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateStockIssue(
  tenantId: string,
  id: string,
  input: Partial<StockIssueWriteInput> & {
    statusCode?: string
    totalQuantity?: string | number
    totalValue?: string | number
    movementId?: string | null
    invoiceId?: string | null
    issuedByProfileId?: string | null
    issuedAt?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStockIssue.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findStockIssueById(tenantId, id, client)
}

export async function softDeleteStockIssue(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStockIssue.updateMany({
    where: { id, ...alive(tenantId), statusCode: 'draft' },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

// --- Item usage -------------------------------------------------------------

export interface ItemUsageWriteInput {
  stockIssueId?: string | null
  productId: string
  productName?: string | null
  usageType?: string
  campusId?: string | null
  sectionId?: string | null
  departmentId?: string | null
  studentId?: string | null
  staffProfileId?: string | null
  quantity: string | number
  uomId?: string | null
  unitCost?: string | number
  totalCost?: string | number
  usedOn: Date
  isDamaged?: boolean
  isLost?: boolean
  notes?: string | null
}

export function listItemUsage(
  tenantId: string,
  filters: {
    stockIssueId?: string
    productId?: string
    studentId?: string
    sectionId?: string
    from?: Date
    to?: Date
    isDamaged?: boolean
    isLost?: boolean
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolItemUsage.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.stockIssueId ? { stockIssueId: filters.stockIssueId } : {}),
      ...(filters.productId ? { productId: filters.productId } : {}),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
      ...(filters.isDamaged !== undefined
        ? { isDamaged: filters.isDamaged }
        : {}),
      ...(filters.isLost !== undefined ? { isLost: filters.isLost } : {}),
      ...(filters.from || filters.to
        ? {
            usedOn: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { usedOn: 'desc' },
    skip: page.skip ?? 0,
    take: page.take ?? 200,
  })
}

export function createItemUsage(
  tenantId: string,
  rows: Array<ItemUsageWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  if (rows.length === 0) {
    return Promise.resolve({ count: 0 })
  }

  return client.schoolItemUsage.createMany({
    data: rows.map((row) => ({ tenantId, ...row, ...auditCreate(actorId) })),
  })
}

export async function softDeleteItemUsage(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolItemUsage.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

export function sumUsageByProduct(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolItemUsage.groupBy({
    by: ['productId'],
    where: { ...alive(tenantId), usedOn: { gte: from, lte: to } },
    _sum: { quantity: true, totalCost: true },
    _count: { _all: true },
  })
}

export function sumUsageBySection(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolItemUsage.groupBy({
    by: ['sectionId'],
    where: { ...alive(tenantId), usedOn: { gte: from, lte: to } },
    _sum: { quantity: true, totalCost: true },
  })
}

// --- Asset assignments ------------------------------------------------------

export interface AssetAssignmentWriteInput {
  assetId?: string | null
  productId?: string | null
  assetTag: string
  assetName: string
  campusId?: string | null
  roomId?: string | null
  assigneeType?: string
  staffProfileId?: string | null
  studentId?: string | null
  departmentId?: string | null
  assignedOn: Date
  dueBackOn?: Date | null
  conditionCode?: string
  notes?: string | null
}

export async function listAssetAssignments(
  tenantId: string,
  filters: {
    statusCode?: string
    campusId?: string
    roomId?: string
    staffProfileId?: string
    studentId?: string
    isDamaged?: boolean
    isLost?: boolean
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.campusId ? { campusId: filters.campusId } : {}),
    ...(filters.roomId ? { roomId: filters.roomId } : {}),
    ...(filters.staffProfileId
      ? { staffProfileId: filters.staffProfileId }
      : {}),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.isDamaged !== undefined
      ? { isDamaged: filters.isDamaged }
      : {}),
    ...(filters.isLost !== undefined ? { isLost: filters.isLost } : {}),
    ...(filters.search
      ? {
          OR: [
            {
              assetTag: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              assetName: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolAssetAssignment.findMany({
      where,
      orderBy: { assignedOn: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 100,
    }),
    client.schoolAssetAssignment.count({ where }),
  ])
  return { rows, total }
}

export function findAssetAssignmentById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAssetAssignment.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createAssetAssignment(
  tenantId: string,
  input: AssetAssignmentWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAssetAssignment.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateAssetAssignment(
  tenantId: string,
  id: string,
  input: Partial<AssetAssignmentWriteInput> & {
    statusCode?: string
    returnedOn?: Date | null
    isDamaged?: boolean
    isLost?: boolean
    chargedAmount?: string | number | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolAssetAssignment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findAssetAssignmentById(tenantId, id, client)
}

export function countAssetsByStatus(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAssetAssignment.groupBy({
    by: ['statusCode'],
    where: alive(tenantId),
    _count: { _all: true },
  })
}

// --- Purchase request links -------------------------------------------------

export interface PurchaseRequestLinkWriteInput {
  purchaseRequisitionId?: string | null
  campusId?: string | null
  departmentId?: string | null
  requestedByStaffId?: string | null
  purposeCode?: string
  academicYearId?: string | null
  budgetAmount?: string | number | null
  neededOn?: Date | null
  notes?: string | null
}

export function listPurchaseRequestLinks(
  tenantId: string,
  filters: {
    statusCode?: string
    campusId?: string
    academicYearId?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolPurchaseRequestLink.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.campusId ? { campusId: filters.campusId } : {}),
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  })
}

export function findPurchaseRequestLinkById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPurchaseRequestLink.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createPurchaseRequestLink(
  tenantId: string,
  input: PurchaseRequestLinkWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolPurchaseRequestLink.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updatePurchaseRequestLink(
  tenantId: string,
  id: string,
  input: Partial<PurchaseRequestLinkWriteInput> & { statusCode?: string },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolPurchaseRequestLink.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findPurchaseRequestLinkById(tenantId, id, client)
}
