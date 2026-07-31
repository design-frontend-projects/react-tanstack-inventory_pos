import { prisma } from '#/server/db/client'
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '#/server/auth/errors'
import { dec } from '#/lib/money/decimal'
import { appendDomainEvent } from '#/server/events/event-outbox'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import { getEffectiveSettings } from '#/server/pos/config-service'
import {
  buildShiftSnapshot,
  computeCashPosition,
  computeCountedTotal,
  computeDrawerVariance,
  expectedForCount,
  withSubtotals,
} from '#/server/pos/engine/shift-math'
import {
  serializeCashMovement,
  serializeDrawerCount,
  serializeSession,
  serializeShiftReport,
} from '#/server/pos/pos-dto'
import { broadcastPosEvent } from '#/server/realtime/broadcast'
import * as configRepo from '#/server/repos/pos-config-repo'
import * as opsRepo from '#/server/repos/pos-ops-repo'
import * as sessionRepo from '#/server/repos/pos-session-repo'
import type {
  PosDrawerCountType,
  PosSaleStatus,
  PosShiftReportKind,
} from '#/server/db/generated/prisma/client'
import type { CurrentUserContext } from '#/types/auth'

// Shift lifecycle: open a drawer, move cash during the shift, count it, and
// close with an X (interim, repeatable) or Z (final, immutable) report.
//
// The Z report is a legal record in most jurisdictions, so it is a PERSISTED
// SNAPSHOT rather than a query recomputed on demand: re-running the aggregation
// a week later would silently produce a different number if any row moved. Late
// offline sales that land after the Z therefore never mutate it — they issue an
// AMENDMENT report and flag the session (`hasLateSales`).
//
// Variance is recorded, never blocked on. A hardcoded "reject if short by more
// than X" would be exactly the sort of business rule that has no business being
// in code; instead a closed session with a variance sits in CLOSED until a
// supervisor explicitly reconciles it.

const SALE_STATUSES: ReadonlyArray<PosSaleStatus> = [
  'COMPLETED',
  'PARTIALLY_REFUNDED',
]

export interface OpenShiftInput {
  posRegisterId: string
  openingFloat?: string
  warehouseId?: string | null
  notes?: string | null
}

export interface DrawerCountInput {
  posSessionId: string
  countType: PosDrawerCountType
  isBlind?: boolean
  notes?: string | null
  lines: ReadonlyArray<{
    denomination: string
    denominationKind?: string
    quantity: number
  }>
}

export interface CloseShiftInput {
  posSessionId: string
  notes?: string | null
}

async function requireSession(tenantId: string, posSessionId: string) {
  const session = await sessionRepo.findSessionWithRegister(
    tenantId,
    posSessionId,
  )
  if (!session) {
    throw new NotFoundError('POS session not found')
  }
  return session
}

// A cashier owns their own drawer; taking over someone else's is a separate,
// higher-trust action.
function assertMaySettleSession(
  context: CurrentUserContext,
  session: { cashierProfileId: string },
) {
  if (session.cashierProfileId === context.profileId) {
    return
  }
  if (!context.permissions.includes('pos.close_other_session')) {
    throw new ConflictError(
      'This drawer belongs to another cashier. Closing it needs the close-other-session permission.',
    )
  }
}

// --- Opening -----------------------------------------------------------------

export async function openShift(
  context: CurrentUserContext,
  tenantId: string,
  input: OpenShiftInput,
) {
  const register = await configRepo.findRegisterById(
    tenantId,
    input.posRegisterId,
  )
  if (!register) {
    throw new NotFoundError('Register not found')
  }
  if (register.isActive === false) {
    throw new ValidationError('This register has been retired.')
  }

  const existing = await sessionRepo.findOpenSessionForRegister(
    tenantId,
    input.posRegisterId,
  )
  if (existing) {
    throw new ConflictError(
      'This register already has an open shift. Close it before opening another.',
    )
  }

  const openingFloat = dec(input.openingFloat ?? '0')
  if (openingFloat.isNegative()) {
    throw new ValidationError('Opening float cannot be negative.')
  }

  const session = await prisma.$transaction(async (tx) => {
    const created = await sessionRepo.createSession(
      tenantId,
      {
        registerId: register.code,
        cashierProfileId: context.profileId,
        warehouseId: input.warehouseId ?? register.warehouseId ?? null,
        openingFloat: openingFloat.toFixed(2),
      },
      tx,
    )

    // Bind the session to the register row as well as the legacy text label, and
    // carry the operator note across.
    await tx.posSession.update({
      where: { id: created.id },
      data: {
        posRegisterId: register.id,
        notes: input.notes ?? null,
      },
    })

    // The float is part of the cash ledger, so it is recorded as a movement too;
    // `computeCashPosition` deliberately excludes OPENING_FLOAT from the movement
    // sum because it adds the float separately.
    if (openingFloat.greaterThan(0)) {
      await opsRepo.createCashMovement(
        tenantId,
        {
          posSessionId: created.id,
          posRegisterId: register.id,
          kind: 'OPENING_FLOAT',
          amount: openingFloat.toFixed(2),
          performedByProfileId: context.profileId,
          notes: 'Opening float',
        },
        tx,
      )
    }

    await createAuditLog(
      {
        tenantId,
        actorProfileId: context.profileId,
        actorEmail: context.email,
        actionKey: 'pos.shift_open',
        entityType: 'pos_session',
        entityId: created.id,
        newValues: {
          registerId: register.id,
          registerCode: register.code,
          openingFloat: openingFloat.toFixed(2),
        },
      },
      tx,
    )

    return created
  })

  // Best-effort push so the dashboard and sessions screens pick the drawer up
  // without waiting for their poll interval.
  broadcastPosEvent(tenantId, ['sessions', 'cash'])

  const withRegister = await requireSession(tenantId, session.id)
  return serializeSession(withRegister)
}

