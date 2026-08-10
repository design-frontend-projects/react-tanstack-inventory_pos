// Order-level tax resolution for restaurant orders — pure, no I/O, testable.
//
// Bridges ResTaxConfig rows onto the shared pricing tax-engine. The engine does
// the arithmetic (inclusive extraction, compound ordering, rounding); this
// module decides WHICH components apply where, spreads order-level discounts
// down to lines, and splits the result into the two buckets the totals
// calculator needs:
//   * exclusive tax — added on top of the price (grandTotal grows),
//   * inclusive tax — already inside the menu price (reported, never added).
//
// `appliesTo` semantics: LINE and ORDER configs both tax the goods lines (ORDER
// is simply levied per line — statutory line rounding, the engine default);
// SERVICE_CHARGE configs tax taxable service/packaging/other charges; DELIVERY
// configs tax taxable delivery-fee charges. Tips and rounding are never taxed.
import { dec } from '#/lib/money/decimal'
import { allocateProRata } from '#/server/pricing/rounding'
import { computeLineTax, computeTaxSummary } from '#/server/pricing/tax-engine'
import type {
  LineTaxResult,
  TaxComponent,
  TaxSummaryRow,
} from '#/server/pricing/tax-engine'

export type OrderTaxAppliesTo = 'ORDER' | 'LINE' | 'SERVICE_CHARGE' | 'DELIVERY'

// Shape of a ResTaxConfig row after Decimal serialization.
export interface OrderTaxConfigRow {
  id: string
  code: string
  name: string
  rate: string
  isInclusive: boolean
  isCompound: boolean
  sequence: number
  appliesTo: OrderTaxAppliesTo
  branchId: string | null
}

export interface OrderTaxLineInput {
  lineId: string
  // Customer-facing line amount after the line's own discount:
  // quantity × unitPrice + modifiersTotal − lineDiscount.
  amount: string
}

export interface OrderTaxChargeInput {
  chargeId: string
  kind:
    | 'SERVICE_CHARGE'
    | 'DELIVERY_FEE'
    | 'PACKAGING'
    | 'TIP'
    | 'ROUNDING'
    | 'OTHER'
  amount: string
  isTaxable: boolean
}

export interface OrderTaxInput {
  lines: ReadonlyArray<OrderTaxLineInput>
  charges: ReadonlyArray<OrderTaxChargeInput>
  // Sum of order-level discount rows (promotions, coupons); spread pro-rata
  // across lines before tax so tax is levied on what the guest actually pays.
  orderDiscountTotal: string
  taxConfigs: ReadonlyArray<OrderTaxConfigRow>
}

export interface OrderLineTax {
  lineId: string
  // Total tax levied on the line (exclusive + inclusive) — persisted to lineTax.
  lineTax: string
  // Exclusive portion only — what computeOrderTotals may add to the grand total.
  exclusiveTax: string
  // Customer-facing line total: discounted amount plus exclusive tax.
  lineTotal: string
}

export interface OrderTaxResult {
  lines: Array<OrderLineTax>
  // Tax added on top of charges (service charge / delivery fee), grows grandTotal.
  chargeExclusiveTax: string
  // Tax already contained in prices/charges; reported in taxTotal only.
  includedTax: string
  summary: Array<TaxSummaryRow>
}

// Branch-specific rows override tenant-wide rows sharing the same code.
export function dedupeByBranchPrecedence<
  T extends { code: string; branchId: string | null },
>(rows: ReadonlyArray<T>): Array<T> {
  const byCode = new Map<string, T>()
  for (const row of rows) {
    const existing = byCode.get(row.code)
    if (!existing || (existing.branchId === null && row.branchId !== null)) {
      byCode.set(row.code, row)
    }
  }
  return Array.from(byCode.values())
}

export function resolveTaxComponents(
  rows: ReadonlyArray<OrderTaxConfigRow>,
  appliesTo: ReadonlyArray<OrderTaxAppliesTo>,
): Array<TaxComponent> {
  return dedupeByBranchPrecedence(rows)
    .filter((row) => appliesTo.includes(row.appliesTo))
    .map((row) => ({
      taxCodeId: row.id,
      code: row.code,
      rate: row.rate,
      isCompound: row.isCompound,
      isInclusive: row.isInclusive,
      sequence: row.sequence,
    }))
}

