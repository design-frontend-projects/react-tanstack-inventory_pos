// Browser-safe arbitrary-precision decimal, re-exported from the Prisma runtime
// browser entry. Shared pricing/tax/tender engines import from here — never from
// `#/server/db/generated/prisma/client` — so the exact same money arithmetic runs
// on the server during checkout and in the offline POS cart. `index-browser` is a
// published subpath of the `@prisma/client` dependency and pulls in no query
// engine, so importing it from client code is safe.
import { Decimal } from '@prisma/client/runtime/index-browser'

export { Decimal }

export type DecimalInput = string | number | Decimal

export const ZERO = new Decimal(0)

export function dec(value: DecimalInput | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0)
  }
  try {
    const parsed = new Decimal(value)
    return parsed.isFinite() ? parsed : new Decimal(0)
  } catch {
    return new Decimal(0)
  }
}

export function sum(values: ReadonlyArray<DecimalInput>): Decimal {
  return values.reduce<Decimal>((acc, value) => acc.plus(dec(value)), new Decimal(0))
}

export function max(a: DecimalInput, b: DecimalInput): Decimal {
  const left = dec(a)
  const right = dec(b)
  return left.greaterThan(right) ? left : right
}

export function min(a: DecimalInput, b: DecimalInput): Decimal {
  const left = dec(a)
  const right = dec(b)
  return left.lessThan(right) ? left : right
}

export function clampNonNegative(value: DecimalInput): Decimal {
  const parsed = dec(value)
  return parsed.isNegative() ? new Decimal(0) : parsed
}

// Fixed two-decimal money string, floored at zero. This is the historical output
// format of the restaurant promotion engine's `money()` helper and every existing
// promotion assertion depends on it byte-for-byte — do not change the shape.
export function money(value: DecimalInput): string {
  return clampNonNegative(value).toFixed(2)
}

export function isZero(value: DecimalInput | null | undefined): boolean {
  return dec(value).isZero()
}

export function isPositive(value: DecimalInput | null | undefined): boolean {
  return dec(value).greaterThan(0)
}
