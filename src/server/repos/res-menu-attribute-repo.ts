import { prisma } from '#/server/db/client'
import type { PrismaClientLike } from '#/server/db/types'

// Per-item attribute collections (allergens, tags, availability windows). All
// three are edited as whole lists in the menu screens, so writes replace the
// stored set inside one transaction rather than diffing row by row. None of the
// three models carries a soft-delete column, so replacement is a hard delete.

export interface ResMenuItemAllergenInput {
  allergenCode: string
  label?: string | null
}

export interface ResMenuItemTagInput {
  tagCode: string
  tagType?: string | null
  label?: string | null
}

export interface ResMenuAvailabilityInput {
  dayOfWeek?: number | null
  startsAt?: string | null
  endsAt?: string | null
  isAvailable?: boolean
  reason?: string | null
}

export function listAllergens(
  tenantId: string,
  menuItemId: string,
  client: PrismaClientLike = prisma,
) {
  return client.resMenuItemAllergen.findMany({
    where: { tenantId, menuItemId },
    orderBy: { allergenCode: 'asc' },
  })
}

export async function replaceAllergens(
  tenantId: string,
  menuItemId: string,
  entries: ReadonlyArray<ResMenuItemAllergenInput>,
) {
  await prisma.$transaction(async (tx) => {
    await tx.resMenuItemAllergen.deleteMany({ where: { tenantId, menuItemId } })
    if (entries.length > 0) {
      await tx.resMenuItemAllergen.createMany({
        data: entries.map((entry) => ({
          tenantId,
          menuItemId,
          allergenCode: entry.allergenCode.trim(),
          label: entry.label?.trim() || null,
        })),
      })
    }
  })

  return listAllergens(tenantId, menuItemId)
}

export function listTags(
  tenantId: string,
  menuItemId: string,
  client: PrismaClientLike = prisma,
) {
  return client.resMenuItemTag.findMany({
    where: { tenantId, menuItemId },
    orderBy: [{ tagType: 'asc' }, { tagCode: 'asc' }],
  })
}

export async function replaceTags(
  tenantId: string,
  menuItemId: string,
  entries: ReadonlyArray<ResMenuItemTagInput>,
) {
  await prisma.$transaction(async (tx) => {
    await tx.resMenuItemTag.deleteMany({ where: { tenantId, menuItemId } })
    if (entries.length > 0) {
      await tx.resMenuItemTag.createMany({
        data: entries.map((entry) => ({
          tenantId,
          menuItemId,
          tagCode: entry.tagCode.trim(),
          tagType: entry.tagType?.trim() || 'tag',
          label: entry.label?.trim() || null,
        })),
      })
    }
  })

  return listTags(tenantId, menuItemId)
}

export function listAvailability(
  tenantId: string,
  menuItemId: string,
  client: PrismaClientLike = prisma,
) {
  return client.resMenuAvailability.findMany({
    where: { tenantId, menuItemId },
    orderBy: [{ dayOfWeek: 'asc' }, { startsAt: 'asc' }],
  })
}

export async function replaceAvailability(
  tenantId: string,
  menuItemId: string,
  windows: ReadonlyArray<ResMenuAvailabilityInput>,
) {
  await prisma.$transaction(async (tx) => {
    await tx.resMenuAvailability.deleteMany({ where: { tenantId, menuItemId } })
    if (windows.length > 0) {
      await tx.resMenuAvailability.createMany({
        data: windows.map((window) => ({
          tenantId,
          menuItemId,
          dayOfWeek: window.dayOfWeek ?? null,
          startsAt: window.startsAt ?? null,
          endsAt: window.endsAt ?? null,
          isAvailable: window.isAvailable ?? true,
          reason: window.reason?.trim() || null,
        })),
      })
    }
  })

  return listAvailability(tenantId, menuItemId)
}
