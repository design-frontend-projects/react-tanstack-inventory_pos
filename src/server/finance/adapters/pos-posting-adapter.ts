import { dec } from '#/lib/money/decimal'
import type {
  PostingAdapter,
  PostingContext,
} from '#/server/finance/posting-context'
import type { MappingCandidate } from '#/server/finance/account-resolution'

// Translates a completed or refunded POS sale into the neutral shape the posting
// engine understands. This is the first concrete `PostingAdapter` in the repo, so
// it also sets the pattern: an adapter knows about POS and produces amounts and
// mapping candidates — it never picks an account, writes a line, or touches the
// ledger. Which account a `settlement:CASH` candidate resolves to is a tenant
// configuration decision made in `fin_account_mappings`.
//
// The amount pool below is what a posting rule line selects from. The reason
// `checkout-service` emits such a rich event payload is precisely this: without
// `costTotal` there is no COGS line, and without per-tender `settlements` a split
// payment cannot fan out to several settlement accounts.

interface PosSaleSettlement {
  methodCode: string
  amount: string
}

interface PosSaleCompletedPayload {
  saleId: string
  documentNumber: string
  customerId?: string | null
  warehouseId?: string | null
  registerId?: string | null
  currencyCode: string
  subtotal: string
  discountTotal: string
  taxTotal: string
  serviceChargeTotal?: string | null
  tipTotal?: string | null
  roundingTotal?: string | null
  grandTotal: string
  costTotal?: string | null
  amountPaid?: string | null
  settlements?: ReadonlyArray<PosSaleSettlement>
  taxBreakdown?: ReadonlyArray<{
    taxCodeId?: string | null
    code?: string | null
  }>
  lines?: ReadonlyArray<{ productId: string }>
}

interface PosSaleRefundedPayload {
  documentNumber: string
  amount: string
}

function isCompletedPayload(
  eventType: string,
  payload: unknown,
): payload is PosSaleCompletedPayload {
  return (
    eventType === 'pos_sale.completed' &&
    typeof payload === 'object' &&
    payload !== null
  )
}

function isRefundPayload(
  eventType: string,
  payload: unknown,
): payload is PosSaleRefundedPayload {
  return (
    eventType === 'pos_sale.refunded' &&
    typeof payload === 'object' &&
    payload !== null
  )
}

// Every tender gets its own mapping candidate keyed by the payment method code,
// which is exactly what `PosPaymentMethod.code` was defined to be. A store that
// wants card takings in a clearing account and cash in the till account
// configures two mappings; neither this file nor the engine changes.
function settlementCandidates(
  settlements: ReadonlyArray<PosSaleSettlement>,
): Array<MappingCandidate> {
  return settlements.map((settlement) => ({
    entityType: 'pos_payment_method',
    entityCode: settlement.methodCode,
  }))
}

function buildCompletedContext(
  tenantId: string,
  aggregateId: string,
  payload: PosSaleCompletedPayload,
): PostingContext {
  const settlements = payload.settlements ?? []

  // Per-tender amounts are exposed under `settlement:<CODE>` so a rule line can
  // target one tender without the engine needing to understand tenders.
  const settlementAmounts = settlements.reduce<Record<string, string>>(
    (amounts, settlement) => {
      const key = `settlement:${settlement.methodCode}`
      amounts[key] = dec(amounts[key] ?? 0)
        .plus(dec(settlement.amount))
        .toFixed(2)
      return amounts
    },
    {},
  )

  const netTotal = dec(payload.subtotal).minus(dec(payload.discountTotal))

  return {
    tenantId,
    eventType: 'pos_sale.completed',
    sourceDocType: 'pos_sale',
    sourceDocId: aggregateId,
    sourceDocNumber: payload.documentNumber,
    documentDate: new Date(),
    currencyCode: payload.currencyCode,
    amounts: {
      net_total: netTotal.toFixed(2),
      gross_total: dec(payload.grandTotal).toFixed(2),
      tax_total: dec(payload.taxTotal).toFixed(2),
      discount_total: dec(payload.discountTotal).toFixed(2),
      subtotal: dec(payload.subtotal).toFixed(2),
      service_charge_total: dec(payload.serviceChargeTotal ?? 0).toFixed(2),
      tip_total: dec(payload.tipTotal ?? 0).toFixed(2),
      rounding_total: dec(payload.roundingTotal ?? 0).toFixed(2),
      // Cost drives the COGS/inventory pair. Absent (or zero) for a sale of pure
      // services, in which case a COGS rule line simply nets to nothing.
      cost_total: dec(payload.costTotal ?? 0).toFixed(2),
      paid_total: dec(payload.amountPaid ?? payload.grandTotal).toFixed(2),
      ...settlementAmounts,
    },
    mappingCandidates: [
      ...settlementCandidates(settlements),
      ...(payload.warehouseId
        ? [{ entityType: 'warehouse', entityId: payload.warehouseId }]
        : []),
      ...(payload.registerId
        ? [{ entityType: 'pos_register', entityId: payload.registerId }]
        : []),
      { entityType: 'module', entityCode: 'pos' },
    ],
    // A cash sale has no receivable, so there is no subledger party to carry.
    // A sale settled on account does, and the tender code is what tells them
    // apart — the rule targeting `settlement:CREDIT` is the one that needs it.
    partyType: payload.customerId ? 'customer' : null,
    partyId: payload.customerId ?? null,
    warehouseId: payload.warehouseId ?? null,
  }
}

function buildRefundContext(
  tenantId: string,
  aggregateId: string,
  payload: PosSaleRefundedPayload,
): PostingContext {
  // A refund posts the mirror of a sale. The amounts stay positive here and the
  // rule's own debit/credit sides invert, rather than this adapter emitting
  // negative money — a negative amount in a journal line is almost always a bug
  // waiting to be double-counted somewhere downstream.
  const amount = dec(payload.amount).toFixed(2)

  return {
    tenantId,
    eventType: 'pos_sale.refunded',
    sourceDocType: 'pos_sale',
    sourceDocId: aggregateId,
    sourceDocNumber: payload.documentNumber,
    documentDate: new Date(),
    currencyCode: 'EGP',
    amounts: {
      gross_total: amount,
      net_total: amount,
      paid_total: amount,
    },
    mappingCandidates: [{ entityType: 'module', entityCode: 'pos' }],
  }
}

export const posPostingAdapter: PostingAdapter = {
  eventTypes: ['pos_sale.completed', 'pos_sale.refunded'],

  async buildContext({ tenantId, eventType, aggregateId, payload }) {
    if (isCompletedPayload(eventType, payload)) {
      const typed = payload
      // A sale that settled to nothing (a fully discounted comp, say) has no
      // money to move; skipping it keeps the journal free of zero entries.
      if (!dec(typed.grandTotal ?? 0).greaterThan(0)) {
        return null
      }
      return buildCompletedContext(tenantId, aggregateId, typed)
    }

    if (isRefundPayload(eventType, payload)) {
      if (!dec(payload.amount ?? 0).greaterThan(0)) {
        return null
      }
      return buildRefundContext(tenantId, aggregateId, payload)
    }

    return null
  },
}
