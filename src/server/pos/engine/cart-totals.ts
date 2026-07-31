// Cart pricing composition root — pure, no I/O, browser-safe.
//
// THE ORDER OF OPERATIONS BELOW IS THE MOST IMPORTANT DESIGN DECISION IN THE POS
// MODULE. Every money figure on a receipt, a journal entry, and a margin report
// depends on it, so it is stated explicitly and tested explicitly:
//
//   1. Unit price is already resolved per line (`resolveRetailPrice`).
//   2. Manual LINE discounts apply first, against the line's gross.
//   3. Promotions evaluate against the post-line-discount subtotal, so a
//      promotion never pays for a discount the cashier already gave.
//   4. Header (SALE-level) discounts and promotion discounts are distributed
//      pro-rata back onto the lines, so per-line margin and partial returns are
//      correct.
//   5. Tax is computed per line on the net AFTER all discounts. Taxing before
//      discount would overstate the liability.
//   6. Charges (service / delivery / packaging) are added, and taxed if taxable.
//   7. Tips are added last and are NEVER taxed and NEVER discounted.
//   8. Cash rounding emits a ROUNDING charge row.
//   9. `computeOrderTotals` produces the final rollup.
//
// `PricedCart` is the single wire shape shared by the online cart, the offline
// cart, and the server-side re-price at checkout — one type, three consumers,
// no drift.
import { clampNonNegative, dec } from '#/lib/money/decimal'
import { computeOrderTotals } from '#/server/pricing/document-totals'
import { computeDocumentTax } from '#/server/pricing/tax-engine'
import { cashRoundingAdjustment } from '#/server/pricing/rounding'
import { distributeSaleDiscount } from '#/server/pos/engine/discount-engine'
import { evaluatePromotions } from '#/server/pricing/promotion-engine'
import type {
  OrderTotals,
  TotalsChargeKind,
} from '#/server/pricing/document-totals'
import type { TaxComponent, TaxSummaryRow } from '#/server/pricing/tax-engine'
import type { RoundingMode } from '#/server/pricing/rounding'
import type {
  PromotionApplication,
  PromotionRule,
} from '#/server/pricing/promotion-engine'

export interface PosCartLine {
  lineId: string
  productId: string
  variantId?: string | null
  categoryId?: string | null
  uomId: string
  quantity: string
  unitPrice: string
  // Price before any override, for the "was / now" strike-through.
  originalUnitPrice?: string | null
  // Cashier-entered discount on this line.
  manualDiscount?: string | null
  taxComponents?: ReadonlyArray<TaxComponent>
  isTaxExempt?: boolean
  costAtSale?: string | null
  isBundleComponent?: boolean
  // Bundle parents in BUNDLE_PRICED mode carry no money; excluded from subtotal
  // automatically because their unitPrice is zero.
  issuesStock?: boolean
  warehouseId?: string | null
}

export interface PosCartCharge {
  kind: TotalsChargeKind
  label: string
  amount: string
  isTaxable?: boolean
  taxComponents?: ReadonlyArray<TaxComponent>
}

export interface PosSaleDiscountInput {
  label: string
  amount: string
  promotionId?: string | null
  couponId?: string | null
  reasonCodeId?: string | null
}

export interface CartPricingContext {
  channel: string
  orderType: string
  customerId?: string | null
  warehouseId?: string | null
  promotionRules?: ReadonlyArray<PromotionRule>
  now: Date
  pricesIncludeTax: boolean
  taxRoundingLevel: 'LINE' | 'DOCUMENT'
  roundingMode: RoundingMode
  precision: number
  cashRoundingIncrement: string
  // Tips are excluded from the loyalty-eligible net.
  loyaltyEligibleExcludesTax?: boolean
}

export interface PricedCartLine {
  lineId: string
  productId: string
  variantId: string | null
  uomId: string
  quantity: string
  unitPrice: string
  originalUnitPrice: string | null
  grossAmount: string
  manualDiscount: string
  promoDiscount: string
  allocatedSaleDiscount: string
  discountTotal: string
  netAmount: string
  taxAmount: string
  taxComponents: Array<{
    taxCodeId: string
    code: string
    rate: string
    base: string
    amount: string
    finTaxCodeId: string | null
  }>
  lineTotal: string
  costAtSale: string | null
  marginAmount: string | null
  isBundleComponent: boolean
  issuesStock: boolean
}

export interface PricedCart {
  lines: Array<PricedCartLine>
  charges: Array<PosCartCharge & { taxAmount: string }>
  discounts: Array<PosSaleDiscountInput>
  promotionApplications: Array<PromotionApplication>
  taxSummary: Array<TaxSummaryRow>
  totals: OrderTotals
  costTotal: string
  marginTotal: string
  loyaltyEligibleNet: string
  roundingAdjustment: string
}

