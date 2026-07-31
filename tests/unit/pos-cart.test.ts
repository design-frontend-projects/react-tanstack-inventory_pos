import { describe, expect, it } from 'vitest'
import {
  allocateBundlePrice,
  explodeBundle,
  flattenExplosion,
  stockIssuingLines,
} from '#/server/pos/engine/bundle-explosion'
import type { BundleDefinition } from '#/server/pos/engine/bundle-explosion'
import { computeCartTotals } from '#/server/pos/engine/cart-totals'
import type {
  CartPricingContext,
  PosCartLine,
} from '#/server/pos/engine/cart-totals'
import {
  POS_SETTINGS_DEFAULTS,
  discountLimitsFrom,
  resolvePosSettings,
} from '#/server/pos/settings-resolution'
import type { PromotionRule } from '#/server/pricing/promotion-engine'

const NOW = new Date(2026, 6, 25, 12, 0)

const VAT = [
  {
    taxCodeId: 'vat',
    code: 'VAT',
    rate: '14',
    isCompound: false,
    isInclusive: false,
    sequence: 1,
    finTaxCodeId: 'fin-vat',
  },
]

function ctx(overrides: Partial<CartPricingContext> = {}): CartPricingContext {
  return {
    channel: 'POS',
    orderType: 'COUNTER',
    customerId: null,
    warehouseId: 'w1',
    promotionRules: [],
    now: NOW,
    pricesIncludeTax: false,
    taxRoundingLevel: 'LINE',
    roundingMode: 'HALF_UP',
    precision: 2,
    cashRoundingIncrement: '0',
    ...overrides,
  }
}

function line(overrides: Partial<PosCartLine> = {}): PosCartLine {
  return {
    lineId: 'l1',
    productId: 'p1',
    variantId: null,
    categoryId: 'cat1',
    uomId: 'each',
    quantity: '1',
    unitPrice: '100',
    taxComponents: VAT,
    ...overrides,
  }
}