// --- Live position -----------------------------------------------------------

// The figures every shift surface needs: X report, close-out preview, and the
// sessions screen all read this so they can never disagree.
export async function getSessionPosition(
  tenantId: string,
  posSessionId: string,
) {
  const session = await requireSession(tenantId, posSessionId)

  const [
    salesAgg,
    refundAgg,
    voidAgg,
    cashTenders,
    tendersByMethod,
    movements,
  ] = await Promise.all([
    opsRepo.aggregateSessionSales(tenantId, posSessionId, SALE_STATUSES, [
      'SALE',
      'EXCHANGE',
      'LAYAWAY',
    ]),
    // Refunds are their own COMPLETED rows of kind RETURN, not a status on the
    // original sale, so they are summed separately rather than netted in.
    opsRepo.aggregateSessionSales(
      tenantId,
      posSessionId,
      ['COMPLETED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
      ['RETURN'],
    ),
    opsRepo.aggregateSessionSales(
      tenantId,
      posSessionId,
      ['VOIDED'],
      undefined,
    ),
    opsRepo.sumSessionCashTenders(tenantId, posSessionId),
    opsRepo.sumSessionTendersByMethod(tenantId, posSessionId),
    opsRepo.sumCashMovements(tenantId, posSessionId),
  ])

  const movementTotals = movements.map((row) => ({
    kind: row.kind as string,
    amount: (row._sum.amount ?? dec(0)).toString(),
  }))

  const cash = computeCashPosition({
    openingFloat: session.openingFloat.toString(),
    cashTendered: (cashTenders._sum.amount ?? dec(0)).toString(),
    cashChangeGiven: (cashTenders._sum.changeAmount ?? dec(0)).toString(),
    movements: movementTotals,
  })

  const sums = salesAgg._sum
  const grossSales = dec(sums.subtotal ?? 0)
  const netSales = grossSales.minus(dec(sums.discountTotal ?? 0))

  return {
    session,
    sales: {
      grossSales: grossSales.toFixed(2),
      netSales: netSales.toFixed(2),
      discountTotal: dec(sums.discountTotal ?? 0).toFixed(2),
      taxTotal: dec(sums.taxTotal ?? 0).toFixed(2),
      serviceChargeTotal: dec(sums.serviceChargeTotal ?? 0).toFixed(2),
      tipTotal: dec(sums.tipTotal ?? 0).toFixed(2),
      roundingTotal: dec(sums.roundingTotal ?? 0).toFixed(2),
      costTotal: dec(sums.costTotal ?? 0).toFixed(2),
      txnCount: salesAgg._count._all,
    },
    refundTotal: dec(refundAgg._sum.grandTotal ?? 0).toFixed(2),
    voidTotal: dec(voidAgg._sum.grandTotal ?? 0).toFixed(2),
    tenders: tendersByMethod.map((row) => ({
      method: row.method as string,
      amount: (row._sum.amount ?? dec(0)).toString(),
      changeAmount: (row._sum.changeAmount ?? dec(0)).toString(),
      txnCount: row._count._all,
    })),
    movements: movementTotals,
    cash,
  }
}

// --- Drawer counts -----------------------------------------------------------

export async function submitDrawerCount(
  context: CurrentUserContext,
  tenantId: string,
  input: DrawerCountInput,
) {
  const position = await getSessionPosition(tenantId, input.posSessionId)
  if (position.session.status !== 'OPEN' && input.countType !== 'CLOSING') {
    throw new ConflictError('This shift is no longer open.')
  }

  const lines = withSubtotals(input.lines)
  const totalCounted = computeCountedTotal(input.lines)
  const isBlind = input.isBlind ?? false
  const expectedAmount = expectedForCount(isBlind, position.cash.expectedCash)
  const variance = computeDrawerVariance(totalCounted, expectedAmount)

  const row = await opsRepo.createDrawerCount(tenantId, {
    posSessionId: input.posSessionId,
    countType: input.countType,
    countedByProfileId: context.profileId,
    totalCounted,
    expectedAmount,
    variance,
    isBlind,
    notes: input.notes ?? null,
    lines,
  })

  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.drawer_count',
    entityType: 'pos_drawer_count',
    entityId: row.id,
    newValues: {
      posSessionId: input.posSessionId,
      countType: input.countType,
      totalCounted,
      expectedAmount,
      variance,
      isBlind,
    },
  })

  return serializeDrawerCount(row)
}

