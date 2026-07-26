// Tax calculation engine — pure, no I/O, browser-safe.
//
// This fills the single largest gap in the codebase: nothing computed a line tax
// amount before now. `completePosSale` took `taxAmount` straight from the caller
// and `TaxRate.isCompound` / `isInclusive` were stored but never read.
//
// Supported: exclusive, inclusive (tax-in prices), compound (tax on tax),
// multiple simultaneous taxes per line, and exemption. Rounding happens per
// component per line by default — the common statutory choice — and can be
// deferred to document level via `roundingLevel: 'DOCUMENT'`.
//
// Component ordering matters for compound taxes: `sequence` ascending. A
// compound component's base is the net amount plus the tax of every component
// with a lower sequence.
import { dec } from '#/lib/money/decimal'
import { roundDecimal } from '#/server/pricing/rounding'
import type { RoundingMode } from '#/server/pricing/rounding'

export interface TaxComponent {
  taxCodeId: string
  code: string
  // Percentage, e.g. '14' for 14%.
  rate: string
  isCompound: boolean
  isInclusive: boolean
  sequence: number
  // Finance-side linkage for the GL posting adapter.
  finTaxCodeId?: string | null
}

export interface TaxableLine {
  lineId: string
  // Net amount AFTER all discounts. Tax is always computed on the discounted
  // net — discounting after tax would overstate the liability.
  netAmount: string
  components: ReadonlyArray<TaxComponent>
  isExempt?: boolean
  exemptionReasonCode?: string | null
}

export interface TaxComponentResult {
  taxCodeId: string
  code: string
  rate: string
  base: string
  amount: string
  finTaxCodeId: string | null
}

export interface LineTaxResult {
  lineId: string
  taxableBase: string
  taxTotal: string
  netAmount: string
  grossAmount: string
  isExempt: boolean
  components: Array<TaxComponentResult>
}

export interface TaxSummaryRow {
  taxCodeId: string
  code: string
  rate: string
  base: string
  amount: string
  finTaxCodeId: string | null
}

export interface TaxOptions {
  // When true the supplied `netAmount` is gross (tax-inclusive) and tax is
  // extracted from it rather than added on top. Per-component `isInclusive`
  // overrides this for mixed setups.
  pricesIncludeTax: boolean
  roundingMode: RoundingMode
  precision: number
  roundingLevel: 'LINE' | 'DOCUMENT'
}

export const DEFAULT_TAX_OPTIONS: TaxOptions = {
  pricesIncludeTax: false,
  roundingMode: 'HALF_UP',
  precision: 2,
  roundingLevel: 'LINE',
}

function orderComponents(
  components: ReadonlyArray<TaxComponent>,
): Array<TaxComponent> {
  return [...components].sort((a, b) => {
    if (a.sequence !== b.sequence) {
      return a.sequence - b.sequence
    }
    // Non-compound always resolves before compound at the same sequence,
    // otherwise a compound component would have nothing to compound on.
    if (a.isCompound !== b.isCompound) {
      return a.isCompound ? 1 : -1
    }
    return a.code.localeCompare(b.code)
  })
}

function isInclusive(component: TaxComponent, opts: TaxOptions): boolean {
  return component.isInclusive || opts.pricesIncludeTax
}

// Back out the net from a tax-inclusive gross. Simple (non-compound) components
// share one divisor; compound components multiply the divisor because they sit
// on top of the taxes below them.
export function extractInclusiveTax(
  gross: string,
  components: ReadonlyArray<TaxComponent>,
): { net: string; tax: string } {
  const grossAmount = dec(gross)
  const ordered = orderComponents(components)

  let simpleRateSum = dec(0)
  for (const component of ordered) {
    if (!component.isCompound) {
      simpleRateSum = simpleRateSum.plus(dec(component.rate).dividedBy(100))
    }
  }

  let divisor = dec(1).plus(simpleRateSum)
  for (const component of ordered) {
    if (component.isCompound) {
      divisor = divisor.times(dec(1).plus(dec(component.rate).dividedBy(100)))
    }
  }

  if (divisor.isZero()) {
    return { net: grossAmount.toString(), tax: '0' }
  }
  const net = grossAmount.dividedBy(divisor)
  return { net: net.toString(), tax: grossAmount.minus(net).toString() }
}

