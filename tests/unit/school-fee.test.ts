import { describe, expect, it } from 'vitest'
import {
  applyDiscounts,
  bucketAging,
  buildInstallmentPlan,
  buildInvoice,
  computePenalty,
  reductionFor,
  resolvePaymentStatus,
  round2,
} from '#/server/school/fee-engine'
import type {
  DiscountSpec,
  FeeLineSpec,
  ScholarshipSpec,
} from '#/server/school/fee-engine'

// Fee engine: discount/scholarship application, invoice totals, installment
// schedules, late-fee pricing, payment status, and aging buckets.

const TUITION = 'cat-tuition'
const BOOKS = 'cat-books'

const lines: Array<FeeLineSpec> = [
  { feeCategoryId: TUITION, description: 'Tuition', amount: 1000 },
  { feeCategoryId: BOOKS, description: 'Books', amount: 200 },
]

function discount(overrides: Partial<DiscountSpec> = {}): DiscountSpec {
  return {
    id: 'd1',
    code: 'SIB10',
    name: 'Sibling 10%',
    valueType: 'percentage',
    valueAmount: 10,
    maxAmount: null,
    appliesToCategoryId: null,
    priority: 0,
    isStackable: false,
    ...overrides,
  }
}

describe('reductionFor', () => {
  it('computes percentage and fixed reductions', () => {
    expect(reductionFor(1000, 'percentage', 10, null)).toBe(100)
    expect(reductionFor(1000, 'fixed', 250, null)).toBe(250)
  })

  it('caps a percentage reduction at maxAmount', () => {
    expect(reductionFor(1000, 'percentage', 50, 120)).toBe(120)
  })

  it('never reduces more than the base amount', () => {
    expect(reductionFor(80, 'fixed', 500, null)).toBe(80)
  })

  it('never returns a negative reduction', () => {
    expect(reductionFor(0, 'percentage', 10, null)).toBe(0)
  })
})

describe('applyDiscounts', () => {
  it('applies a rule to every line when no category is targeted', () => {
    const result = applyDiscounts(lines, [discount()])

    expect(result.perLine).toEqual([100, 20])
    expect(result.appliedCodes).toEqual(['SIB10'])
  })

  it('only touches the targeted category', () => {
    const result = applyDiscounts(lines, [
      discount({ appliesToCategoryId: BOOKS, valueAmount: 50 }),
    ])

    expect(result.perLine).toEqual([0, 100])
  })

  it('closes a line to further discounting once a non-stackable rule matches', () => {
    const result = applyDiscounts(lines, [
      discount({
        id: 'd1',
        code: 'FIRST',
        priority: 10,
        isStackable: false,
        valueAmount: 10,
      }),
      discount({ id: 'd2', code: 'SECOND', priority: 5, valueAmount: 20 }),
    ])

    // Only the higher-priority rule applies; the line is then closed.
    expect(result.perLine).toEqual([100, 20])
    expect(result.appliedCodes).toEqual(['FIRST'])
  })

  it('compounds stackable rules on the remaining balance', () => {
    const result = applyDiscounts(lines, [
      discount({
        id: 'd1',
        code: 'A',
        priority: 10,
        isStackable: true,
        valueAmount: 10,
      }),
      discount({
        id: 'd2',
        code: 'B',
        priority: 5,
        isStackable: true,
        valueAmount: 10,
      }),
    ])

    // Second rule takes 10% of the 900 that remains on the tuition line.
    expect(result.perLine[0]).toBe(190)
    expect(result.appliedCodes).toEqual(['A', 'B'])
  })

  it('never discounts more than the line value', () => {
    const result = applyDiscounts(lines, [
      discount({ valueType: 'fixed', valueAmount: 5000, isStackable: true }),
    ])

    expect(result.perLine).toEqual([1000, 200])
  })
})

