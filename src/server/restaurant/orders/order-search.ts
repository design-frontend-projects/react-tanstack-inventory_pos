import { prisma } from '#/server/db/client'
import type {
  ResOrderStatus,
  ResOrderType,
} from '#/server/db/generated/prisma/client'
import { serializeOrder } from '#/server/restaurant/orders/order-dto'
import type { CurrentUserContext } from '#/types/auth'

// Order search for the captain terminal's Orders tab: number/note text,
// status, type, and date-range filters in one query. Read-only; kept out of
// order-service.ts (size ceiling).

export interface OrderSearchInput {
  branchId?: string
  query?: string
  status?: ResOrderStatus
  orderType?: ResOrderType
  from?: string
  to?: string
  limit?: number
}

export async function searchOrders(
  _context: CurrentUserContext,
  tenantId: string,
  input: OrderSearchInput,
) {
  const query = input.query?.trim()
  const rows = await prisma.resOrder.findMany({
    where: {
      tenantId,
      deletedAt: null,
      ...(input.branchId ? { branchId: input.branchId } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.orderType ? { orderType: input.orderType } : {}),
      ...(input.from || input.to
        ? {
            createdAt: {
              ...(input.from ? { gte: new Date(input.from) } : {}),
              ...(input.to ? { lt: new Date(input.to) } : {}),
            },
          }
        : {}),
      ...(query
        ? {
            OR: [
              { orderNumber: { contains: query, mode: 'insensitive' } },
              { invoiceNumber: { contains: query, mode: 'insensitive' } },
              { notes: { contains: query, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: { items: { include: { modifiers: true } }, payments: true },
    orderBy: { createdAt: 'desc' },
    take: Math.min(input.limit ?? 100, 200),
  })

  return rows.map(serializeOrder)
}
