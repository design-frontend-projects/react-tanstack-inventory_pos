import { dec } from '#/lib/money/decimal'
import { allocateProRata } from '#/server/pricing/rounding'

// Refund arithmetic, kept pure so the rules that decide how much money goes back
// to a customer are testable without a database.
//
// The governing principle: a partial return refunds the same PROPORTION of what
// the line actually cost the customer — including its share of discounts and
// tax. Refunding `quantity x unitPrice` would hand back more than was ever paid
// on a discounted line, which is how a promotion turns into free money.

export interface OriginalLine {
  id: string
  quantity: string
  refundedQty: string
  unitPrice: string
  discount: string
  taxAmount: string
  lineTotal: string
}

export interface RefundLineRequest {
  posSaleLineId: string
  quantity: string
}

export interface RefundLineAmounts {
  posSaleLineId: string
  quantity: string
  unitPrice: string
  discount: string
  taxAmount: string
  lineTotal: string
}

export function returnableQty(line: OriginalLine): string {
  return dec(line.quantity).minus(dec(line.refundedQty)).toFixed(4)
}

export function assertReturnable(
  line: OriginalLine,
  requested: string,
): { ok: true } | { ok: false; reason: string } {
  const wanted = dec(requested)
  if (!wanted.greaterThan(0)) {
    return { ok: false, reason: 'Return quantity must be greater than zero.' }
  }

  const available = dec(returnableQty(line))
  if (wanted.greaterThan(available)) {
    return {
      ok: false,
      reason: `Only ${available.toString()} of this line remains returnable.`,
    }
  }

  return { ok: true }
}

// Proportional share of everything the line carried, so a half-return of a
// discounted, taxed line refunds exactly half of what was paid for it.
export function computeRefundLineAmounts(
  line: OriginalLine,
  quantity: string,
): RefundLineAmounts {
  const soldQty = dec(line.quantity)
  const wanted = dec(quantity)
  const ratio = soldQty.isZero() ? dec(0) : wanted.dividedBy(soldQty)

  // A full return refunds the recorded totals exactly, dodging any rounding
  // drift that repeated ratio maths would introduce. The `soldQty > 0` guard
  // matters: without it a zero-quantity line counts as "fully returned" and
  // refunds the whole line total for nothing.
  const isFull = soldQty.greaterThan(0) && wanted.equals(soldQty)

  return {
    posSaleLineId: line.id,
    quantity: wanted.toFixed(4),
    unitPrice: dec(line.unitPrice).toFixed(4),
    discount: isFull
      ? dec(line.discount).toFixed(2)
      : dec(line.discount).times(ratio).toFixed(2),
    taxAmount: isFull
      ? dec(line.taxAmount).toFixed(2)
      : dec(line.taxAmount).times(ratio).toFixed(2),
    lineTotal: isFull
      ? dec(line.lineTotal).toFixed(2)
      : dec(line.lineTotal).times(ratio).toFixed(2),
  }
}

// Mirrors the sale document's convention exactly (see `cart-totals.ts`):
// `subtotal` is the customer-visible gross BEFORE discounts and EXCLUDING tax,
// and `grandTotal = subtotal - discount + tax`. Deriving subtotal any other way
// would make a refund's totals fail the same identity its sale satisfied — and
// the GL adapter reads these columns.
export function sumRefundTotals(lines: ReadonlyArray<RefundLineAmounts>) {
  const discountTotal = lines.reduce(
    (total, line) => total.plus(dec(line.discount)),
    dec(0),
  )
  const taxTotal = lines.reduce(
    (total, line) => total.plus(dec(line.taxAmount)),
    dec(0),
  )
  const grandTotal = lines.reduce(
    (total, line) => total.plus(dec(line.lineTotal)),
    dec(0),
  )

  return {
    subtotal: grandTotal.minus(taxTotal).plus(discountTotal).toFixed(2),
    discountTotal: discountTotal.toFixed(2),
    taxTotal: taxTotal.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
  }
}

export interface OriginalPayment {
  methodCode: string
  kind: string
  amount: string
  alreadyRefunded?: string
}

export interface RefundAllocation {
  methodCode: string
  kind: string
  amount: string
}

// Default routing: money goes back the way it came, split across the original
// tenders in proportion to what each one paid. A customer who paid 70 card / 30
// cash gets 70/30 back rather than the whole refund in cash out of the drawer.
export function allocateRefundToOriginalTenders(
  payments: ReadonlyArray<OriginalPayment>,
  refundAmount: string,
): Array<RefundAllocation> {
  const target = dec(refundAmount)
  if (!target.greaterThan(0)) {
    return []
  }

  const refundable = payments
    .map((payment) => ({
      payment,
      headroom: dec(payment.amount).minus(dec(payment.alreadyRefunded ?? 0)),
    }))
    .filter((entry) => entry.headroom.greaterThan(0))

  if (refundable.length === 0) {
    return []
  }

  const totalHeadroom = refundable.reduce(
    (total, entry) => total.plus(entry.headroom),
    dec(0),
  )

  // Cannot give back more than was taken on any one tender, so an over-large
  // refund is capped here and the caller decides where the remainder goes.
  const distributable = target.greaterThan(totalHeadroom)
    ? totalHeadroom
    : target

  // Keyed by index rather than method code: the same tender can legitimately
  // appear twice on a split payment (two cards), and collapsing them would
  // misallocate the refund.
  const shares = allocateProRata(
    distributable.toFixed(2),
    refundable.map((entry, index) => ({
      lineId: String(index),
      netAmount: entry.headroom.toFixed(2),
    })),
  )
  const shareByIndex = new Map(
    shares.map((share) => [share.lineId, share.amount]),
  )

  return refundable
    .map((entry, index) => ({
      methodCode: entry.payment.methodCode,
      kind: entry.payment.kind,
      amount: shareByIndex.get(String(index)) ?? '0.00',
    }))
    .filter((allocation) => dec(allocation.amount).greaterThan(0))
}

export function refundShortfall(
  refundAmount: string,
  allocations: ReadonlyArray<RefundAllocation>,
): string {
  const allocated = allocations.reduce(
    (total, allocation) => total.plus(dec(allocation.amount)),
    dec(0),
  )
  return dec(refundAmount).minus(allocated).toFixed(2)
}

// Whether the returned goods go back on the shelf. Damaged or expired returns
// are written off instead, so this is a per-line judgement made at the counter.
// Defaulting to true matches the common case: most returns are resaleable.
export function shouldRestock(input: { requested?: boolean | null }): boolean {
  return input.requested ?? true
}

export function isFullyRefunded(
  lines: ReadonlyArray<OriginalLine>,
  refunds: ReadonlyArray<RefundLineRequest>,
): boolean {
  const byLine = new Map(
    refunds.map((refund) => [refund.posSaleLineId, refund]),
  )
  return lines.every((line) => {
    const requested = dec(byLine.get(line.id)?.quantity ?? 0)
    return dec(line.refundedQty)
      .plus(requested)
      .greaterThanOrEqualTo(dec(line.quantity))
  })
}

// A refund window is a policy, so it is read from settings; zero or negative
// means the tenant has not set a limit.
export function withinRefundWindow(
  saleDate: Date,
  now: Date,
  windowDays: number,
): boolean {
  if (!Number.isFinite(windowDays) || windowDays <= 0) {
    return true
  }
  const elapsedDays = (now.getTime() - saleDate.getTime()) / 86_400_000
  return elapsedDays <= windowDays
}