describe('buildInvoice', () => {
  it('totals a plain invoice with no reductions', () => {
    const invoice = buildInvoice(lines)

    expect(invoice.subtotalAmount).toBe(1200)
    expect(invoice.discountAmount).toBe(0)
    expect(invoice.totalAmount).toBe(1200)
    expect(invoice.lines).toHaveLength(2)
  })

  it('reports discounts and scholarships separately but nets them off the total', () => {
    const scholarship: ScholarshipSpec = {
      id: 'sch1',
      code: 'MERIT',
      valueType: 'percentage',
      valueAmount: 50,
      maxAmount: null,
      appliesToCategoryId: TUITION,
    }

    const invoice = buildInvoice(lines, [discount()], [scholarship])

    expect(invoice.discountAmount).toBe(120)
    // Scholarship applies to the 900 remaining on tuition after the discount.
    expect(invoice.scholarshipAmount).toBe(450)
    expect(invoice.totalAmount).toBe(1200 - 120 - 450)
    expect(invoice.appliedDiscountCodes).toEqual(['SIB10'])
    expect(invoice.appliedScholarshipCodes).toEqual(['MERIT'])
  })

  it('charges tax on the net line value', () => {
    const invoice = buildInvoice(
      [
        {
          feeCategoryId: TUITION,
          description: 'Tuition',
          amount: 1000,
          isTaxable: true,
          taxRatePercent: 10,
        },
      ],
      [discount({ valueAmount: 10 })],
    )

    // Net 900 → 10% tax = 90.
    expect(invoice.taxAmount).toBe(90)
    expect(invoice.totalAmount).toBe(990)
  })

  it('folds the scholarship into the line-level discount for the invoice item', () => {
    const invoice = buildInvoice(
      [{ feeCategoryId: TUITION, description: 'Tuition', amount: 1000 }],
      [discount({ valueAmount: 10 })],
      [
        {
          id: 's',
          code: 'AID',
          valueType: 'fixed',
          valueAmount: 100,
          maxAmount: null,
          appliesToCategoryId: null,
        },
      ],
    )

    expect(invoice.lines[0].discountAmount).toBe(200)
    expect(invoice.lines[0].lineTotal).toBe(800)
  })

  it('respects quantity when pricing a line', () => {
    const invoice = buildInvoice([
      {
        feeCategoryId: BOOKS,
        description: 'Workbooks',
        amount: 50,
        quantity: 4,
      },
    ])

    expect(invoice.subtotalAmount).toBe(200)
    expect(invoice.lines[0].lineTotal).toBe(200)
  })
})

describe('buildInstallmentPlan', () => {
  it('splits a total evenly and puts the rounding remainder on the last row', () => {
    const plan = buildInstallmentPlan(1000, 3, new Date(Date.UTC(2026, 0, 10)))

    expect(plan).toHaveLength(3)
    expect(plan[0].amount).toBe(333.33)
    expect(plan[2].amount).toBe(round2(1000 - 333.33 * 2))
    expect(plan.reduce((total, row) => total + row.amount, 0)).toBeCloseTo(
      1000,
      2,
    )
  })

  it('advances one month per installment', () => {
    const plan = buildInstallmentPlan(300, 3, new Date(Date.UTC(2026, 0, 10)))

    expect(plan[0].dueDate.getUTCMonth()).toBe(0)
    expect(plan[1].dueDate.getUTCMonth()).toBe(1)
    expect(plan[2].dueDate.getUTCMonth()).toBe(2)
  })

  it('clamps a configured due day to the length of the month', () => {
    const plan = buildInstallmentPlan(
      200,
      2,
      new Date(Date.UTC(2026, 0, 1)),
      31,
    )

    expect(plan[0].dueDate.getUTCDate()).toBe(31)
    // February has 28 days in 2026.
    expect(plan[1].dueDate.getUTCDate()).toBe(28)
  })

  it('produces a single row for a one-off charge', () => {
    const plan = buildInstallmentPlan(500, 1, new Date(Date.UTC(2026, 5, 1)))

    expect(plan).toHaveLength(1)
    expect(plan[0].amount).toBe(500)
  })
})

