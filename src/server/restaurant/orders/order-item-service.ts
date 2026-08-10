import { prisma } from '#/server/db/client'
import { NotFoundError, ValidationError } from '#/server/auth/errors'
import {
  hasConsumedInventory,
  itemStatusRank,
} from '#/server/restaurant/orders/order-state-machine'
import type {
  ResOrderItemStatusValue,
  ResOrderStatusValue,
} from '#/server/restaurant/orders/order-state-machine'
import {
  getOrder,
  recomputeOrderTotals,
} from '#/server/restaurant/orders/order-service'
import * as orderRepo from '#/server/repos/res-order-repo'
import type { CurrentUserContext } from '#/types/auth'

// Quantity edits on an open order's line. Kept out of order-service.ts (already
// at its size ceiling). Once the kitchen is actively preparing the line the
// captain voids-and-reorders instead — silently shrinking a line the cooks are
// plating loses food and money.

const EDITABLE_ITEM_STATUSES: ReadonlyArray<ResOrderItemStatusValue> = [
  'PENDING',
  'FIRED',
]

export interface UpdateItemQuantityInput {
  orderId: string
  itemId: string
  quantity: number
}

export async function updateItemQuantity(
  context: CurrentUserContext,
  tenantId: string,
  input: UpdateItemQuantityInput,
) {
  const order = await orderRepo.findOrderById(tenantId, input.orderId)
  if (!order) {
    throw new NotFoundError('Order not found')
  }
  if (
    hasConsumedInventory(order.status as ResOrderStatusValue) ||
    order.status === 'CANCELLED' ||
    order.status === 'VOIDED'
  ) {
    throw new ValidationError(
      'Cannot edit items on an order in its current state',
    )
  }

  const item = await prisma.resOrderItem.findFirst({
    where: { id: input.itemId, tenantId, orderId: input.orderId },
  })
  if (!item) {
    throw new NotFoundError('Order line not found')
  }
  if (item.status === 'VOIDED') {
    throw new ValidationError(
      'This line is voided — add the item again instead',
    )
  }
  if (
    itemStatusRank(item.status as ResOrderItemStatusValue) >
    Math.max(...EDITABLE_ITEM_STATUSES.map((status) => itemStatusRank(status)))
  ) {
    throw new ValidationError(
      'The kitchen is already preparing this line — void it and reorder instead',
    )
  }
  if (input.quantity <= 0) {
    throw new ValidationError(
      'Quantity must be greater than zero — void the line to remove it',
    )
  }

  const previousQuantity = item.quantity.toString()
  await prisma.$transaction(async (tx) => {
    await tx.resOrderItem.update({
      where: { id: item.id },
      data: { quantity: input.quantity },
    })
    await recomputeOrderTotals(tenantId, input.orderId, tx)
    await orderRepo.appendOrderEvent(
      tenantId,
      {
        orderId: input.orderId,
        fromStatus: order.status,
        toStatus: order.status,
        actorProfileId: context.profileId,
        payloadJson: {
          kind: 'item_qty',
          itemId: item.id,
          from: previousQuantity,
          to: String(input.quantity),
        },
      },
      tx,
    )
  })

  return getOrder(context, tenantId, input.orderId)
}
