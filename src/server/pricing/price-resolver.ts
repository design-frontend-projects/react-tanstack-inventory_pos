// Retail price resolution — pure, no I/O, browser-safe.
//
// Until now nothing in the codebase resolved a retail selling price: both
// `sales-order-service` and `pos-sale-service` stored whatever `unitPrice` the
// client sent. This module is the single source of truth, modelled on the
// restaurant equivalent (`#/server/restaurant/menu/pricing-resolver`).
//
// Resolution order, highest wins:
//   1. manual override      — handled by the caller, never reaches here
//   2. promotion price      — the promotion engine, applied after this
//   3. customer price list   (rank 40)
//   4. customer group list   (rank 30)
//   5. register/branch list  (rank 20)
//   6. tenant default list   (rank 10)
//   7. any other active list (rank 0)
//   8. Product.defaultPrice  — the floor fallback
//
// Within one list, the winning row is the most specific grain (variant + uom)
// whose validity window covers `now` and whose `minQty` tier the cart quantity
// reaches. Higher qualifying `minQty` wins — that is the volume-break semantics
// of `product_prices.min_qty`.
import { dec } from '#/lib/money/decimal'

export interface RetailPriceRule {
  id: string
  priceListId: string
  productId: string
  variantId: string | null
  uomId: string
  minQty: string
  unitPrice: string
  taxIncluded: boolean
  validFrom: Date | null
  validTo: Date | null
}

export interface RetailPriceContext {
  productId: string
  variantId: string | null
  uomId: string
  quantity: string
  customerPriceListId?: string | null
  customerGroupPriceListId?: string | null
  registerPriceListId?: string | null
  defaultPriceListId?: string | null
  now: Date
}

export type RetailPriceSource = 'PRICE_LIST' | 'PRODUCT_DEFAULT'

export interface ResolvedRetailPrice {
  unitPrice: string
  taxIncluded: boolean
  priceListId: string | null
  appliedRuleId: string | null
  source: RetailPriceSource
}

export const PRICE_LIST_RANK = {
  CUSTOMER: 40,
  CUSTOMER_GROUP: 30,
  REGISTER: 20,
  DEFAULT: 10,
  OTHER: 0,
} as const

export function rankPriceList(
  priceListId: string,
  ctx: RetailPriceContext,
): number {
  if (priceListId === ctx.customerPriceListId) {
    return PRICE_LIST_RANK.CUSTOMER
  }
  if (priceListId === ctx.customerGroupPriceListId) {
    return PRICE_LIST_RANK.CUSTOMER_GROUP
  }
  if (priceListId === ctx.registerPriceListId) {
    return PRICE_LIST_RANK.REGISTER
  }
  if (priceListId === ctx.defaultPriceListId) {
    return PRICE_LIST_RANK.DEFAULT
  }
  return PRICE_LIST_RANK.OTHER
}

function isWithinWindow(rule: RetailPriceRule, now: Date): boolean {
  if (rule.validFrom && rule.validFrom.getTime() > now.getTime()) {
    return false
  }
  if (rule.validTo && rule.validTo.getTime() < now.getTime()) {
    return false
  }
  return true
}

export function ruleApplies(
  rule: RetailPriceRule,
  ctx: RetailPriceContext,
): boolean {
  if (rule.productId !== ctx.productId) {
    return false
  }
  // A null variant on the rule is the "all variants" wildcard.
  if (rule.variantId !== null && rule.variantId !== ctx.variantId) {
    return false
  }
  if (rule.uomId !== ctx.uomId) {
    return false
  }
  if (dec(ctx.quantity).lessThan(dec(rule.minQty))) {
    return false
  }
  return isWithinWindow(rule, ctx.now)
}

// Specificity: an exact variant match beats the wildcard, so a variant-specific
// price is never shadowed by a product-level one inside the same list.
function specificity(rule: RetailPriceRule): number {
  return rule.variantId === null ? 0 : 1
}

export function resolveRetailPrice(
  basePrice: string,
  rules: ReadonlyArray<RetailPriceRule>,
  ctx: RetailPriceContext,
): ResolvedRetailPrice {
  const candidates = rules.filter((rule) => ruleApplies(rule, ctx))

  if (candidates.length === 0) {
    return {
      unitPrice: dec(basePrice).toString(),
      taxIncluded: false,
      priceListId: null,
      appliedRuleId: null,
      source: 'PRODUCT_DEFAULT',
    }
  }

  const best = [...candidates].sort((a, b) => {
    const rankDelta = rankPriceList(b.priceListId, ctx) - rankPriceList(a.priceListId, ctx)
    if (rankDelta !== 0) {
      return rankDelta
    }
    const specificityDelta = specificity(b) - specificity(a)
    if (specificityDelta !== 0) {
      return specificityDelta
    }
    // Highest qualifying quantity break wins.
    const tierDelta = dec(b.minQty).comparedTo(dec(a.minQty))
    if (tierDelta !== 0) {
      return tierDelta
    }
    // Deterministic tie-break: cheapest for the customer, then rule id.
    const priceDelta = dec(a.unitPrice).comparedTo(dec(b.unitPrice))
    if (priceDelta !== 0) {
      return priceDelta
    }
    return a.id.localeCompare(b.id)
  })[0]

  return {
    unitPrice: dec(best.unitPrice).toString(),
    taxIncluded: best.taxIncluded,
    priceListId: best.priceListId,
    appliedRuleId: best.id,
    source: 'PRICE_LIST',
  }
}

// The quantity breaks available for a product in the winning list, for the
// "buy 10 and save" hint on the sell screen.
export function listQuantityBreaks(
  rules: ReadonlyArray<RetailPriceRule>,
  ctx: RetailPriceContext,
): Array<{ minQty: string; unitPrice: string }> {
  const relevant = rules.filter(
    (rule) =>
      rule.productId === ctx.productId &&
      (rule.variantId === null || rule.variantId === ctx.variantId) &&
      rule.uomId === ctx.uomId &&
      isWithinWindow(rule, ctx.now),
  )
  const topRank = relevant.reduce(
    (acc, rule) => Math.max(acc, rankPriceList(rule.priceListId, ctx)),
    -1,
  )
  return relevant
    .filter((rule) => rankPriceList(rule.priceListId, ctx) === topRank)
    .map((rule) => ({ minQty: rule.minQty, unitPrice: rule.unitPrice }))
    .sort((a, b) => dec(a.minQty).comparedTo(dec(b.minQty)))
}
