import { describe, expect, it } from 'vitest'
import { evaluateServiceCharges } from '#/server/restaurant/orders/service-charge'
import type {
  ServiceChargeContext,
  ServiceChargeRuleRow,
} from '#/server/restaurant/orders/service-charge'

function rule(overrides: Partial<ServiceChargeRuleRow>): ServiceChargeRuleRow {
  return {
    id: overrides.id ?? 'rule-1',
    code: overrides.code ?? 'SVC',
    name: overrides.name ?? 'Service charge',
    chargeType: overrides.chargeType ?? 'PERCENT',
    value: overrides.value ?? '10',
    minGuests: overrides.minGuests ?? null,
    appliesToServiceJson: overrides.appliesToServiceJson ?? null,
    isTaxable: overrides.isTaxable ?? false,
    branchId: overrides.branchId ?? null,
  }
}

function ctx(
  overrides: Partial<ServiceChargeContext> = {},
): ServiceChargeContext {
  return {
    orderType: overrides.orderType ?? 'DINE_IN',
    serviceTypeId: overrides.serviceTypeId ?? null,
    guestCount: overrides.guestCount ?? 2,
    baseAmount: overrides.baseAmount ?? '100',
  }
}

describe('evaluateServiceCharges', () => {
  it('computes PERCENT of the discounted base', () => {
    const charges = evaluateServiceCharges([rule({ value: '12.5' })], ctx())
    expect(charges).toHaveLength(1)
    expect(charges[0].amount).toBe('12.50')
  })

  it('computes FIXED regardless of the base', () => {
    const charges = evaluateServiceCharges(
      [rule({ chargeType: 'FIXED', value: '7' })],
      ctx({ baseAmount: '9999' }),
    )
    expect(charges[0].amount).toBe('7.00')
  })

  it('gates on minGuests', () => {
    const rules = [rule({ minGuests: 6 })]
    expect(evaluateServiceCharges(rules, ctx({ guestCount: 5 }))).toHaveLength(
      0,
    )
    expect(evaluateServiceCharges(rules, ctx({ guestCount: 6 }))).toHaveLength(
      1,
    )
    expect(evaluateServiceCharges(rules, ctx({ guestCount: 7 }))).toHaveLength(
      1,
    )
  })

  it('filters by orderTypes scope', () => {
    const rules = [rule({ appliesToServiceJson: { orderTypes: ['DINE_IN'] } })]
    expect(
      evaluateServiceCharges(rules, ctx({ orderType: 'DINE_IN' })),
    ).toHaveLength(1)
    expect(
      evaluateServiceCharges(rules, ctx({ orderType: 'TAKEAWAY' })),
    ).toHaveLength(0)
  })

  it('filters by serviceTypeIds scope', () => {
    const rules = [
      rule({ appliesToServiceJson: { serviceTypeIds: ['svc-1'] } }),
    ]
    expect(
      evaluateServiceCharges(rules, ctx({ serviceTypeId: 'svc-1' })),
    ).toHaveLength(1)
    expect(
      evaluateServiceCharges(rules, ctx({ serviceTypeId: 'svc-2' })),
    ).toHaveLength(0)
    expect(
      evaluateServiceCharges(rules, ctx({ serviceTypeId: null })),
    ).toHaveLength(0)
  })

  it('treats malformed scope JSON as applies-to-everything', () => {
    for (const bad of ['garbage', 42, ['DINE_IN'], { orderTypes: 'DINE_IN' }]) {
      const charges = evaluateServiceCharges(
        [rule({ appliesToServiceJson: bad })],
        ctx({ orderType: 'DELIVERY' }),
      )
      expect(charges).toHaveLength(1)
    }
  })

  it('passes isTaxable through and drops zero amounts', () => {
    const charges = evaluateServiceCharges(
      [
        rule({ id: 'a', code: 'A', isTaxable: true }),
        rule({ id: 'b', code: 'B', value: '0' }),
      ],
      ctx(),
    )
    expect(charges).toHaveLength(1)
    expect(charges[0].isTaxable).toBe(true)
    expect(charges[0].ruleId).toBe('a')
  })

  it('lets a branch rule override the tenant rule on the same code', () => {
    const charges = evaluateServiceCharges(
      [
        rule({ id: 'tenant', value: '10', branchId: null }),
        rule({ id: 'branch', value: '5', branchId: 'branch-1' }),
      ],
      ctx(),
    )
    expect(charges).toHaveLength(1)
    expect(charges[0].ruleId).toBe('branch')
    expect(charges[0].amount).toBe('5.00')
  })
})
