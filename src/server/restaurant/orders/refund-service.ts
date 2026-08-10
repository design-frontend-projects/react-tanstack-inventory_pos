import { prisma } from '#/server/db/client'
import { Prisma } from '#/server/db/generated/prisma/client'
import type { ResPaymentMethod } from '#/server/db/generated/prisma/client'
import { NotFoundError, ValidationError } from '#/server/auth/errors'
import { appendDomainEvent } from '#/server/events/event-outbox'
import { postMovement } from '#/server/inventory/movement-engine'
import {
  allocateRefundToOriginalTenders,
  assertReturnable,
  computeRefundLineAmounts,
  isFullyRefunded,
  returnableQty,
  shouldRestock,
  sumRefundTotals,
} from '#/server/pos/engine/refund-math'
import type { OriginalLine } from '#/server/pos/engine/refund-math'
import * as orderRepo from '#/server/repos/res-order-repo'
import * as recipeRepo from '#/server/repos/res-recipe-repo'
import type { CurrentUserContext } from '#/types/auth'

// Line-level refunds for settled restaurant orders. The arithmetic — including
// proportional discount/tax shares — is the same pure refund-math the retail
// POS return service uses: a partial refund hands back the same PROPORTION of
// what the guest actually paid, never quantity × menu price.
//
// A refund never re-opens the kitchen flow: the order stays COMPLETED on a
// partial refund and only moves to REFUNDED once every unit is refunded.
// Refund numbers derive from the order number (CR-{order}-{n}) — see the
// migration header for why there is no REFUND sequence type.

export interface RefundLineView {
  orderItemId: string
  name: string
  quantity: string
  refundedQty: string
  refundableQty: string
  unitPrice: string
  lineTax: string
  lineTotal: string
}

export interface OrderRefundView {
  id: string
  refundNumber: string
  reason: string | null
  grandTotal: string
  taxTotal: string
  restocked: boolean
  isFull: boolean
  createdAt: Date
}

function toOriginalLine(item: {
  id: string
  quantity: Prisma.Decimal
  refundedQty: Prisma.Decimal
  unitPrice: Prisma.Decimal
  lineDiscount: Prisma.Decimal
  lineTax: Prisma.Decimal
  lineTotal: Prisma.Decimal
}): OriginalLine {
  return {
    id: item.id,
    quantity: item.quantity.toString(),
    refundedQty: item.refundedQty.toString(),
    unitPrice: item.unitPrice.toString(),
    discount: item.lineDiscount.toString(),
    taxAmount: item.lineTax.toString(),
    lineTotal: item.lineTotal.toString(),
  }
}

// Everything the refund dialog needs: refundable caps per line, tender headroom,
// and what has already been given back.
export async function getOrderForRefund(
  _context: CurrentUserContext,
  tenantId: string,
  orderId: string,
) {
  const order = await orderRepo.findOrderWithLines(tenantId, orderId)
  if (!order) {
    throw new NotFoundError('Order not found')
  }
  if (order.status !== 'COMPLETED' && order.status !== 'REFUNDED') {
    throw new ValidationError('Only settled orders can be refunded')
  }

  const refunds = await prisma.resOrderRefund.findMany({
    where: { tenantId, orderId },
    orderBy: { createdAt: 'asc' },
  })

  const lines: Array<RefundLineView> = (order.items ?? [])
    .filter((item) => item.status !== 'VOIDED')
    .map((item) => ({
      orderItemId: item.id,
      name: item.name,
      quantity: item.quantity.toString(),
      refundedQty: item.refundedQty.toString(),
      refundableQty: returnableQty(toOriginalLine(item)),
      unitPrice: item.unitPrice.toString(),
      lineTax: item.lineTax.toString(),
      lineTotal: item.lineTotal.toString(),
    }))

  const payments = (order.payments ?? []).map((payment) => ({
    id: payment.id,
    method: payment.method,
    status: payment.status,
    amount: payment.amount.toString(),
  }))

  const previousRefunds: Array<OrderRefundView> = refunds.map((refund) => ({
    id: refund.id,
    refundNumber: refund.refundNumber,
    reason: refund.reason,
    grandTotal: refund.grandTotal.toString(),
    taxTotal: refund.taxTotal.toString(),
    restocked: refund.restocked,
    isFull: refund.isFull,
    createdAt: refund.createdAt,
  }))

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    currencyCode: order.currencyCode,
    grandTotal: order.grandTotal.toString(),
    amountPaid: order.amountPaid.toString(),
    lines,
    payments,
    previousRefunds,
  }
}

export interface CreateOrderRefundInput {
  orderId: string
  lines: ReadonlyArray<{
    orderItemId: string
    quantity: string
    restock?: boolean | null
  }>
  reason?: string | null
  reasonId?: string | null
  // Explicit reversal tenders; when absent the refund goes back the way it
  // came, pro-rata across the original capture rows.
  refundTenders?: ReadonlyArray<{
    method: ResPaymentMethod
    amount: string
    reference?: string | null
  }> | null
}

