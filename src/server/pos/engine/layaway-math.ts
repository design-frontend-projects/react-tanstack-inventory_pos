import { dec } from '#/lib/money/decimal'
import { distributeRemainder } from '#/server/pricing/rounding'

// Instalment arithmetic for layaway plans. Pure, so the schedule a customer is
// asked to sign up to can be tested without a database.

export interface Installment {
  sequence: number
  amount: string
  dueDate: Date | null
}

export function layawayBalance(input: { total: string; paid: string }): string {
  const balance = dec(input.total).minus(dec(input.paid))
  return balance.isNegative() ? '0.00' : balance.toFixed(2)
}

// Splits the balance after the deposit into equal instalments that sum EXACTLY
// to the balance. Even division leaves a stray cent on most figures, so the
// remainder is distributed rather than dropped — otherwise a plan can never be
// paid off to zero.
export function buildInstallmentSchedule(input: {
  total: string
  deposit: string
  installmentCount: number
  firstDueDate?: string | null
  dueEveryDays?: number
}): Array<Installment> {
  const balance = dec(input.total).minus(dec(input.deposit))
  if (!balance.greaterThan(0)) {
    return []
  }

  const count = Math.max(1, Math.floor(input.installmentCount || 1))
  const shares = distributeRemainder(
    balance.toFixed(2),
    Array.from({ length: count }, (_, index) => ({
      key: String(index),
      weight: 1,
    })),
  )

  const everyDays =
    input.dueEveryDays && input.dueEveryDays > 0 ? input.dueEveryDays : 30
  const start = input.firstDueDate ? new Date(input.firstDueDate) : null

  return shares.map((share, index) => ({
    sequence: index + 1,
    amount: share.amount,
    dueDate: start
      ? new Date(start.getTime() + index * everyDays * 86_400_000)
      : null,
  }))
}

// What the customer gets back if they walk away: everything paid, less the fee
// the tenant configured for the plan.
export function cancellationRefund(input: {
  paid: string
  cancellationFee?: string | null
}): string {
  const fee = dec(input.cancellationFee ?? 0)
  const refund = dec(input.paid).minus(fee)
  return refund.isNegative() ? '0.00' : refund.toFixed(2)
}

export function isOverdue(
  nextDueDate: Date | null | undefined,
  now: Date,
): boolean {
  if (!nextDueDate) {
    return false
  }
  return nextDueDate.getTime() < now.getTime()
}