function lineGross(line: PosCartLine): string {
  return dec(line.quantity).times(dec(line.unitPrice)).toString()
}

export function computeCartTotals(
  lines: ReadonlyArray<PosCartLine>,
  charges: ReadonlyArray<PosCartCharge>,
  saleDiscounts: ReadonlyArray<PosSaleDiscountInput>,
  ctx: CartPricingContext,
): PricedCart {
  // --- 1 & 2. Gross and manual line discounts -------------------------------
  const staged = lines.map((line) => {
    const gross = dec(lineGross(line))
    const manual = clampNonNegative(line.manualDiscount ?? 0)
    // A line discount can never exceed the line.
    const cappedManual = manual.greaterThan(gross) ? gross : manual
    return {
      source: line,
      gross,
      manualDiscount: cappedManual,
      afterManual: gross.minus(cappedManual),
    }
  })

  const subtotalAfterManual = staged.reduce(
    (acc, entry) => acc.plus(entry.afterManual),
    dec(0),
  )

  // --- 3. Promotions against the post-line-discount subtotal ----------------
  const promotionRules = ctx.promotionRules ?? []
  const evaluation =
    promotionRules.length > 0
      ? evaluatePromotions(
          {
            subtotal: subtotalAfterManual.toString(),
            channel: ctx.channel,
            orderType: ctx.orderType,
            customerId: ctx.customerId ?? null,
            warehouseId: ctx.warehouseId ?? null,
            items: staged.map((entry) => ({
              itemId: entry.source.productId,
              categoryId: entry.source.categoryId ?? null,
              quantity: dec(entry.source.quantity).toNumber(),
              unitPrice: entry.source.unitPrice,
              lineTotal: entry.afterManual.toString(),
              warehouseId: entry.source.warehouseId ?? null,
            })),
          },
          [...promotionRules],
          ctx.now,
        )
      : {
          applications: [] as Array<PromotionApplication>,
          totalDiscount: '0.00',
        }

  const promoTotal = dec(evaluation.totalDiscount)

  // --- 4. Distribute promo + header discounts back onto the lines ----------
  const allocationBasis = staged.map((entry) => ({
    lineId: entry.source.lineId,
    netAmount: entry.afterManual.toString(),
  }))

  const promoAllocation = new Map(
    distributeSaleDiscount(
      promoTotal.toString(),
      allocationBasis,
      ctx.precision,
    ).map((share) => [share.lineId, share.amount]),
  )

  const manualSaleDiscountTotal = saleDiscounts
    .filter((discount) => !discount.promotionId)
    .reduce(
      (acc, discount) => acc.plus(clampNonNegative(discount.amount)),
      dec(0),
    )

  const saleAllocation = new Map(
    distributeSaleDiscount(
      manualSaleDiscountTotal.toString(),
      allocationBasis,
      ctx.precision,
    ).map((share) => [share.lineId, share.amount]),
  )

  // --- 5. Tax on net-after-all-discounts ------------------------------------
  const netLines = staged.map((entry) => {
    const promoShare = dec(promoAllocation.get(entry.source.lineId) ?? 0)
    const saleShare = dec(saleAllocation.get(entry.source.lineId) ?? 0)
    const net = clampNonNegative(
      entry.afterManual.minus(promoShare).minus(saleShare),
    )
    return { ...entry, promoShare, saleShare, net }
  })

  const taxOptions = {
    pricesIncludeTax: ctx.pricesIncludeTax,
    roundingMode: ctx.roundingMode,
    precision: ctx.precision,
    roundingLevel: ctx.taxRoundingLevel,
  }

  const lineTax = computeDocumentTax(
    netLines.map((entry) => ({
      lineId: entry.source.lineId,
      netAmount: entry.net.toString(),
      components: entry.source.taxComponents ?? [],
      isExempt: entry.source.isTaxExempt ?? false,
    })),
    taxOptions,
  )
  const taxByLine = new Map(lineTax.lines.map((line) => [line.lineId, line]))

  // --- 6. Charges, taxed when taxable --------------------------------------
  const chargeTax = computeDocumentTax(
    charges.map((charge, index) => ({
      lineId: `charge:${index}`,
      netAmount: charge.amount,
      components: charge.isTaxable ? (charge.taxComponents ?? []) : [],
      isExempt: !charge.isTaxable,
    })),
    taxOptions,
  )

  const pricedCharges = charges.map((charge, index) => ({
    ...charge,
    // 7. Tips are never taxed regardless of configuration.
    taxAmount:
      charge.kind === 'TIP' ? '0' : (chargeTax.lines[index]?.taxTotal ?? '0'),
  }))

  const pricedLines: Array<PricedCartLine> = netLines.map((entry) => {
    const tax = taxByLine.get(entry.source.lineId)
    const taxAmount = dec(tax?.taxTotal ?? 0)
    // Inclusive pricing means the tax engine backed the net out of the gross, so
    // the line's true net is what it reports, not what we sent in.
    const net = ctx.pricesIncludeTax
      ? dec(tax?.netAmount ?? entry.net)
      : entry.net
    const discountTotal = entry.manualDiscount
      .plus(entry.promoShare)
      .plus(entry.saleShare)
    const cost = entry.source.costAtSale ?? null

    return {
      lineId: entry.source.lineId,
      productId: entry.source.productId,
      variantId: entry.source.variantId ?? null,
      uomId: entry.source.uomId,
      quantity: dec(entry.source.quantity).toString(),
      unitPrice: dec(entry.source.unitPrice).toString(),
      originalUnitPrice: entry.source.originalUnitPrice ?? null,
      grossAmount: entry.gross.toString(),
      manualDiscount: entry.manualDiscount.toString(),
      promoDiscount: entry.promoShare.toString(),
      allocatedSaleDiscount: entry.saleShare.toString(),
      discountTotal: discountTotal.toString(),
      netAmount: net.toString(),
      taxAmount: taxAmount.toString(),
      taxComponents: tax?.components ?? [],
      lineTotal: net.plus(taxAmount).toString(),
      costAtSale: cost,
      marginAmount: cost === null ? null : net.minus(dec(cost)).toString(),
      isBundleComponent: entry.source.isBundleComponent ?? false,
      issuesStock: entry.source.issuesStock ?? true,
    }
  })

  // --- 8. Cash rounding -----------------------------------------------------
  const preRounding = computeOrderTotals(
    pricedLines.map((line) => ({
      quantity: '1',
      unitPrice: line.netAmount,
      lineDiscount: '0',
      lineTax: line.taxAmount,
    })),
    pricedCharges.map((charge) => ({
      kind: charge.kind,
      amount: dec(charge.amount).plus(dec(charge.taxAmount)).toString(),
    })),
    [],
  )

  const roundingAdjustment = cashRoundingAdjustment(
    preRounding.grandTotal,
    ctx.cashRoundingIncrement,
    ctx.roundingMode,
  )

  const finalCharges: Array<PosCartCharge & { taxAmount: string }> = [
    ...pricedCharges,
    ...(dec(roundingAdjustment).isZero()
      ? []
      : [
          {
            kind: 'ROUNDING' as TotalsChargeKind,
            label: 'Rounding',
            amount: roundingAdjustment,
            isTaxable: false,
            taxAmount: '0',
          },
        ]),
  ]

  // --- 9. Final rollup ------------------------------------------------------
  // Lines are fed in already-net so the rollup never re-applies a discount; the
  // discount figures are reported separately for the receipt and the GL.
  const totalsBase = computeOrderTotals(
    pricedLines.map((line) => ({
      quantity: '1',
      unitPrice: line.netAmount,
      lineDiscount: '0',
      lineTax: line.taxAmount,
    })),
    finalCharges.map((charge) => ({
      kind: charge.kind,
      amount: dec(charge.amount).plus(dec(charge.taxAmount)).toString(),
    })),
    [],
  )

  const grossSubtotal = pricedLines.reduce(
    (acc, line) => acc.plus(dec(line.grossAmount)),
    dec(0),
  )
  const discountTotal = pricedLines.reduce(
    (acc, line) => acc.plus(dec(line.discountTotal)),
    dec(0),
  )

  const costTotal = pricedLines.reduce(
    (acc, line) => acc.plus(dec(line.costAtSale ?? 0)),
    dec(0),
  )
  const netTotal = pricedLines.reduce(
    (acc, line) => acc.plus(dec(line.netAmount)),
    dec(0),
  )

  const tipTotal = dec(totalsBase.tipTotal)
  const loyaltyEligibleNet = clampNonNegative(
    ctx.loyaltyEligibleExcludesTax === false
      ? netTotal.plus(dec(totalsBase.taxTotal))
      : netTotal,
  )

  return {
    lines: pricedLines,
    charges: finalCharges,
    discounts: [
      ...saleDiscounts,
      ...evaluation.applications.map((application) => ({
        label: application.name,
        amount: application.discount,
        promotionId: application.promotionId,
        couponId: null,
        reasonCodeId: null,
      })),
    ],
    promotionApplications: evaluation.applications,
    taxSummary: lineTax.summary,
    totals: {
      ...totalsBase,
      // Report the customer-visible subtotal (gross, before discounts) and the
      // full discount figure rather than the net-fed rollup's zeros.
      subtotal: grossSubtotal.toString(),
      discountTotal: discountTotal.toString(),
    },
    costTotal: costTotal.toString(),
    marginTotal: netTotal.minus(costTotal).toString(),
    loyaltyEligibleNet: loyaltyEligibleNet.minus(tipTotal).isNegative()
      ? '0'
      : loyaltyEligibleNet.minus(tipTotal).toString(),
    roundingAdjustment,
  }
}
