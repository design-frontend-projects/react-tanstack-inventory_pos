'use client'

import { dec } from '#/lib/money/decimal'
import { computeLineTax } from '#/server/pricing/tax-engine'
import type { CartLine } from '#/features/pos/sell/pos-cart-store'

// Pricing a cart with no server.
//
// The server is normally the only pricing authority, and it stays that way: a
// sale priced here is replayed through `completeCheckout`, which re-prices it
// properly and records any difference as a variance. This exists solely so a
// cashier can finish a transaction during an outage rather than turning the
// customer away.
//
// It uses the SAME tax engine the server runs (the pricing modules are pure and
// browser-safe by design), so for the ordinary case — list price, one tax rate,
// no promotion — the two agree to the cent. What it deliberately does NOT do is
// evaluate promotions, customer price lists or quantity breaks: guessing at
// those would produce a total the server then contradicts.

export interface OfflineCatalogEntry {
  id: string
  defaultPrice: string | null
  taxRateId: string | null
}

export interface OfflineTaxRate {
  id: string
  code: string
  ratePercent: string
  isInclusive: boolean
}

export interface OfflineTotals {
  subtotal: string
  discountTotal: string
  taxTotal: string
  grandTotal: string
  lines: Array<{
    lineId: string
    unitPrice: string
    quantity: string
    discountTotal: string
    taxAmount: string
    lineTotal: string
  }>
  // Anything the offline path could not honour, so the UI can say so plainly
  // rather than implying the total is final.
  caveats: Array<string>
}

export function priceCartOffline(input: {
  lines: ReadonlyArray<CartLine>
  products: ReadonlyArray<OfflineCatalogEntry>
  taxRates: ReadonlyArray<OfflineTaxRate>
  pricesIncludeTax: boolean
  couponCode: string | null
  saleDiscount: { amount: string } | null
}): OfflineTotals {
  const productById = new Map(
    input.products.map((product) => [product.id, product]),
  )
  const taxById = new Map(input.taxRates.map((rate) => [rate.id, rate]))

  const caveats: Array<string> = []
  if (input.couponCode) {
    caveats.push('Coupons cannot be validated offline and were not applied.')
  }

  let subtotal = dec(0)
  let discountTotal = dec(0)
  let taxTotal = dec(0)

  const lines = input.lines.map((line) => {
    const product = productById.get(line.productId)
    const unitPrice = dec(line.unitPriceOverride ?? product?.defaultPrice ?? 0)
    const quantity = dec(line.quantity || 0)
    const gross = unitPrice.times(quantity)
    const lineDiscount = dec(line.manualDiscount ?? 0)
    const net = gross.minus(lineDiscount)

    const rate = product?.taxRateId ? taxById.get(product.taxRateId) : undefined
    const inclusive = rate?.isInclusive || input.pricesIncludeTax

    const taxAmount =
      rate && !line.isTaxExempt
        ? dec(
            computeLineTax(
              {
                lineId: line.lineId,
                // Tax is always computed on the discounted net — discounting
                // after tax would overstate the liability.
                netAmount: net.toFixed(2),
                components: [
                  {
                    taxCodeId: rate.id,
                    code: rate.code,
                    rate: rate.ratePercent,
                    isCompound: false,
                    isInclusive: rate.isInclusive,
                    sequence: 1,
                  },
                ],
                isExempt: line.isTaxExempt,
              },
              {
                pricesIncludeTax: inclusive,
                roundingMode: 'HALF_UP',
                precision: 2,
                roundingLevel: 'LINE',
              },
            ).taxTotal,
          )
        : dec(0)

    subtotal = subtotal.plus(net)
    discountTotal = discountTotal.plus(lineDiscount)
    taxTotal = taxTotal.plus(taxAmount)

    if (!product) {
      caveats.push('A product was not in the cached catalogue and priced at 0.')
    }

    return {
      lineId: line.lineId,
      unitPrice: unitPrice.toFixed(4),
      quantity: quantity.toFixed(3),
      discountTotal: lineDiscount.toFixed(2),
      taxAmount: taxAmount.toFixed(2),
      // An inclusive rate already sits inside the shelf price, so adding it
      // again here would charge the tax twice.
      lineTotal: (inclusive ? net : net.plus(taxAmount)).toFixed(2),
    }
  })

  const orderDiscount = dec(input.saleDiscount?.amount ?? 0)
  discountTotal = discountTotal.plus(orderDiscount)

  const grandTotal = lines
    .reduce((total, line) => total.plus(dec(line.lineTotal)), dec(0))
    .minus(orderDiscount)

  return {
    subtotal: subtotal.toFixed(2),
    discountTotal: discountTotal.toFixed(2),
    taxTotal: taxTotal.toFixed(2),
    grandTotal: (grandTotal.isNegative() ? dec(0) : grandTotal).toFixed(2),
    lines,
    caveats: Array.from(new Set(caveats)),
  }
}
