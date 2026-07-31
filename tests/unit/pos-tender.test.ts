import { describe, expect, it } from 'vitest'
import {
  allocateTenders,
  suggestCashDenominations,
  suggestQuickCash,
} from '#/server/pos/engine/tender-engine'
import type { TenderRule } from '#/server/pos/engine/tender-engine'

const CASH: TenderRule = {
  methodCode: 'CASH',
  kind: 'CASH',
  allowChange: true,
  allowOverTender: true,
  requiresReference: false,
}

const CARD: TenderRule = {
  methodCode: 'CARD',
  kind: 'CARD',
  allowChange: false,
  allowOverTender: false,
  requiresReference: false,
}

const GIFT: TenderRule = {
  methodCode: 'GIFT',
  kind: 'GIFT_CARD',
  allowChange: false,
  allowOverTender: false,
  requiresReference: true,
  availableBalance: '50',
}

const CREDIT: TenderRule = {
  methodCode: 'CREDIT',
  kind: 'CREDIT',
  allowChange: false,
  allowOverTender: false,
  requiresReference: false,
}

const RULES = [CASH, CARD, GIFT, CREDIT]

function tender(
  methodCode: string,
  amount: string,
  overrides: Partial<{
    tendered: string
    currencyCode: string
    exchangeRate: string
    reference: string
  }> = {},
) {
  return {
    methodCode,
    amount,
    tendered: overrides.tendered ?? amount,
    currencyCode: overrides.currencyCode ?? 'EGP',
    exchangeRate: overrides.exchangeRate ?? '1',
    reference: overrides.reference ?? null,
  }
}

describe('cash settlement', () => {
  it('settles exactly with no change', () => {
    const state = allocateTenders('100.00', [tender('CASH', '100.00')], RULES)
    expect(state.isSettled).toBe(true)
    expect(state.changeDue).toBe('0')
    expect(state.remaining).toBe('0')
  })

  it('computes change on over-tender', () => {
    const state = allocateTenders('87.50', [tender('CASH', '100.00')], RULES)
    expect(state.isSettled).toBe(true)
    expect(state.changeDue).toBe('12.5')
    expect(state.allocations[0].changePortion).toBe('12.5')
  })

  it('reports the shortfall on under-tender', () => {
    const state = allocateTenders('100.00', [tender('CASH', '60.00')], RULES)
    expect(state.isSettled).toBe(false)
    expect(state.remaining).toBe('40')
    expect(state.changeDue).toBe('0')
  })

  it('applies cash rounding only when cash is used', () => {
    const cashState = allocateTenders(
      '100.03',
      [tender('CASH', '100.05')],
      RULES,
      {
        cashRoundingIncrement: '0.05',
      },
    )
    expect(cashState.roundedDueTotal).toBe('100.05')
    expect(cashState.roundingAdjustment).toBe('0.02')
    expect(cashState.isSettled).toBe(true)

    const cardState = allocateTenders(
      '100.03',
      [tender('CARD', '100.03')],
      RULES,
      {
        cashRoundingIncrement: '0.05',
      },
    )
    expect(cardState.roundingAdjustment).toBe('0')
    expect(cardState.isSettled).toBe(true)
  })
})

describe('split payment', () => {
  it('settles across card then cash', () => {
    const state = allocateTenders(
      '100.00',
      [tender('CARD', '60.00'), tender('CASH', '40.00')],
      RULES,
    )
    expect(state.isSettled).toBe(true)
    expect(state.paidTotal).toBe('100')
  })

  it('takes change out of the cash leg, never the card leg', () => {
    const state = allocateTenders(
      '100.00',
      [tender('CARD', '60.00'), tender('CASH', '50.00')],
      RULES,
    )
    expect(state.changeDue).toBe('10')
    const card = state.allocations.find((entry) => entry.methodCode === 'CARD')
    const cash = state.allocations.find((entry) => entry.methodCode === 'CASH')
    expect(card?.changePortion).toBe('0')
    expect(cash?.changePortion).toBe('10')
  })

  it('rejects a card tender that exceeds the outstanding balance', () => {
    const state = allocateTenders('100.00', [tender('CARD', '120.00')], RULES)
    expect(state.isSettled).toBe(false)
    expect(state.errors).toContainEqual({
      methodCode: 'CARD',
      error: 'OVER_TENDER_NOT_ALLOWED',
    })
  })
})

