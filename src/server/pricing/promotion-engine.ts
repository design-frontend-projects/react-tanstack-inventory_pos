// Pure promotion evaluation engine — no I/O, fully unit-testable, browser-safe.
// The DB stores declarative rule rows (conditions/action as JSON); this module is
// the single interpreter, shared by restaurant order recompute, the simulator,
// and the retail POS cart. All money values are decimal strings (two-decimal
// fixed output) and all arithmetic runs through `#/lib/money/decimal`.
//
// Cart items are keyed by the generic `itemId`. For restaurant carts that is the
// menu item id; for retail carts it is the product id. Callers that still speak
// the legacy `menuItemId` key should normalize with `normalizePromotionCart`.
import { clampNonNegative, dec, min, money } from '#/lib/money/decimal'

export interface PromotionCartItem {
  itemId: string
  categoryId?: string | null
  quantity: number
  unitPrice: string
  lineTotal: string
  // Retail only: the warehouse/store the line is sold from. Ignored by
  // restaurant carts, which scope promotions by branch instead.
  warehouseId?: string | null
}

export interface PromotionCart {
  subtotal: string
  channel: string
  orderType: string
  customerId?: string | null
  warehouseId?: string | null
  items: Array<PromotionCartItem>
}

export interface PromotionTimeWindow {
  // Minutes since local midnight, [start, end).
  startMinute: number
  endMinute: number
  // 0 = Sunday … 6 = Saturday (JS Date.getDay()). Empty/omitted = every day.
  daysOfWeek?: Array<number>
}

export interface PromotionConditions {
  minSubtotal?: string
  channels?: Array<string>
  orderTypes?: Array<string>
  itemIds?: Array<string>
  categoryIds?: Array<string>
  minQuantity?: number
  timeWindow?: PromotionTimeWindow
  // Retail scoping: when present the cart's warehouse must be listed.
  warehouseIds?: Array<string>
}

export type PromotionAction =
  | { type: 'PERCENT'; value: string }
  | { type: 'FIXED'; value: string }
  | {
      type: 'BOGO'
      buyItemIds: Array<string>
      buyQuantity: number
      getQuantity: number
      // Percent off the free units; defaults to 100 (fully free).
      discountPercent?: string
    }
  | { type: 'FREE_ITEM'; itemId?: string; menuItemId?: string; quantity: number }

export interface PromotionRule {
  id: string
  name: string
  kind: string
  priority: number
  stacking: 'STACKABLE' | 'EXCLUSIVE'
  conditions: PromotionConditions
  action: PromotionAction
  code?: string | null
}

export interface PromotionFreeItem {
  itemId: string
  quantity: number
}

export interface PromotionApplication {
  promotionId: string
  name: string
  code?: string | null
  discount: string
  freeItems?: Array<PromotionFreeItem>
}

export interface PromotionEvaluation {
  applications: Array<PromotionApplication>
  totalDiscount: string
}

// Legacy restaurant carts key items by `menuItemId`. Client payloads (the
// promotion simulator) still post that shape, so normalize at the boundary
// rather than breaking the wire contract.
export interface LegacyPromotionCartItem {
  menuItemId?: string
  itemId?: string
  categoryId?: string | null
  quantity: number
  unitPrice: string
  lineTotal: string
  warehouseId?: string | null
}

export function normalizePromotionCart(cart: {
  subtotal: string
  channel: string
  orderType: string
  customerId?: string | null
  warehouseId?: string | null
  items: Array<LegacyPromotionCartItem>
}): PromotionCart {
  return {
    subtotal: cart.subtotal,
    channel: cart.channel,
    orderType: cart.orderType,
    customerId: cart.customerId ?? null,
    warehouseId: cart.warehouseId ?? null,
    items: cart.items.map((item) => ({
      itemId: item.itemId ?? item.menuItemId ?? '',
      categoryId: item.categoryId ?? null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      warehouseId: item.warehouseId ?? null,
    })),
  }
}

function freeItemTarget(action: {
  itemId?: string
  menuItemId?: string
}): string {
  return action.itemId ?? action.menuItemId ?? ''
}