describe('computePenalty', () => {
  const rule = {
    graceDays: 5,
    valueType: 'percentage' as const,
    valueAmount: 2,
    chargeFrequency: 'once' as const,
    maxAmount: null,
  }

  it('charges nothing inside the grace window', () => {
    expect(computePenalty(1000, 5, rule)).toBe(0)
    expect(computePenalty(1000, 3, rule)).toBe(0)
  })

  it('charges a one-off percentage once past the grace window', () => {
    expect(computePenalty(1000, 6, rule)).toBe(20)
    expect(computePenalty(1000, 60, rule)).toBe(20)
  })

  it('accrues daily, weekly, and monthly frequencies', () => {
    expect(
      computePenalty(1000, 8, {
        ...rule,
        chargeFrequency: 'daily',
        valueType: 'fixed',
        valueAmount: 5,
      }),
    ).toBe(15)
    expect(
      computePenalty(1000, 19, {
        ...rule,
        chargeFrequency: 'weekly',
        valueType: 'fixed',
        valueAmount: 10,
      }),
    ).toBe(20)
    // 66 days overdue minus the 5-day grace leaves 61 chargeable days, which
    // rounds up to 3 monthly periods.
    expect(
      computePenalty(1000, 66, {
        ...rule,
        chargeFrequency: 'monthly',
        valueType: 'fixed',
        valueAmount: 30,
      }),
    ).toBe(90)
    expect(
      computePenalty(1000, 35, {
        ...rule,
        chargeFrequency: 'monthly',
        valueType: 'fixed',
        valueAmount: 30,
      }),
    ).toBe(30)
  })

  it('caps the accrued penalty at maxAmount', () => {
    expect(
      computePenalty(1000, 100, {
        ...rule,
        chargeFrequency: 'daily',
        valueType: 'fixed',
        valueAmount: 5,
        maxAmount: 50,
      }),
    ).toBe(50)
  })

  it('charges nothing when there is no outstanding balance', () => {
    expect(computePenalty(0, 90, rule)).toBe(0)
  })
})

describe('resolvePaymentStatus', () => {
  it('derives the status from paid versus total', () => {
    expect(resolvePaymentStatus(1000, 0)).toBe('unpaid')
    expect(resolvePaymentStatus(1000, 400)).toBe('partial')
    expect(resolvePaymentStatus(1000, 1000)).toBe('paid')
    expect(resolvePaymentStatus(1000, 1200)).toBe('overpaid')
  })

  it('treats sub-cent rounding as fully paid', () => {
    expect(resolvePaymentStatus(1000.004, 1000)).toBe('paid')
  })
})

describe('bucketAging', () => {
  it('places each balance in the right window', () => {
    const buckets = bucketAging([
      { balanceAmount: 100, daysOverdue: 0 },
      { balanceAmount: 200, daysOverdue: 15 },
      { balanceAmount: 300, daysOverdue: 45 },
      { balanceAmount: 400, daysOverdue: 75 },
      { balanceAmount: 500, daysOverdue: 200 },
    ])

    expect(buckets).toEqual({
      current: 100,
      days1To30: 200,
      days31To60: 300,
      days61To90: 400,
      over90: 500,
    })
  })

  it('sums several invoices into the same bucket', () => {
    const buckets = bucketAging([
      { balanceAmount: 10.5, daysOverdue: 10 },
      { balanceAmount: 20.25, daysOverdue: 20 },
    ])

    expect(buckets.days1To30).toBe(30.75)
  })

  it('returns zeroed buckets for no overdue invoices', () => {
    expect(bucketAging([])).toEqual({
      current: 0,
      days1To30: 0,
      days31To60: 0,
      days61To90: 0,
      over90: 0,
    })
  })
})
