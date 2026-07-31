import { prisma } from '#/server/db/client'
import type { Prisma, PosSessionStatus } from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'

export interface SessionCreateInput {
  registerId: string
  cashierProfileId: string
  warehouseId?: string | null
  openingFloat?: Prisma.Decimal | string | number
}

export function findSessionById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma
) {
  return client.posSession.findFirst({ where: { id, tenantId } })
}

export function listSessions(
  tenantId: string,
  filters: { status?: PosSessionStatus; take?: number } = {},
  client: PrismaClientLike = prisma
) {
  return client.posSession.findMany({
    where: { tenantId, ...(filters.status ? { status: filters.status } : {}) },
    orderBy: { openedAt: 'desc' },
    take: filters.take ?? 50,
  })
}

// A till may only have one open drawer at a time — this is the guard that stops
// two cashiers from sharing (and both being accountable for) the same cash.
export function findOpenSessionForRegister(
  tenantId: string,
  posRegisterId: string,
  client: PrismaClientLike = prisma
) {
  return client.posSession.findFirst({
    where: { tenantId, posRegisterId, status: 'OPEN' },
    orderBy: { openedAt: 'desc' },
  })
}

export function findSessionWithRegister(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma
) {
  return client.posSession.findFirst({
    where: { id, tenantId },
    include: { register: true },
  })
}

export function listSessionsWithRegister(
  tenantId: string,
  filters: {
    status?: PosSessionStatus
    posRegisterId?: string
    cashierProfileId?: string
    take?: number
  } = {},
  client: PrismaClientLike = prisma
) {
  return client.posSession.findMany({
    where: {
      tenantId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.posRegisterId ? { posRegisterId: filters.posRegisterId } : {}),
      ...(filters.cashierProfileId
        ? { cashierProfileId: filters.cashierProfileId }
        : {}),
    },
    include: { register: true },
    orderBy: { openedAt: 'desc' },
    take: filters.take ?? 50,
  })
}

export function markSessionReconciled(
  tenantId: string,
  id: string,
  reconciledByProfileId: string,
  client: PrismaClientLike = prisma
) {
  return client.posSession.updateMany({
    where: { id, tenantId, status: 'CLOSED' },
    data: {
      status: 'RECONCILED',
      reconciledByProfileId,
      reconciledAt: new Date(),
    },
  })
}

export function markSessionLateSales(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma
) {
  return client.posSession.updateMany({
    where: { id, tenantId },
    data: { hasLateSales: true },
  })
}

export function createSession(
  tenantId: string,
  input: SessionCreateInput,
  client: PrismaClientLike = prisma
) {
  return client.posSession.create({
    data: {
      tenantId,
      registerId: input.registerId,
      cashierProfileId: input.cashierProfileId,
      warehouseId: input.warehouseId ?? null,
      openingFloat: input.openingFloat ?? 0,
    },
  })
}

export async function closeSession(
  tenantId: string,
  id: string,
  data: {
    closingCash: Prisma.Decimal | string | number
    expectedCash: Prisma.Decimal | string | number
    variance: Prisma.Decimal | string | number
  },
  client: PrismaClientLike = prisma
) {
  const result = await client.posSession.updateMany({
    where: { id, tenantId, status: 'OPEN' },
    data: {
      status: 'CLOSED',
      closingCash: data.closingCash,
      expectedCash: data.expectedCash,
      variance: data.variance,
      closedAt: new Date(),
    },
  })

  return result.count > 0
}