export async function listDrawerCounts(tenantId: string, posSessionId: string) {
  const rows = await opsRepo.listDrawerCounts(tenantId, posSessionId)
  return rows.map(serializeDrawerCount)
}

export async function listCashMovements(
  tenantId: string,
  posSessionId: string,
) {
  const rows = await opsRepo.listCashMovements(tenantId, posSessionId)
  return rows.map(serializeCashMovement)
}

// --- Reports -----------------------------------------------------------------

// Report numbers are derived from the session rather than the shared document
// sequence: shift reports are not documents in the `DocumentType` sense, and a
// per-session counter keeps X reports readable (X-1A2B3C4D-3 is the third X of
// that shift).
async function nextReportNumber(
  tenantId: string,
  posSessionId: string,
  kind: PosShiftReportKind,
): Promise<string> {
  const existing = await opsRepo.listShiftReports(tenantId, {
    posSessionId,
    kind,
  })
  const prefix = kind === 'X_REPORT' ? 'X' : kind === 'Z_REPORT' ? 'Z' : 'A'
  return `${prefix}-${posSessionId.slice(0, 8).toUpperCase()}-${existing.length + 1}`
}

async function persistShiftReport(
  context: CurrentUserContext,
  tenantId: string,
  kind: PosShiftReportKind,
  position: Awaited<ReturnType<typeof getSessionPosition>>,
  countedCash: string | null,
) {
  const snapshot = buildShiftSnapshot({
    sales: position.sales,
    refundTotal: position.refundTotal,
    voidTotal: position.voidTotal,
    tenders: position.tenders,
    movements: position.movements,
    cash: position.cash,
    countedCash,
  })

  const reportNumber = await nextReportNumber(
    tenantId,
    position.session.id,
    kind,
  )

  const row = await opsRepo.createShiftReport(tenantId, {
    posSessionId: position.session.id,
    posRegisterId: position.session.posRegisterId,
    kind,
    reportNumber,
    periodStart: position.session.openedAt,
    periodEnd: position.session.closedAt ?? new Date(),
    grossSales: position.sales.grossSales,
    netSales: position.sales.netSales,
    discountTotal: position.sales.discountTotal,
    taxTotal: position.sales.taxTotal,
    refundTotal: position.refundTotal,
    voidTotal: position.voidTotal,
    costTotal: position.sales.costTotal,
    cashExpected: position.cash.expectedCash,
    cashCounted: countedCash ?? '0',
    variance: snapshot.variance,
    txnCount: position.sales.txnCount,
    snapshotJson: snapshot as never,
    generatedByProfileId: context.profileId,
  })

  return row
}

// X report: an interim read of an open shift. Repeatable by design — a manager
// may pull one at any point without closing the drawer.
export async function buildXReport(
  context: CurrentUserContext,
  tenantId: string,
  posSessionId: string,
) {
  const position = await getSessionPosition(tenantId, posSessionId)
  if (position.session.status !== 'OPEN') {
    throw new ConflictError('X reports are only available for an open shift.')
  }

  const counts = await opsRepo.listDrawerCounts(tenantId, posSessionId)
  const latestCount = counts.at(-1)

  const row = await persistShiftReport(
    context,
    tenantId,
    'X_REPORT',
    position,
    latestCount?.totalCounted.toString() ?? null,
  )

  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.x_report',
    entityType: 'pos_shift_report',
    entityId: row.id,
    newValues: { posSessionId, reportNumber: row.reportNumber },
  })

  return serializeShiftReport(row)
}