export function matchesConditions(
  cart: PromotionCart,
  conditions: PromotionConditions,
  now: Date,
): boolean {
  if (
    conditions.minSubtotal !== undefined &&
    dec(cart.subtotal).lessThan(dec(conditions.minSubtotal))
  ) {
    return false
  }
  if (conditions.channels?.length && !conditions.channels.includes(cart.channel)) {
    return false
  }
  if (
    conditions.orderTypes?.length &&
    !conditions.orderTypes.includes(cart.orderType)
  ) {
    return false
  }
  if (conditions.warehouseIds?.length) {
    const cartWarehouses = new Set(
      [cart.warehouseId, ...cart.items.map((item) => item.warehouseId)].filter(
        (value): value is string => Boolean(value),
      ),
    )
    const matched = conditions.warehouseIds.some((id) => cartWarehouses.has(id))
    if (!matched) {
      return false
    }
  }

  if (conditions.itemIds?.length || conditions.categoryIds?.length) {
    const qualifying = cart.items.filter(
      (item) =>
        (conditions.itemIds?.includes(item.itemId) ?? false) ||
        (item.categoryId
          ? (conditions.categoryIds?.includes(item.categoryId) ?? false)
          : false),
    )
    const totalQty = qualifying.reduce((acc, item) => acc + item.quantity, 0)
    if (totalQty < (conditions.minQuantity ?? 1)) {
      return false
    }
  } else if (conditions.minQuantity !== undefined) {
    const totalQty = cart.items.reduce((acc, item) => acc + item.quantity, 0)
    if (totalQty < conditions.minQuantity) {
      return false
    }
  }

  if (conditions.timeWindow) {
    const { startMinute, endMinute, daysOfWeek } = conditions.timeWindow
    if (daysOfWeek?.length && !daysOfWeek.includes(now.getDay())) {
      return false
    }
    const minuteOfDay = now.getHours() * 60 + now.getMinutes()
    if (minuteOfDay < startMinute || minuteOfDay >= endMinute) {
      return false
    }
  }

  return true
}

function computeDiscount(
  cart: PromotionCart,
  action: PromotionAction,
): { discount: string; freeItems?: Array<PromotionFreeItem> } {
  switch (action.type) {
    case 'PERCENT': {
      return {
        discount: dec(cart.subtotal)
          .times(dec(action.value))
          .dividedBy(100)
          .toString(),
      }
    }
    case 'FIXED': {
      return { discount: min(action.value, cart.subtotal).toString() }
    }
    case 'BOGO': {
      const qualifying = cart.items.filter((item) =>
        action.buyItemIds.includes(item.itemId),
      )
      const totalQty = qualifying.reduce((acc, item) => acc + item.quantity, 0)
      const groupSize = action.buyQuantity
      if (groupSize <= 0 || totalQty < groupSize) {
        return { discount: '0' }
      }
      const freeUnits =
        Math.floor(totalQty / groupSize) * Math.max(1, action.getQuantity)
      // Grant the cheapest qualifying units so the guest always benefits.
      const unitPrices = qualifying
        .flatMap((item) =>
          Array.from({ length: item.quantity }, () => dec(item.unitPrice)),
        )
        .sort((a, b) => a.comparedTo(b))
      const percent = dec(action.discountPercent ?? '100').dividedBy(100)
      const discount = unitPrices
        .slice(0, freeUnits)
        .reduce((acc, price) => acc.plus(price.times(percent)), dec(0))
      return { discount: discount.toString() }
    }
    case 'FREE_ITEM': {
      // The discount is granted when the item is in the cart; otherwise the
      // application reports the granted free item for the POS to add.
      const targetId = freeItemTarget(action)
      const inCart = cart.items.find((item) => item.itemId === targetId)
      if (inCart) {
        const units = Math.min(action.quantity, inCart.quantity)
        return { discount: dec(inCart.unitPrice).times(units).toString() }
      }
      return {
        discount: '0',
        freeItems: [{ itemId: targetId, quantity: action.quantity }],
      }
    }
  }
}

// Evaluate the active rules against a cart. Priority (desc) orders evaluation;
// the highest-priority EXCLUSIVE match wins alone, otherwise stackables
// accumulate. The combined discount is capped at the cart subtotal.
export function evaluatePromotions(
  cart: PromotionCart,
  rules: Array<PromotionRule>,
  now: Date,
): PromotionEvaluation {
  const ordered = [...rules].sort((a, b) => b.priority - a.priority)
  const applications: Array<PromotionApplication> = []
  const subtotal = dec(cart.subtotal)
  let running = dec(0)

  for (const rule of ordered) {
    if (!matchesConditions(cart, rule.conditions, now)) {
      continue
    }
    const { discount, freeItems } = computeDiscount(cart, rule.action)
    const discountValue = dec(discount)
    if (!discountValue.greaterThan(0) && !freeItems?.length) {
      continue
    }
    const headroom = clampNonNegative(subtotal.minus(running))
    const capped = min(discountValue, headroom)
    const application: PromotionApplication = {
      promotionId: rule.id,
      name: rule.name,
      code: rule.code ?? null,
      discount: money(capped),
      ...(freeItems?.length ? { freeItems } : {}),
    }

    if (rule.stacking === 'EXCLUSIVE') {
      // Highest-priority exclusive replaces everything gathered so far.
      return {
        applications: [application],
        totalDiscount: money(min(discountValue, subtotal)),
      }
    }

    applications.push(application)
    running = running.plus(capped)
  }

  return { applications, totalDiscount: money(min(running, subtotal)) }
}
