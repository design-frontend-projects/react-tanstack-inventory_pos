import { describe, expect, it } from 'vitest'
import {
  computeOrderTax,
  dedupeByBranchPrecedence,
  resolveTaxComponents,
} from '#/server/restaurant/orders/order-tax'
import type { OrderTaxConfigRow } from '#/server/restaurant/orders/order-tax'
import { computeOrderTotals } from '#/server/restaurant/orders/order-totals'

function config(overrides: Partial<OrderTaxConfigRow>): OrderTaxConfigRow {
  return {
    id: overrides.id ?? 'tax-1',
    code: overrides.code ?? 'VAT',
    name: overrides.name ?? 'VAT',
    rate: overrides.rate ?? '14',
    isInclusive: overrides.isInclusive ?? false,
    isCompound: overrides.isCompound ?? false,
    sequence: overrides.sequence ?? 0,
    appliesTo: overrides.appliesTo ?? 'LINE',
    branchId: overrides.branchId ?? null,
  }
}

describe('branch precedence', () => {
  it('lets a branch-specific config override the tenant-wide one on the same code', () => {
    const rows = [
      config({ id: 'tenant', rate: '14', branchId: null }),
      config({ id: 'branch', rate: '10', branchId: 'branch-1' }),
    ]
    const deduped = dedupeByBranchPrecedence(rows)
    expect(deduped).toHaveLength(1)
    expect(deduped[0].id).toBe('branch')
  })

  it('keeps distinct codes side by side', () => {
    const rows = [
      config({ id: 'vat', code: 'VAT' }),
      config({ id: 'svc', code: 'SVC_TAX', appliesTo: 'SERVICE_CHARGE' }),
    ]
    expect(dedupeByBranchPrecedence(rows)).toHaveLength(2)
    expect(resolveTaxComponents(rows, ['LINE', 'ORDER'])).toHaveLength(1)
    expect(resolveTaxComponents(rows, ['SERVICE_CHARGE'])).toHaveLength(1)
  })
})

describe('exclusive line tax', () => {
  it('adds tax on top of the discounted net', () => {
    const result = computeOrderTax({
      lines: [{ lineId: 'l1', amount: '100' }],
      charges: [],
      orderDiscountTotal: '20',
      taxConfigs: [config({ rate: '10' })],
    })
    // Tax on 80 (100 − 20 order discount), not on 100.
    expect(result.lines[0].lineTax).toBe('8')
    expect(result.lines[0].exclusiveTax).toBe('8')
    expect(result.lines[0].lineTotal).toBe('88')
    expect(result.includedTax).toBe('0')
  })

  it('is inert when no tax is configured', () => {
    const result = computeOrderTax({
      lines: [{ lineId: 'l1', amount: '100' }],
      charges: [],
      orderDiscountTotal: '0',
      taxConfigs: [],
    })
    expect(result.lines[0].lineTax).toBe('0')
    expect(result.lines[0].lineTotal).toBe('100')
    expect(result.summary).toHaveLength(0)
  })
})

describe('inclusive tax', () => {
  it('extracts tax from the menu price without inflating the total', () => {
    const result = computeOrderTax({
      lines: [{ lineId: 'l1', amount: '114' }],
      charges: [],
      orderDiscountTotal: '0',
      taxConfigs: [config({ rate: '14', isInclusive: true })],
    })
    // 114 gross = 100 net + 14 tax; nothing added on top.
    expect(Number(result.lines[0].lineTax)).toBeCloseTo(14, 2)
    expect(result.lines[0].exclusiveTax).toBe('0')
    expect(Number(result.lines[0].lineTotal)).toBeCloseTo(114, 2)
    expect(Number(result.includedTax)).toBeCloseTo(14, 2)
  })

  it('never double-counts when fed through computeOrderTotals', () => {
    const tax = computeOrderTax({
      lines: [{ lineId: 'l1', amount: '114' }],
      charges: [],
      orderDiscountTotal: '0',
      taxConfigs: [config({ rate: '14', isInclusive: true })],
    })
    const totals = computeOrderTotals(
      [
        {
          quantity: '1',
          unitPrice: '114',
          lineDiscount: '0',
          lineTax: tax.lines[0].exclusiveTax, // '0' — inclusive rides in options
          modifiersTotal: '0',
        },
      ],
      [],
      [],
      { includedTax: tax.includedTax },
    )
    // Grand total is still the menu price; tax is reported, not added.
    expect(Number(totals.grandTotal)).toBeCloseTo(114, 2)
    expect(Number(totals.taxTotal)).toBeCloseTo(14, 2)
  })
})

