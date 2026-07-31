import { describe, expect, it } from 'vitest'
import {
  allocateRefundToOriginalTenders,
  assertReturnable,
  computeRefundLineAmounts,
  isFullyRefunded,
  refundShortfall,
  returnableQty,
  shouldRestock,
  sumRefundTotals,
  withinRefundWindow,
} from '#/server/pos/engine/refund-math'
import type { OriginalLine } from '#/server/pos/engine/refund-math'

// A line sold 4 @ 100 with 80 off and 42 tax => customer paid 362.
const line: OriginalLine = {
  id: 'line-1',
  quantity: '4',
  refundedQty: '0',
  unitPrice: '100',
  discount: '80',
  taxAmount: '42',
  lineTotal: '362',
}

describe('returnableQty', () => {
  it('subtracts what has already gone back', () => {
    expect(returnableQty({ ...line, refundedQty: '1.5' })).toBe('2.5000')
  })
})

describe('assertReturnable', () => {
  it('accepts a quantity within what remains', () => {
    expect(assertReturnable(line, '2').ok).toBe(true)
  })

  it('rejects returning more than was sold', () => {
    const result = assertReturnable(line, '5')
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.reason).toContain('returnable')
  })

  it('rejects a second return that would exceed the original quantity', () => {
    expect(assertReturnable({ ...line, refundedQty: '3' }, '2').ok).toBe(false)
  })

  it('rejects zero and negative quantities', () => {
    expect(assertReturnable(line, '0').ok).toBe(false)
    expect(assertReturnable(line, '-1').ok).toBe(false)
  })
})

describe('computeRefundLineAmounts', () => {
  it('refunds the proportional share of discount and tax, not qty x price', () => {
    const half = computeRefundLineAmounts(line, '2')
    // Half of 362, not 2 x 100 — the discount followed the goods back.
    expect(half.lineTotal).toBe('181.00')
    expect(half.discount).toBe('40.00')
    expect(half.taxAmount).toBe('21.00')
  })

  it('refunds the recorded totals exactly on a full return', () => {
    const full = computeRefundLineAmounts(line, '4')
    expect(full.lineTotal).toBe('362.00')
    expect(full.discount).toBe('80.00')
    expect(full.taxAmount).toBe('42.00')
  })

  it('does not divide by zero on a zero-quantity line', () => {
    const zero = computeRefundLineAmounts({ ...line, quantity: '0' }, '0')
    expect(zero.lineTotal).toBe('0.00')
  })
})

describe('sumRefundTotals', () => {
  it('totals a multi-line refund', () => {
    const totals = sumRefundTotals([
      computeRefundLineAmounts(line, '2'),
      computeRefundLineAmounts(
        {
          id: 'line-2',
          quantity: '1',
          refundedQty: '0',
          unitPrice: '50',
          discount: '0',
          taxAmount: '7',
          lineTotal: '57',
        },
        '1',
      ),
    ])

    expect(totals.grandTotal).toBe('238.00')
    expect(totals.discountTotal).toBe('40.00')
    expect(totals.taxTotal).toBe('28.00')
    // Gross before discounts, excluding tax — the same convention the sale
    // document uses, so `subtotal - discount + tax === grandTotal` still holds.
    expect(totals.subtotal).toBe('250.00')
  })

  it('satisfies the sale document identity', () => {
    const totals = sumRefundTotals([computeRefundLineAmounts(line, '4')])
    const identity =
      Number(totals.subtotal) -
      Number(totals.discountTotal) +
      Number(totals.taxTotal)
    expect(identity).toBeCloseTo(Number(totals.grandTotal), 10)
  })
})

describe('allocateRefundToOriginalTenders', () => {
  const payments = [
    { methodCode: 'CARD', kind: 'CARD', amount: '700.00' },
    { methodCode: 'CASH', kind: 'CASH', amount: '300.00' },
  ]

  it('sends money back the way it came, in proportion', () => {
    const allocations = allocateRefundToOriginalTenders(payments, '100.00')
    expect(allocations).toEqual([
      { methodCode: 'CARD', kind: 'CARD', amount: '70.00' },
      { methodCode: 'CASH', kind: 'CASH', amount: '30.00' },
    ])
  })

  it('allocates exactly, with no lost cent on an awkward split', () => {
    const allocations = allocateRefundToOriginalTenders(payments, '0.01')
    const total = allocations.reduce((sum, a) => sum + Number(a.amount), 0)
    expect(total).toBeCloseTo(0.01, 10)
  })

  it('never refunds more than a tender took', () => {
    const allocations = allocateRefundToOriginalTenders(
      [{ methodCode: 'CASH', kind: 'CASH', amount: '50.00' }],
      '80.00',
    )
    expect(allocations).toEqual([
      { methodCode: 'CASH', kind: 'CASH', amount: '50.00' },
    ])
    expect(refundShortfall('80.00', allocations)).toBe('30.00')
  })

  it('respects what an earlier partial refund already returned', () => {
    const allocations = allocateRefundToOriginalTenders(
      [
        {
          methodCode: 'CARD',
          kind: 'CARD',
          amount: '100.00',
          alreadyRefunded: '90.00',
        },
      ],
      '50.00',
    )
    expect(allocations).toEqual([
      { methodCode: 'CARD', kind: 'CARD', amount: '10.00' },
    ])
  })

  it('returns nothing to route when there were no tenders (no-receipt refund)', () => {
    expect(allocateRefundToOriginalTenders([], '25.00')).toEqual([])
    expect(refundShortfall('25.00', [])).toBe('25.00')
  })
})

describe('shouldRestock', () => {
  it('defaults to putting goods back on the shelf', () => {
    expect(shouldRestock({})).toBe(true)
  })

  it('honours an explicit write-off', () => {
    expect(shouldRestock({ requested: false })).toBe(false)
  })
})

describe('isFullyRefunded', () => {
  it('is true only once every line is exhausted', () => {
    expect(isFullyRefunded([{ ...line, refundedQty: '4' }], [])).toBe(true)
    expect(isFullyRefunded([{ ...line, refundedQty: '3' }], [])).toBe(false)
  })

  it('accounts for quantities about to be refunded', () => {
    expect(
      isFullyRefunded(
        [{ ...line, refundedQty: '3' }],
        [{ posSaleLineId: 'line-1', quantity: '1' }],
      ),
    ).toBe(true)
  })
})

describe('withinRefundWindow', () => {
  const sale = new Date('2026-07-01T10:00:00Z')

  it('allows a return inside the window', () => {
    expect(withinRefundWindow(sale, new Date('2026-07-20T10:00:00Z'), 30)).toBe(
      true,
    )
  })

  it('rejects a return past the window', () => {
    expect(withinRefundWindow(sale, new Date('2026-08-15T10:00:00Z'), 30)).toBe(
      false,
    )
  })

  it('treats a zero window as no limit configured', () => {
    expect(withinRefundWindow(sale, new Date('2027-01-01T10:00:00Z'), 0)).toBe(
      true,
    )
  })
})