export function computeLineTax(
  line: TaxableLine,
  opts: TaxOptions = DEFAULT_TAX_OPTIONS,
): LineTaxResult {
  const ordered = orderComponents(line.components)
  const round = (value: ReturnType<typeof dec>) =>
    opts.roundingLevel === 'LINE'
      ? roundDecimal(value, opts.precision, opts.roundingMode)
      : value

  // Exempt lines still report their base so tax returns can show exempt sales.
  if (line.isExempt || ordered.length === 0) {
    const net = dec(line.netAmount)
    return {
      lineId: line.lineId,
      taxableBase: net.toString(),
      taxTotal: '0',
      netAmount: net.toString(),
      grossAmount: net.toString(),
      isExempt: Boolean(line.isExempt),
      components: [],
    }
  }

  const anyInclusive = ordered.some((component) => isInclusive(component, opts))

  // Establish the net base. For inclusive pricing the supplied amount is gross.
  const netBase = anyInclusive
    ? dec(
        extractInclusiveTax(
          line.netAmount,
          ordered.filter((component) => isInclusive(component, opts)),
        ).net,
      )
    : dec(line.netAmount)

  const results: Array<TaxComponentResult> = []
  let runningTax = dec(0)

  for (const component of ordered) {
    const rate = dec(component.rate).dividedBy(100)
    // Compound components tax the net PLUS everything already levied.
    const base = component.isCompound ? netBase.plus(runningTax) : netBase
    const amount = round(base.times(rate))
    runningTax = runningTax.plus(amount)
    results.push({
      taxCodeId: component.taxCodeId,
      code: component.code,
      rate: component.rate,
      base: base.toString(),
      amount: amount.toString(),
      finTaxCodeId: component.finTaxCodeId ?? null,
    })
  }

  const taxTotal = runningTax
  const gross = netBase.plus(taxTotal)

  return {
    lineId: line.lineId,
    taxableBase: netBase.toString(),
    taxTotal: taxTotal.toString(),
    netAmount: netBase.toString(),
    grossAmount: gross.toString(),
    isExempt: false,
    components: results,
  }
}

export interface DocumentTaxResult {
  lines: Array<LineTaxResult>
  summary: Array<TaxSummaryRow>
  taxTotal: string
  netTotal: string
  grossTotal: string
}

export function computeDocumentTax(
  lines: ReadonlyArray<TaxableLine>,
  opts: TaxOptions = DEFAULT_TAX_OPTIONS,
): DocumentTaxResult {
  const lineResults = lines.map((line) => computeLineTax(line, opts))

  // DOCUMENT rounding defers all rounding to the aggregate so the printed total
  // matches the sum of unrounded parts (some jurisdictions require this).
  const finalLines =
    opts.roundingLevel === 'DOCUMENT'
      ? lineResults.map((result) => ({
          ...result,
          taxTotal: roundDecimal(
            dec(result.taxTotal),
            opts.precision,
            opts.roundingMode,
          ).toString(),
          components: result.components.map((component) => ({
            ...component,
            amount: roundDecimal(
              dec(component.amount),
              opts.precision,
              opts.roundingMode,
            ).toString(),
          })),
        }))
      : lineResults

  const netTotal = finalLines.reduce(
    (acc, line) => acc.plus(dec(line.netAmount)),
    dec(0),
  )
  const taxTotal = finalLines.reduce(
    (acc, line) => acc.plus(dec(line.taxTotal)),
    dec(0),
  )

  return {
    lines: finalLines,
    summary: computeTaxSummary(finalLines),
    taxTotal: taxTotal.toString(),
    netTotal: netTotal.toString(),
    grossTotal: netTotal.plus(taxTotal).toString(),
  }
}

// Per-tax-code rollup for the receipt footer and the GL posting adapter's
// `taxBreakdown` payload.
export function computeTaxSummary(
  results: ReadonlyArray<LineTaxResult>,
): Array<TaxSummaryRow> {
  const byCode = new Map<string, TaxSummaryRow>()
  for (const line of results) {
    for (const component of line.components) {
      const existing = byCode.get(component.taxCodeId)
      if (existing) {
        existing.base = dec(existing.base).plus(dec(component.base)).toString()
        existing.amount = dec(existing.amount)
          .plus(dec(component.amount))
          .toString()
        continue
      }
      byCode.set(component.taxCodeId, {
        taxCodeId: component.taxCodeId,
        code: component.code,
        rate: component.rate,
        base: component.base,
        amount: component.amount,
        finTaxCodeId: component.finTaxCodeId,
      })
    }
  }
  return Array.from(byCode.values()).sort((a, b) => a.code.localeCompare(b.code))
}