// Split one engine result into the exclusive/inclusive buckets using the
// component definitions (the engine reports amounts per component, and the
// component itself knows whether it was priced in).
function splitByInclusion(
  result: LineTaxResult,
  components: ReadonlyArray<TaxComponent>,
): { exclusive: string; inclusive: string } {
  const inclusiveCodes = new Set(
    components.filter((c) => c.isInclusive).map((c) => c.taxCodeId),
  )
  let exclusive = dec(0)
  let inclusive = dec(0)
  for (const component of result.components) {
    if (inclusiveCodes.has(component.taxCodeId)) {
      inclusive = inclusive.plus(dec(component.amount))
    } else {
      exclusive = exclusive.plus(dec(component.amount))
    }
  }
  return { exclusive: exclusive.toString(), inclusive: inclusive.toString() }
}

const SERVICE_KINDS = new Set(['SERVICE_CHARGE', 'PACKAGING', 'OTHER'])

export function computeOrderTax(input: OrderTaxInput): OrderTaxResult {
  const lineComponents = resolveTaxComponents(input.taxConfigs, [
    'LINE',
    'ORDER',
  ])
  const serviceComponents = resolveTaxComponents(input.taxConfigs, [
    'SERVICE_CHARGE',
  ])
  const deliveryComponents = resolveTaxComponents(input.taxConfigs, [
    'DELIVERY',
  ])

  // Spread order-level discounts down to lines by weight so tax is computed on
  // the discounted net. allocateProRata sums exactly — no leaked cents.
  const discountShares = new Map(
    allocateProRata(
      input.orderDiscountTotal,
      input.lines.map((line) => ({
        lineId: line.lineId,
        netAmount: line.amount,
      })),
    ).map((share) => [share.lineId, share.amount]),
  )

  const lineResults: Array<LineTaxResult> = []
  const lines: Array<OrderLineTax> = []
  for (const line of input.lines) {
    const discounted = dec(line.amount).minus(
      dec(discountShares.get(line.lineId) ?? 0),
    )
    const result = computeLineTax({
      lineId: line.lineId,
      netAmount: discounted.toString(),
      components: lineComponents,
    })
    lineResults.push(result)
    const { exclusive, inclusive } = splitByInclusion(result, lineComponents)
    lines.push({
      lineId: line.lineId,
      lineTax: dec(exclusive).plus(dec(inclusive)).toString(),
      exclusiveTax: exclusive,
      lineTotal: discounted.plus(dec(exclusive)).toString(),
    })
  }

  let chargeExclusiveTax = dec(0)
  let chargeInclusiveTax = dec(0)
  for (const charge of input.charges) {
    if (!charge.isTaxable) {
      continue
    }
    const components = SERVICE_KINDS.has(charge.kind)
      ? serviceComponents
      : charge.kind === 'DELIVERY_FEE'
        ? deliveryComponents
        : [] // TIP and ROUNDING are never taxed
    if (components.length === 0) {
      continue
    }
    const result = computeLineTax({
      lineId: `charge:${charge.chargeId}`,
      netAmount: charge.amount,
      components,
    })
    lineResults.push(result)
    const { exclusive, inclusive } = splitByInclusion(result, components)
    chargeExclusiveTax = chargeExclusiveTax.plus(dec(exclusive))
    chargeInclusiveTax = chargeInclusiveTax.plus(dec(inclusive))
  }

  const includedTax = lines
    .reduce(
      (sum, line) => sum.plus(dec(line.lineTax)).minus(dec(line.exclusiveTax)),
      dec(0),
    )
    .plus(chargeInclusiveTax)

  return {
    lines,
    chargeExclusiveTax: chargeExclusiveTax.toString(),
    includedTax: includedTax.toString(),
    summary: computeTaxSummary(lineResults),
  }
}
