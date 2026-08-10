import { prisma } from '#/server/db/client'
import type { PrismaClientLike } from '#/server/db/types'

// Data access for third-party delivery aggregators (ResDeliveryPartner).

export interface ResDeliveryPartnerWriteInput {
  branchId?: string | null
  code: string
  name: string
  phone?: string | null
  contactEmail?: string | null
  commissionRate?: string | number
  isActive?: boolean
}

export function listPartners(
  tenantId: string,
  options: { branchId?: string | null; includeInactive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.resDeliveryPartner.findMany({
    where: {
      tenantId,
      deletedAt: null,
      ...(options.includeInactive ? {} : { isActive: true }),
      // Branch-specific partners plus tenant-wide ones.
      ...(options.branchId
        ? { OR: [{ branchId: options.branchId }, { branchId: null }] }
        : {}),
    },
    orderBy: { name: 'asc' },
  })
}

export function findPartnerById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.resDeliveryPartner.findFirst({
    where: { id, tenantId, deletedAt: null },
  })
}

export function createPartner(
  tenantId: string,
  input: ResDeliveryPartnerWriteInput,
  client: PrismaClientLike = prisma,
) {
  return client.resDeliveryPartner.create({
    data: {
      tenantId,
      branchId: input.branchId ?? null,
      code: input.code.trim(),
      name: input.name.trim(),
      phone: input.phone ?? null,
      contactEmail: input.contactEmail ?? null,
      commissionRate: input.commissionRate ?? 0,
      isActive: input.isActive ?? true,
    },
  })
}

export async function updatePartner(
  tenantId: string,
  id: string,
  patch: Partial<Omit<ResDeliveryPartnerWriteInput, 'code'>>,
  client: PrismaClientLike = prisma,
) {
  const result = await client.resDeliveryPartner.updateMany({
    where: { id, tenantId, deletedAt: null },
    data: {
      ...(patch.branchId !== undefined ? { branchId: patch.branchId } : {}),
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
      ...(patch.contactEmail !== undefined
        ? { contactEmail: patch.contactEmail }
        : {}),
      ...(patch.commissionRate !== undefined
        ? { commissionRate: patch.commissionRate }
        : {}),
      ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
    },
  })
  return result.count > 0
}

export async function softDeletePartner(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  const result = await client.resDeliveryPartner.updateMany({
    where: { id, tenantId, deletedAt: null },
    data: { deletedAt: new Date(), isActive: false },
  })
  return result.count > 0
}