describe('computeCartTotals — composition order', () => {
  it('prices a simple taxed line', () => {
    const cart = computeCartTotals([line()], [], [], ctx())
    expect(cart.totals.subtotal).toBe('100')
    expect(cart.totals.taxTotal).toBe('14')
    expect(cart.totals.grandTotal).toBe('114')
    expect(cart.lines[0].netAmount).toBe('100')
    expect(cart.lines[0].lineTotal).toBe('114')
  })

  it('applies a manual line discount before tax', () => {
    const cart = computeCartTotals(
      [line({ manualDiscount: '10' })],
      [],
      [],
      ctx(),
    )
    expect(cart.totals.discountTotal).toBe('10')
    // Tax is on 90, not 100 — discounting after tax would overstate liability.
    expect(cart.totals.taxTotal).toBe('12.6')
    expect(cart.totals.grandTotal).toBe('102.6')
  })

  it('never lets a line discount exceed the line', () => {
    const cart = computeCartTotals(
      [line({ manualDiscount: '500' })],
      [],
      [],
      ctx(),
    )
    expect(cart.lines[0].manualDiscount).toBe('100')
    expect(cart.lines[0].netAmount).toBe('0')
    expect(cart.totals.grandTotal).toBe('0')
  })

  it('distributes a header discount pro-rata onto the lines', () => {
    const cart = computeCartTotals(
      [
        line({ lineId: 'a', unitPrice: '100' }),
        line({ lineId: 'b', unitPrice: '200' }),
      ],
      [],
      [{ label: 'Manager 10%', amount: '30' }],
      ctx(),
    )
    expect(cart.lines[0].allocatedSaleDiscount).toBe('10')
    expect(cart.lines[1].allocatedSaleDiscount).toBe('20')
    expect(cart.totals.discountTotal).toBe('30')
    // Tax on 270, not 300.
    expect(cart.totals.taxTotal).toBe('37.8')
  })

  it('evaluates promotions against the post-line-discount subtotal', () => {
    const promo: PromotionRule = {
      id: 'promo1',
      name: '10% off',
      kind: 'PERCENT',
      priority: 10,
      stacking: 'STACKABLE',
      conditions: {},
      action: { type: 'PERCENT', value: '10' },
    }
    const cart = computeCartTotals(
      [line({ manualDiscount: '20' })],
      [],
      [],
      ctx({ promotionRules: [promo] }),
    )
    // Line is 100 − 20 = 80. Promo takes 10% of 80 = 8, not 10% of 100.
    expect(cart.promotionApplications[0].discount).toBe('8.00')
    expect(cart.lines[0].promoDiscount).toBe('8')
    expect(cart.lines[0].netAmount).toBe('72')
  })

  it('adds a taxable service charge and an untaxed tip', () => {
    const cart = computeCartTotals(
      [line()],
      [
        {
          kind: 'SERVICE_CHARGE',
          label: 'Service 10%',
          amount: '10',
          isTaxable: true,
          taxComponents: VAT,
        },
        { kind: 'TIP', label: 'Tip', amount: '15', isTaxable: false },
      ],
      [],
      ctx(),
    )
    expect(cart.totals.serviceChargeTotal).toBe('11.4')
    // Tips are never taxed regardless of configuration.
    expect(cart.totals.tipTotal).toBe('15')
    expect(cart.totals.grandTotal).toBe('140.4')
  })

  it('emits a rounding charge when cash rounding is configured', () => {
    const cart = computeCartTotals(
      [line({ unitPrice: '99.99' })],
      [],
      [],
      ctx({ cashRoundingIncrement: '0.05' }),
    )
    // 99.99 + 14% VAT = 113.99 → rounds up to the nearest 0.05 → 114.00.
    expect(cart.roundingAdjustment).toBe('0.01')
    const rounding = cart.charges.find((charge) => charge.kind === 'ROUNDING')
    expect(rounding?.amount).toBe('0.01')
    expect(cart.totals.grandTotal).toBe('114')
    // Divisibility checked in minor units — float modulo on 0.05 is unreliable.
    expect(Math.round(Number(cart.totals.grandTotal) * 100) % 5).toBe(0)
  })

  it('backs the net out of tax-inclusive prices', () => {
    const cart = computeCartTotals(
      [line({ unitPrice: '114' })],
      [],
      [],
      ctx({ pricesIncludeTax: true }),
    )
    expect(Number(cart.lines[0].netAmount)).toBeCloseTo(100, 6)
    expect(Number(cart.totals.taxTotal)).toBeCloseTo(14, 2)
    expect(Number(cart.totals.grandTotal)).toBeCloseTo(114, 2)
  })

  it('computes cost and margin when cost is known', () => {
    const cart = computeCartTotals([line({ costAtSale: '60' })], [], [], ctx())
    expect(cart.costTotal).toBe('60')
    expect(cart.marginTotal).toBe('40')
    expect(cart.lines[0].marginAmount).toBe('40')
  })

  it('leaves margin null when cost is unknown', () => {
    const cart = computeCartTotals([line()], [], [], ctx())
    expect(cart.lines[0].marginAmount).toBeNull()
  })

  it('excludes tax and tips from the loyalty-eligible net', () => {
    const cart = computeCartTotals(
      [line()],
      [{ kind: 'TIP', label: 'Tip', amount: '20' }],
      [],
      ctx(),
    )
    expect(cart.loyaltyEligibleNet).toBe('80')
  })

  it('summarises tax per code for the receipt footer', () => {
    const cart = computeCartTotals(
      [line({ lineId: 'a' }), line({ lineId: 'b', unitPrice: '50' })],
      [],
      [],
      ctx(),
    )
    expect(cart.taxSummary).toHaveLength(1)
    expect(cart.taxSummary[0]).toMatchObject({
      code: 'VAT',
      base: '150',
      amount: '21',
    })
  })

  it('handles an empty cart without throwing', () => {
    const cart = computeCartTotals([], [], [], ctx())
    expect(cart.totals.grandTotal).toBe('0')
    expect(cart.lines).toHaveLength(0)
  })
})

