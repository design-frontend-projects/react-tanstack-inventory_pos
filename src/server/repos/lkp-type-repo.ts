import { prisma } from '#/server/db/client'
import { definedOnly, toJsonInput } from '#/server/lookups/lookup-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Data access for `lkp_lookup_types`. A row with `tenantId: null` is a seeded
// system type visible to every tenant; a row with a tenantId is a workspace's
// own custom code list. Reads therefore always span BOTH scopes — that is the
// one place this module deviates from the usual tenant-only filter, and it is
// safe because system rows carry no tenant data.

const alive = { deletedAt: null }

export interface LookupTypeWriteInput {
  code: string
  name: string
  nameAr?: string | null
  description?: string | null
  moduleKey: string
  sourceKind?: string
  sourceRef?: string | null
  isLocked?: boolean
  isHierarchical?: boolean
  allowTenantValues?: boolean
  allowHide?: boolean
  allowRename?: boolean
  isSystem?: boolean
  icon?: string | null
  metadataSchema?: Record<string, unknown> | null
  sortOrder?: number
  isActive?: boolean
}

export interface ListLookupTypeOptions {
  moduleKey?: string
  search?: string
  includeInactive?: boolean
  // Omit to get system + tenant types; 'system' restricts to the shared catalog.
  scope?: 'all' | 'system'
}

function scopeWhere(tenantId: string | null, scope: ListLookupTypeOptions['scope']) {
  if (scope === 'system' || tenantId === null) {
    return { tenantId: null }
  }

  return { OR: [{ tenantId: null }, { tenantId }] }
}

export function listLookupTypes(
  tenantId: string | null,
  options: ListLookupTypeOptions = {},
  client: PrismaClientLike = prisma,
) {
  return client.lkpLookupType.findMany({
    where: {
      ...alive,
      ...scopeWhere(tenantId, options.scope),
      ...(options.moduleKey ? { moduleKey: options.moduleKey } : {}),
      ...(options.includeInactive ? {} : { isActive: true }),
      ...(options.search
        ? {
            OR: [
              { code: { contains: options.search, mode: 'insensitive' as const } },
              { name: { contains: options.search, mode: 'insensitive' as const } },
              { nameAr: { contains: options.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ moduleKey: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
  })
}

// Resolves a type code within a tenant's view. A tenant-owned type shadows a
// system type of the same code, matching the value-level shadowing rule.
export async function findLookupTypeByCode(
  tenantId: string | null,
  code: string,
  client: PrismaClientLike = prisma,
) {
  const matches = await client.lkpLookupType.findMany({
    where: { ...alive, code, ...scopeWhere(tenantId, 'all') },
  })

  // A tenant row wins over the seeded system row of the same code. Written
  // long-hand because `matches[0]` is typed non-optional, which would make the
  // `?? null` fallback look dead to the compiler.
  const systemRow = matches.find((row) => row.tenantId !== null)
  if (systemRow) return systemRow

  return matches.length > 0 ? matches[0] : null
}

export function findLookupTypeById(
  tenantId: string | null,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.lkpLookupType.findFirst({
    where: { id, ...alive, ...scopeWhere(tenantId, 'all') },
  })
}

export function countValuesByType(
  tenantId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.lkpLookupValue.groupBy({
    by: ['typeId'],
    where: {
      deletedAt: null,
      isActive: true,
      ...(tenantId === null ? { tenantId: null } : { OR: [{ tenantId: null }, { tenantId }] }),
    },
    _count: { _all: true },
  })
}

export function createLookupType(
  tenantId: string | null,
  input: LookupTypeWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.lkpLookupType.create({
    data: {
      tenantId,
      code: input.code.trim(),
      name: input.name.trim(),
      nameAr: input.nameAr ?? null,
      description: input.description ?? null,
      moduleKey: input.moduleKey,
      sourceKind: input.sourceKind ?? 'generic',
      sourceRef: input.sourceRef ?? null,
      isLocked: input.isLocked ?? false,
      isHierarchical: input.isHierarchical ?? false,
      allowTenantValues: input.allowTenantValues ?? true,
      allowHide: input.allowHide ?? true,
      allowRename: input.allowRename ?? true,
      // A tenant-authored type is never a system type, whatever the caller says.
      isSystem: tenantId === null ? (input.isSystem ?? true) : false,
      icon: input.icon ?? null,
      metadataSchema: toJsonInput(input.metadataSchema),
      sortOrder: input.sortOrder ?? 0,
      isActive: input.isActive ?? true,
      createdBy: actorId,
      updatedBy: actorId,
    },
  })
}

export async function updateLookupType(
  tenantId: string | null,
  id: string,
  input: Partial<LookupTypeWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const { metadataSchema, ...rest } = input
  const result = await client.lkpLookupType.updateMany({
    // updateMany, not update-by-id: this forces the scope into the WHERE so a
    // tenant can never edit another tenant's type.
    where: { id, tenantId, ...alive },
    data: {
      ...definedOnly(rest),
      ...(metadataSchema !== undefined ? { metadataSchema: toJsonInput(metadataSchema) } : {}),
      updatedBy: actorId,
    },
  })

  if (result.count === 0) return null
  return findLookupTypeById(tenantId, id, client)
}

export async function softDeleteLookupType(
  tenantId: string | null,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpLookupType.updateMany({
    where: { id, tenantId, ...alive },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })

  return result.count > 0
}

// Seed helper: upsert-by-code within a scope, without relying on a composite
// unique that Postgres cannot enforce over a NULL tenant_id.
export async function upsertSystemLookupType(
  input: LookupTypeWriteInput,
  client: PrismaClientLike = prisma,
) {
  const existing = await client.lkpLookupType.findFirst({
    where: { tenantId: null, code: input.code, deletedAt: null },
    select: { id: true },
  })

  if (!existing) {
    return createLookupType(null, input, null, client)
  }

  return client.lkpLookupType.update({
    where: { id: existing.id },
    data: {
      name: input.name,
      nameAr: input.nameAr ?? null,
      description: input.description ?? null,
      moduleKey: input.moduleKey,
      sourceKind: input.sourceKind ?? 'generic',
      sourceRef: input.sourceRef ?? null,
      isLocked: input.isLocked ?? false,
      isHierarchical: input.isHierarchical ?? false,
      allowTenantValues: input.allowTenantValues ?? true,
      allowHide: input.allowHide ?? true,
      allowRename: input.allowRename ?? true,
      icon: input.icon ?? null,
      metadataSchema: toJsonInput(input.metadataSchema),
      sortOrder: input.sortOrder ?? 0,
    },
  })
}
