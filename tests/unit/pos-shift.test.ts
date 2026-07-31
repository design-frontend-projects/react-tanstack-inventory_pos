import { describe, expect, it } from 'vitest'
import {
  buildShiftSnapshot,
  computeCashPosition,
  computeCountedTotal,
  computeDenominationSubtotal,
  computeDrawerVariance,
  computeMovementsTotal,
  exceedsVarianceThreshold,
  expectedForCount,
  withSubtotals,
} from '#/server/pos/engine/shift-math'

describe('denomination counting', () => {
  it('multiplies denomination by quantity', () => {
    expect(
      computeDenominationSubtotal({ denomination: '200', quantity: 3 }),
    ).toBe('600.00')
    expect(
      computeDenominationSubtotal({ denomination: '0.25', quantity: 7 }),
    ).toBe('1.75')
  })

  it('totals a full drawer', () => {
    const total = computeCountedTotal([
      { denomination: '200', quantity: 5 },
      { denomination: '50', quantity: 4 },
      { denomination: '1', quantity: 13 },
      { denomination: '0.5', quantity: 6 },
    ])
    expect(total).toBe('1216.00')
  })

  it('returns zero for an empty drawer rather than throwing', () => {
    expect(computeCountedTotal([])).toBe('0.00')
  })

  it('attaches subtotals without mutating the input lines', () => {
    const lines = [{ denomination: '100', quantity: 2 }]
    const result = withSubtotals(lines)
    expect(result[0].subtotal).toBe('200.00')
    expect(lines[0]).not.toHaveProperty('subtotal')
  })
})

describe('computeMovementsTotal', () => {
  const movements = [
    { kind: 'OPENING_FLOAT', amount: '500.00' },
    { kind: 'CASH_IN', amount: '120.00' },
    { kind: 'SAFE_DROP', amount: '-300.00' },
    { kind: 'PAID_OUT', amount: '-45.50' },
  ]

  it('excludes the opening float by default', () => {
    // The float is added separately by computeCashPosition; counting it here too
    // is how a drawer ends up looking over by exactly the float.
    expect(computeMovementsTotal(movements)).toBe('-225.50')
  })

  it('can include the float when reporting the raw ledger', () => {
    expect(
      computeMovementsTotal(movements, { includeOpeningFloat: true }),
    ).toBe('274.50')
  })
})

describe('computeCashPosition', () => {
  it('nets change given back out of cash taken', () => {
    const position = computeCashPosition({
      openingFloat: '500.00',
      cashTendered: '1000.00',
      cashChangeGiven: '150.00',
      movements: [],
    })

    expect(position.netCashSales).toBe('850.00')
    expect(position.expectedCash).toBe('1350.00')
  })

  it('applies signed cash movements', () => {
    const position = computeCashPosition({
      openingFloat: '500.00',
      cashTendered: '1000.00',
      cashChangeGiven: '150.00',
      movements: [
        { kind: 'OPENING_FLOAT', amount: '500.00' },
        { kind: 'SAFE_DROP', amount: '-400.00' },
        { kind: 'CASH_IN', amount: '25.00' },
      ],
    })

    expect(position.movementsTotal).toBe('-375.00')
    expect(position.expectedCash).toBe('975.00')
  })
})

describe('computeDrawerVariance', () => {
  it('reports an over drawer as positive and a short drawer as negative', () => {
    expect(computeDrawerVariance('1010.00', '1000.00')).toBe('10.00')
    expect(computeDrawerVariance('990.00', '1000.00')).toBe('-10.00')
    expect(computeDrawerVariance('1000.00', '1000.00')).toBe('0.00')
  })

  it('has no variance to report for a blind count', () => {
    expect(computeDrawerVariance('1000.00', null)).toBeNull()
  })
})

describe('exceedsVarianceThreshold', () => {
  it('compares magnitude, so a short drawer trips the same limit as an over one', () => {
    expect(exceedsVarianceThreshold('-25.00', '10')).toBe(true)
    expect(exceedsVarianceThreshold('25.00', '10')).toBe(true)
    expect(exceedsVarianceThreshold('-5.00', '10')).toBe(false)
  })

  it('treats a zero or missing threshold as no limit configured', () => {
    expect(exceedsVarianceThreshold('999.00', '0')).toBe(false)
    expect(exceedsVarianceThreshold('999.00', null)).toBe(false)
    expect(exceedsVarianceThreshold(null, '10')).toBe(false)
  })
})

describe('expectedForCount', () => {
  it('hides the expected figure from a blind count', () => {
    expect(expectedForCount(true, '1000.00')).toBeNull()
    expect(expectedForCount(false, '1000.00')).toBe('1000.00')
  })
})

describe('buildShiftSnapshot', () => {
  const base = {
    sales: {
      grossSales: '1000.00',
      netSales: '900.00',
      discountTotal: '100.00',
      taxTotal: '126.00',
      serviceChargeTotal: '0.00',
      tipTotal: '0.00',
      roundingTotal: '0.00',
      costTotal: '540.00',
      txnCount: 12,
    },
    refundTotal: '50.00',
    voidTotal: '0.00',
    tenders: [
      { method: 'CASH', amount: '600.00', changeAmount: '40.00', txnCount: 8 },
      { method: 'CARD', amount: '400.00', changeAmount: '0.00', txnCount: 4 },
    ],
    movements: [{ kind: 'SAFE_DROP', amount: '-200.00' }],
    cash: {
      openingFloat: '500.00',
      netCashSales: '560.00',
      movementsTotal: '-200.00',
      expectedCash: '860.00',
    },
  }

  it('derives the variance from the counted cash', () => {
    const snapshot = buildShiftSnapshot({ ...base, countedCash: '855.00' })
    expect(snapshot.variance).toBe('-5.00')
    expect(snapshot.tenders).toHaveLength(2)
  })

  it('reports the full expected figure as missing when nothing was counted', () => {
    const snapshot = buildShiftSnapshot({ ...base, countedCash: null })
    expect(snapshot.variance).toBe('-860.00')
  })

  it('carries the source figures through untouched for the Z report', () => {
    const snapshot = buildShiftSnapshot({ ...base, countedCash: '860.00' })
    expect(snapshot.variance).toBe('0.00')
    expect(snapshot.sales.txnCount).toBe(12)
    expect(snapshot.refundTotal).toBe('50.00')
    expect(snapshot.cash.expectedCash).toBe('860.00')
  })
})
