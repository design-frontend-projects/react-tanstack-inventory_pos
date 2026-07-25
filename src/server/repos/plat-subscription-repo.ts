import { prisma } from '#/server/db/client'
import type { Prisma } from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'

// Cross-tenant subscription access for the platform tier (OwnerTenantSubscription
// + plat_ billing satellites). Guarded by requirePlatformPermission upstream.

const subscriptionListInclude = {
  tenant: {
    select: { id: true, name: true, slug: true, status: true },
  },
  plan: {
    select: {
      id: true,
      code: true,
      name: true,
      priceMonthly: true,
      priceYearly: true,
      currency: true,
    },
  },
} satisfies Prisma.OwnerTenantSubscriptionInclude

export type PlatSubscriptionListRow =
  Prisma.OwnerTenantSubscriptionGetPayload<{
    include: typeof subscriptionListInclude
  }>

export async function listSubscriptions(
  filters: {
    search?: string
    status?: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'EXPIRED'
    planId?: string
    skip?: number
    take?: number
  } = {},
  client: PrismaClientLike = prisma,
): Promise<{ rows: Array<PlatSubscriptionListRow>; total: number }> {
  const where: Prisma.OwnerTenantSubscriptionWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.planId ? { planId: filters.planId } : {}),
    ...(filters.search
      ? {
          tenant: {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' } },
              { slug: { contains: filters.search, mode: 'insensitive' } },
            ],
          },
        }
      : {}),
  }

  const [rows, total] = await Promise.all([
    client.ownerTenantSubscription.findMany({
      where,
      include: subscriptionListInclude,
      orderBy: { startedAt: 'desc' },
      skip: filters.skip ?? 0,
      take: filters.take ?? 25,
    }),
    client.ownerTenantSubscription.count({ where }),
  ])

  return { rows, total }
}

const subscriptionDetailInclude = {
  tenant: {
    select: { id: true, name: true, slug: true, status: true },
  },
  plan: true,
  events: {
    orderBy: { createdAt: 'desc' as const },
    take: 50,
  },
  invoices: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
    include: {
      lines: { orderBy: { sortOrder: 'asc' as const } },
      payments: {
        where: { deletedAt: null },
        orderBy: { paidAt: 'desc' as const },
      },
    },
  },
} satisfies Prisma.OwnerTenantSubscriptionInclude

export type PlatSubscriptionDetailRow =
  Prisma.OwnerTenantSubscriptionGetPayload<{
    include: typeof subscriptionDetailInclude
  }>

export function findSubscriptionDetail(
  subscriptionId: string,
  client: PrismaClientLike = prisma,
): Promise<PlatSubscriptionDetailRow | null> {
  return client.ownerTenantSubscription.findFirst({
    where: { id: subscriptionId },
    include: subscriptionDetailInclude,
  })
}

export function findSubscriptionBase(
  subscriptionId: string,
  client: PrismaClientLike = prisma,
) {
  return client.ownerTenantSubscription.findFirst({
    where: { id: subscriptionId },
    include: {
      tenant: { select: { id: true, name: true } },
      plan: true,
    },
  })
}

export function appendSubscriptionEvent(
  input: {
    subscriptionId: string
    eventType:
      | 'CREATED'
      | 'RENEWED'
      | 'UPGRADED'
      | 'DOWNGRADED'
      | 'CANCELED'
      | 'PAUSED'
      | 'RESUMED'
      | 'EXTENDED'
      | 'REFUNDED'
      | 'TRIAL_STARTED'
      | 'TRIAL_ENDED'
      | 'STATUS_CHANGED'
    fromPlanId?: string | null
    toPlanId?: string | null
    amount?: Prisma.Decimal | number | string | null
    currency?: string | null
    notes?: string | null
    actorProfileId?: string | null
  },
  client: PrismaClientLike = prisma,
) {
  return client.platSubscriptionEvent.create({
    data: {
      subscriptionId: input.subscriptionId,
      eventType: input.eventType,
      fromPlanId: input.fromPlanId ?? null,
      toPlanId: input.toPlanId ?? null,
      amount: input.amount ?? null,
      currency: input.currency ?? null,
      notes: input.notes ?? null,
      actorProfileId: input.actorProfileId ?? null,
    },
  })
}

export async function nextInvoiceNumber(
  client: PrismaClientLike = prisma,
): Promise<string> {
  const latest = await client.platInvoice.findFirst({
    orderBy: { number: 'desc' },
    select: { number: true },
  })
  const lastSequence = latest
    ? Number.parseInt(latest.number.replace(/^PINV-/, ''), 10)
    : 0

  return `PINV-${String((Number.isFinite(lastSequence) ? lastSequence : 0) + 1).padStart(6, '0')}`
}

const invoiceInclude = {
  lines: { orderBy: { sortOrder: 'asc' as const } },
  payments: {
    where: { deletedAt: null },
    orderBy: { paidAt: 'desc' as const },
  },
  tenant: { select: { id: true, name: true } },
} satisfies Prisma.PlatInvoiceInclude

export type PlatInvoiceRow = Prisma.PlatInvoiceGetPayload<{
  include: typeof invoiceInclude
}>

export function findInvoiceById(
  invoiceId: string,
  client: PrismaClientLike = prisma,
): Promise<PlatInvoiceRow | null> {
  return client.platInvoice.findFirst({
    where: { id: invoiceId, deletedAt: null },
    include: invoiceInclude,
  })
}
