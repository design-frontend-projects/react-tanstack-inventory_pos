import { describe, expect, it } from 'vitest'
import {
  bucketByDay,
  bucketByHour,
  groupSalesBy,
  isRefund,
  isRevenueSale,
  rollupSales,
  tenderMix,
  topProducts,
} from '#/server/pos/engine/report-folds'
import type { SaleFact } from '#/server/pos/engine/report-folds'

function sale(overrides: Partial<SaleFact> = {}): SaleFact {
  return {
    id: 'sale-1',
    saleKind: 'SALE',
    status: 'COMPLETED',
    saleDate: new Date('2026-07-28T09:30:00.000Z'),
    cashierProfileId: 'cashier-a',
    posRegisterId: 'register-1',
    subtotal: '1000.00',
    discountTotal: '100.00',
    taxTotal: '126.00',
    grandTotal: '1026.00',
    costTotal: '600.00',
    ...overrides,
  }
}

describe('sale classification', () => {
  it('counts completed and partially refunded sales as revenue', () => {
    expect(isRevenueSale(sale())).toBe(true)
    expect(isRevenueSale(sale({ status: 'PARTIALLY_REFUNDED' }))).toBe(true)
  })

  it('excludes voided sales, quotes and parked carts', () => {
    expect(isRevenueSale(sale({ status: 'VOIDED' }))).toBe(false)
    expect(isRevenueSale(sale({ saleKind: 'QUOTE', status: 'OPEN' }))).toBe(
      false,
    )
    expect(isRevenueSale(sale({ status: 'PARKED' }))).toBe(false)
  })

  it('treats a RETURN document as a refund, never as a sale', () => {
    const refund = sale({ saleKind: 'RETURN', id: 'refund-1' })
    expect(isRevenueSale(refund)).toBe(false)
    expect(isRefund(refund)).toBe(true)
  })
})

describe('rollupSales', () => {
  it('nets refunds out of takings instead of counting them as sales', () => {
    const rollup = rollupSales([
      sale(),
      sale({ id: 'refund-1', saleKind: 'RETURN', grandTotal: '226.00' }),
    ])

    expect(rollup.txnCount).toBe(1)
    expect(rollup.refundCount).toBe(1)
    expect(rollup.refundTotal).toBe('226.00')
    expect(rollup.netSales).toBe('800.00')
    // Gross is the pre-discount sale figure and ignores the refund entirely.
    expect(rollup.grossSales).toBe('1000.00')
  })

  it('computes margin net of tax and cost', () => {
    const rollup = rollupSales([sale()])
    // 1026 grand - 126 tax - 600 cost
    expect(rollup.marginTotal).toBe('300.00')
  })

  it('reports the average basket over sales only', () => {
    const rollup = rollupSales([
      sale({ id: 'a', grandTotal: '100.00' }),
      sale({ id: 'b', grandTotal: '300.00' }),
      sale({ id: 'r', saleKind: 'RETURN', grandTotal: '50.00' }),
    ])
    expect(rollup.averageBasket).toBe('200.00')
  })

  it('does not divide by zero on a day with no sales', () => {
    const rollup = rollupSales([])
    expect(rollup.averageBasket).toBe('0.00')
    expect(rollup.netSales).toBe('0.00')
  })
})

describe('bucketByHour', () => {
  it('returns all 24 buckets so the chart shows the quiet hours', () => {
    const buckets = bucketByHour([sale()])
    expect(buckets).toHaveLength(24)
    expect(buckets[9]).toEqual({ hour: 9, amount: '1026.00', txnCount: 1 })
    expect(buckets[3]).toEqual({ hour: 3, amount: '0.00', txnCount: 0 })
  })

  it('shifts into the store timezone', () => {
    // +120 minutes moves 09:30Z into the 11:00 bucket.
    const buckets = bucketByHour([sale()], 120)
    expect(buckets[11].txnCount).toBe(1)
    expect(buckets[9].txnCount).toBe(0)
  })

  it('ignores refunds and voids', () => {
    const buckets = bucketByHour([
      sale({ saleKind: 'RETURN' }),
      sale({ status: 'VOIDED' }),
    ])
    expect(buckets.every((bucket) => bucket.txnCount === 0)).toBe(true)
  })
})

describe('bucketByDay', () => {
  it('groups by calendar day, sorted ascending', () => {
    const buckets = bucketByDay([
      sale({
        id: 'b',
        saleDate: new Date('2026-07-29T10:00:00Z'),
        grandTotal: '50.00',
      }),
      sale({
        id: 'a',
        saleDate: new Date('2026-07-28T10:00:00Z'),
        grandTotal: '20.00',
      }),
      sale({
        id: 'c',
        saleDate: new Date('2026-07-28T18:00:00Z'),
        grandTotal: '30.00',
      }),
    ])

    expect(buckets).toEqual([
      { date: '2026-07-28', amount: '50.00', txnCount: 2 },
      { date: '2026-07-29', amount: '50.00', txnCount: 1 },
    ])
  })
})

describe('groupSalesBy', () => {
  it('ranks groups by takings and resolves labels', () => {
    const grouped = groupSalesBy(
      [
        sale({ id: 'a', posRegisterId: 'r1', grandTotal: '100.00' }),
        sale({ id: 'b', posRegisterId: 'r2', grandTotal: '300.00' }),
      ],
      (fact) => fact.posRegisterId,
      { r1: 'Front till', r2: 'Kiosk' },
    )

    expect(grouped[0]).toEqual({
      key: 'r2',
      label: 'Kiosk',
      amount: '300.00',
      txnCount: 1,
    })
  })

  it('buckets missing keys rather than dropping the money', () => {
    const grouped = groupSalesBy(
      [sale({ posRegisterId: null })],
      (f) => f.posRegisterId,
    )
    expect(grouped[0].key).toBe('unassigned')
  })
})

describe('topProducts', () => {
  it('aggregates by product and ranks by value', () => {
    const ranked = topProducts([
      { productId: 'p1', name: 'Espresso', quantity: '2', lineTotal: '70.00' },
      { productId: 'p2', name: 'Beans', quantity: '1', lineTotal: '250.00' },
      { productId: 'p1', name: 'Espresso', quantity: '3', lineTotal: '105.00' },
    ])

    // Ranked by value, so the single 250.00 bag of beans outsells five coffees.
    expect(ranked[0]).toEqual({
      productId: 'p2',
      name: 'Beans',
      quantity: '1.000',
      amount: '250.00',
    })
    // The two Espresso lines are folded into one row.
    expect(ranked[1]).toEqual({
      productId: 'p1',
      name: 'Espresso',
      quantity: '5.000',
      amount: '175.00',
    })
    expect(ranked).toHaveLength(2)
  })

  it('honours the limit', () => {
    const lines = Array.from({ length: 15 }, (_, index) => ({
      productId: `p${index}`,
      name: `Product ${index}`,
      quantity: '1',
      lineTotal: String(index),
    }))
    expect(topProducts(lines, 5)).toHaveLength(5)
  })
})

describe('tenderMix', () => {
  it('reports each tender share of the total', () => {
    const mix = tenderMix([
      { method: 'CASH', amount: '250.00', txnCount: 5 },
      { method: 'CARD', amount: '750.00', txnCount: 3 },
    ])

    expect(mix[0]).toEqual({
      method: 'CARD',
      amount: '750.00',
      txnCount: 3,
      share: '75.00',
    })
  })

  it('does not divide by zero when nothing was taken', () => {
    const mix = tenderMix([{ method: 'CASH', amount: '0', txnCount: 0 }])
    expect(mix[0].share).toBe('0.00')
  })
})
