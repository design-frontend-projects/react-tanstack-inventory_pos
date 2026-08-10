import { describe, expect, it } from 'vitest'
import {
  allocateRefundToOriginalTenders,
  assertReturnable,
  computeRefundLineAmounts,
  isFullyRefunded,
  returnableQty,
  sumRefundTotals,
} from '#/server/pos/engine/refund-math'
import type { OriginalLine } from '#/server/pos/engine/refund-math'

// The restaurant refund service maps ResOrderItem 1:1 onto refund-math's
// OriginalLine (quantity/refundedQty/unitPrice/lineDiscount/lineTax/lineTotal).
// These cases pin the behaviours the captain terminal depends on.

function line(overrides: Partial<OriginalLine> = {}): OriginalLine {
  return {
    id: 'item-1',
    quantity: '4',
    refundedQty: '0',
    unitPrice: '10',
    discount: '4',
    taxAmount: '3.6',
    lineTotal: '39.6', // 40 − 4 + 3.6
    ...overrides,
  }
}

describe('proportional refunds on restaurant lines', () => {
  it('refunds exactly half of what was paid on a half return', () => {
    const amounts = computeRefundLineAmounts(line(), '2')
    expect(amounts.lineTotal).toBe('19.80')
    expect(amounts.discount).toBe('2.00')
    expect(amounts.taxAmount).toBe('1.80')
  })

  it('refunds the recorded totals verbatim on a full return (no ratio drift)', () => {
    const amounts = computeRefundLineAmounts(line(), '4')
    expect(amounts.lineTotal).toBe('39.60')
    expect(amounts.taxAmount).toBe('3.60')
  })

  it('caps a second refund through refundedQty', () => {
    const partiallyRefunded = line({ refundedQty: '3' })
    expect(returnableQty(partiallyRefunded)).toBe('1.0000')
    expect(assertReturnable(partiallyRefunded, '2').ok).toBe(false)
    expect(assertReturnable(partiallyRefunded, '1').ok).toBe(true)
    expect(assertReturnable(partiallyRefunded, '0').ok).toBe(false)
  })
})

describe('refund header totals', () => {
  it('satisfies the subtotal identity the order document uses', () => {
    const amounts = [computeRefundLineAmounts(line(), '2')]
    const totals = sumRefundTotals(amounts)
    // subtotal = grand − tax + discount
    expect(Number(totals.subtotal)).toBeCloseTo(
      Number(totals.grandTotal) -
        Number(totals.taxTotal) +
        Number(totals.discountTotal),
      2,
    )
  })
})

describe('tender reversal', () => {
  it('routes money back pro-rata across the original tenders', () => {
    const allocations = allocateRefundToOriginalTenders(
      [
        { methodCode: 'CARD', kind: 'CARD', amount: '70' },
        { methodCode: 'CASH', kind: 'CASH', amount: '30' },
      ],
      '50',
    )
    expect(allocations).toHaveLength(2)
    expect(allocations.find((a) => a.methodCode === 'CARD')?.amount).toBe(
      '35.00',
    )
    expect(allocations.find((a) => a.methodCode === 'CASH')?.amount).toBe(
      '15.00',
    )
  })

  it('respects headroom already refunded on a tender', () => {
    const allocations = allocateRefundToOriginalTenders(
      [
        {
          methodCode: 'CARD',
          kind: 'CARD',
          amount: '50',
          alreadyRefunded: '50',
        },
      ],
      '10',
    )
    expect(allocations).toHaveLength(0)
  })
})

describe('full-vs-partial status decision', () => {
  it('reports fully refunded only when every unit is covered', () => {
    const lines = [
      line({ id: 'a' }),
      line({ id: 'b', quantity: '1', refundedQty: '0' }),
    ]
    expect(
      isFullyRefunded(lines, [
        { posSaleLineId: 'a', quantity: '4' },
        { posSaleLineId: 'b', quantity: '1' },
      ]),
    ).toBe(true)
    expect(
      isFullyRefunded(lines, [{ posSaleLineId: 'a', quantity: '4' }]),
    ).toBe(false)
  })

  it('counts prior refunds toward completeness', () => {
    const lines = [line({ refundedQty: '3' })]
    expect(
      isFullyRefunded(lines, [{ posSaleLineId: 'item-1', quantity: '1' }]),
    ).toBe(true)
  })
})
