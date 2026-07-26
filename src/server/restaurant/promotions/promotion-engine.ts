// Restaurant-flavoured facade over the shared promotion engine.
//
// The interpreter itself now lives at `#/server/pricing/promotion-engine` so the
// retail POS cart, the restaurant order recompute, and the simulator all run one
// rule engine with `Prisma.Decimal` money math. Restaurant carts key their lines
// by `menuItemId`; this module preserves that wire/type contract and normalizes
// to the shared `itemId` shape on the way in. Do not add logic here.
import {
  evaluatePromotions as evaluateSharedPromotions,
  matchesConditions as matchesSharedConditions,
  normalizePromotionCart,
} from '#/server/pricing/promotion-engine'
import type {
  PromotionAction,
  PromotionApplication,
  PromotionConditions,
  PromotionEvaluation,
  PromotionFreeItem,
  PromotionRule,
  PromotionTimeWindow,
} from '#/server/pricing/promotion-engine'

export type {
  PromotionAction,
  PromotionApplication,
  PromotionConditions,
  PromotionEvaluation,
  PromotionFreeItem,
  PromotionRule,
  PromotionTimeWindow,
}

export interface PromotionCartItem {
  menuItemId: string
  categoryId?: string | null
  quantity: number
  unitPrice: string
  lineTotal: string
}

export interface PromotionCart {
  subtotal: string
  channel: string
  orderType: string
  customerId?: string | null
  items: Array<PromotionCartItem>
}

export function matchesConditions(
  cart: PromotionCart,
  conditions: PromotionConditions,
  now: Date,
): boolean {
  return matchesSharedConditions(normalizePromotionCart(cart), conditions, now)
}

export function evaluatePromotions(
  cart: PromotionCart,
  rules: Array<PromotionRule>,
  now: Date,
): PromotionEvaluation {
  return evaluateSharedPromotions(normalizePromotionCart(cart), rules, now)
}
