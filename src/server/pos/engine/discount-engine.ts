// Manual discount evaluation and allocation — pure, no I/O, browser-safe.
//
// Two responsibilities:
//   1. `evaluateDiscount` decides whether a cashier's requested discount is
//      allowed outright, allowed with supervisor approval, or capped/refused.
//      Limits are tenant configuration (`pos_settings`), never hardcoded.
//   2. `distributeSaleDiscount` pushes a header-level discount down onto the
//      lines. This is load-bearing: the GL needs per-line discount for margin
//      reporting, and a partial return must refund a proportional share of the
//      header discount rather than the full line price.
import { clampNonNegative, dec, min } from '#/lib/money/decimal'
import { allocateProRata } from '#/server/pricing/rounding'

export type DiscountScope = 'LINE' | 'SALE'
export type DiscountKind = 'PERCENT' | 'AMOUNT'

export interface DiscountRequest {
  kind: DiscountKind
  value: string
  scope: DiscountScope
  lineId?: string | null
  reasonCodeId?: string | null
}

export interface DiscountLimits {
  maxLinePercent: string
  maxSalePercent: string
  approvalAbovePercent: string
  approvalAboveAmount: string
  allowBelowCost: boolean
  reasonRequired: boolean
}

export const UNRESTRICTED_DISCOUNT_LIMITS: DiscountLimits = {
  maxLinePercent: '100',
  maxSalePercent: '100',
  approvalAbovePercent: '100',
  approvalAboveAmount: '0',
  allowBelowCost: true,
  reasonRequired: false,
}

export type DiscountViolation =
  | 'EXCEEDS_MAX'
  | 'BELOW_COST'
  | 'REASON_REQUIRED'
  | 'NEGATIVE_TOTAL'
  | 'INVALID_VALUE'

export interface DiscountTarget {
  netAmount: string
  // Total cost of the target (unit cost × quantity), when known. Absent for a
  // header discount or a non-stock line.
  costAtSale?: string | null
}

export interface DiscountDecision {
  allowed: boolean
  requiresApproval: boolean
  // The amount actually applicable after capping. Always >= 0.
  cappedAmount: string
  requestedAmount: string
  effectivePercent: string
  violations: Array<DiscountViolation>
}

function toAmount(request: DiscountRequest, netAmount: string): string {
  if (request.kind === 'PERCENT') {
    return dec(netAmount).times(dec(request.value)).dividedBy(100).toString()
  }
  return dec(request.value).toString()
}

export function evaluateDiscount(
  request: DiscountRequest,
  target: DiscountTarget,
  limits: DiscountLimits,
): DiscountDecision {
  const violations: Array<DiscountViolation> = []
  const net = dec(target.netAmount)
  const requestedValue = dec(request.value)

  if (requestedValue.isNegative() || !requestedValue.isFinite()) {
    return {
      allowed: false,
      requiresApproval: false,
      cappedAmount: '0',
      requestedAmount: '0',
      effectivePercent: '0',
      violations: ['INVALID_VALUE'],
    }
  }

  const requested = dec(toAmount(request, target.netAmount))

  // A discount can never exceed the thing being discounted.
  let capped = min(requested, clampNonNegative(net))
  if (requested.greaterThan(net)) {
    violations.push('NEGATIVE_TOTAL')
  }

  const maxPercent =
    request.scope === 'LINE'
      ? dec(limits.maxLinePercent)
      : dec(limits.maxSalePercent)
  const maxAmount = net.times(maxPercent).dividedBy(100)
  if (capped.greaterThan(maxAmount)) {
    violations.push('EXCEEDS_MAX')
    capped = maxAmount
  }

  // Below-cost selling is a margin decision, not an arithmetic one — flag it but
  // let configuration decide whether it blocks.
  if (target.costAtSale !== null && target.costAtSale !== undefined) {
    const remaining = net.minus(capped)
    if (remaining.lessThan(dec(target.costAtSale)) && !limits.allowBelowCost) {
      violations.push('BELOW_COST')
    }
  }

  if (limits.reasonRequired && !request.reasonCodeId) {
    violations.push('REASON_REQUIRED')
  }

  const effectivePercent = net.isZero()
    ? dec(0)
    : capped.times(100).dividedBy(net)

  const requiresApproval =
    effectivePercent.greaterThan(dec(limits.approvalAbovePercent)) ||
    (dec(limits.approvalAboveAmount).greaterThan(0) &&
      capped.greaterThanOrEqualTo(dec(limits.approvalAboveAmount)))

  const blocking = violations.filter(
    (violation) =>
      violation === 'BELOW_COST' || violation === 'REASON_REQUIRED',
  )

  return {
    allowed: blocking.length === 0,
    requiresApproval,
    cappedAmount: capped.toString(),
    requestedAmount: requested.toString(),
    effectivePercent: effectivePercent.toString(),
    violations,
  }
}

export interface DiscountAllocationLine {
  lineId: string
  netAmount: string
}

// Push a header discount down to the lines pro-rata by net amount. The parts sum
// exactly to the header amount (largest-remainder), so no cent is created or
// destroyed on the way to the GL.
export function distributeSaleDiscount(
  saleDiscount: string,
  lines: ReadonlyArray<DiscountAllocationLine>,
  precision = 2,
): Array<{ lineId: string; amount: string }> {
  const total = clampNonNegative(saleDiscount)
  if (total.isZero() || lines.length === 0) {
    return lines.map((line) => ({ lineId: line.lineId, amount: '0.00' }))
  }
  return allocateProRata(total, lines, precision)
}

// Sum of every discount applied to one line, for the line's stored `discount`.
export function totalLineDiscount(
  manualDiscount: string | null | undefined,
  promoDiscount: string | null | undefined,
  allocatedHeaderDiscount: string | null | undefined,
): string {
  return dec(manualDiscount)
    .plus(dec(promoDiscount))
    .plus(dec(allocatedHeaderDiscount))
    .toString()
}
