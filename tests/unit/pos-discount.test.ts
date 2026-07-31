import { describe, expect, it } from 'vitest'
import {
  distributeSaleDiscount,
  evaluateDiscount,
  totalLineDiscount,
} from '#/server/pos/engine/discount-engine'
import type { DiscountLimits } from '#/server/pos/engine/discount-engine'
import {
  maxRedeemablePoints,
  projectPointsEarned,
  valuePointsRedemption,
  valueStoreCredit,
} from '#/server/pos/engine/loyalty-valuation'
import type { LoyaltySettings } from '#/server/pos/engine/loyalty-valuation'

const LIMITS: DiscountLimits = {
  maxLinePercent: '30',
  maxSalePercent: '20',
  approvalAbovePercent: '10',
  approvalAboveAmount: '0',
  allowBelowCost: false,
  reasonRequired: true,
}

describe('evaluateDiscount', () => {
  it('allows a small percent discount without approval', () => {
    const decision = evaluateDiscount(
      { kind: 'PERCENT', value: '5', scope: 'LINE', reasonCodeId: 'r1' },
      { netAmount: '100' },
      LIMITS,
    )
    expect(decision.allowed).toBe(true)
    expect(decision.requiresApproval).toBe(false)
    expect(decision.cappedAmount).toBe('5')
  })

  it('requires approval above the configured percent', () => {
    const decision = evaluateDiscount(
      { kind: 'PERCENT', value: '15', scope: 'LINE', reasonCodeId: 'r1' },
      { netAmount: '100' },
      LIMITS,
    )
    expect(decision.allowed).toBe(true)
    expect(decision.requiresApproval).toBe(true)
  })

  it('caps at the configured maximum and reports the violation', () => {
    const decision = evaluateDiscount(
      { kind: 'PERCENT', value: '80', scope: 'LINE', reasonCodeId: 'r1' },
      { netAmount: '100' },
      LIMITS,
    )
    expect(decision.cappedAmount).toBe('30')
    expect(decision.violations).toContain('EXCEEDS_MAX')
  })

  it('uses the sale ceiling for a header discount', () => {
    const decision = evaluateDiscount(
      { kind: 'PERCENT', value: '25', scope: 'SALE', reasonCodeId: 'r1' },
      { netAmount: '100' },
      LIMITS,
    )
    expect(decision.cappedAmount).toBe('20')
  })

  it('converts a fixed amount discount to a percent for the approval check', () => {
    const decision = evaluateDiscount(
      { kind: 'AMOUNT', value: '25', scope: 'LINE', reasonCodeId: 'r1' },
      { netAmount: '100' },
      LIMITS,
    )
    expect(decision.cappedAmount).toBe('25')
    expect(decision.effectivePercent).toBe('25')
    expect(decision.requiresApproval).toBe(true)
  })

  it('never lets a discount exceed the line', () => {
    const decision = evaluateDiscount(
      { kind: 'AMOUNT', value: '500', scope: 'LINE', reasonCodeId: 'r1' },
      { netAmount: '100' },
      { ...LIMITS, maxLinePercent: '100' },
    )
    expect(decision.cappedAmount).toBe('100')
    expect(decision.violations).toContain('NEGATIVE_TOTAL')
  })

  it('blocks a below-cost discount when configuration forbids it', () => {
    const decision = evaluateDiscount(
      { kind: 'PERCENT', value: '30', scope: 'LINE', reasonCodeId: 'r1' },
      { netAmount: '100', costAtSale: '80' },
      LIMITS,
    )
    expect(decision.violations).toContain('BELOW_COST')
    expect(decision.allowed).toBe(false)
  })

  it('permits below-cost when configuration allows it', () => {
    const decision = evaluateDiscount(
      { kind: 'PERCENT', value: '30', scope: 'LINE', reasonCodeId: 'r1' },
      { netAmount: '100', costAtSale: '80' },
      { ...LIMITS, allowBelowCost: true },
    )
    expect(decision.allowed).toBe(true)
  })

  it('requires a reason code when configured', () => {
    const decision = evaluateDiscount(
      { kind: 'PERCENT', value: '5', scope: 'LINE' },
      { netAmount: '100' },
      LIMITS,
    )
    expect(decision.violations).toContain('REASON_REQUIRED')
    expect(decision.allowed).toBe(false)
  })

  it('rejects a negative discount outright', () => {
    const decision = evaluateDiscount(
      { kind: 'AMOUNT', value: '-10', scope: 'LINE', reasonCodeId: 'r1' },
      { netAmount: '100' },
      LIMITS,
    )
    expect(decision.allowed).toBe(false)
    expect(decision.violations).toEqual(['INVALID_VALUE'])
  })
})

