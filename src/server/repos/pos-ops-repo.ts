import { prisma } from '#/server/db/client'
import type {
  PosCashMovementKind,
  PosDrawerCountType,
  PosOverrideKind,
  PosOverrideMethod,
  PosSaleKind,
  PosSaleStatus,
  PosShiftReportKind,
  PosSyncKind,
  PosSyncStatus,
  Prisma,
} from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'

// POS operational aggregates: overrides, sale discounts/charges, cash movements,
// drawer counts, shift reports, layaway, exchanges, and the offline sync log.

// --- Overrides ---------------------------------------------------------------

export function recordOverride(
  tenantId: string,
  input: {
    posSaleId?: string | null
    posSaleLineId?: string | null
    posSessionId?: string | null
    kind: PosOverrideKind
    method?: PosOverrideMethod
    requestedByProfileId: string
    approvedByProfileId?: string | null
    reasonCodeId?: string | null
    oldValue?: string | null
    newValue?: string | null
    note?: string | null
    approvalRequestId?: string | null
  },
  client: PrismaClientLike = prisma,
) {
  return client.posOverride.create({
    data: {
      tenantId,
      posSaleId: input.posSaleId ?? null,
      posSaleLineId: input.posSaleLineId ?? null,
      posSessionId: input.posSessionId ?? null,
      kind: input.kind,
      method: input.method ?? 'PIN',
      requestedByProfileId: input.requestedByProfileId,
      approvedByProfileId: input.approvedByProfileId ?? null,
      reasonCodeId: input.reasonCodeId ?? null,
      oldValue: input.oldValue ?? null,
      newValue: input.newValue ?? null,
      note: input.note ?? null,
      approvalRequestId: input.approvalRequestId ?? null,
    },
  })
}