export async function createOrderRefund(
  context: CurrentUserContext,
  tenantId: string,
  input: CreateOrderRefundInput,
) {
  const order = await orderRepo.findOrderWithLines(tenantId, input.orderId)
  if (!order) {
    throw new NotFoundError('Order not found')
  }
  if (order.status !== 'COMPLETED') {
    throw new ValidationError(
      order.status === 'REFUNDED'
        ? 'This order is already fully refunded'
        : 'Only completed orders can be refunded',
    )
  }
  if (input.lines.length === 0) {
    throw new ValidationError('Select at least one line to refund')
  }

  const liveItems = (order.items ?? []).filter(
    (item) => item.status !== 'VOIDED',
  )
  const itemById = new Map(liveItems.map((item) => [item.id, item]))

  // Validate caps and compute proportional amounts before writing anything.
  const refundLines = input.lines.map((line) => {
    const item = itemById.get(line.orderItemId)
    if (!item) {
      throw new NotFoundError('Order line not found')
    }
    const original = toOriginalLine(item)
    const check = assertReturnable(original, line.quantity)
    if (!check.ok) {
      throw new ValidationError(`${item.name}: ${check.reason}`)
    }
    return {
      item,
      restock: shouldRestock({ requested: line.restock }),
      amounts: computeRefundLineAmounts(original, line.quantity),
    }
  })
  const duplicateCheck = new Set(refundLines.map((line) => line.item.id))
  if (duplicateCheck.size !== refundLines.length) {
    throw new ValidationError('Each line can appear only once in a refund')
  }

  const totals = sumRefundTotals(refundLines.map((line) => line.amounts))

  // Reversal tenders: caller-specified, or back the way the money came.
  const captured = (order.payments ?? []).filter(
    (payment) => payment.status === 'CAPTURED',
  )
  const refundedByMethod = new Map<string, Prisma.Decimal>()
  for (const payment of order.payments ?? []) {
    if (payment.status === 'REFUNDED') {
      refundedByMethod.set(
        payment.method,
        (refundedByMethod.get(payment.method) ?? new Prisma.Decimal(0)).plus(
          new Prisma.Decimal(payment.amount).abs(),
        ),
      )
    }
  }
  const consumedHeadroom = new Map<string, Prisma.Decimal>()
  const tenders =
    input.refundTenders && input.refundTenders.length > 0
      ? input.refundTenders.map((tender) => ({
          method: tender.method,
          amount: tender.amount,
          reference: tender.reference ?? null,
        }))
      : allocateRefundToOriginalTenders(
          captured.map((payment) => {
            // Spread the already-refunded total for a method across its capture
            // rows in order, so headroom is never counted twice.
            const already =
              refundedByMethod.get(payment.method) ?? new Prisma.Decimal(0)
            const used =
              consumedHeadroom.get(payment.method) ?? new Prisma.Decimal(0)
            const rowAmount = new Prisma.Decimal(payment.amount)
            const rowRefunded = Prisma.Decimal.min(
              rowAmount,
              already.minus(used),
            )
            consumedHeadroom.set(
              payment.method,
              used.plus(Prisma.Decimal.max(rowRefunded, new Prisma.Decimal(0))),
            )
            return {
              methodCode: payment.method,
              kind: payment.method,
              amount: rowAmount.toString(),
              alreadyRefunded: Prisma.Decimal.max(
                rowRefunded,
                new Prisma.Decimal(0),
              ).toString(),
            }
          }),
          totals.grandTotal,
        ).map((allocation) => ({
          method: allocation.methodCode as ResPaymentMethod,
          amount: allocation.amount,
          reference: null,
        }))

  const tenderTotal = tenders.reduce(
    (sum, tender) => sum.plus(new Prisma.Decimal(tender.amount)),
    new Prisma.Decimal(0),
  )
  if (!tenderTotal.equals(new Prisma.Decimal(totals.grandTotal))) {
    throw new ValidationError(
      `Refund tenders (${tenderTotal.toString()}) must equal the refund total (${totals.grandTotal})`,
    )
  }

  const isFull = isFullyRefunded(
    liveItems.map(toOriginalLine),
    refundLines.map((line) => ({
      posSaleLineId: line.item.id,
      quantity: line.amounts.quantity,
    })),
  )
  const anyRestock = refundLines.some((line) => line.restock)

  const created = await prisma.$transaction(async (tx) => {
    const existingCount = await tx.resOrderRefund.count({
      where: { tenantId, orderId: order.id },
    })
    const refund = await tx.resOrderRefund.create({
      data: {
        tenantId,
        orderId: order.id,
        refundNumber: `CR-${order.orderNumber}-${existingCount + 1}`,
        reason: input.reason ?? null,
        reasonId: input.reasonId ?? null,
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxTotal: totals.taxTotal,
        grandTotal: totals.grandTotal,
        restocked: anyRestock,
        isFull,
        createdByProfileId: context.profileId,
      },
    })

    for (const line of refundLines) {
      await tx.resOrderRefundLine.create({
        data: {
          tenantId,
          refundId: refund.id,
          orderItemId: line.item.id,
          quantity: line.amounts.quantity,
          unitPrice: line.amounts.unitPrice,
          lineDiscount: line.amounts.discount,
          lineTax: line.amounts.taxAmount,
          lineTotal: line.amounts.lineTotal,
          restock: line.restock,
        },
      })
      await tx.resOrderItem.update({
        where: { id: line.item.id },
        data: { refundedQty: { increment: line.amounts.quantity } },
      })
    }

    for (const tender of tenders) {
      await orderRepo.addPayment(
        tenantId,
        {
          orderId: order.id,
          method: tender.method,
          amount: new Prisma.Decimal(tender.amount).negated().toString(),
          reference: tender.reference,
          createdByProfileId: context.profileId,
          status: 'REFUNDED',
        },
        tx,
      )
    }
    await orderRepo.incrementAmountPaid(
      tenantId,
      order.id,
      new Prisma.Decimal(totals.grandTotal).negated().toString(),
      tx,
    )

    if (anyRestock) {
      await restockRefundLines(tx, {
        tenantId,
        order,
        lines: refundLines
          .filter((line) => line.restock)
          .map((line) => ({
            orderItemId: line.item.id,
            menuItemId: line.item.menuItemId,
            quantity: line.amounts.quantity,
          })),
        performedByProfileId: context.profileId,
      })
    }

    if (isFull) {
      await orderRepo.setStatusIf(
        tenantId,
        order.id,
        'COMPLETED',
        'REFUNDED',
        {},
        tx,
      )
    }

    await orderRepo.appendOrderEvent(
      tenantId,
      {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: isFull ? 'REFUNDED' : 'COMPLETED',
        actorProfileId: context.profileId,
        reason: input.reason ?? null,
        payloadJson: {
          kind: 'refund',
          refundId: refund.id,
          refundNumber: refund.refundNumber,
          amount: totals.grandTotal,
          isFull,
        },
      },
      tx,
    )
    await appendDomainEvent(tx, {
      tenantId,
      eventType: 'restaurant_order.refunded',
      aggregateType: 'restaurant_order',
      aggregateId: order.id,
      customerId: order.customerId,
      actorProfileId: context.profileId,
      payload: {
        documentNumber: order.orderNumber,
        amount: totals.grandTotal,
        reason: input.reason ?? null,
      },
    })

    return { id: refund.id, refundNumber: refund.refundNumber }
  })

  return {
    refundId: created.id,
    refundNumber: created.refundNumber,
    isFull,
    totals,
  }
}

