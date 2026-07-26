import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import * as schoolInventoryRepo from '#/server/repos/school-inventory-repo'
import {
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

// School inventory service: issuing books / uniforms / stationery to students and
// staff, the usage ledger, and asset assignments.
//
// Business rules enforced here:
//   - an issue is a draft until confirmed; only a draft can be edited or deleted
//   - confirming an issue writes the usage ledger and totals in one transaction
//   - every issue names exactly one recipient (student or staff)
//   - an asset can only be assigned once at a time; returning frees it
//
// Stock quantities and valuation stay in the inventory module — this service
// records the school-side context (which student, which section, chargeable?) and
// links out via `productId` / `movementId`.

export interface IssueLineInput {
  productId: string
  productName?: string | null
  quantity: number
  uomId?: string | null
  unitCost?: number
  notes?: string | null
}

export async function listStockIssues(
  _context: CurrentUserContext,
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
) {
  const result = await schoolInventoryRepo.listStockIssues(
    tenantId,
    filters,
    page,
  )
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function getStockIssue(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const issue = assertFound(
    await schoolInventoryRepo.findStockIssueById(tenantId, id),
    'Stock issue not found.',
  )
  const usage = await schoolInventoryRepo.listItemUsage(tenantId, {
    stockIssueId: id,
  })

  return {
    issue: serializeRecord(issue),
    lines: serializeRecords(usage),
  }
}

export async function createStockIssue(
  context: CurrentUserContext,
  tenantId: string,
  input: Omit<schoolInventoryRepo.StockIssueWriteInput, 'issueNumber'> & {
    lines: Array<IssueLineInput>
  },
) {
  if (input.lines.length === 0) {
    throw new ValidationError('Add at least one item to the issue.')
  }
  if (input.recipientType === 'student' && !input.studentId) {
    throw new ValidationError('Choose the student receiving these items.')
  }
  if (input.recipientType === 'staff' && !input.staffProfileId) {
    throw new ValidationError('Choose the staff member receiving these items.')
  }
  for (const line of input.lines) {
    if (line.quantity <= 0) {
      throw new ValidationError('Issued quantity must be greater than zero.')
    }
  }

  const { lines, ...header } = input
  const issueDate = startOfUtcDay(input.issueDate)

  const issue = await prisma.$transaction(async (tx) => {
    const issueNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_STOCK_ISSUE',
    })

    const created = await schoolInventoryRepo.createStockIssue(
      tenantId,
      { ...header, issueDate, issueNumber },
      context.profileId,
      tx,
    )

    await schoolInventoryRepo.createItemUsage(
      tenantId,
      lines.map((line) => ({
        stockIssueId: created.id,
        productId: line.productId,
        productName: line.productName ?? null,
        usageType: 'issue',
        campusId: header.campusId ?? null,
        sectionId: header.sectionId ?? null,
        studentId: header.studentId ?? null,
        staffProfileId: header.staffProfileId ?? null,
        quantity: line.quantity,
        uomId: line.uomId ?? null,
        unitCost: line.unitCost ?? 0,
        totalCost: (line.unitCost ?? 0) * line.quantity,
        usedOn: issueDate,
        notes: line.notes ?? null,
      })),
      context.profileId,
      tx,
    )

    const totals = lines.reduce(
      (accumulator, line) => ({
        quantity: accumulator.quantity + line.quantity,
        value: accumulator.value + (line.unitCost ?? 0) * line.quantity,
      }),
      { quantity: 0, value: 0 },
    )

    return schoolInventoryRepo.updateStockIssue(
      tenantId,
      created.id,
      { totalQuantity: totals.quantity, totalValue: totals.value },
      context.profileId,
      tx,
    )
  })

  const saved = assertFound(issue, 'Stock issue not found after creation.')
  await schoolAudit(
    context,
    tenantId,
    'school.inventory.manage',
    'school_stock_issue',
    saved.id,
    { issueNumber: saved.issueNumber, lines: lines.length },
  )
  return serializeRecord(saved)
}

export async function confirmStockIssue(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const issue = assertFound(
    await schoolInventoryRepo.findStockIssueById(tenantId, id),
    'Stock issue not found.',
  )
  if (issue.statusCode !== 'draft') {
    throw new ConflictError('Only a draft issue can be confirmed.')
  }

  const updated = assertFound(
    await schoolInventoryRepo.updateStockIssue(
      tenantId,
      id,
      {
        statusCode: 'issued',
        issuedByProfileId: context.profileId,
        issuedAt: new Date(),
      },
      context.profileId,
    ),
    'Stock issue not found.',
  )

  await schoolAudit(
    context,
    tenantId,
    'school.inventory.manage',
    'school_stock_issue',
    id,
    { issueNumber: updated.issueNumber, confirmed: true },
  )
  return serializeRecord(updated)
}

export async function deleteStockIssue(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await schoolInventoryRepo.softDeleteStockIssue(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) {
    throw new ConflictError('Only a draft issue can be deleted.')
  }
  return { id }
}

// --- Usage ledger -----------------------------------------------------------

export async function listItemUsage(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    productId?: string
    studentId?: string
    sectionId?: string
    from?: Date
    to?: Date
    isDamaged?: boolean
    isLost?: boolean
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  return serializeRecords(
    await schoolInventoryRepo.listItemUsage(tenantId, filters, page),
  )
}

