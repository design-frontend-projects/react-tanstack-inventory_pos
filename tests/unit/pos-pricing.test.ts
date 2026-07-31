import { describe, expect, it } from 'vitest'
import {
  allocateProRata,
  cashRoundingAdjustment,
  distributeRemainder,
  roundMoney,
  roundToIncrement,
} from '#/server/pricing/rounding'
import {
  listQuantityBreaks,
  rankPriceList,
  resolveRetailPrice,
} from '#/server/pricing/price-resolver'
import type {
  RetailPriceContext,
  RetailPriceRule,
} from '#/server/pricing/price-resolver'

const NOW = new Date(2026, 6, 25, 12, 0)

function rule(overrides: Partial<RetailPriceRule>): RetailPriceRule {
  return {
    id: 'r1',
    priceListId: 'default-list',
    productId: 'p1',
    variantId: null,
    uomId: 'each',
    minQty: '1',
    unitPrice: '100',
    taxIncluded: false,
    validFrom: null,
    validTo: null,
    ...overrides,
  }
}

function ctx(overrides: Partial<RetailPriceContext> = {}): RetailPriceContext {
  return {
    productId: 'p1',
    variantId: null,
    uomId: 'each',
    quantity: '1',
    customerPriceListId: null,
    customerGroupPriceListId: null,
    registerPriceListId: null,
    defaultPriceListId: 'default-list',
    now: NOW,
    ...overrides,
  }
}

describe('rounding', () => {
  it('rounds money half-up to the given precision', () => {
    expect(roundMoney('10.005', 2, 'HALF_UP')).toBe('10.01')
    expect(roundMoney('10.004', 2, 'HALF_UP')).toBe('10.00')
    expect(roundMoney('10.005', 2, 'DOWN')).toBe('10.00')
  })

  it('rounds to a cash increment', () => {
    expect(roundToIncrement('10.03', '0.05')).toBe('10.05')
    expect(roundToIncrement('10.02', '0.05')).toBe('10')
    // A zero increment disables cash rounding entirely.
    expect(roundToIncrement('10.03', '0')).toBe('10.03')
  })

  it('reports the signed cash rounding adjustment', () => {
    expect(cashRoundingAdjustment('10.03', '0.05')).toBe('0.02')
    expect(cashRoundingAdjustment('10.02', '0.05')).toBe('-0.02')
    expect(cashRoundingAdjustment('10.00', '0.05')).toBe('0')
  })

  it('distributes a remainder so the parts sum exactly to the total', () => {
    const shares = distributeRemainder('10.00', [
      { key: 'a', weight: '1' },
      { key: 'b', weight: '1' },
      { key: 'c', weight: '1' },
    ])
    expect(shares.map((share) => share.amount).sort()).toEqual([
      '3.33',
      '3.33',
      '3.34',
    ])
    const total = shares.reduce((acc, share) => acc + Number(share.amount), 0)
    expect(total).toBeCloseTo(10, 10)
  })

  it('distributes proportionally to weight', () => {
    const shares = allocateProRata('30.00', [
      { lineId: 'a', netAmount: '100' },
      { lineId: 'b', netAmount: '200' },
    ])
    expect(shares).toEqual([
      { lineId: 'a', amount: '10.00' },
      { lineId: 'b', amount: '20.00' },
    ])
  })

  it('splits evenly rather than stranding money when all weights are zero', () => {
    const shares = distributeRemainder('9.00', [
      { key: 'a', weight: '0' },
      { key: 'b', weight: '0' },
    ])
    expect(shares).toEqual([
      { key: 'a', amount: '4.50' },
      { key: 'b', amount: '4.50' },
    ])
  })

  it('handles a negative total (a refund allocation)', () => {
    const shares = distributeRemainder('-10.00', [
      { key: 'a', weight: '1' },
      { key: 'b', weight: '1' },
    ])
    const total = shares.reduce((acc, share) => acc + Number(share.amount), 0)
    expect(total).toBeCloseTo(-10, 10)
  })
})