// --- Closing -----------------------------------------------------------------

export async function closeShift(
  context: CurrentUserContext,
  tenantId: string,
  input: CloseShiftInput,
) {
  const session = await requireSession(tenantId, input.posSessionId)
  if (session.status !== 'OPEN') {
    throw new ConflictError('This shift is already closed.')
  }
  assertMaySettleSession(context, session)

  const alreadyClosed = await opsRepo.hasZReport(tenantId, input.posSessionId)
  if (alreadyClosed) {
    throw new ConflictError(
      'A Z report already exists for this shift. It cannot be issued twice.',
    )
  }

  // A Z report without a physical count is just a restatement of what the system
  // already believed, which defeats the purpose of reconciling a drawer.
  const counts = await opsRepo.listDrawerCounts(tenantId, input.posSessionId)
  const closingCount = counts
    .filter(
      (count) => count.countType === 'CLOSING' || count.countType === 'BLIND',
    )
    .at(-1)
  if (!closingCount) {
    throw new ValidationError('Count the drawer before closing the shift.')
  }

  const position = await getSessionPosition(tenantId, input.posSessionId)
  const countedCash = closingCount.totalCounted.toString()
  const variance =
    computeDrawerVariance(countedCash, position.cash.expectedCash) ?? '0.00'

  const report = await prisma.$transaction(async (tx) => {
    const closed = await sessionRepo.closeSession(
      tenantId,
      input.posSessionId,
      {
        closingCash: countedCash,
        expectedCash: position.cash.expectedCash,
        variance,
      },
      tx,
    )
    if (!closed) {
      throw new ConflictError('This shift is already closed.')
    }

    await tx.posSession.update({
      where: { id: input.posSessionId },
      data: {
        closedByProfileId: context.profileId,
        expectedByTenderJson: position.tenders as never,
        ...(input.notes ? { notes: input.notes } : {}),
      },
    })

    // A blind count records no expected figure at count time; now that the drawer
    // is settled the comparison is meaningful, so backfill it.
    if (closingCount.expectedAmount === null) {
      await tx.posDrawerCount.update({
        where: { id: closingCount.id },
        data: { expectedAmount: position.cash.expectedCash, variance },
      })
    }

    await opsRepo.createCashMovement(
      tenantId,
      {
        posSessionId: input.posSessionId,
        posRegisterId: session.posRegisterId,
        kind: 'CLOSING_COUNT',
        // Recorded for the audit trail, not as a balance change: the drawer is
        // being emptied, not transacted against.
        amount: '0',
        performedByProfileId: context.profileId,
        notes: `Counted ${countedCash}, expected ${position.cash.expectedCash}`,
      },
      tx,
    )

    const refreshed = await sessionRepo.findSessionWithRegister(
      tenantId,
      input.posSessionId,
      tx,
    )

    const row = await opsRepo.createShiftReport(
      tenantId,
      {
        posSessionId: input.posSessionId,
        posRegisterId: session.posRegisterId,
        kind: 'Z_REPORT',
        reportNumber: `Z-${input.posSessionId.slice(0, 8).toUpperCase()}-1`,
        periodStart: session.openedAt,
        periodEnd: refreshed?.closedAt ?? new Date(),
        grossSales: position.sales.grossSales,
        netSales: position.sales.netSales,
        discountTotal: position.sales.discountTotal,
        taxTotal: position.sales.taxTotal,
        refundTotal: position.refundTotal,
        voidTotal: position.voidTotal,
        costTotal: position.sales.costTotal,
        cashExpected: position.cash.expectedCash,
        cashCounted: countedCash,
        variance,
        txnCount: position.sales.txnCount,
        snapshotJson: buildShiftSnapshot({
          sales: position.sales,
          refundTotal: position.refundTotal,
          voidTotal: position.voidTotal,
          tenders: position.tenders,
          movements: position.movements,
          cash: position.cash,
          countedCash,
        }) as never,
        generatedByProfileId: context.profileId,
      },
      tx,
    )

    await createAuditLog(
      {
        tenantId,
        actorProfileId: context.profileId,
        actorEmail: context.email,
        actionKey: 'pos.shift_close',
        entityType: 'pos_session',
        entityId: input.posSessionId,
        newValues: {
          reportNumber: row.reportNumber,
          expectedCash: position.cash.expectedCash,
          countedCash,
          variance,
        },
      },
      tx,
    )

    await appendDomainEvent(tx, {
      tenantId,
      eventType: 'pos_session.closed',
      aggregateType: 'pos_session',
      aggregateId: input.posSessionId,
      actorProfileId: context.profileId,
      payload: {
        sessionId: input.posSessionId,
        registerId: session.posRegisterId,
        reportNumber: row.reportNumber,
        expectedCash: position.cash.expectedCash,
        countedCash,
        variance,
        tenders: position.tenders,
      } as never,
    })

    return row
  })

  broadcastPosEvent(tenantId, ['sessions', 'cash'])
  return serializeShiftReport(report)
}

