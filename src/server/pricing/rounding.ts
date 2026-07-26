// Money rounding primitives shared by the pricing, tax, discount and tender
// engines. Pure and browser-safe.
//
// `distributeRemainder` is the workhorse behind pro-rata allocation (header
// discounts pushed down to lines, bundle prices split across components). It
// uses the largest-remainder method so the parts always sum EXACTLY to the
// total — naive per-part rounding leaks cents and makes a journal entry
// unbalanced.
import { Decimal, dec } from '#/lib/money/decimal'

export type RoundingMode = 'HALF_UP' | 'HALF_EVEN' | 'UP' | 'DOWN' | 'NONE'

const MODE_MAP: Record<Exclude<RoundingMode, 'NONE'>, Decimal.Rounding> = {
  HALF_UP: Decimal.ROUND_HALF_UP,
  HALF_EVEN: Decimal.ROUND_HALF_EVEN,
  UP: Decimal.ROUND_UP,
  DOWN: Decimal.ROUND_DOWN,
}

export function roundDecimal(
  value: Decimal,
  precision: number,
  mode: RoundingMode,
): Decimal {
  if (mode === 'NONE') {
    return value
  }
  return value.toDecimalPlaces(precision, MODE_MAP[mode])
}

export function roundMoney(
  value: string | number | Decimal,
  precision: number,
  mode: RoundingMode = 'HALF_UP',
): string {
  return roundDecimal(dec(value), precision, mode).toFixed(
    mode === 'NONE' ? undefined : precision,
  )
}

// Round to an arbitrary cash increment — e.g. 0.05 for 5-piastre / 5-cent cash
// rounding, or 0.25 where the smallest coin in circulation is a quarter. An
// increment of 0 or less is a no-op.
export function roundToIncrement(
  value: string | number | Decimal,
  increment: string | number | Decimal,
  mode: RoundingMode = 'HALF_UP',
): string {
  const amount = dec(value)
  const step = dec(increment)
  if (!step.greaterThan(0) || mode === 'NONE') {
    return amount.toString()
  }
  const units = roundDecimal(amount.dividedBy(step), 0, mode)
  return units.times(step).toString()
}

// The signed adjustment needed to bring `value` onto the cash increment. Positive
// means the customer pays more. This is what lands on the ROUNDING charge row
// and, in the GL, on `FinSettings.roundingAccountId`.
export function cashRoundingAdjustment(
  value: string | number | Decimal,
  increment: string | number | Decimal,
  mode: RoundingMode = 'HALF_UP',
): string {
  const amount = dec(value)
  const rounded = dec(roundToIncrement(amount, increment, mode))
  return rounded.minus(amount).toString()
}

export interface RemainderShare {
  key: string
  amount: string
}

// Split `total` across `weights` proportionally, guaranteeing the parts sum to
// `total` exactly. Largest fractional remainders receive the leftover minor
// units, one each, until the residue is exhausted. When every weight is zero the
// total is spread evenly (still exact) so no caller ever silently loses money.
export function distributeRemainder(
  total: string | number | Decimal,
  weights: ReadonlyArray<{ key: string; weight: string | number | Decimal }>,
  precision = 2,
): Array<RemainderShare> {
  const amount = dec(total)
  if (weights.length === 0) {
    return []
  }
  if (weights.length === 1) {
    return [{ key: weights[0].key, amount: amount.toFixed(precision) }]
  }

  const parsed = weights.map((entry) => ({
    key: entry.key,
    weight: dec(entry.weight),
  }))
  const weightTotal = parsed.reduce((acc, entry) => acc.plus(entry.weight), dec(0))

  const exactShares = weightTotal.isZero()
    ? parsed.map((entry) => ({
        key: entry.key,
        exact: amount.dividedBy(parsed.length),
      }))
    : parsed.map((entry) => ({
        key: entry.key,
        exact: amount.times(entry.weight).dividedBy(weightTotal),
      }))

  const floored = exactShares.map((entry) => {
    const down = entry.exact.toDecimalPlaces(precision, Decimal.ROUND_DOWN)
    return { key: entry.key, value: down, remainder: entry.exact.minus(down) }
  })

  const allocated = floored.reduce((acc, entry) => acc.plus(entry.value), dec(0))
  const step = dec(1).dividedBy(dec(10).pow(precision))
  let residue = amount.minus(allocated)

  // Hand out one minor unit at a time, largest remainder first. Ties break on
  // input order so the result is deterministic.
  const order = floored
    .map((entry, index) => ({ index, remainder: entry.remainder }))
    .sort((a, b) => {
      const cmp = b.remainder.comparedTo(a.remainder)
      return cmp !== 0 ? cmp : a.index - b.index
    })

  let cursor = 0
  const direction = residue.isNegative() ? dec(-1) : dec(1)
  const absStep = step.times(direction)
  let guard = 0
  const maxIterations = floored.length * 4 + 8
  while (!residue.abs().lessThan(step.dividedBy(2)) && guard < maxIterations) {
    const target = order[cursor % order.length]
    floored[target.index].value = floored[target.index].value.plus(absStep)
    residue = residue.minus(absStep)
    cursor += 1
    guard += 1
  }

  return floored.map((entry) => ({
    key: entry.key,
    amount: entry.value.toFixed(precision),
  }))
}

// Convenience wrapper for the common "split X across these line ids by their net
// amount" case.
export function allocateProRata(
  total: string | number | Decimal,
  lines: ReadonlyArray<{ lineId: string; netAmount: string }>,
  precision = 2,
): Array<{ lineId: string; amount: string }> {
  return distributeRemainder(
    total,
    lines.map((line) => ({ key: line.lineId, weight: line.netAmount })),
    precision,
  ).map((share) => ({ lineId: share.key, amount: share.amount }))
}