describe('price list ranking', () => {
  it('ranks customer over group over register over default', () => {
    const context = ctx({
      customerPriceListId: 'cust',
      customerGroupPriceListId: 'grp',
      registerPriceListId: 'reg',
      defaultPriceListId: 'def',
    })
    expect(rankPriceList('cust', context)).toBeGreaterThan(
      rankPriceList('grp', context),
    )
    expect(rankPriceList('grp', context)).toBeGreaterThan(
      rankPriceList('reg', context),
    )
    expect(rankPriceList('reg', context)).toBeGreaterThan(
      rankPriceList('def', context),
    )
    expect(rankPriceList('other', context)).toBe(0)
  })
})

describe('resolveRetailPrice', () => {
  it('falls back to the product default price when no rule matches', () => {
    const result = resolveRetailPrice('75.50', [], ctx())
    expect(result).toEqual({
      unitPrice: '75.5',
      taxIncluded: false,
      priceListId: null,
      appliedRuleId: null,
      source: 'PRODUCT_DEFAULT',
    })
  })

  it('prefers the customer price list over the default', () => {
    const result = resolveRetailPrice(
      '100',
      [
        rule({ id: 'def', priceListId: 'default-list', unitPrice: '90' }),
        rule({ id: 'cust', priceListId: 'cust-list', unitPrice: '80' }),
      ],
      ctx({ customerPriceListId: 'cust-list' }),
    )
    expect(result.appliedRuleId).toBe('cust')
    expect(result.unitPrice).toBe('80')
    expect(result.source).toBe('PRICE_LIST')
  })

  it('applies the highest qualifying quantity break', () => {
    const rules = [
      rule({ id: 'tier1', minQty: '1', unitPrice: '100' }),
      rule({ id: 'tier10', minQty: '10', unitPrice: '90' }),
      rule({ id: 'tier50', minQty: '50', unitPrice: '80' }),
    ]
    expect(
      resolveRetailPrice('100', rules, ctx({ quantity: '5' })).unitPrice,
    ).toBe('100')
    expect(
      resolveRetailPrice('100', rules, ctx({ quantity: '10' })).unitPrice,
    ).toBe('90')
    expect(
      resolveRetailPrice('100', rules, ctx({ quantity: '999' })).unitPrice,
    ).toBe('80')
  })

  it('prefers a variant-specific price over the product wildcard', () => {
    const result = resolveRetailPrice(
      '100',
      [
        rule({ id: 'wildcard', variantId: null, unitPrice: '90' }),
        rule({ id: 'variant', variantId: 'v1', unitPrice: '95' }),
      ],
      ctx({ variantId: 'v1' }),
    )
    expect(result.appliedRuleId).toBe('variant')
  })

  it('ignores rules outside their validity window', () => {
    const expired = rule({
      id: 'expired',
      unitPrice: '50',
      validTo: new Date(2026, 5, 1),
    })
    const future = rule({
      id: 'future',
      unitPrice: '40',
      validFrom: new Date(2027, 0, 1),
    })
    const result = resolveRetailPrice('100', [expired, future], ctx())
    expect(result.source).toBe('PRODUCT_DEFAULT')
  })

  it('ignores rules for a different uom', () => {
    const result = resolveRetailPrice(
      '100',
      [rule({ id: 'box', uomId: 'box', unitPrice: '500' })],
      ctx({ uomId: 'each' }),
    )
    expect(result.source).toBe('PRODUCT_DEFAULT')
  })

  it('carries the tax-inclusive flag from the winning rule', () => {
    const result = resolveRetailPrice(
      '100',
      [rule({ id: 'inc', unitPrice: '114', taxIncluded: true })],
      ctx(),
    )
    expect(result.taxIncluded).toBe(true)
  })

  it('lists the quantity breaks of the winning list only', () => {
    const breaks = listQuantityBreaks(
      [
        rule({
          id: 'a',
          priceListId: 'cust-list',
          minQty: '1',
          unitPrice: '90',
        }),
        rule({
          id: 'b',
          priceListId: 'cust-list',
          minQty: '10',
          unitPrice: '80',
        }),
        rule({
          id: 'c',
          priceListId: 'default-list',
          minQty: '1',
          unitPrice: '100',
        }),
      ],
      ctx({ customerPriceListId: 'cust-list' }),
    )
    expect(breaks).toEqual([
      { minQty: '1', unitPrice: '90' },
      { minQty: '10', unitPrice: '80' },
    ])
  })
})
