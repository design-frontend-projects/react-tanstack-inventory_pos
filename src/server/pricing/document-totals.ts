// Pure document-totals calculator, shared by restaurant orders and retail POS
// sales. Given item lines, charges, and discounts it computes the monetary
// rollup. No DB access — the service loads the rows and feeds them in. Money
// arithmetic runs through `#/lib/money/decimal` so this module is browser-safe
// and the offline POS cart computes identical totals to the server.
import { dec } from '#/lib/money/decimal'

export interface TotalsItem {
  quantity: string
  unitPrice: string
  lineDiscount?: string
  lineTax?: string
  // Sum of (modifier priceDelta × quantity), already computed by the caller.
  modifiersTotal?: string
}

export type TotalsChargeKind =
  | 'SERVICE_CHARGE'
  | 'DELIVERY_FEE'
  | 'PACKAGING'
  | 'TIP'
  | 'ROUNDING'
  | 'OTHER'

export interface TotalsCharge {
  kind: TotalsChargeKind
  amount: string
}

export interface TotalsDiscount {
  amount: string
}

export interface OrderTotals {
  subtotal: string
  discountTotal: string
  taxTotal: string
  serviceChargeTotal: string
  deliveryFee: string
  tipTotal: string
  roundingTotal: string
  grandTotal: string
}

export function computeLineTotal(item: TotalsItem): string {
  return dec(item.quantity)
    .times(dec(item.unitPrice))
    .plus(dec(item.modifiersTotal))
    .minus(dec(item.lineDiscount))
    .plus(dec(item.lineTax))
    .toString()
}

export interface TotalsOptions {
  // Tax levied on charges (service charge, delivery fee). Added to BOTH
  // taxTotal and grandTotal — it is money the customer pays on top.
  additionalTax?: string
  // Tax already contained inside the item prices (tax-inclusive menus).
  // Reported in taxTotal but NEVER added to grandTotal — adding it would
  // double-count what the menu price already carries.
  includedTax?: string
}

export function computeOrderTotals(
  items: ReadonlyArray<TotalsItem>,
  charges: ReadonlyArray<TotalsCharge> = [],
  discounts: ReadonlyArray<TotalsDiscount> = [],
  options: TotalsOptions = {},
): OrderTotals {
  let subtotal = dec(0)
  let taxTotal = dec(0)
  let lineDiscountTotal = dec(0)

  for (const item of items) {
    subtotal = subtotal
      .plus(dec(item.quantity).times(dec(item.unitPrice)))
      .plus(dec(item.modifiersTotal))
    taxTotal = taxTotal.plus(dec(item.lineTax))
    lineDiscountTotal = lineDiscountTotal.plus(dec(item.lineDiscount))
  }

  let serviceCharge = dec(0)
  let deliveryFee = dec(0)
  let tip = dec(0)
  let rounding = dec(0)
  for (const charge of charges) {
    const amount = dec(charge.amount)
    switch (charge.kind) {
      case 'SERVICE_CHARGE':
      case 'PACKAGING':
      case 'OTHER':
        serviceCharge = serviceCharge.plus(amount)
        break
      case 'DELIVERY_FEE':
        deliveryFee = deliveryFee.plus(amount)
        break
      case 'TIP':
        tip = tip.plus(amount)
        break
      case 'ROUNDING':
        rounding = rounding.plus(amount)
        break
    }
  }

  let orderDiscount = lineDiscountTotal
  for (const discount of discounts) {
    orderDiscount = orderDiscount.plus(dec(discount.amount))
  }

  const additionalTax = dec(options.additionalTax ?? 0)
  const includedTax = dec(options.includedTax ?? 0)

  const grandTotal = subtotal
    .minus(orderDiscount)
    .plus(taxTotal)
    .plus(additionalTax)
    .plus(serviceCharge)
    .plus(deliveryFee)
    .plus(tip)
    .plus(rounding)

  return {
    subtotal: subtotal.toString(),
    discountTotal: orderDiscount.toString(),
    taxTotal: taxTotal.plus(additionalTax).plus(includedTax).toString(),
    serviceChargeTotal: serviceCharge.toString(),
    deliveryFee: deliveryFee.toString(),
    tipTotal: tip.toString(),
    roundingTotal: rounding.toString(),
    grandTotal: grandTotal.toString(),
  }
}
