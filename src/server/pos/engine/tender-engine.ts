// Payment / tender allocation — pure, no I/O, browser-safe.
//
// Decides whether a set of tenders settles a sale, how much change is owed, and
// which tenders are invalid and why. Enforces the rules that stop a cashier
// creating money: only cash-like tenders may be over-tendered (you cannot hand
// back change on a card), stored-value tenders cap at their available balance,
// and CREDIT requires a customer with headroom — which is where
// `Customer.creditLimit`, stored but never enforced anywhere in this codebase
// until now, finally has teeth.
//
// Foreign-currency tenders are converted to base via their `exchangeRate` before
// any comparison. Change is always given in base currency.
import { clampNonNegative, dec, min } from '#/lib/money/decimal'
import { cashRoundingAdjustment, roundDecimal } from '#/server/pricing/rounding'
import type { RoundingMode } from '#/server/pricing/rounding'

export type TenderKind =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'WALLET'
  | 'CREDIT'
  | 'CHEQUE'
  | 'GIFT_CARD'
  | 'STORE_CREDIT'
  | 'LOYALTY_POINTS'
  | 'VOUCHER'
  | 'EXTERNAL'

export interface TenderRule {
  methodCode: string
  kind: TenderKind
  allowChange: boolean
  allowOverTender: boolean
  requiresReference: boolean
  minAmount?: string | null
  maxAmount?: string | null
  surchargePercent?: string | null
  // Stored-value ceiling: gift card balance, wallet balance, loyalty value.
  availableBalance?: string | null
}

export interface TenderLine {
  methodCode: string
  // Amount applied to the bill, in the tender's own currency.
  amount: string
  // Physically handed over (cash only); defaults to `amount`.
  tendered?: string | null
  currencyCode: string
  exchangeRate: string
  reference?: string | null
}

export type TenderError =
  | 'UNKNOWN_METHOD'
  | 'OVER_TENDER_NOT_ALLOWED'
  | 'EXCEEDS_BALANCE'
  | 'EXCEEDS_MAX'
  | 'BELOW_MIN'
  | 'REFERENCE_REQUIRED'
  | 'CUSTOMER_REQUIRED'
  | 'CREDIT_LIMIT_EXCEEDED'
  | 'NON_POSITIVE'

export interface TenderAllocation {
  methodCode: string
  kind: TenderKind
  currencyCode: string
  exchangeRate: string
  // As entered, in the tender currency.
  amount: string
  tendered: string
  // Converted to base currency — what actually settles the bill.
  baseAmount: string
  surcharge: string
  // Portion of this tender returned as change (cash only).
  changePortion: string
  errors: Array<TenderError>
}

export interface TenderOptions {
  cashRoundingIncrement: string
  roundingMode: RoundingMode
  precision: number
  hasCustomer: boolean
  // Remaining credit for the attached customer: creditLimit − outstanding.
  creditHeadroom?: string | null
}

export interface TenderState {
  dueTotal: string
  // dueTotal after cash rounding, when the remaining balance is settled in cash.
  roundedDueTotal: string
  roundingAdjustment: string
  paidTotal: string
  surchargeTotal: string
  remaining: string
  changeDue: string
  isSettled: boolean
  isOverTendered: boolean
  allocations: Array<TenderAllocation>
  errors: Array<{ methodCode: string; error: TenderError }>
}

export const DEFAULT_TENDER_OPTIONS: TenderOptions = {
  cashRoundingIncrement: '0',
  roundingMode: 'HALF_UP',
  precision: 2,
  hasCustomer: false,
  creditHeadroom: null,
}

function isCashLike(kind: TenderKind): boolean {
  return kind === 'CASH'
}