export function listOverrides(
  tenantId: string,
  filters: {
    kind?: PosOverrideKind
    from?: Date
    to?: Date
    approvedByProfileId?: string
    posSaleId?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.posOverride.findMany({
    where: {
      tenantId,
      ...(filters.kind ? { kind: filters.kind } : {}),
      ...(filters.posSaleId ? { posSaleId: filters.posSaleId } : {}),
      ...(filters.approvedByProfileId
        ? { approvedByProfileId: filters.approvedByProfileId }
        : {}),
      ...(filters.from || filters.to
        ? {
            occurredAt: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { occurredAt: 'desc' },
    take: 500,
  })
}

// --- Sale discounts & charges ------------------------------------------------

export function createSaleDiscounts(
  tenantId: string,
  posSaleId: string,
  rows: ReadonlyArray<{
    posSaleLineId?: string | null
    label: string
    kind?: Prisma.PosSaleDiscountUncheckedCreateInput['kind']
    amount: string
    percent?: string | null
    promotionId?: string | null
    couponId?: string | null
    reasonCodeId?: string | null
    approvedByProfileId?: string | null
  }>,
  client: PrismaClientLike = prisma,
) {
  if (rows.length === 0) {
    return Promise.resolve({ count: 0 })
  }
  return client.posSaleDiscount.createMany({
    data: rows.map((row) => ({
      tenantId,
      posSaleId,
      posSaleLineId: row.posSaleLineId ?? null,
      label: row.label,
      kind: row.kind ?? 'AMOUNT',
      amount: row.amount,
      percent: row.percent ?? null,
      promotionId: row.promotionId ?? null,
      couponId: row.couponId ?? null,
      reasonCodeId: row.reasonCodeId ?? null,
      approvedByProfileId: row.approvedByProfileId ?? null,
    })),
  })
}

export function createSaleCharges(
  tenantId: string,
  posSaleId: string,
  rows: ReadonlyArray<{
    kind: Prisma.PosSaleChargeUncheckedCreateInput['kind']
    label: string
    amount: string
    isTaxable?: boolean
    taxAmount?: string
    taxCodeId?: string | null
    glMappingCode?: string | null
  }>,
  client: PrismaClientLike = prisma,
) {
  if (rows.length === 0) {
    return Promise.resolve({ count: 0 })
  }
  return client.posSaleCharge.createMany({
    data: rows.map((row) => ({
      tenantId,
      posSaleId,
      kind: row.kind,
      label: row.label,
      amount: row.amount,
      isTaxable: row.isTaxable ?? false,
      taxAmount: row.taxAmount ?? '0',
      taxCodeId: row.taxCodeId ?? null,
      glMappingCode: row.glMappingCode ?? null,
    })),
  })
}

// --- Cash movements ----------------------------------------------------------

export function createCashMovement(
  tenantId: string,
  input: {
    posSessionId: string
    posRegisterId?: string | null
    documentNumber?: string | null
    kind: PosCashMovementKind
    amount: string
    currencyCode?: string
    reasonCodeId?: string | null
    reference?: string | null
    notes?: string | null
    performedByProfileId: string
    approvedByProfileId?: string | null
    idempotencyKey?: string | null
    occurredAt?: Date
  },
  client: PrismaClientLike = prisma,
) {
  return client.posCashMovement.create({
    data: {
      tenantId,
      posSessionId: input.posSessionId,
      posRegisterId: input.posRegisterId ?? null,
      documentNumber: input.documentNumber ?? null,
      kind: input.kind,
      amount: input.amount,
      currencyCode: input.currencyCode ?? 'EGP',
      reasonCodeId: input.reasonCodeId ?? null,
      reference: input.reference ?? null,
      notes: input.notes ?? null,
      performedByProfileId: input.performedByProfileId,
      approvedByProfileId: input.approvedByProfileId ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      occurredAt: input.occurredAt ?? new Date(),
    },
  })
}

export function listCashMovements(
  tenantId: string,
  posSessionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posCashMovement.findMany({
    where: { tenantId, posSessionId },
    orderBy: { occurredAt: 'asc' },
    take: 500,
  })
}

export function sumCashMovements(
  tenantId: string,
  posSessionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posCashMovement.groupBy({
    by: ['kind'],
    where: { tenantId, posSessionId },
    _sum: { amount: true },
  })
}

// --- Drawer counts -----------------------------------------------------------

export function createDrawerCount(
  tenantId: string,
  input: {
    posSessionId: string
    countType: PosDrawerCountType
    countedByProfileId: string
    totalCounted: string
    expectedAmount?: string | null
    variance?: string | null
    isBlind?: boolean
    notes?: string | null
    lines: ReadonlyArray<{
      denomination: string
      denominationKind?: string
      quantity: number
      subtotal: string
    }>
  },
  client: PrismaClientLike = prisma,
) {
  return client.posDrawerCount.create({
    data: {
      tenantId,
      posSessionId: input.posSessionId,
      countType: input.countType,
      countedByProfileId: input.countedByProfileId,
      totalCounted: input.totalCounted,
      expectedAmount: input.expectedAmount ?? null,
      variance: input.variance ?? null,
      isBlind: input.isBlind ?? false,
      notes: input.notes ?? null,
      lines: {
        create: input.lines.map((line) => ({
          tenantId,
          denomination: line.denomination,
          denominationKind: line.denominationKind ?? 'NOTE',
          quantity: line.quantity,
          subtotal: line.subtotal,
        })),
      },
    },
    include: { lines: true },
  })
}

export function listDrawerCounts(
  tenantId: string,
  posSessionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posDrawerCount.findMany({
    where: { tenantId, posSessionId },
    include: { lines: { orderBy: { denomination: 'desc' } } },
    orderBy: { countedAt: 'asc' },
  })
}

// --- Shift reports -----------------------------------------------------------

export function createShiftReport(
  tenantId: string,
  input: Omit<Prisma.PosShiftReportUncheckedCreateInput, 'tenantId'>,
  client: PrismaClientLike = prisma,
) {
  return client.posShiftReport.create({ data: { ...input, tenantId } })
}

export function listShiftReports(
  tenantId: string,
  filters: {
    posSessionId?: string
    posRegisterId?: string
    kind?: PosShiftReportKind
    from?: Date
    to?: Date
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.posShiftReport.findMany({
    where: {
      tenantId,
      ...(filters.posSessionId ? { posSessionId: filters.posSessionId } : {}),
      ...(filters.posRegisterId ? { posRegisterId: filters.posRegisterId } : {}),
      ...(filters.kind ? { kind: filters.kind } : {}),
      ...(filters.from || filters.to
        ? {
            generatedAt: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { generatedAt: 'desc' },
    take: 200,
  })
}

export function findShiftReportById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.posShiftReport.findFirst({ where: { id, tenantId } })
}

export function hasZReport(
  tenantId: string,
  posSessionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posShiftReport.findFirst({
    where: { tenantId, posSessionId, kind: 'Z_REPORT' },
  })
}

// --- Session aggregates ------------------------------------------------------

// Cash actually taken in the drawer for a session: CASH tenders on completed
// sales, net of the change handed back.
export function sumSessionCashTenders(
  tenantId: string,
  posSessionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posPayment.aggregate({
    where: {
      tenantId,
      status: 'CAPTURED',
      posSale: { posSessionId, status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] } },
      method: 'CASH',
    },
    _sum: { amount: true, changeAmount: true },
  })
}

export function sumSessionTendersByMethod(
  tenantId: string,
  posSessionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posPayment.groupBy({
    by: ['method'],
    where: {
      tenantId,
      status: 'CAPTURED',
      posSale: { posSessionId, status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] } },
    },
    _sum: { amount: true, changeAmount: true },
    _count: { _all: true },
  })
}

// `saleKind` matters as much as status: a refund is its own COMPLETED row
// (kind RETURN) referencing the original, so aggregating on status alone would
// count refunds as sales and double the shift's gross.
export function aggregateSessionSales(
  tenantId: string,
  posSessionId: string,
  statuses: ReadonlyArray<PosSaleStatus>,
  saleKinds: ReadonlyArray<PosSaleKind> | undefined = undefined,
  client: PrismaClientLike = prisma,
) {
  return client.posSale.aggregate({
    where: {
      tenantId,
      posSessionId,
      status: { in: [...statuses] },
      ...(saleKinds ? { saleKind: { in: [...saleKinds] } } : {}),
    },
    _sum: {
      subtotal: true,
      discountTotal: true,
      taxTotal: true,
      grandTotal: true,
      costTotal: true,
      serviceChargeTotal: true,
      tipTotal: true,
      roundingTotal: true,
    },
    _count: { _all: true },
  })
}

// --- Layaway -----------------------------------------------------------------

export function createLayawayPlan(
  tenantId: string,
  input: Omit<Prisma.PosLayawayPlanUncheckedCreateInput, 'tenantId'>,
  client: PrismaClientLike = prisma,
) {
  return client.posLayawayPlan.create({ data: { ...input, tenantId } })
}

export function findLayawayPlan(
  tenantId: string,
  posSaleId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posLayawayPlan.findFirst({ where: { tenantId, posSaleId } })
}

export function listLayawayPlans(
  tenantId: string,
  filters: { status?: Prisma.PosLayawayPlanUncheckedCreateInput['status'] } = {},
  client: PrismaClientLike = prisma,
) {
  return client.posLayawayPlan.findMany({
    where: { tenantId, ...(filters.status ? { status: filters.status } : {}) },
    orderBy: { nextDueDate: 'asc' },
    take: 300,
  })
}

export function updateLayawayPlan(
  tenantId: string,
  id: string,
  data: Prisma.PosLayawayPlanUncheckedUpdateInput,
  client: PrismaClientLike = prisma,
) {
  return client.posLayawayPlan.updateMany({ where: { id, tenantId }, data })
}

// --- Exchanges ---------------------------------------------------------------

export function createExchange(
  tenantId: string,
  input: Omit<Prisma.PosExchangeUncheckedCreateInput, 'tenantId'>,
  client: PrismaClientLike = prisma,
) {
  return client.posExchange.create({ data: { ...input, tenantId } })
}

export function listExchanges(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.posExchange.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
    take: 300,
  })
}

// --- Offline sync log --------------------------------------------------------

// Records the ATTEMPT. `ON CONFLICT DO NOTHING` semantics via the unique
// (tenant_id, idempotency_key) index, so a retry increments rather than
// duplicating.
export async function recordSyncAttempt(
  tenantId: string,
  input: {
    posRegisterId?: string | null
    deviceId?: string | null
    idempotencyKey: string
    kind: PosSyncKind
    payloadHash?: string | null
    clientCreatedAt?: Date | null
  },
  client: PrismaClientLike = prisma,
) {
  const existing = await client.posSyncLog.findFirst({
    where: { tenantId, idempotencyKey: input.idempotencyKey },
  })
  if (existing) {
    await client.posSyncLog.update({
      where: { id: existing.id },
      data: { attemptCount: { increment: 1 }, receivedAt: new Date() },
    })
    return existing
  }
  return client.posSyncLog.create({
    data: {
      tenantId,
      posRegisterId: input.posRegisterId ?? null,
      deviceId: input.deviceId ?? null,
      idempotencyKey: input.idempotencyKey,
      kind: input.kind,
      payloadHash: input.payloadHash ?? null,
      clientCreatedAt: input.clientCreatedAt ?? null,
    },
  })
}

export function resolveSyncAttempt(
  tenantId: string,
  idempotencyKey: string,
  data: {
    status: PosSyncStatus
    resultSaleId?: string | null
    errorCode?: string | null
    errorMessage?: string | null
    variance?: Prisma.InputJsonValue | null
  },
  client: PrismaClientLike = prisma,
) {
  return client.posSyncLog.updateMany({
    where: { tenantId, idempotencyKey },
    data: {
      status: data.status,
      resultSaleId: data.resultSaleId ?? null,
      errorCode: data.errorCode ?? null,
      errorMessage: data.errorMessage ?? null,
      varianceJson: data.variance ?? undefined,
      appliedAt: new Date(),
    },
  })
}

export function listSyncLog(
  tenantId: string,
  filters: { status?: PosSyncStatus; posRegisterId?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.posSyncLog.findMany({
    where: {
      tenantId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.posRegisterId ? { posRegisterId: filters.posRegisterId } : {}),
    },
    orderBy: { receivedAt: 'desc' },
    take: 300,
  })
}

// --- Store credit wallet -----------------------------------------------------

export function findLoyaltyAccount(
  tenantId: string,
  customerId: string,
  client: PrismaClientLike = prisma,
) {
  return client.crmLoyaltyAccount.findFirst({ where: { tenantId, customerId } })
}

// Guarded balance mutation: the conditional update means a concurrent redemption
// can never overdraw the wallet, mirroring adjustGiftCardBalance.
export async function adjustWalletBalance(
  tenantId: string,
  customerId: string,
  delta: string,
  client: PrismaClientLike = prisma,
): Promise<{ balanceAfter: string } | null> {
  const account = await client.crmLoyaltyAccount.findFirst({
    where: { tenantId, customerId },
  })
  if (!account) {
    return null
  }
  const next = account.walletBalance.plus(delta)
  if (next.isNegative()) {
    return null
  }
  await client.crmLoyaltyAccount.updateMany({
    where: { id: account.id, tenantId },
    data: { walletBalance: next },
  })
  return { balanceAfter: next.toString() }
}

export function recordWalletTransaction(
  tenantId: string,
  input: Omit<Prisma.CrmWalletTransactionUncheckedCreateInput, 'tenantId'>,
  client: PrismaClientLike = prisma,
) {
  return client.crmWalletTransaction.create({ data: { ...input, tenantId } })
}

export function listWalletTransactions(
  tenantId: string,
  customerId: string,
  client: PrismaClientLike = prisma,
) {
  return client.crmWalletTransaction.findMany({
    where: { tenantId, customerId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
}