export async function recordItemUsage(
  context: CurrentUserContext,
  tenantId: string,
  input: schoolInventoryRepo.ItemUsageWriteInput,
) {
  if (toNumber(input.quantity) <= 0) {
    throw new ValidationError('Quantity must be greater than zero.')
  }

  await schoolInventoryRepo.createItemUsage(
    tenantId,
    [{ ...input, usedOn: startOfUtcDay(input.usedOn) }],
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.inventory.manage',
    'school_item_usage',
    input.productId,
    { usageType: input.usageType ?? 'issue', quantity: input.quantity },
  )
  return { productId: input.productId }
}

export async function getUsageReport(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { from?: Date; to?: Date } = {},
) {
  const to = filters.to ?? new Date()
  const from = filters.from ?? new Date(to.getTime() - 90 * 24 * 60 * 60 * 1000)

  const [byProduct, bySection] = await Promise.all([
    schoolInventoryRepo.sumUsageByProduct(tenantId, from, to),
    schoolInventoryRepo.sumUsageBySection(tenantId, from, to),
  ])

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    byProduct: byProduct.map((row) => ({
      productId: row.productId,
      issues: row._count._all,
      quantity: toNumber(row._sum.quantity),
      cost: toNumber(row._sum.totalCost),
    })),
    bySection: bySection.map((row) => ({
      sectionId: row.sectionId,
      quantity: toNumber(row._sum.quantity),
      cost: toNumber(row._sum.totalCost),
    })),
  }
}

// --- Assets -----------------------------------------------------------------

export async function listAssets(
  _context: CurrentUserContext,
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
) {
  const result = await schoolInventoryRepo.listAssetAssignments(
    tenantId,
    filters,
    page,
  )
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function assignAsset(
  context: CurrentUserContext,
  tenantId: string,
  input: schoolInventoryRepo.AssetAssignmentWriteInput,
) {
  // An asset tag may only carry one open assignment.
  const open = await schoolInventoryRepo.listAssetAssignments(
    tenantId,
    { statusCode: 'assigned', search: input.assetTag },
    { take: 1 },
  )
  if (open.rows.some((row) => row.assetTag === input.assetTag)) {
    throw new ConflictError(
      `Asset ${input.assetTag} is already assigned. Return it first.`,
    )
  }

  const asset = await schoolInventoryRepo.createAssetAssignment(
    tenantId,
    { ...input, assignedOn: startOfUtcDay(input.assignedOn) },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.inventory.manage',
    'school_asset_assignment',
    asset.id,
    { assetTag: asset.assetTag, assigneeType: asset.assigneeType },
  )
  return serializeRecord(asset)
}

export async function returnAsset(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: {
    conditionCode?: string
    isDamaged?: boolean
    isLost?: boolean
    chargedAmount?: number | null
    notes?: string | null
  },
) {
  const existing = assertFound(
    await schoolInventoryRepo.findAssetAssignmentById(tenantId, id),
    'Asset assignment not found.',
  )
  if (existing.statusCode !== 'assigned') {
    throw new ConflictError('This asset is not currently assigned.')
  }

  const updated = assertFound(
    await schoolInventoryRepo.updateAssetAssignment(
      tenantId,
      id,
      {
        ...input,
        statusCode: input.isLost ? 'lost' : 'returned',
        returnedOn: startOfUtcDay(new Date()),
      },
      context.profileId,
    ),
    'Asset assignment not found.',
  )

  await schoolAudit(
    context,
    tenantId,
    'school.inventory.manage',
    'school_asset_assignment',
    id,
    {
      assetTag: updated.assetTag,
      returned: true,
      isDamaged: updated.isDamaged,
      isLost: updated.isLost,
    },
  )
  return serializeRecord(updated)
}

export async function getAssetSummary(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const counts = await schoolInventoryRepo.countAssetsByStatus(tenantId)

  return counts.map((row) => ({
    statusCode: row.statusCode,
    count: row._count._all,
  }))
}

// --- Purchase requests ------------------------------------------------------

export async function listPurchaseRequests(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    statusCode?: string
    campusId?: string
    academicYearId?: string
  } = {},
) {
  return serializeRecords(
    await schoolInventoryRepo.listPurchaseRequestLinks(tenantId, filters),
  )
}

export async function createPurchaseRequest(
  context: CurrentUserContext,
  tenantId: string,
  input: schoolInventoryRepo.PurchaseRequestLinkWriteInput,
) {
  const staffId =
    input.requestedByStaffId ?? (await resolveActingStaffId(context, tenantId))

  const created = await schoolInventoryRepo.createPurchaseRequestLink(
    tenantId,
    { ...input, requestedByStaffId: staffId },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.inventory.manage',
    'school_purchase_request_link',
    created.id,
    { purposeCode: created.purposeCode },
  )
  return serializeRecord(created)
}

export async function updatePurchaseRequest(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<schoolInventoryRepo.PurchaseRequestLinkWriteInput> & {
    statusCode?: string
  },
) {
  const updated = assertFound(
    await schoolInventoryRepo.updatePurchaseRequestLink(
      tenantId,
      id,
      input,
      context.profileId,
    ),
    'Purchase request not found.',
  )
  return serializeRecord(updated)
}