export function allocateTenders(
  dueTotal: string,
  tenders: ReadonlyArray<TenderLine>,
  rules: ReadonlyArray<TenderRule>,
  options: Partial<TenderOptions> = {},
): TenderState {
  const opts = { ...DEFAULT_TENDER_OPTIONS, ...options }
  const ruleByCode = new Map(rules.map((rule) => [rule.methodCode, rule]))
  const due = dec(dueTotal)

  // Cash rounding only applies when cash is actually used to settle — a card
  // pays the exact amount to the piastre.
  const usesCash = tenders.some(
    (tender) => ruleByCode.get(tender.methodCode)?.kind === 'CASH',
  )
  const adjustment = usesCash
    ? dec(
        cashRoundingAdjustment(
          due,
          opts.cashRoundingIncrement,
          opts.roundingMode,
        ),
      )
    : dec(0)
  const roundedDue = due.plus(adjustment)

  const errors: Array<{ methodCode: string; error: TenderError }> = []
  const allocations: Array<TenderAllocation> = []
  let paidBase = dec(0)
  let surchargeTotal = dec(0)

  for (const tender of tenders) {
    const rule = ruleByCode.get(tender.methodCode)
    const tenderErrors: Array<TenderError> = []

    if (!rule) {
      errors.push({ methodCode: tender.methodCode, error: 'UNKNOWN_METHOD' })
      allocations.push({
        methodCode: tender.methodCode,
        kind: 'EXTERNAL',
        currencyCode: tender.currencyCode,
        exchangeRate: tender.exchangeRate,
        amount: dec(tender.amount).toString(),
        tendered: dec(tender.tendered ?? tender.amount).toString(),
        baseAmount: '0',
        surcharge: '0',
        changePortion: '0',
        errors: ['UNKNOWN_METHOD'],
      })
      continue
    }

    const amount = dec(tender.amount)
    const rate = dec(tender.exchangeRate ?? '1')
    const effectiveRate = rate.greaterThan(0) ? rate : dec(1)
    const baseAmount = roundDecimal(
      amount.times(effectiveRate),
      opts.precision,
      opts.roundingMode,
    )

    if (!amount.greaterThan(0)) {
      tenderErrors.push('NON_POSITIVE')
    }
    if (rule.requiresReference && !tender.reference) {
      tenderErrors.push('REFERENCE_REQUIRED')
    }
    if (rule.minAmount && amount.lessThan(dec(rule.minAmount))) {
      tenderErrors.push('BELOW_MIN')
    }
    if (rule.maxAmount && amount.greaterThan(dec(rule.maxAmount))) {
      tenderErrors.push('EXCEEDS_MAX')
    }
    // Stored value cannot be conjured: gift card, wallet, loyalty.
    if (
      rule.availableBalance !== null &&
      rule.availableBalance !== undefined &&
      baseAmount.greaterThan(dec(rule.availableBalance))
    ) {
      tenderErrors.push('EXCEEDS_BALANCE')
    }
    if (rule.kind === 'CREDIT') {
      if (!opts.hasCustomer) {
        tenderErrors.push('CUSTOMER_REQUIRED')
      }
      if (
        opts.creditHeadroom !== null &&
        opts.creditHeadroom !== undefined &&
        baseAmount.greaterThan(dec(opts.creditHeadroom))
      ) {
        tenderErrors.push('CREDIT_LIMIT_EXCEEDED')
      }
    }

    const surcharge = rule.surchargePercent
      ? roundDecimal(
          baseAmount.times(dec(rule.surchargePercent)).dividedBy(100),
          opts.precision,
          opts.roundingMode,
        )
      : dec(0)

    // Non-cash tenders may not exceed what is still owed — there is no way to
    // give change on a card, so the cashier must enter the exact split.
    const outstandingBefore = clampNonNegative(roundedDue.minus(paidBase))
    if (
      !rule.allowOverTender &&
      !isCashLike(rule.kind) &&
      baseAmount.greaterThan(outstandingBefore)
    ) {
      tenderErrors.push('OVER_TENDER_NOT_ALLOWED')
    }

    for (const error of tenderErrors) {
      errors.push({ methodCode: tender.methodCode, error })
    }

    paidBase = paidBase.plus(baseAmount)
    surchargeTotal = surchargeTotal.plus(surcharge)

    allocations.push({
      methodCode: tender.methodCode,
      kind: rule.kind,
      currencyCode: tender.currencyCode,
      exchangeRate: effectiveRate.toString(),
      amount: amount.toString(),
      tendered: dec(tender.tendered ?? tender.amount).toString(),
      baseAmount: baseAmount.toString(),
      surcharge: surcharge.toString(),
      changePortion: '0',
      errors: tenderErrors,
    })
  }

  const settleTarget = roundedDue.plus(surchargeTotal)
  const overpaid = clampNonNegative(paidBase.minus(settleTarget))
  const remaining = clampNonNegative(settleTarget.minus(paidBase))

  // Change comes out of the cash tenders, last one first — that is how a drawer
  // physically works, and it keeps the card legs of a split settlement exact.
  let changeToAssign = overpaid
  for (let index = allocations.length - 1; index >= 0; index -= 1) {
    if (!changeToAssign.greaterThan(0)) {
      break
    }
    const allocation = allocations[index]
    if (!isCashLike(allocation.kind)) {
      continue
    }
    const portion = min(changeToAssign, dec(allocation.baseAmount))
    allocation.changePortion = portion.toString()
    changeToAssign = changeToAssign.minus(portion)
  }

  // Anything left over is change we cannot physically return — that means a
  // non-cash tender was over-applied.
  if (changeToAssign.greaterThan(0)) {
    const culprit = allocations.find(
      (allocation) =>
        !isCashLike(allocation.kind) && !allocation.errors.length,
    )
    if (culprit) {
      culprit.errors.push('OVER_TENDER_NOT_ALLOWED')
      errors.push({
        methodCode: culprit.methodCode,
        error: 'OVER_TENDER_NOT_ALLOWED',
      })
    }
  }

  return {
    dueTotal: due.toString(),
    roundedDueTotal: roundedDue.toString(),
    roundingAdjustment: adjustment.toString(),
    paidTotal: paidBase.toString(),
    surchargeTotal: surchargeTotal.toString(),
    remaining: remaining.toString(),
    changeDue: overpaid.toString(),
    isSettled: remaining.isZero() && errors.length === 0,
    isOverTendered: overpaid.greaterThan(0),
    allocations,
    errors,
  }
}