// Put refunded goods back on the shelf: the exact inverse of the consumption
// recipe explosion — menu item -> approved recipe -> stock-tracked ingredients.
async function restockRefundLines(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string
    order: {
      id: string
      orderNumber: string
      warehouseId: string | null
      locationId: string | null
    }
    lines: ReadonlyArray<{
      orderItemId: string
      menuItemId: string
      quantity: string
    }>
    performedByProfileId: string
  },
) {
  if (!input.order.warehouseId || !input.order.locationId) {
    return
  }

  for (const line of input.lines) {
    const recipes = await recipeRepo.listRecipes(
      input.tenantId,
      { menuItemId: line.menuItemId, status: 'APPROVED' },
      tx,
    )
    if (recipes.length === 0 || !recipes[0].currentVersionId) {
      continue
    }
    const recipeLines = await recipeRepo.listLines(
      input.tenantId,
      recipes[0].currentVersionId,
      tx,
    )
    if (recipeLines.length === 0) {
      continue
    }

    const productIds = [...new Set(recipeLines.map((l) => l.productId))]
    const products = await tx.product.findMany({
      where: { id: { in: productIds }, tenantId: input.tenantId },
      select: {
        id: true,
        baseUomId: true,
        trackingPolicy: true,
        isStockTracked: true,
      },
    })
    const productById = new Map(products.map((p) => [p.id, p]))

    for (const recipeLine of recipeLines) {
      if (recipeLine.isOptional) {
        continue
      }
      const product = productById.get(recipeLine.productId)
      if (
        !product ||
        !product.isStockTracked ||
        product.trackingPolicy !== 'NONE'
      ) {
        continue
      }
      // Waste is not reversed — it was genuinely lost during preparation.
      const restockQty = new Prisma.Decimal(line.quantity).times(
        recipeLine.quantity,
      )
      if (restockQty.lte(0)) {
        continue
      }
      await postMovement(tx, {
        tenantId: input.tenantId,
        productId: recipeLine.productId,
        variantId: recipeLine.variantId ?? null,
        movementType: 'SALES_RETURN',
        direction: 'IN',
        quantity: restockQty,
        uomId: recipeLine.uomId ?? product.baseUomId,
        warehouseId: input.order.warehouseId,
        locationId: input.order.locationId,
        sourceDocType: 'RESTAURANT_ORDER',
        sourceDocId: input.order.id,
        sourceDocLineId: line.orderItemId,
        sourceDocNumber: input.order.orderNumber,
        performedByProfileId: input.performedByProfileId,
        trackingPolicy: product.trackingPolicy,
        allowNegative: true,
      })
    }
  }
}
