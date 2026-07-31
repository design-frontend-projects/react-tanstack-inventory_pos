import { dec } from '#/lib/money/decimal'

// Pure folds behind the POS dashboard and reports. Kept out of the service so
// the shapes the charts depend on can be tested without a database.

export interface SaleFact {
  id: string
  saleKind: string
  status: string
  saleDate: Date
  cashierProfileId: string
  posRegisterId: string | null
  grandTotal: string
  subtotal: string
  discountTotal: string
  taxTotal: string
  costTotal: string | null
}

export interface TenderFact {
  method: string
  amount: string
  txnCount: number
}

export interface LineFact {
  productId: string
  name: string | null
  categoryId?: string | null
  quantity: string
  lineTotal: string
}

const SALE_KINDS = new Set(['SALE', 'EXCHANGE', 'LAYAWAY'])
const COUNTED_STATUSES = new Set(['COMPLETED', 'PARTIALLY_REFUNDED'])

export function isRevenueSale(fact: SaleFact): boolean {
  return SALE_KINDS.has(fact.saleKind) && COUNTED_STATUSES.has(fact.status)
}

export function isRefund(fact: SaleFact): boolean {
  return fact.saleKind === 'RETURN' && fact.status !== 'VOIDED'
}

export interface SalesRollup {
  grossSales: string
  netSales: string
  discountTotal: string
  taxTotal: string
  costTotal: string
  refundTotal: string
  marginTotal: string
  txnCount: number
  refundCount: number
  averageBasket: string
}

export function rollupSales(facts: ReadonlyArray<SaleFact>): SalesRollup {
  let gross = dec(0)
  let discount = dec(0)
  let tax = dec(0)
  let cost = dec(0)
  let refunds = dec(0)
  let net = dec(0)
  let txnCount = 0
  let refundCount = 0

  for (const fact of facts) {
    if (isRevenueSale(fact)) {
      gross = gross.plus(dec(fact.subtotal))
      discount = discount.plus(dec(fact.discountTotal))
      tax = tax.plus(dec(fact.taxTotal))
      cost = cost.plus(dec(fact.costTotal ?? 0))
      net = net.plus(dec(fact.grandTotal))
      txnCount += 1
      continue
    }
    if (isRefund(fact)) {
      refunds = refunds.plus(dec(fact.grandTotal))
      refundCount += 1
    }
  }

  // Net of refunds: what the business actually kept today.
  const netAfterRefunds = net.minus(refunds)

  return {
    grossSales: gross.toFixed(2),
    netSales: netAfterRefunds.toFixed(2),
    discountTotal: discount.toFixed(2),
    taxTotal: tax.toFixed(2),
    costTotal: cost.toFixed(2),
    refundTotal: refunds.toFixed(2),
    marginTotal: netAfterRefunds.minus(tax).minus(cost).toFixed(2),
    txnCount,
    refundCount,
    averageBasket: txnCount === 0 ? '0.00' : net.dividedBy(txnCount).toFixed(2),
  }
}

export interface HourlyBucket {
  hour: number
  amount: string
  txnCount: number
}

// A full 24-bucket series, including the quiet hours. A sparse series makes a
// line chart lie about when a store was actually busy.
export function bucketByHour(
  facts: ReadonlyArray<SaleFact>,
  timeZoneOffsetMinutes = 0,
): Array<HourlyBucket> {
  const buckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    total: dec(0),
    txnCount: 0,
  }))

  for (const fact of facts) {
    if (!isRevenueSale(fact)) {
      continue
    }
    const shifted = new Date(
      fact.saleDate.getTime() + timeZoneOffsetMinutes * 60_000,
    )
    const bucket = buckets[shifted.getUTCHours()]
    bucket.total = bucket.total.plus(dec(fact.grandTotal))
    bucket.txnCount += 1
  }

  return buckets.map((bucket) => ({
    hour: bucket.hour,
    amount: bucket.total.toFixed(2),
    txnCount: bucket.txnCount,
  }))
}

export interface DayBucket {
  date: string
  amount: string
  txnCount: number
}

export function bucketByDay(facts: ReadonlyArray<SaleFact>): Array<DayBucket> {
  const byDay = new Map<
    string,
    { total: ReturnType<typeof dec>; count: number }
  >()

  for (const fact of facts) {
    if (!isRevenueSale(fact)) {
      continue
    }
    const key = fact.saleDate.toISOString().slice(0, 10)
    const entry = byDay.get(key) ?? { total: dec(0), count: 0 }
    entry.total = entry.total.plus(dec(fact.grandTotal))
    entry.count += 1
    byDay.set(key, entry)
  }

  return Array.from(byDay.entries())
    .map(([date, entry]) => ({
      date,
      amount: entry.total.toFixed(2),
      txnCount: entry.count,
    }))
    .sort((left, right) => left.date.localeCompare(right.date))
}

export interface GroupedTotal {
  key: string
  label: string
  amount: string
  txnCount: number
}

export function groupSalesBy(
  facts: ReadonlyArray<SaleFact>,
  selector: (fact: SaleFact) => string | null,
  labels: Record<string, string> = {},
): Array<GroupedTotal> {
  const byKey = new Map<
    string,
    { total: ReturnType<typeof dec>; count: number }
  >()

  for (const fact of facts) {
    if (!isRevenueSale(fact)) {
      continue
    }
    const key = selector(fact) ?? 'unassigned'
    const entry = byKey.get(key) ?? { total: dec(0), count: 0 }
    entry.total = entry.total.plus(dec(fact.grandTotal))
    entry.count += 1
    byKey.set(key, entry)
  }

  return Array.from(byKey.entries())
    .map(([key, entry]) => ({
      key,
      label: labels[key] ?? key,
      amount: entry.total.toFixed(2),
      txnCount: entry.count,
    }))
    .sort((left, right) => Number(right.amount) - Number(left.amount))
}

export interface ProductTotal {
  productId: string
  name: string
  quantity: string
  amount: string
}

export function topProducts(
  lines: ReadonlyArray<LineFact>,
  limit = 10,
): Array<ProductTotal> {
  const byProduct = new Map<
    string,
    { name: string; qty: ReturnType<typeof dec>; total: ReturnType<typeof dec> }
  >()

  for (const line of lines) {
    const entry = byProduct.get(line.productId) ?? {
      name: line.name ?? line.productId,
      qty: dec(0),
      total: dec(0),
    }
    entry.qty = entry.qty.plus(dec(line.quantity))
    entry.total = entry.total.plus(dec(line.lineTotal))
    byProduct.set(line.productId, entry)
  }

  return Array.from(byProduct.entries())
    .map(([productId, entry]) => ({
      productId,
      name: entry.name,
      quantity: entry.qty.toFixed(3),
      amount: entry.total.toFixed(2),
    }))
    .sort((left, right) => Number(right.amount) - Number(left.amount))
    .slice(0, limit)
}

export function tenderMix(
  tenders: ReadonlyArray<TenderFact>,
): Array<{ method: string; amount: string; txnCount: number; share: string }> {
  const total = tenders.reduce(
    (sum, tender) => sum.plus(dec(tender.amount)),
    dec(0),
  )

  return tenders
    .map((tender) => ({
      method: tender.method,
      amount: dec(tender.amount).toFixed(2),
      txnCount: tender.txnCount,
      share: total.isZero()
        ? '0.00'
        : dec(tender.amount).dividedBy(total).times(100).toFixed(2),
    }))
    .sort((left, right) => Number(right.amount) - Number(left.amount))
}
