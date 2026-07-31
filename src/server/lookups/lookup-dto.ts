import type { Prisma } from '#/server/db/generated/prisma/client'

// Serializers for the lookup module. Prisma `Decimal` columns (delivery fee,
// min order amount, lat/lng) become strings so the server-function payload is
// plain JSON — same contract as `server/school/school-dto.ts`.

type DecimalLike = Prisma.Decimal | number | string | null | undefined

export function decimalToString(value: DecimalLike): string | null {
  if (value === null || value === undefined) {
    return null
  }

  return typeof value === 'string' ? value : value.toString()
}

export function decimalToNumber(value: DecimalLike): number | null {
  if (value === null || value === undefined) {
    return null
  }

  const parsed = typeof value === 'number' ? value : Number(value.toString())
  return Number.isFinite(parsed) ? parsed : null
}

// Strips `undefined` keys so a partial update never clears a column the caller
// did not mention. `null` is preserved — that IS an intentional clear.
export function definedOnly<T extends Record<string, unknown>>(input: T): Partial<T> {
  const output: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      output[key] = value
    }
  }

  return output as Partial<T>
}

// Prisma rejects `undefined` for a Json column but accepts `Prisma.JsonNull`.
export function toJsonInput(
  value: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
  if (value === undefined) return undefined
  if (value === null) return null as unknown as typeof Prisma.JsonNull
  return value as Prisma.InputJsonValue
}

export function fromJson(value: unknown): Record<string, unknown> | null {
  if (value === null || value === undefined) return null
  return typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}
