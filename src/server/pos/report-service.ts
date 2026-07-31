import { prisma } from '#/server/db/client'
import { dec } from '#/lib/money/decimal'
import {
  bucketByDay,
  bucketByHour,
  groupSalesBy,
  rollupSales,
  tenderMix,
  topProducts,
} from '#/server/pos/engine/report-folds'
import { serializeSession } from '#/server/pos/pos-dto'
import type { SaleFact } from '#/server/pos/engine/report-folds'
import type { CurrentUserContext } from '#/types/auth'

// Dashboard and reporting reads. Every figure is derived from the same folds the
// unit tests cover, and cost/margin is stripped unless the caller may see it —
// the redaction happens here, not in the UI, so an unauthorised caller never
// receives the number at all.

export interface ReportFilter {
  from?: Date
  to?: Date
  registerId?: string
  warehouseId?: string
  cashierProfileId?: string
}

function startOfToday(): Date {
  const now = new Date()
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      0,
      0,
      0,
    ),
  )
}

async function loadSaleFacts(
  tenantId: string,
  filter: ReportFilter,
): Promise<Array<SaleFact>> {
  const rows = await prisma.posSale.findMany({
    where: {
      tenantId,
      ...(filter.registerId ? { posRegisterId: filter.registerId } : {}),
      ...(filter.warehouseId ? { warehouseId: filter.warehouseId } : {}),
      ...(filter.cashierProfileId
        ? { cashierProfileId: filter.cashierProfileId }
        : {}),
      ...(filter.from || filter.to
        ? {
            saleDate: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
    },
    select: {
      id: true,
      saleKind: true,
      status: true,
      saleDate: true,
      cashierProfileId: true,
      posRegisterId: true,
      grandTotal: true,
      subtotal: true,
      discountTotal: true,
      taxTotal: true,
      costTotal: true,
    },
    take: 20_000,
  })

  return rows.map((row) => ({
    id: row.id,
    saleKind: row.saleKind,
    status: row.status,
    saleDate: row.saleDate,
    cashierProfileId: row.cashierProfileId,
    posRegisterId: row.posRegisterId,
    grandTotal: row.grandTotal.toString(),
    subtotal: row.subtotal.toString(),
    discountTotal: row.discountTotal.toString(),
    taxTotal: row.taxTotal.toString(),
    costTotal: row.costTotal?.toString() ?? null,
  }))
}

function redactCost<T extends { costTotal: string; marginTotal: string }>(
  rollup: T,
  canSeeCost: boolean,
  canSeeMargin: boolean,
): T {
  return {
    ...rollup,
    costTotal: canSeeCost ? rollup.costTotal : '0.00',
    marginTotal: canSeeMargin ? rollup.marginTotal : '0.00',
  }
}

export async function getDashboardSnapshot(
  context: CurrentUserContext,
  tenantId: string,
  filter: ReportFilter = {},
) {
  const from = filter.from ?? startOfToday()
  const to = filter.to
  const scoped: ReportFilter = {
    ...filter,
    from,
    to,
    // A cashier sees their own day unless trusted with the whole floor.
    cashierProfileId: context.permissions.includes('pos.view_other_cashiers')
      ? filter.cashierProfileId
      : context.profileId,
  }

  const facts = await loadSaleFacts(tenantId, scoped)
  const saleIds = facts
    .filter((fact) => fact.saleKind !== 'QUOTE')
    .map((f) => f.id)

  const [
    tenderRows,
    lineRows,
    openSessions,
    registers,
    reorderRules,
    parkedCount,
  ] = await Promise.all([
    prisma.posPayment.groupBy({
      by: ['method'],
      where: { tenantId, status: 'CAPTURED', posSaleId: { in: saleIds } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.posSaleLine.findMany({
      where: { tenantId, posSaleId: { in: saleIds }, isBundleComponent: false },
      select: {
        productId: true,
        itemNameSnapshot: true,
        quantity: true,
        lineTotal: true,
      },
      take: 10_000,
    }),
    prisma.posSession.findMany({
      where: { tenantId, status: 'OPEN' },
      include: { register: true },
      orderBy: { openedAt: 'asc' },
      take: 50,
    }),
    prisma.posRegister.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
      take: 100,
    }),
    // Reorder rules are per warehouse, so the breach check has to be too —
    // comparing a tenant-wide total against one store's reorder point would
    // hide an empty shelf whenever another branch is well stocked.
    prisma.reorderRule.findMany({
      where: {
        tenantId,
        isActive: true,
        ...(filter.warehouseId ? { warehouseId: filter.warehouseId } : {}),
      },
      select: {
        productId: true,
        warehouseId: true,
        reorderPoint: true,
        reorderQty: true,
      },
      take: 500,
    }),
    prisma.posSale.count({
      where: { tenantId, status: 'PARKED' },
    }),
  ])

  const canSeeCost = context.permissions.includes('pos.view_cost')
  const canSeeMargin = context.permissions.includes('pos.view_margin')

  const registerLabels = Object.fromEntries(
    registers.map((register) => [register.id, register.name]),
  )

  return {
    periodStart: from,
    periodEnd: to ?? new Date(),
    totals: redactCost(rollupSales(facts), canSeeCost, canSeeMargin),
    hourly: bucketByHour(facts),
    tenders: tenderMix(
      tenderRows.map((row) => ({
        method: row.method,
        amount: (row._sum.amount ?? dec(0)).toString(),
        txnCount: row._count._all,
      })),
    ),
    topProducts: topProducts(
      lineRows.map((line) => ({
        productId: line.productId,
        name: line.itemNameSnapshot,
        quantity: line.quantity.toString(),
        lineTotal: line.lineTotal.toString(),
      })),
    ),
    byRegister: groupSalesBy(
      facts,
      (fact) => fact.posRegisterId,
      registerLabels,
    ),
    byCashier: context.permissions.includes('pos.view_other_cashiers')
      ? groupSalesBy(facts, (fact) => fact.cashierProfileId)
      : [],
    openSessions: openSessions.map((session) => ({
      ...serializeSession(session),
      // Cash position is computed by the shift service; the dashboard only needs
      // to show that the drawer is open and by whom.
      openedForMinutes: Math.floor(
        (Date.now() - session.openedAt.getTime()) / 60_000,
      ),
    })),
    parkedCount,
    stockAlerts: await buildStockAlerts(tenantId, reorderRules),
  }
}

// Compares each reorder rule against the balance at its own warehouse. Returns
// only the breaches, most-depleted first, so the dashboard shows what to reorder
// rather than the whole catalogue.
async function buildStockAlerts(
  tenantId: string,
  rules: ReadonlyArray<{
    productId: string
    warehouseId: string
    reorderPoint: { toString(): string }
    reorderQty: { toString(): string }
  }>,
) {
  if (rules.length === 0) {
    return []
  }

  const balances = await prisma.stockBalance.groupBy({
    by: ['productId', 'warehouseId'],
    where: {
      tenantId,
      productId: { in: rules.map((rule) => rule.productId) },
      warehouseId: { in: rules.map((rule) => rule.warehouseId) },
    },
    _sum: { onHand: true, reserved: true, allocated: true },
  })

  const byGrain = new Map(
    balances.map((balance) => [
      `${balance.productId}:${balance.warehouseId}`,
      balance,
    ]),
  )

  return rules
    .map((rule) => {
      const balance = byGrain.get(`${rule.productId}:${rule.warehouseId}`)
      const onHand = dec(balance?._sum.onHand ?? 0)
      const available = onHand
        .minus(dec(balance?._sum.reserved ?? 0))
        .minus(dec(balance?._sum.allocated ?? 0))
      const reorderPoint = dec(rule.reorderPoint.toString())

      return {
        productId: rule.productId,
        warehouseId: rule.warehouseId,
        onHand: onHand.toFixed(4),
        available: available.toFixed(4),
        reorderPoint: reorderPoint.toFixed(4),
        suggestedQty: dec(rule.reorderQty.toString()).toFixed(4),
        shortBy: reorderPoint.minus(available).toFixed(4),
        breached: available.lessThanOrEqualTo(reorderPoint),
      }
    })
    .filter((alert) => alert.breached)
    .sort((left, right) => Number(right.shortBy) - Number(left.shortBy))
    .slice(0, 20)
}

export async function runReport(
  context: CurrentUserContext,
  tenantId: string,
  input: ReportFilter & {
    groupBy?: 'day' | 'register' | 'cashier' | 'hour'
  },
) {
  const scoped: ReportFilter = {
    ...input,
    cashierProfileId: context.permissions.includes('pos.view_other_cashiers')
      ? input.cashierProfileId
      : context.profileId,
  }

  const facts = await loadSaleFacts(tenantId, scoped)
  const canSeeCost = context.permissions.includes('pos.view_cost')
  const canSeeMargin = context.permissions.includes('pos.view_margin')

  const registers = await prisma.posRegister.findMany({
    where: { tenantId },
    select: { id: true, name: true },
    take: 100,
  })
  const registerLabels = Object.fromEntries(
    registers.map((register) => [register.id, register.name]),
  )

  const series =
    input.groupBy === 'register'
      ? groupSalesBy(facts, (fact) => fact.posRegisterId, registerLabels)
      : input.groupBy === 'cashier'
        ? groupSalesBy(facts, (fact) => fact.cashierProfileId)
        : input.groupBy === 'hour'
          ? bucketByHour(facts).map((bucket) => ({
              key: String(bucket.hour),
              label: `${String(bucket.hour).padStart(2, '0')}:00`,
              amount: bucket.amount,
              txnCount: bucket.txnCount,
            }))
          : bucketByDay(facts).map((bucket) => ({
              key: bucket.date,
              label: bucket.date,
              amount: bucket.amount,
              txnCount: bucket.txnCount,
            }))

  // Tax collected, broken out per code — the figure a filing actually needs.
  const taxRows = await prisma.posSaleLine.groupBy({
    by: ['taxCodeId'],
    where: {
      tenantId,
      posSale: {
        ...(scoped.from || scoped.to
          ? {
              saleDate: {
                ...(scoped.from ? { gte: scoped.from } : {}),
                ...(scoped.to ? { lte: scoped.to } : {}),
              },
            }
          : {}),
        status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
      },
    },
    _sum: { taxAmount: true, lineTotal: true },
  })

  return {
    totals: redactCost(rollupSales(facts), canSeeCost, canSeeMargin),
    series,
    taxSummary: taxRows.map((row) => ({
      taxCodeId: row.taxCodeId,
      taxAmount: (row._sum.taxAmount ?? dec(0)).toString(),
      taxableAmount: (row._sum.lineTotal ?? dec(0)).toString(),
    })),
  }
}

// Every price override, discount above policy and no-receipt refund in the
// period. This is the report a loss-prevention review starts from.
export async function runOverrideReport(
  tenantId: string,
  filter: ReportFilter = {},
) {
  const rows = await prisma.posOverride.findMany({
    where: {
      tenantId,
      ...(filter.from || filter.to
        ? {
            occurredAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { occurredAt: 'desc' },
    take: 500,
  })

  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    method: row.method,
    posSaleId: row.posSaleId,
    requestedByProfileId: row.requestedByProfileId,
    approvedByProfileId: row.approvedByProfileId,
    oldValue: row.oldValue?.toString() ?? null,
    newValue: row.newValue?.toString() ?? null,
    note: row.note,
    occurredAt: row.occurredAt,
  }))
}
