import { prisma } from '#/server/db/client'
import { definedOnly, toJsonInput } from '#/server/lookups/lookup-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Data access for `lkp_lookup_values`. Reads return system rows (tenantId null)
// AND the tenant's own rows in one query — merging them into a single ordered
// list is `mergeLookupValues`' job, not this layer's. Writes are always scoped
// to a single tenantId so one workspace can never edit another's values.

const alive = { deletedAt: null }

export interface LookupValueWriteInput {
  typeId: string
  code: string
  label: string
  labelAr?: string | null
  description?: string | null
  color?: string | null
  icon?: string | null
  parentId?: string | null
  enumValue?: string | null
  isDefault?: boolean
  isSystem?: boolean
  metadata?: Record<string, unknown> | null
  sortOrder?: number
  isActive?: boolean
}

export function listValuesForType(
  tenantId: string | null,
  typeId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpLookupValue.findMany({
    where: {
      typeId,
      ...alive,
      ...(tenantId === null ? { tenantId: null } : { OR: [{ tenantId: null }, { tenantId }] }),
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
  })
}

export function findValueById(
  tenantId: string | null,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.lkpLookupValue.findFirst({
    where: {
      id,
      ...alive,
      ...(tenantId === null ? { tenantId: null } : { OR: [{ tenantId: null }, { tenantId }] }),
    },
  })
}

export function findValueByCode(
  tenantId: string | null,
  typeId: string,
  code: string,
  client: PrismaClientLike = prisma,
) {
  return client.lkpLookupValue.findFirst({
    where: { typeId, code, tenantId, ...alive },
  })
}

export function createValue(
  tenantId: string | null,
  input: LookupValueWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.lkpLookupValue.create({
    data: {
      tenantId,
      typeId: input.typeId,
      code: input.code.trim(),
      label: input.label.trim(),
      labelAr: input.labelAr ?? null,
      description: input.description ?? null,
      color: input.color ?? null,
      icon: input.icon ?? null,
      parentId: input.parentId ?? null,
      enumValue: input.enumValue ?? null,
      isDefault: input.isDefault ?? false,
      isSystem: tenantId === null ? (input.isSystem ?? true) : false,
      metadata: toJsonInput(input.metadata),
      sortOrder: input.sortOrder ?? 0,
      isActive: input.isActive ?? true,
      createdBy: actorId,
      updatedBy: actorId,
    },
  })
}

export async function updateValue(
  tenantId: string | null,
  id: string,
  input: Partial<LookupValueWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const { metadata, ...rest } = input
  const result = await client.lkpLookupValue.updateMany({
    where: { id, tenantId, ...alive },
    data: {
      ...definedOnly(rest),
      ...(metadata !== undefined ? { metadata: toJsonInput(metadata) } : {}),
      updatedBy: actorId,
    },
  })

  if (result.count === 0) return null
  return findValueById(tenantId, id, client)
}

export async function softDeleteValue(
  tenantId: string | null,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpLookupValue.updateMany({
    where: { id, tenantId, ...alive },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })

  return result.count > 0
}

// Only one value per type may be the default, so clearing the others is part of
// setting one. Callers run this inside a transaction with the update.
export async function clearDefaultForType(
  tenantId: string | null,
  typeId: string,
  exceptId: string,
  client: PrismaClientLike = prisma,
) {
  await client.lkpLookupValue.updateMany({
    where: { typeId, tenantId, isDefault: true, id: { not: exceptId }, ...alive },
    data: { isDefault: false },
  })
}

export async function reorderValues(
  tenantId: string | null,
  entries: ReadonlyArray<{ id: string; sortOrder: number }>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  for (const entry of entries) {
    await client.lkpLookupValue.updateMany({
      where: { id: entry.id, tenantId, ...alive },
      data: { sortOrder: entry.sortOrder, updatedBy: actorId },
    })
  }
}

// --- seed helpers ------------------------------------------------------------

export interface SystemValueSeed {
  typeId: string
  code: string
  label: string
  labelAr: string | null
  enumValue?: string | null
  isDefault?: boolean
  sortOrder: number
}

// Idempotent: the partial unique index `lkp_lookup_values_system_code_unique`
// makes `skipDuplicates` reliable for the insert half, and existing rows get
// their labels refreshed so re-seeding picks up translation fixes.
export async function upsertSystemValues(
  rows: ReadonlyArray<SystemValueSeed>,
  client: PrismaClientLike = prisma,
): Promise<{ created: number; updated: number }> {
  if (rows.length === 0) return { created: 0, updated: 0 }

  const typeIds = [...new Set(rows.map((row) => row.typeId))]
  const existing = await client.lkpLookupValue.findMany({
    where: { tenantId: null, typeId: { in: typeIds }, deletedAt: null },
    select: { id: true, typeId: true, code: true, label: true, labelAr: true, sortOrder: true },
  })

  const existingByKey = new Map(existing.map((row) => [`${row.typeId}:${row.code}`, row]))
  const toCreate = rows.filter((row) => !existingByKey.has(`${row.typeId}:${row.code}`))
  const toUpdate = rows.filter((row) => {
    const current = existingByKey.get(`${row.typeId}:${row.code}`)
    return (
      current !== undefined &&
      (current.label !== row.label ||
        current.labelAr !== row.labelAr ||
        current.sortOrder !== row.sortOrder)
    )
  })

  if (toCreate.length > 0) {
    await client.lkpLookupValue.createMany({
      data: toCreate.map((row) => ({
        tenantId: null,
        typeId: row.typeId,
        code: row.code,
        label: row.label,
        labelAr: row.labelAr,
        enumValue: row.enumValue ?? null,
        isDefault: row.isDefault ?? false,
        isSystem: true,
        sortOrder: row.sortOrder,
      })),
      skipDuplicates: true,
    })
  }

  for (const row of toUpdate) {
    const current = existingByKey.get(`${row.typeId}:${row.code}`)
    if (!current) continue
    await client.lkpLookupValue.update({
      where: { id: current.id },
      data: { label: row.label, labelAr: row.labelAr, sortOrder: row.sortOrder },
    })
  }

  return { created: toCreate.length, updated: toUpdate.length }
}

// Soft-deletes system values the catalog no longer declares, so renaming a code
// in lookup-values.ts does not leave the old one selectable forever. Mirrors
// `cleanupStalePermissions` in prisma/seed.ts. Tenant-owned rows are never
// touched — a workspace value is not the catalog's to remove.
export async function softDeleteStaleSystemValues(
  keepByTypeId: ReadonlyMap<string, ReadonlySet<string>>,
  client: PrismaClientLike = prisma,
): Promise<number> {
  if (keepByTypeId.size === 0) return 0

  const stale = await client.lkpLookupValue.findMany({
    where: {
      tenantId: null,
      deletedAt: null,
      typeId: { in: [...keepByTypeId.keys()] },
    },
    select: { id: true, typeId: true, code: true },
  })

  const staleIds = stale
    .filter((row) => !keepByTypeId.get(row.typeId)?.has(row.code))
    .map((row) => row.id)

  if (staleIds.length === 0) return 0

  const result = await client.lkpLookupValue.updateMany({
    where: { id: { in: staleIds } },
    data: { deletedAt: new Date(), isActive: false },
  })

  return result.count
}