// Greedy denomination breakdown for the change-due dialog: "give 1×50, 2×5".
export function suggestCashDenominations(
  change: string,
  denominations: ReadonlyArray<string>,
): Array<{ value: string; count: number }> {
  let remaining = clampNonNegative(change)
  const sorted = [...denominations]
    .map((value) => dec(value))
    .filter((value) => value.greaterThan(0))
    .sort((a, b) => b.comparedTo(a))

  const result: Array<{ value: string; count: number }> = []
  for (const denomination of sorted) {
    if (!remaining.greaterThanOrEqualTo(denomination)) {
      continue
    }
    const count = remaining.dividedToIntegerBy(denomination)
    remaining = remaining.minus(count.times(denomination))
    result.push({ value: denomination.toString(), count: count.toNumber() })
  }
  return result
}

// The quick-cash buttons above the keypad: exact amount, then the next few
// round notes a customer is likely to hand over.
export function suggestQuickCash(
  dueTotal: string,
  denominations: ReadonlyArray<string>,
  limit = 4,
): Array<string> {
  const due = clampNonNegative(dueTotal)
  const suggestions: Array<string> = [due.toFixed(2)]
  const sorted = [...denominations]
    .map((value) => dec(value))
    .filter((value) => value.greaterThan(0))
    .sort((a, b) => a.comparedTo(b))

  for (const denomination of sorted) {
    if (suggestions.length >= limit) {
      break
    }
    // Round the bill up to the next multiple of this note.
    const multiples = due.dividedBy(denomination).ceil()
    const candidate = multiples.times(denomination)
    const formatted = candidate.toFixed(2)
    if (candidate.greaterThan(due) && !suggestions.includes(formatted)) {
      suggestions.push(formatted)
    }
  }

  // Top up with plain notes larger than the bill if we still have room.
  for (const denomination of sorted) {
    if (suggestions.length >= limit) {
      break
    }
    const formatted = denomination.toFixed(2)
    if (denomination.greaterThan(due) && !suggestions.includes(formatted)) {
      suggestions.push(formatted)
    }
  }

  return suggestions.slice(0, limit)
}
