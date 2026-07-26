import type { Prisma } from '#/server/db/generated/prisma/client'

// Serializers + write helpers for the School module. Prisma `Decimal` values are
// converted to strings so the wire payload is plain JSON — same contract as
// `server/hr/hr-dto.ts`.

type DecimalLike = Prisma.Decimal | number | string | null | undefined

export function decimalToString(value: DecimalLike): string | null {
  if (value === null || value === undefined) {
    return null
  }

  return typeof value === 'string' ? value : value.toString()
}

export function toNumber(value: DecimalLike): number {
  if (value === null || value === undefined) {
    return 0
  }

  const parsed = typeof value === 'number' ? value : Number(value.toString())
  return Number.isFinite(parsed) ? parsed : 0
}

export function dateToIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null
}

function isDecimal(value: unknown): value is Prisma.Decimal {
  return (
    value !== null &&
    typeof value === 'object' &&
    'toFixed' in value &&
    typeof (value as { toFixed: unknown }).toFixed === 'function'
  )
}

// `Decimal` → `string`, distributed over unions so a nullable Decimal column
// becomes `string | null`. The naked type parameter is what makes the
// conditional distribute — inlining `T[K] extends Decimal ? …` inside the mapped
// type does not, which leaves `Decimal | null` in the payload type and trips
// TanStack Start's serializability check on the server-function boundary.
type SerializedValue<TValue> = TValue extends Prisma.Decimal ? string : TValue

export type Serialized<T> = { [K in keyof T]: SerializedValue<T[K]> }

// Generic pass-through serializer: stringifies any Decimal column found on the
// record and leaves everything else untouched.
export function serializeRecord<T extends Record<string, unknown>>(
  record: T,
): Serialized<T> {
  const output: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(record)) {
    output[key] = isDecimal(value) ? value.toString() : value
  }

  return output as Serialized<T>
}

export function serializeRecords<T extends Record<string, unknown>>(
  records: Array<T>,
): Array<Serialized<T>> {
  return records.map(serializeRecord)
}

// Json column input. Prisma rejects a bare `Record<string, unknown>` for Json
// fields, so repo write inputs declare their Json columns with this alias.
export type JsonInput = Prisma.InputJsonValue

// Drops `undefined` keys so a partial write patch never clears a column the
// caller did not mention. Inputs reaching this helper are already Zod-parsed
// (unknown keys stripped), so the surviving keys are always known columns.
export function definedOnly<T extends object>(patch: T): Partial<T> {
  const output: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      output[key] = value
    }
  }

  return output as Partial<T>
}

export function trimmed(value: string | null | undefined): string | null {
  const next = value?.trim()
  return next ? next : null
}

// Inclusive UTC day window for a calendar date, used by every date-range filter
// so a `@db.Date` column and a `DateTime` column filter identically.
export function dayWindow(date: Date): { start: Date; end: Date } {
  const start = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  )

  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) }
}

export function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  )
}

export function daysBetween(from: Date, to: Date): number {
  const diff = startOfUtcDay(to).getTime() - startOfUtcDay(from).getTime()
  return Math.round(diff / (24 * 60 * 60 * 1000))
}
