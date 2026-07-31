import { Decimal } from '#/lib/money/decimal'

// Prisma rows carry `Decimal` and `Date` values, neither of which survives the
// server-function boundary as anything useful: a Decimal serializes to an opaque
// object and a Date to a string the caller then has to re-parse by convention.
//
// The enterprise POS surface hand-writes DTOs (see `pos-dto.ts`) because it
// redacts cost/margin per permission. This helper covers the plainer cases where
// the whole row is safe to expose and only the value encoding needs fixing.

export type JsonSafe<T> = T extends Decimal
  ? string
  : T extends Date
    ? string
    : T extends null | undefined | string | number | boolean
      ? T
      : T extends Array<infer TItem>
        ? Array<JsonSafe<TItem>>
        : T extends object
          ? { [K in keyof T]: JsonSafe<T[K]> }
          : T

function convert(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value
  }
  if (value instanceof Decimal) {
    return value.toString()
  }
  if (value instanceof Date) {
    return value.toISOString()
  }
  if (Array.isArray(value)) {
    return value.map(convert)
  }
  // Plain objects only: anything with a custom prototype (a Buffer, a class
  // instance we do not know about) is left alone rather than silently flattened.
  if (
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        convert(item),
      ]),
    )
  }
  return value
}

export function jsonSafe<T>(value: T): JsonSafe<T> {
  return convert(value) as JsonSafe<T>
}