describe('distributeSaleDiscount', () => {
  it('allocates pro-rata by line net', () => {
    const shares = distributeSaleDiscount('30.00', [
      { lineId: 'a', netAmount: '100' },
      { lineId: 'b', netAmount: '200' },
    ])
    expect(shares).toEqual([
      { lineId: 'a', amount: '10.00' },
      { lineId: 'b', amount: '20.00' },
    ])
  })

  it('sums exactly to the header discount even when it does not divide evenly', () => {
    const shares = distributeSaleDiscount('10.00', [
      { lineId: 'a', netAmount: '1' },
      { lineId: 'b', netAmount: '1' },
      { lineId: 'c', netAmount: '1' },
    ])
    const total = shares.reduce((acc, share) => acc + Number(share.amount), 0)
    expect(total).toBeCloseTo(10, 10)
  })

  it('returns zeros for a zero discount', () => {
    const shares = distributeSaleDiscount('0', [
      { lineId: 'a', netAmount: '100' },
    ])
    expect(shares).toEqual([{ lineId: 'a', amount: '0.00' }])
  })
})

describe('totalLineDiscount', () => {
  it('sums manual, promotional and allocated header discounts', () => {
    expect(totalLineDiscount('5', '3', '2')).toBe('10')
    expect(totalLineDiscount(null, undefined, '2')).toBe('2')
  })
})

const LOYALTY: LoyaltySettings = {
  pointsPerCurrencyUnit: '1',
  redemptionValuePerPoint: '0.1',
  minRedeemPoints: 100,
  isActive: true,
}

describe('loyalty valuation', () => {
  it('values a redemption within balance and cart', () => {
    const result = valuePointsRedemption(
      500,
      LOYALTY,
      { pointsBalance: 1000, walletBalance: '0' },
      '100',
    )
    expect(result).toEqual({ points: 500, value: '50.00' })
  })

  it('refuses below the configured minimum', () => {
    const result = valuePointsRedemption(
      50,
      LOYALTY,
      { pointsBalance: 1000, walletBalance: '0' },
      '100',
    )
    expect(result.error).toBe('BELOW_MIN')
    expect(result.points).toBe(0)
  })

  it('refuses more points than the customer holds', () => {
    const result = valuePointsRedemption(
      5000,
      LOYALTY,
      { pointsBalance: 1000, walletBalance: '0' },
      '1000',
    )
    expect(result.error).toBe('INSUFFICIENT_POINTS')
  })

  it('caps redemption at the remaining cart value', () => {
    const result = valuePointsRedemption(
      1000,
      LOYALTY,
      { pointsBalance: 1000, walletBalance: '0' },
      '30',
    )
    // 1000 points would be 100.00 but only 30.00 is owed → 300 points.
    expect(result.points).toBe(300)
    expect(result.value).toBe('30.00')
    expect(result.error).toBe('EXCEEDS_CART')
  })

  it('returns zero when loyalty is disabled', () => {
    const result = valuePointsRedemption(
      500,
      { ...LOYALTY, isActive: false },
      { pointsBalance: 1000, walletBalance: '0' },
      '100',
    )
    expect(result.error).toBe('LOYALTY_DISABLED')
  })

  it('computes the maximum redeemable points', () => {
    expect(
      maxRedeemablePoints(
        LOYALTY,
        { pointsBalance: 1000, walletBalance: '0' },
        '30',
      ),
    ).toBe(300)
    expect(
      maxRedeemablePoints(
        LOYALTY,
        { pointsBalance: 50, walletBalance: '0' },
        '1000',
      ),
    ).toBe(0)
  })

  it('projects points earned with a tier multiplier', () => {
    expect(projectPointsEarned('250.75', LOYALTY)).toBe(250)
    expect(projectPointsEarned('100', LOYALTY, '2')).toBe(200)
    expect(projectPointsEarned('100', { ...LOYALTY, isActive: false })).toBe(0)
  })

  it('caps store credit at both the wallet balance and the bill', () => {
    expect(
      valueStoreCredit('100', { pointsBalance: 0, walletBalance: '40' }, '200'),
    ).toEqual({ value: '40.00', capped: true })
    expect(
      valueStoreCredit('100', { pointsBalance: 0, walletBalance: '400' }, '60'),
    ).toEqual({ value: '60.00', capped: true })
    expect(
      valueStoreCredit('20', { pointsBalance: 0, walletBalance: '400' }, '60'),
    ).toEqual({ value: '20.00', capped: false })
  })
})