// Signing off a variance is a deliberate supervisory act, separate from closing
// the drawer — which is why the session sits in CLOSED until this runs.
export async function reconcileSession(
  context: CurrentUserContext,
  tenantId: string,
  posSessionId: string,
  note?: string | null,
) {
  const session = await requireSession(tenantId, posSessionId)
  if (session.status === 'OPEN') {
    throw new ConflictError('Close the shift before reconciling it.')
  }
  if (session.status === 'RECONCILED') {
    return serializeSession(session)
  }

  const result = await sessionRepo.markSessionReconciled(
    tenantId,
    posSessionId,
    context.profileId,
  )
  if (result.count === 0) {
    throw new ConflictError('This shift could not be reconciled.')
  }

  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.shift_reconcile',
    entityType: 'pos_session',
    entityId: posSessionId,
    newValues: {
      variance: session.variance?.toString() ?? '0',
      note: note ?? null,
    },
  })

  const refreshed = await requireSession(tenantId, posSessionId)
  return serializeSession(refreshed)
}

// An offline sale that arrives after the Z report cannot change it. The shift is
// flagged and a separate AMENDMENT report states the delta, so the original Z
// stays exactly as it was filed.
export async function recordAmendment(
  context: CurrentUserContext,
  tenantId: string,
  posSessionId: string,
) {
  const session = await requireSession(tenantId, posSessionId)
  if (session.status === 'OPEN') {
    return null
  }

  await sessionRepo.markSessionLateSales(tenantId, posSessionId)
  const position = await getSessionPosition(tenantId, posSessionId)
  const row = await persistShiftReport(
    context,
    tenantId,
    'AMENDMENT',
    position,
    session.closingCash?.toString() ?? null,
  )

  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.shift_amendment',
    entityType: 'pos_shift_report',
    entityId: row.id,
    newValues: { posSessionId, reportNumber: row.reportNumber },
  })

  return serializeShiftReport(row)
}

// --- Reads -------------------------------------------------------------------

export async function listSessions(
  context: CurrentUserContext,
  tenantId: string,
  filters: {
    status?: 'OPEN' | 'CLOSED' | 'RECONCILED'
    posRegisterId?: string
  } = {},
) {
  // A cashier sees their own drawers unless they are trusted to see the floor.
  const cashierProfileId = context.permissions.includes(
    'pos.view_other_cashiers',
  )
    ? undefined
    : context.profileId

  const rows = await sessionRepo.listSessionsWithRegister(tenantId, {
    ...filters,
    cashierProfileId,
  })
  return rows.map(serializeSession)
}

export async function getSessionDetail(tenantId: string, posSessionId: string) {
  const position = await getSessionPosition(tenantId, posSessionId)
  const [counts, movements, reports] = await Promise.all([
    opsRepo.listDrawerCounts(tenantId, posSessionId),
    opsRepo.listCashMovements(tenantId, posSessionId),
    opsRepo.listShiftReports(tenantId, { posSessionId }),
  ])

  return {
    session: serializeSession(position.session),
    sales: position.sales,
    refundTotal: position.refundTotal,
    voidTotal: position.voidTotal,
    tenders: position.tenders,
    cash: position.cash,
    drawerCounts: counts.map(serializeDrawerCount),
    cashMovements: movements.map(serializeCashMovement),
    shiftReports: reports.map(serializeShiftReport),
  }
}

export async function listShiftReports(
  tenantId: string,
  filters: {
    posSessionId?: string
    posRegisterId?: string
    kind?: PosShiftReportKind
    from?: Date
    to?: Date
  } = {},
) {
  const rows = await opsRepo.listShiftReports(tenantId, filters)
  return rows.map(serializeShiftReport)
}

export async function getShiftReport(tenantId: string, id: string) {
  const row = await opsRepo.findShiftReportById(tenantId, id)
  if (!row) {
    throw new NotFoundError('Shift report not found')
  }
  return serializeShiftReport(row)
}

// Exposed so the sell screen can warn a cashier that their register's settings
// (denominations, in particular) drive the count grid.
export async function getDrawerDenominations(
  tenantId: string,
  posRegisterId?: string | null,
) {
  const settings = await getEffectiveSettings(tenantId, posRegisterId ?? null)
  return settings.denominations
}
