import { NotFoundError } from '#/server/auth/errors'
import { dec } from '#/lib/money/decimal'
import { listAuditLogsForEntity } from '#/server/repos/audit-log-repo'
import { serializeOptionsFor, serializePosSaleFull } from '#/server/pos/pos-dto'
import * as opsRepo from '#/server/repos/pos-ops-repo'
import * as saleRepo from '#/server/repos/pos-sale-repo'
import type { SaleListFilters } from '#/server/repos/pos-sale-repo'
import type { CurrentUserContext } from '#/types/auth'

// Read side for the orders and returns screens. Every figure is redacted through
// `serializeOptionsFor`, so a cashier without `pos.view_cost` never receives cost
// or margin over the wire — not merely hidden in the UI.

export async function listSales(
  context: CurrentUserContext,
  tenantId: string,
  filters: SaleListFilters = {},
) {
  // A cashier sees their own transactions unless trusted with the whole floor.
  const cashierProfileId = context.permissions.includes(
    'pos.view_other_cashiers',
  )
    ? filters.cashierProfileId
    : context.profileId

  const rows = await saleRepo.listSalesDetailed(tenantId, {
    ...filters,
    cashierProfileId,
  })

  const canSeeCost = context.permissions.includes('pos.view_cost')

  return rows.map((row) => ({
    id: row.id,
    documentNumber: row.documentNumber,
    receiptNumber: row.receiptNumber,
    saleKind: row.saleKind,
    status: row.status,
    orderType: row.orderType,
    originChannel: row.originChannel,
    saleDate: row.saleDate,
    completedAt: row.completedAt,
    customerId: row.customerId,
    customerName: row.customerNameSnapshot,
    cashierProfileId: row.cashierProfileId,
    posSessionId: row.posSessionId,
    posRegisterId: row.posRegisterId,
    currencyCode: row.currencyCode,
    subtotal: row.subtotal.toString(),
    discountTotal: row.discountTotal.toString(),
    taxTotal: row.taxTotal.toString(),
    grandTotal: row.grandTotal.toString(),
    amountPaid: row.amountPaid.toString(),
    costTotal: canSeeCost ? (row.costTotal?.toString() ?? null) : null,
    margin:
      canSeeCost && row.costTotal
        ? dec(row.grandTotal).minus(dec(row.costTotal)).toFixed(2)
        : null,
    referenceSaleId: row.referenceSaleId,
    printCount: row.printCount,
    tenders: row.payments.map((payment) => ({
      method: payment.method,
      amount: payment.amount.toString(),
    })),
  }))
}

export async function getSaleDetail(
  context: CurrentUserContext,
  tenantId: string,
  saleId: string,
) {
  const sale = await saleRepo.findSaleById(tenantId, saleId)
  if (!sale) {
    throw new NotFoundError('Sale not found')
  }

  const [overrides, auditTrail] = await Promise.all([
    opsRepo.listOverrides(tenantId, { posSaleId: saleId }),
    listAuditLogsForEntity(tenantId, 'pos_sale', saleId),
  ])

  return {
    sale: serializePosSaleFull(sale, serializeOptionsFor(context)),
    overrides: overrides.map((override) => ({
      id: override.id,
      kind: override.kind,
      method: override.method,
      requestedByProfileId: override.requestedByProfileId,
      approvedByProfileId: override.approvedByProfileId,
      oldValue: override.oldValue?.toString() ?? null,
      newValue: override.newValue?.toString() ?? null,
      note: override.note,
      createdAt: override.createdAt,
    })),
    auditTrail: auditTrail.map((entry) => ({
      id: entry.id,
      actionKey: entry.actionKey,
      actorEmail: entry.actorEmail,
      createdAt: entry.createdAt,
      newValues: entry.newValues,
    })),
  }
}