describe('stored value tenders', () => {
  it('caps a gift card at its available balance', () => {
    const state = allocateTenders(
      '100.00',
      [tender('GIFT', '80.00', { reference: 'GC-1' })],
      RULES,
    )
    expect(state.errors).toContainEqual({
      methodCode: 'GIFT',
      error: 'EXCEEDS_BALANCE',
    })
  })

  it('accepts a gift card within its balance', () => {
    const state = allocateTenders(
      '100.00',
      [tender('GIFT', '50.00', { reference: 'GC-1' }), tender('CASH', '50.00')],
      RULES,
    )
    expect(state.errors).toHaveLength(0)
    expect(state.isSettled).toBe(true)
  })

  it('requires a reference when the method demands one', () => {
    const state = allocateTenders('50.00', [tender('GIFT', '50.00')], RULES)
    expect(state.errors).toContainEqual({
      methodCode: 'GIFT',
      error: 'REFERENCE_REQUIRED',
    })
  })
})

describe('credit tender', () => {
  it('requires an attached customer', () => {
    const state = allocateTenders(
      '100.00',
      [tender('CREDIT', '100.00')],
      RULES,
      {
        hasCustomer: false,
      },
    )
    expect(state.errors).toContainEqual({
      methodCode: 'CREDIT',
      error: 'CUSTOMER_REQUIRED',
    })
  })

  it('enforces the credit limit headroom', () => {
    const state = allocateTenders(
      '100.00',
      [tender('CREDIT', '100.00')],
      RULES,
      {
        hasCustomer: true,
        creditHeadroom: '40',
      },
    )
    expect(state.errors).toContainEqual({
      methodCode: 'CREDIT',
      error: 'CREDIT_LIMIT_EXCEEDED',
    })
  })

  it('accepts credit within headroom', () => {
    const state = allocateTenders(
      '100.00',
      [tender('CREDIT', '100.00')],
      RULES,
      {
        hasCustomer: true,
        creditHeadroom: '500',
      },
    )
    expect(state.errors).toHaveLength(0)
    expect(state.isSettled).toBe(true)
  })
})

describe('foreign currency', () => {
  it('converts to base before settling and gives change in base', () => {
    const state = allocateTenders(
      '100.00',
      [tender('CASH', '3.00', { currencyCode: 'USD', exchangeRate: '48.5' })],
      RULES,
    )
    // 3 USD × 48.5 = 145.50 EGP
    expect(state.paidTotal).toBe('145.5')
    expect(state.changeDue).toBe('45.5')
    expect(state.allocations[0].baseAmount).toBe('145.5')
  })
})

describe('validation', () => {
  it('flags an unknown method rather than silently ignoring it', () => {
    const state = allocateTenders(
      '100.00',
      [tender('BITCOIN', '100.00')],
      RULES,
    )
    expect(state.errors).toContainEqual({
      methodCode: 'BITCOIN',
      error: 'UNKNOWN_METHOD',
    })
    expect(state.isSettled).toBe(false)
  })

  it('rejects a non-positive tender', () => {
    const state = allocateTenders('100.00', [tender('CASH', '0')], RULES)
    expect(state.errors).toContainEqual({
      methodCode: 'CASH',
      error: 'NON_POSITIVE',
    })
  })

  it('applies a surcharge to the amount that must be settled', () => {
    const state = allocateTenders(
      '100.00',
      [tender('CARD', '100.00')],
      [{ ...CARD, surchargePercent: '2' }],
    )
    expect(state.surchargeTotal).toBe('2')
    expect(state.remaining).toBe('2')
    expect(state.isSettled).toBe(false)
  })
})

describe('denomination helpers', () => {
  it('breaks change down greedily into notes and coins', () => {
    expect(
      suggestCashDenominations('67.50', [
        '200',
        '100',
        '50',
        '20',
        '10',
        '5',
        '1',
        '0.5',
      ]),
    ).toEqual([
      { value: '50', count: 1 },
      { value: '10', count: 1 },
      { value: '5', count: 1 },
      { value: '1', count: 2 },
      { value: '0.5', count: 1 },
    ])
  })

  it('suggests the exact amount first, then round notes', () => {
    const quick = suggestQuickCash('87.50', ['50', '100', '200'])
    expect(quick[0]).toBe('87.50')
    expect(quick).toContain('100.00')
    expect(quick.length).toBeLessThanOrEqual(4)
  })
})
