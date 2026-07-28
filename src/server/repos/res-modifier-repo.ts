import { prisma } from '#/server/db/client'
import type { ResModifierSelectionType } from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'

export interface ResModifierGroupWriteInput {
  branchId?: string | null
  code: string
  name: string
  selectionType?: ResModifierSelectionType
  minSelect?: number
  maxSelect?: number | null
  isRequired?: boolean
  displayOrder?: number
  isActive?: boolean
}

export interface ResModifierWriteInput {
  groupId: string
  productId?: string | null
  code: string
  name: string
  priceDelta?: string | number
  isDefault?: boolean
  displayOrder?: number
  isActive?: boolean
}

export function findModifierGroupById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.resModifierGroup.findFirst({
    where: { id, tenantId, deletedAt: null },
  })
}

export function findModifierById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.resModifier.findFirst({
    where: { id, tenantId, deletedAt: null },
  })
}

export function listModifierGroups(
  tenantId: string,
  options: { branchId?: string | null; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.resModifierGroup.findMany({
    where: {
      tenantId,
      deletedAt: null,
      ...(options.includeInactive ? {} : { isActive: true }),
      ...(options.branchId !== undefined ? { branchId: options.branchId } : {}),
    },
    orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
  })
}

export function createModifierGroup(
  tenantId: string,
  input: ResModifierGroupWriteInput,
  client: PrismaClientLike = prisma,
) {
  return client.resModifierGroup.create({
    data: {
      tenantId,
      branchId: input.branchId ?? null,
      code: input.code.trim(),
      name: input.name.trim(),
      selectionType: input.selectionType ?? 'SINGLE',
      minSelect: input.minSelect ?? 0,
      maxSelect: input.maxSelect ?? null,
      isRequired: input.isRequired ?? false,
      displayOrder: input.displayOrder ?? 0,
      isActive: input.isActive ?? true,
    },
  })
}

export async function updateModifierGroup(
  tenantId: string,
  id: string,
  data: Partial<Omit<ResModifierGroupWriteInput, 'branchId'>>,
  client: PrismaClientLike = prisma,
) {
  const result = await client.resModifierGroup.updateMany({
    where: { id, tenantId, deletedAt: null },
    data: {
      ...(data.code !== undefined ? { code: data.code.trim() } : {}),
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.selectionType !== undefined
        ? { selectionType: data.selectionType }
        : {}),
      ...(data.minSelect !== undefined ? { minSelect: data.minSelect } : {}),
      ...(data.maxSelect !== undefined
        ? { maxSelect: data.maxSelect ?? null }
        : {}),
      ...(data.isRequired !== undefined ? { isRequired: data.isRequired } : {}),
      ...(data.displayOrder !== undefined
        ? { displayOrder: data.displayOrder }
        : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    },
  })

  if (result.count === 0) {
    return null
  }

  return findModifierGroupById(tenantId, id, client)
}

export async function softDeleteModifierGroup(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  const result = await client.resModifierGroup.updateMany({
    where: { id, tenantId, deletedAt: null },
    data: { deletedAt: new Date(), isActive: false },
  })
  return result.count > 0
}

export function countItemAttachments(
  tenantId: string,
  modifierGroupId: string,
  client: PrismaClientLike = prisma,
) {
  return client.resMenuItemModifierGroup.count({
    where: { tenantId, modifierGroupId },
  })
}

export function listModifierGroupsByIds(
  tenantId: string,
  ids: ReadonlyArray<string>,
  client: PrismaClientLike = prisma,
) {
  if (ids.length === 0) {
    return Promise.resolve([])
  }

  return client.resModifierGroup.findMany({
    where: { tenantId, id: { in: [...ids] }, deletedAt: null },
  })
}

export function listModifiersByGroupIds(
  tenantId: string,
  groupIds: ReadonlyArray<string>,
  client: PrismaClientLike = prisma,
) {
  if (groupIds.length === 0) {
    return Promise.resolve([])
  }

  return client.resModifier.findMany({
    where: {
      tenantId,
      groupId: { in: [...groupIds] },
      deletedAt: null,
      isActive: true,
    },
    orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
  })
}

export function listModifiers(
  tenantId: string,
  groupId: string,
  options: { includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.resModifier.findMany({
    where: {
      tenantId,
      groupId,
      deletedAt: null,
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
  })
}

export function createModifier(
  tenantId: string,
  input: ResModifierWriteInput,
  client: PrismaClientLike = prisma,
) {
  return client.resModifier.create({
    data: {
      tenantId,
      groupId: input.groupId,
      productId: input.productId ?? null,
      code: input.code.trim(),
      name: input.name.trim(),
      priceDelta: input.priceDelta ?? 0,
      isDefault: input.isDefault ?? false,
      displayOrder: input.displayOrder ?? 0,
      isActive: input.isActive ?? true,
    },
  })
}

export async function updateModifier(
  tenantId: string,
  id: string,
  data: Partial<Omit<ResModifierWriteInput, 'groupId'>>,
  client: PrismaClientLike = prisma,
) {
  const result = await client.resModifier.updateMany({
    where: { id, tenantId, deletedAt: null },
    data: {
      ...(data.productId !== undefined
        ? { productId: data.productId ?? null }
        : {}),
      ...(data.code !== undefined ? { code: data.code.trim() } : {}),
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.priceDelta !== undefined ? { priceDelta: data.priceDelta } : {}),
      ...(data.isDefault !== undefined ? { isDefault: data.isDefault } : {}),
      ...(data.displayOrder !== undefined
        ? { displayOrder: data.displayOrder }
        : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    },
  })

  if (result.count === 0) {
    return null
  }

  return findModifierById(tenantId, id, client)
}

export async function softDeleteModifier(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  const result = await client.resModifier.updateMany({
    where: { id, tenantId, deletedAt: null },
    data: { deletedAt: new Date(), isActive: false },
  })
  return result.count > 0
}
