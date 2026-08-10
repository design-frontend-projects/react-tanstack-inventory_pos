// Service-charge rule evaluation — pure, no I/O, testable.
//
// Rules live in ResServiceChargeRule; totals recomputation deletes the
// rule-derived ResOrderCharge rows and re-derives them through this evaluator on
// every change, so the amounts always track the current order state. Manual
// charges (tips, waived fees — ruleId null) never pass through here.
import { dec } from '#/lib/money/decimal'
import { roundMoney } from '#/server/pricing/rounding'
import { dedupeByBranchPrecedence } from '#/server/restaurant/orders/order-tax'

// Shape of a ResServiceChargeRule row after Decimal serialization.
export interface ServiceChargeRuleRow {
  id: string
  code: string
  name: string
  chargeType: 'PERCENT' | 'FIXED'
  value: string
  minGuests: number | null
  appliesToServiceJson: unknown
  isTaxable: boolean
  branchId: string | null
}

export interface ServiceChargeContext {
  orderType: string
  serviceTypeId: string | null
  guestCount: number
  // Discounted goods total — the base a PERCENT rule applies to.
  baseAmount: string
}

export interface EvaluatedServiceCharge {
  ruleId: string
  label: string
  amount: string
  isTaxable: boolean
}

interface ServiceScope {
  orderTypes?: ReadonlyArray<string>
  serviceTypeIds?: ReadonlyArray<string>
}

// `appliesToServiceJson` is free-form JSON configured by the tenant. Narrow it
// defensively: a well-formed scope filters, anything else means "applies to
// every service" rather than throwing on malformed config.
function parseScope(value: unknown): ServiceScope {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {}
  }
  const record = value as Record<string, unknown>
  const strings = (input: unknown): ReadonlyArray<string> | undefined =>
    Array.isArray(input) && input.every((entry) => typeof entry === 'string')
      ? input
      : undefined
  return {
    orderTypes: strings(record.orderTypes),
    serviceTypeIds: strings(record.serviceTypeIds),
  }
}

function ruleApplies(
  rule: ServiceChargeRuleRow,
  ctx: ServiceChargeContext,
): boolean {
  if (rule.minGuests !== null && ctx.guestCount < rule.minGuests) {
    return false
  }
  const scope = parseScope(rule.appliesToServiceJson)
  if (
    scope.orderTypes &&
    scope.orderTypes.length > 0 &&
    !scope.orderTypes.includes(ctx.orderType)
  ) {
    return false
  }
  if (
    scope.serviceTypeIds &&
    scope.serviceTypeIds.length > 0 &&
    (ctx.serviceTypeId === null ||
      !scope.serviceTypeIds.includes(ctx.serviceTypeId))
  ) {
    return false
  }
  return true
}

export function evaluateServiceCharges(
  rules: ReadonlyArray<ServiceChargeRuleRow>,
  ctx: ServiceChargeContext,
): Array<EvaluatedServiceCharge> {
  const charges: Array<EvaluatedServiceCharge> = []
  for (const rule of dedupeByBranchPrecedence(rules)) {
    if (!ruleApplies(rule, ctx)) {
      continue
    }
    const amount =
      rule.chargeType === 'PERCENT'
        ? dec(ctx.baseAmount).times(dec(rule.value)).dividedBy(100)
        : dec(rule.value)
    if (!amount.greaterThan(0)) {
      continue
    }
    charges.push({
      ruleId: rule.id,
      label: rule.name,
      amount: roundMoney(amount, 2),
      isTaxable: rule.isTaxable,
    })
  }
  return charges
}
