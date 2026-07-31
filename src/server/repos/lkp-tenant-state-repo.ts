import { prisma } from '#/server/db/client'
import { definedOnly, toJsonInput } from '#/server/lookups/lookup-dto'
import type { LookupScope } from '#/features/lookups/lookup-types'
import type { PrismaClientLike } from '#/server/db/types'

// Data access for `lkp_tenant_value_states` — the per-tenant hide / rename /
// recolour / reorder overlay over *system* reference rows, across every scope
// (lookup values, geography, currencies, timezones, languages).
//
// Unlike the other repos here, `tenantId` is never null: an override belongs to
// exactly one workspace by definition.

export interface TenantValueStateWriteInput {
  isHidden?: boolean
  isFavorite?: boolean
  labelOverride?: string | null
  labelArOverride?: string | null
  colorOverride?: string | null
  sortOrderOverride?: number | null
  metadataOverride?: Record<string, unknown> | null
}

export function listStatesForScope(
  tenantId: string,
  scope: LookupScope,
  targetIds?: ReadonlyArray<string>,
  client: PrismaClientLike = prisma,
) {
  return client.lkpTenantValueState.findMany({
    where: {
      tenantId,
      scope,
      ...(targetIds ? { targetId: { in: [...targetIds] } } : {}),
    },
  })
}

export function findState(
  tenantId: string,
  scope: LookupScope,
  targetId: string,
  client: PrismaClientLike = prisma,
) {
  return client.lkpTenantValueState.findFirst({ where: { tenantId, scope, targetId } })
}

export function upsertState(
  tenantId: string,
  scope: LookupScope,
  targetId: string,
  input: TenantValueStateWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const { metadataOverride, ...rest } = input
  const overrides = {
    ...definedOnly(rest),
    ...(metadataOverride !== undefined
      ? { metadataOverride: toJsonInput(metadataOverride) }
      : {}),
  }

  return client.lkpTenantValueState.upsert({
    where: { tenantId_scope_targetId: { tenantId, scope, targetId } },
    update: { ...overrides, updatedBy: actorId },
    create: {
      tenantId,
      scope,
      targetId,
      ...overrides,
      createdBy: actorId,
      updatedBy: actorId,
    },
  })
}

// "Reset to default" — deleting the row is the reset, so a later change to the
// system value flows through again instead of being frozen by a stale override.
export async function clearState(
  tenantId: string,
  scope: LookupScope,
  targetId: string,
  client: PrismaClientLike = prisma,
) {
  const result = await client.lkpTenantValueState.deleteMany({
    where: { tenantId, scope, targetId },
  })

  return result.count > 0
}

export async function reorderStates(
  tenantId: string,
  scope: LookupScope,
  entries: ReadonlyArray<{ targetId: string; sortOrder: number }>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  for (const entry of entries) {
    await upsertState(
      tenantId,
      scope,
      entry.targetId,
      { sortOrderOverride: entry.sortOrder },
      actorId,
      client,
    )
  }
}

export function countOverridesByScope(tenantId: string, client: PrismaClientLike = prisma) {
  return client.lkpTenantValueState.groupBy({
    by: ['scope'],
    where: { tenantId },
    _count: { _all: true },
  })
}