describe('charge tax', () => {
  it('taxes taxable service charges with SERVICE_CHARGE configs only', () => {
    const result = computeOrderTax({
      lines: [{ lineId: 'l1', amount: '100' }],
      charges: [
        {
          chargeId: 'c1',
          kind: 'SERVICE_CHARGE',
          amount: '10',
          isTaxable: true,
        },
        { chargeId: 'c2', kind: 'TIP', amount: '5', isTaxable: true },
      ],
      orderDiscountTotal: '0',
      taxConfigs: [
        config({ id: 'line', code: 'VAT', rate: '10', appliesTo: 'LINE' }),
        config({
          id: 'svc',
          code: 'SVC',
          rate: '10',
          appliesTo: 'SERVICE_CHARGE',
        }),
      ],
    })
    // 10% of the 10.00 service charge; the tip is never taxed.
    expect(result.chargeExclusiveTax).toBe('1')
    // Line tax stays on the line bucket.
    expect(result.lines[0].lineTax).toBe('10')
  })

  it('skips non-taxable charges entirely', () => {
    const result = computeOrderTax({
      lines: [],
      charges: [
        {
          chargeId: 'c1',
          kind: 'DELIVERY_FEE',
          amount: '15',
          isTaxable: false,
        },
      ],
      orderDiscountTotal: '0',
      taxConfigs: [config({ appliesTo: 'DELIVERY', rate: '10' })],
    })
    expect(result.chargeExclusiveTax).toBe('0')
  })

  it('taxes the delivery fee with DELIVERY configs', () => {
    const result = computeOrderTax({
      lines: [],
      charges: [
        { chargeId: 'c1', kind: 'DELIVERY_FEE', amount: '20', isTaxable: true },
      ],
      orderDiscountTotal: '0',
      taxConfigs: [config({ appliesTo: 'DELIVERY', rate: '5' })],
    })
    expect(result.chargeExclusiveTax).toBe('1')
  })
})

describe('ORDER-level configs and pro-rata discounts', () => {
  it('levies ORDER configs per line and the parts reconcile with the sum', () => {
    const result = computeOrderTax({
      lines: [
        { lineId: 'l1', amount: '60' },
        { lineId: 'l2', amount: '40' },
      ],
      charges: [],
      orderDiscountTotal: '10',
      taxConfigs: [config({ appliesTo: 'ORDER', rate: '10' })],
    })
    const taxSum = result.lines.reduce(
      (sum, line) => sum + Number(line.lineTax),
      0,
    )
    // Tax on 90 (100 − 10) at 10%.
    expect(taxSum).toBeCloseTo(9, 2)
    // The discount was spread by weight: 6 against l1, 4 against l2.
    expect(Number(result.lines[0].lineTax)).toBeCloseTo(5.4, 2)
    expect(Number(result.lines[1].lineTax)).toBeCloseTo(3.6, 2)
  })
})

describe('summary', () => {
  it('rolls components up per tax code', () => {
    const result = computeOrderTax({
      lines: [
        { lineId: 'l1', amount: '50' },
        { lineId: 'l2', amount: '50' },
      ],
      charges: [],
      orderDiscountTotal: '0',
      taxConfigs: [config({ rate: '10' })],
    })
    expect(result.summary).toHaveLength(1)
    expect(Number(result.summary[0].amount)).toBeCloseTo(10, 2)
    expect(Number(result.summary[0].base)).toBeCloseTo(100, 2)
  })
})

describe('computeOrderTotals backward compatibility', () => {
  it('is byte-identical with and without the options argument', () => {
    const items = [
      {
        quantity: '2',
        unitPrice: '10',
        lineDiscount: '1',
        lineTax: '2',
        modifiersTotal: '3',
      },
    ]
    const charges = [{ kind: 'TIP' as const, amount: '5' }]
    const discounts = [{ amount: '2' }]
    expect(computeOrderTotals(items, charges, discounts)).toEqual(
      computeOrderTotals(items, charges, discounts, {}),
    )
  })

  it('adds additionalTax to both tax and grand totals, includedTax to tax only', () => {
    const base = computeOrderTotals(
      [{ quantity: '1', unitPrice: '100' }],
      [],
      [],
    )
    const withOptions = computeOrderTotals(
      [{ quantity: '1', unitPrice: '100' }],
      [],
      [],
      { additionalTax: '2', includedTax: '5' },
    )
    expect(Number(withOptions.grandTotal)).toBe(Number(base.grandTotal) + 2)
    expect(Number(withOptions.taxTotal)).toBe(Number(base.taxTotal) + 7)
  })
})
