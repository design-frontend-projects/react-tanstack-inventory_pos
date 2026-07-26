// Loyalty points valuation at cart time — pure, no I/O, browser-safe.
//
// This is a PREVIEW engine only. It answers "how much is the customer allowed to
// redeem right now, and what is it worth?" so the tender pad can show a number
// before the cashier commits. The authoritative ledger write stays in
// `#/server/crm/loyalty-service` (`redeemPoints`, `earnPointsFromEvent`) — this
// module must never be the thing that decides a balance changed.
import { dec, min } from '#/lib/money/decimal'
import { roundDecimal } from '#/server/pricing/rounding'
import type { RoundingMode } from '#/server/pricing/rounding'

export interface LoyaltySettings {
  pointsPerCurrencyUnit: string
  redemptionValuePerPoint: string
  minRedeemPoints: number
  isActive: boolean
}

export interface LoyaltyBalance {
  pointsBalance: number
  walletBalance: string
}

export type LoyaltyRedemptionError =
  | 'LOYALTY_DISABLED'
  | 'BELOW_MIN'
  | 'INSUFFICIENT_POINTS'
  | 'EXCEEDS_CART'
  | 'NO_VALUE'

export interface LoyaltyRedemption {
  points: number
  value: string
  error?: LoyaltyRedemptionError
}

// How many points can be redeemed, and what they are worth against the amount
// still owed. Points are capped three ways: what the customer has, what the cart
// still needs, and the configured minimum.
export function valuePointsRedemption(
  requestedPoints: number,
  settings: LoyaltySettings,
  available: LoyaltyBalance,
  cartRemaining: string,
  options: { roundingMode?: RoundingMode; precision?: number } = {},
): LoyaltyRedemption {
  const precision = options.precision ?? 2
  const roundingMode = options.roundingMode ?? 'DOWN'

  if (!settings.isActive) {
    return { points: 0, value: '0', error: 'LOYALTY_DISABLED' }
  }

  const perPoint = dec(settings.redemptionValuePerPoint)
  if (!perPoint.greaterThan(0)) {
    return { points: 0, value: '0', error: 'NO_VALUE' }
  }

  const points = Math.max(0, Math.floor(requestedPoints))
  if (points < settings.minRedeemPoints) {
    return { points: 0, value: '0', error: 'BELOW_MIN' }
  }
  if (points > available.pointsBalance) {
    return { points: 0, value: '0', error: 'INSUFFICIENT_POINTS' }
  }

  const rawValue = perPoint.times(points)
  const remaining = dec(cartRemaining)
  if (rawValue.greaterThan(remaining)) {
    // Round DOWN so redemption never exceeds the bill and leaves change owed on
    // points, which cannot be paid out.
    const affordablePoints = remaining.dividedBy(perPoint).floor().toNumber()
    if (affordablePoints < settings.minRedeemPoints) {
      return { points: 0, value: '0', error: 'EXCEEDS_CART' }
    }
    return {
      points: affordablePoints,
      value: roundDecimal(
        perPoint.times(affordablePoints),
        precision,
        roundingMode,
      ).toFixed(precision),
      error: 'EXCEEDS_CART',
    }
  }

  return {
    points,
    value: roundDecimal(rawValue, precision, roundingMode).toFixed(precision),
  }
}

// The maximum sensible redemption, for the "use all points" button.
export function maxRedeemablePoints(
  settings: LoyaltySettings,
  available: LoyaltyBalance,
  cartRemaining: string,
): number {
  if (!settings.isActive) {
    return 0
  }
  const perPoint = dec(settings.redemptionValuePerPoint)
  if (!perPoint.greaterThan(0)) {
    return 0
  }
  const affordable = dec(cartRemaining).dividedBy(perPoint).floor().toNumber()
  const capped = Math.min(available.pointsBalance, affordable)
  return capped >= settings.minRedeemPoints ? capped : 0
}

// Points the sale will earn, for the "you'll earn N points" line on the receipt.
// Only the eligible net counts — tax, tips, and delivery never earn.
export function projectPointsEarned(
  netEligible: string,
  settings: LoyaltySettings,
  tierMultiplier: string = '1',
): number {
  if (!settings.isActive) {
    return 0
  }
  const rate = dec(settings.pointsPerCurrencyUnit)
  if (!rate.greaterThan(0)) {
    return 0
  }
  const multiplier = dec(tierMultiplier)
  const effective = multiplier.greaterThan(0) ? multiplier : dec(1)
  return dec(netEligible).times(rate).times(effective).floor().toNumber()
}

// Store credit (`CrmLoyaltyAccount.walletBalance`) applied against the bill.
export function valueStoreCredit(
  requested: string,
  available: LoyaltyBalance,
  cartRemaining: string,
): { value: string; capped: boolean } {
  const wanted = dec(requested)
  const ceiling = min(dec(available.walletBalance), dec(cartRemaining))
  const value = min(wanted, ceiling)
  return { value: value.toFixed(2), capped: wanted.greaterThan(ceiling) }
}