describe('bundle explosion', () => {
  const KIT: BundleDefinition = {
    bundleProductId: 'kit1',
    componentType: 'KIT_STATIC',
    components: [
      {
        componentProductId: 'c1',
        variantId: null,
        quantity: '2',
        uomId: 'each',
        isOptional: false,
        listPrice: '30',
      },
      {
        componentProductId: 'c2',
        variantId: null,
        quantity: '1',
        uomId: 'each',
        isOptional: false,
        listPrice: '50',
      },
    ],
  }

  const PRICED: BundleDefinition = { ...KIT, componentType: 'BUNDLE_PRICED' }

  const saleLine = {
    lineId: 'l1',
    productId: 'kit1',
    variantId: null,
    quantity: '3',
    unitPrice: '100',
    uomId: 'each',
  }

  it('multiplies component quantities by the bundle quantity', () => {
    const result = explodeBundle(saleLine, KIT)
    expect(result.components.map((component) => component.quantity)).toEqual([
      '6',
      '3',
    ])
  })

  it('keeps the price on the parent for a static kit', () => {
    const result = explodeBundle(saleLine, KIT)
    expect(result.parent.unitPrice).toBe('100')
    expect(result.parent.lineNet).toBe('300')
    expect(
      result.components.every((component) => component.lineNet === '0'),
    ).toBe(true)
  })

  it('allocates the price across components for a priced bundle', () => {
    const result = explodeBundle(saleLine, PRICED)
    expect(result.parent.lineNet).toBe('0')
    const total = result.components.reduce(
      (acc, component) => acc + Number(component.lineNet),
      0,
    )
    // 3 × 100 = 300, split by list value: c1 = 2×30 = 60, c2 = 1×50 = 50.
    expect(total).toBeCloseTo(300, 10)
    expect(Number(result.components[0].lineNet)).toBeCloseTo(163.64, 2)
    expect(Number(result.components[1].lineNet)).toBeCloseTo(136.36, 2)
  })

  it('never issues stock for the bundle parent', () => {
    const lines = flattenExplosion(explodeBundle(saleLine, KIT))
    const issuing = stockIssuingLines(lines)
    expect(issuing.map((entry) => entry.productId)).toEqual(['c1', 'c2'])
    expect(issuing.some((entry) => entry.productId === 'kit1')).toBe(false)
  })

  it('splits evenly when no component carries a list price', () => {
    const allocation = allocateBundlePrice('100', [
      {
        componentProductId: 'a',
        variantId: null,
        quantity: '1',
        uomId: 'each',
        isOptional: false,
        listPrice: null,
      },
      {
        componentProductId: 'b',
        variantId: null,
        quantity: '1',
        uomId: 'each',
        isOptional: false,
        listPrice: null,
      },
    ])
    expect(allocation).toEqual([
      { componentProductId: 'a', amount: '50.00' },
      { componentProductId: 'b', amount: '50.00' },
    ])
  })

  it('excludes optional components from the price allocation', () => {
    const allocation = allocateBundlePrice('100', [
      {
        componentProductId: 'a',
        variantId: null,
        quantity: '1',
        uomId: 'each',
        isOptional: false,
        listPrice: '50',
      },
      {
        componentProductId: 'b',
        variantId: null,
        quantity: '1',
        uomId: 'each',
        isOptional: true,
        listPrice: '50',
      },
    ])
    expect(allocation).toEqual([{ componentProductId: 'a', amount: '100.00' }])
  })
})

describe('settings resolution', () => {
  it('returns conservative defaults for an unconfigured tenant', () => {
    const settings = resolvePosSettings(null, null)
    expect(settings.allowNegativeSale).toBe(false)
    expect(settings.allowPriceOverride).toBe(false)
    expect(settings.offlineTenderCodes).toEqual(['CASH'])
    expect(settings.offlinePinCacheEnabled).toBe(false)
  })

  it('layers tenant settings over the defaults', () => {
    const settings = resolvePosSettings(
      { tipEnabled: true, currencyCode: 'USD' },
      null,
    )
    expect(settings.tipEnabled).toBe(true)
    expect(settings.currencyCode).toBe('USD')
    expect(settings.roundingMode).toBe(POS_SETTINGS_DEFAULTS.roundingMode)
  })

  it('applies whitelisted register overrides', () => {
    const settings = resolvePosSettings(
      { currencyCode: 'EGP' },
      { currencyCode: 'USD', cashRoundingIncrement: '0.25' },
    )
    expect(settings.currencyCode).toBe('USD')
    expect(settings.cashRoundingIncrement).toBe('0.25')
  })

  it('ignores overrides outside the whitelist — a register cannot grant itself rights', () => {
    const settings = resolvePosSettings(
      { allowPriceOverride: false },
      { allowPriceOverride: true, allowNegativeSale: true },
    )
    expect(settings.allowPriceOverride).toBe(false)
    expect(settings.allowNegativeSale).toBe(false)
  })

  it('ignores overrides whose runtime type does not match', () => {
    const settings = resolvePosSettings(null, {
      tipEnabled: 'yes',
      denominations: '10',
    })
    expect(settings.tipEnabled).toBe(false)
    expect(settings.denominations).toEqual(POS_SETTINGS_DEFAULTS.denominations)
  })

  it('projects discount limits in the engine shape', () => {
    const limits = discountLimitsFrom(resolvePosSettings(null, null))
    expect(limits.maxLinePercent).toBe('100')
    expect(limits.reasonRequired).toBe(true)
  })
})
