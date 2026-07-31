import { prisma } from '#/server/db/client'
import { Prisma } from '#/server/db/generated/prisma/client'
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '#/server/auth/errors'
import { dec } from '#/lib/money/decimal'
import { appendDomainEvent } from '#/server/events/event-outbox'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import { postMovement } from '#/server/inventory/movement-engine'
import {
  releaseReservationsForSource,
  reserveStock,
} from '#/server/inventory/reservation-service'
import { getEffectiveSettings } from '#/server/pos/config-service'
import { priceCart } from '#/server/pos/price-cart-service'
import { issueStoreCreditInTx } from '#/server/pos/store-credit-service'
import {
  buildInstallmentSchedule,
  layawayBalance,
} from '#/server/pos/engine/layaway-math'
import {
  serializeLayawayPlan,
  serializeOptionsFor,
  serializePosSaleFull,
} from '#/server/pos/pos-dto'
import * as configRepo from '#/server/repos/pos-config-repo'
import * as opsRepo from '#/server/repos/pos-ops-repo'
import type { PriceCartInput } from '#/server/pos/price-cart-service'
import type {
  PaymentMethod,
  PosOrderType,
} from '#/server/db/generated/prisma/client'
import type { CurrentUserContext } from '#/types/auth'

// Layaway: the customer pays over time and collects the goods at the end.
//
// The stock is RESERVED, not issued — `available` drops so the goods cannot be
// sold twice, but no ledger movement happens and no COGS is recognised until the
// customer actually takes them. Completion fulfils the reservation and issues the
// stock through the same movement engine as any sale; cancellation releases the
// hold and refunds what was paid, less whatever cancellation fee the tenant set.

const TENDER_KIND_TO_LEGACY: Record<string, PaymentMethod> = {
  CASH: 'CASH',
  CARD: 'CARD',
  BANK_TRANSFER: 'BANK_TRANSFER',
  WALLET: 'WALLET',
  CREDIT: 'CREDIT',
  CHEQUE: 'CHEQUE',
  GIFT_CARD: 'WALLET',
  STORE_CREDIT: 'WALLET',
  LOYALTY_POINTS: 'WALLET',
}

export interface CreateLayawayInput extends PriceCartInput {
  posSessionId?: string | null
  customerName?: string | null
  notes?: string | null
  depositAmount: string
  depositMethodCode: string
  installmentCount?: number
  firstDueDate?: string | null
  dueEveryDays?: number
  expiresAt?: string | null
}

async function requirePlan(tenantId: string, planId: string) {
  const plan = await prisma.posLayawayPlan.findFirst({
    where: { id: planId, tenantId },
  })
  if (!plan) {
    throw new NotFoundError('Layaway plan not found')
  }
  return plan
}

export async function createLayaway(
  context: CurrentUserContext,
  tenantId: string,
  input: CreateLayawayInput,
) {
  if (input.lines.length === 0) {
    throw new ValidationError('A layaway needs at least one line.')
  }
  if (!input.customerId) {
    throw new ValidationError('A layaway must be tied to a customer.')
  }

  const settings = await getEffectiveSettings(
    tenantId,
    input.registerId ?? null,
  )
  const priced = await priceCart(context, tenantId, input)

  const warehouseId = priced.warehouseId ?? settings.defaultWarehouseId
  const locationId = settings.defaultLocationId
  if (!warehouseId || !locationId) {
    throw new ValidationError(
      'POS settings must define a default warehouse and location',
    )
  }

  const total = dec(priced.totals.grandTotal)
  const deposit = dec(input.depositAmount)
  if (!deposit.greaterThan(0)) {
    throw new ValidationError('A layaway needs a deposit.')
  }
  if (deposit.greaterThan(total)) {
    throw new ValidationError('The deposit cannot exceed the layaway total.')
  }

  return prisma.$transaction(
    async (tx) => {
      const documentNumber = await nextDocumentNumber(tx, {
        tenantId,
        documentType: 'SALES_ORDER',
        scope: 'pos_layaway',
      })

      const sale = await tx.posSale.create({
        data: {
          tenantId,
          documentNumber,
          receiptNumber: documentNumber,
          posSessionId: input.posSessionId ?? null,
          customerId: input.customerId,
          customerNameSnapshot: input.customerName ?? null,
          warehouseId,
          locationId,
          cashierProfileId: context.profileId,
          orderType: (input.orderType ??
            settings.defaultOrderType) as PosOrderType,
          saleKind: 'LAYAWAY',
          // Stays OPEN until the balance is cleared; that is what keeps an
          // uncollected layaway out of the day's revenue.
          status: 'OPEN',
          saleDate: new Date(),
          currencyCode: priced.currencyCode,
          baseCurrencyCode: priced.currencyCode,
          priceListId: priced.priceListId,
          subtotal: priced.totals.subtotal,
          discountTotal: priced.totals.discountTotal,
          taxTotal: priced.totals.taxTotal,
          grandTotal: priced.totals.grandTotal,
          baseGrandTotal: priced.totals.grandTotal,
          costTotal: priced.costTotal,
          amountPaid: deposit.toFixed(2),
          notes: input.notes ?? null,
          createdByProfileId: context.profileId,
          lines: {
            create: priced.lines.map((line, index) => ({
              tenantId,
              lineNo: index + 1,
              productId: line.productId,
              variantId: line.variantId,
              uomId: line.uomId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              originalUnitPrice: line.originalUnitPrice,
              discount: line.discountTotal,
              taxAmount: line.taxAmount,
              lineTotal: line.lineTotal,
              isBundleComponent: line.isBundleComponent,
              issuesStock: line.issuesStock,
            })),
          },
        },
        include: { lines: { orderBy: { lineNo: 'asc' } } },
      })

      // Hold the goods. Reserving raises `reserved` under the balance row lock,
      // so a second customer cannot buy what this one is paying off.
      let firstReservationId: string | null = null
      for (const line of sale.lines) {
        if (!line.issuesStock || !dec(line.quantity).greaterThan(0)) {
          continue
        }
        const reservation = await reserveStock(tx, tenantId, {
          reservationType: 'SALES_ORDER',
          productId: line.productId,
          variantId: line.variantId,
          warehouseId,
          locationId,
          uomId: line.uomId,
          quantity: new Prisma.Decimal(line.quantity),
          sourceDocType: 'POS_SALE',
          sourceDocId: sale.id,
          sourceDocLineId: line.id,
          sourceDocNumber: documentNumber,
          reservedByProfileId: context.profileId,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        })
        firstReservationId = firstReservationId ?? reservation.id
      }

      // Deposit.
      const method = await configRepo.findPaymentMethodByCode(
        tenantId,
        input.depositMethodCode,
        tx,
      )
      await tx.posPayment.create({
        data: {
          tenantId,
          posSaleId: sale.id,
          method: TENDER_KIND_TO_LEGACY[method?.kind ?? 'CASH'] ?? 'CASH',
          posPaymentMethodId: method?.id ?? null,
          amount: deposit.toFixed(2),
          baseAmount: deposit.toFixed(2),
          tenderedAmount: deposit.toFixed(2),
          changeAmount: '0',
          currencyCode: priced.currencyCode,
          status: 'CAPTURED',
          reference: documentNumber,
          splitLabel: 'Deposit',
          capturedAt: new Date(),
        },
      })

      const schedule = buildInstallmentSchedule({
        total: total.toFixed(2),
        deposit: deposit.toFixed(2),
        installmentCount: input.installmentCount ?? 1,
        firstDueDate: input.firstDueDate ?? null,
        dueEveryDays: input.dueEveryDays ?? 30,
      })

      const plan = await opsRepo.createLayawayPlan(
        tenantId,
        {
          posSaleId: sale.id,
          documentNumber,
          totalAmount: total.toFixed(2),
          depositAmount: deposit.toFixed(2),
          paidAmount: deposit.toFixed(2),
          balanceDue: total.minus(deposit).toFixed(2),
          installmentCount: schedule.length,
          nextDueDate: schedule[0]?.dueDate ?? null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          reservationId: firstReservationId,
          notes: input.notes ?? null,
        },
        tx,
      )

      await createAuditLog(
        {
          tenantId,
          actorProfileId: context.profileId,
          actorEmail: context.email,
          actionKey: 'pos.layaway_create',
          entityType: 'pos_layaway_plan',
          entityId: plan.id,
          newValues: {
            documentNumber,
            totalAmount: total.toFixed(2),
            depositAmount: deposit.toFixed(2),
            installmentCount: schedule.length,
          },
        },
        tx,
      )

      return {
        plan: serializeLayawayPlan(plan),
        schedule,
        sale: serializePosSaleFull(
          { ...sale, payments: [] },
          serializeOptionsFor(context),
        ),
      }
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: 30_000,
    },
  )
}

export async function recordInstallment(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    planId: string
    amount: string
    methodCode: string
    reference?: string | null
    nextDueDate?: string | null
  },
) {
  const amount = dec(input.amount)
  if (!amount.greaterThan(0)) {
    throw new ValidationError('An instalment must be greater than zero.')
  }

  return prisma.$transaction(async (tx) => {
    const plan = await tx.posLayawayPlan.findFirst({
      where: { id: input.planId, tenantId },
    })
    if (!plan) {
      throw new NotFoundError('Layaway plan not found')
    }
    if (plan.status !== 'ACTIVE') {
      throw new ConflictError('This layaway is no longer active.')
    }

    const balance = layawayBalance({
      total: plan.totalAmount.toString(),
      paid: plan.paidAmount.toString(),
    })
    if (amount.greaterThan(dec(balance))) {
      throw new ValidationError(
        `That is more than the ${balance} still owed on this layaway.`,
      )
    }

    const method = await configRepo.findPaymentMethodByCode(
      tenantId,
      input.methodCode,
      tx,
    )

    await tx.posPayment.create({
      data: {
        tenantId,
        posSaleId: plan.posSaleId,
        method: TENDER_KIND_TO_LEGACY[method?.kind ?? 'CASH'] ?? 'CASH',
        posPaymentMethodId: method?.id ?? null,
        amount: amount.toFixed(2),
        baseAmount: amount.toFixed(2),
        tenderedAmount: amount.toFixed(2),
        changeAmount: '0',
        status: 'CAPTURED',
        reference: input.reference ?? plan.documentNumber,
        splitLabel: 'Instalment',
        capturedAt: new Date(),
      },
    })

    const paid = dec(plan.paidAmount).plus(amount)
    const due = dec(plan.totalAmount).minus(paid)

    await opsRepo.updateLayawayPlan(
      tenantId,
      plan.id,
      {
        paidAmount: paid.toFixed(2),
        balanceDue: due.toFixed(2),
        nextDueDate: input.nextDueDate
          ? new Date(input.nextDueDate)
          : plan.nextDueDate,
      },
      tx,
    )

    await tx.posSale.update({
      where: { id: plan.posSaleId },
      data: { amountPaid: paid.toFixed(2) },
    })

    await createAuditLog(
      {
        tenantId,
        actorProfileId: context.profileId,
        actorEmail: context.email,
        actionKey: 'pos.layaway_payment',
        entityType: 'pos_layaway_plan',
        entityId: plan.id,
        newValues: { amount: amount.toFixed(2), balanceDue: due.toFixed(2) },
      },
      tx,
    )

    return {
      planId: plan.id,
      paidAmount: paid.toFixed(2),
      balanceDue: due.toFixed(2),
      settled: !due.greaterThan(0),
    }
  })
}

// The customer has paid in full and is taking the goods: the hold becomes a real
// issue, and only now does the sale count as revenue.
export async function completeLayaway(
  context: CurrentUserContext,
  tenantId: string,
  planId: string,
) {
  return prisma.$transaction(
    async (tx) => {
      const plan = await tx.posLayawayPlan.findFirst({
        where: { id: planId, tenantId },
      })
      if (!plan) {
        throw new NotFoundError('Layaway plan not found')
      }
      if (plan.status !== 'ACTIVE') {
        throw new ConflictError('This layaway is no longer active.')
      }
      if (dec(plan.balanceDue).greaterThan(0)) {
        throw new ValidationError(
          `${plan.balanceDue.toString()} is still owed on this layaway.`,
        )
      }

      const sale = await tx.posSale.findFirst({
        where: { id: plan.posSaleId, tenantId },
        include: { lines: { orderBy: { lineNo: 'asc' } } },
      })
      if (!sale) {
        throw new NotFoundError('Layaway sale not found')
      }

      // Release our own hold BEFORE issuing: the oversell guard is
      // `onHand - reserved - allocated`, so leaving the reservation in place
      // would make the sale fail its own availability check.
      await releaseReservationsForSource(tx, tenantId, sale.id)

      let costTotal = dec(0)
      for (const line of sale.lines) {
        if (!line.issuesStock || !dec(line.quantity).greaterThan(0)) {
          continue
        }
        const movement = await postMovement(tx, {
          tenantId,
          productId: line.productId,
          variantId: line.variantId,
          warehouseId: sale.warehouseId,
          locationId: sale.locationId,
          lotId: line.lotId,
          serialId: line.serialId,
          movementType: 'SALE',
          direction: 'OUT',
          quantity: new Prisma.Decimal(line.quantity),
          uomId: line.uomId,
          sourceDocType: 'POS_SALE',
          sourceDocId: sale.id,
          sourceDocLineId: line.id,
          sourceDocNumber: sale.documentNumber,
          performedByProfileId: context.profileId,
          occurredAt: new Date(),
          allowNegative: true,
        })
        await tx.posSaleLine.update({
          where: { id: line.id },
          data: { costAtSale: movement.movementUnitCost },
        })
        costTotal = costTotal.plus(
          dec(movement.movementUnitCost ?? 0).times(dec(line.quantity)),
        )
      }

      await tx.posSale.update({
        where: { id: sale.id },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          costTotal: costTotal.toFixed(6),
        },
      })

      await opsRepo.updateLayawayPlan(
        tenantId,
        plan.id,
        { status: 'COMPLETED', balanceDue: '0' },
        tx,
      )

      await createAuditLog(
        {
          tenantId,
          actorProfileId: context.profileId,
          actorEmail: context.email,
          actionKey: 'pos.layaway_complete',
          entityType: 'pos_layaway_plan',
          entityId: plan.id,
          newValues: {
            posSaleId: sale.id,
            totalAmount: plan.totalAmount.toString(),
          },
        },
        tx,
      )

      // Only now is this a sale: the goods have moved and the money is all in.
      await appendDomainEvent(tx, {
        tenantId,
        eventType: 'pos_sale.completed',
        aggregateType: 'pos_sale',
        aggregateId: sale.id,
        customerId: sale.customerId,
        actorProfileId: context.profileId,
        payload: {
          saleId: sale.id,
          documentNumber: sale.documentNumber,
          customerId: sale.customerId,
          warehouseId: sale.warehouseId,
          registerId: sale.posRegisterId,
          sessionId: sale.posSessionId,
          currencyCode: sale.currencyCode,
          subtotal: sale.subtotal.toString(),
          discountTotal: sale.discountTotal.toString(),
          taxTotal: sale.taxTotal.toString(),
          grandTotal: sale.grandTotal.toString(),
          costTotal: costTotal.toFixed(6),
          amountPaid: plan.paidAmount.toString(),
        } as never,
      })

      return {
        planId: plan.id,
        posSaleId: sale.id,
        status: 'COMPLETED' as const,
      }
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: 30_000,
    },
  )
}

export async function cancelLayaway(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    planId: string
    cancellationFee?: string | null
    refundToStoreCredit?: boolean
    reasonCodeId?: string | null
    approverProfileId?: string | null
    note?: string | null
  },
) {
  return prisma.$transaction(async (tx) => {
    const plan = await tx.posLayawayPlan.findFirst({
      where: { id: input.planId, tenantId },
    })
    if (!plan) {
      throw new NotFoundError('Layaway plan not found')
    }
    if (plan.status !== 'ACTIVE') {
      throw new ConflictError('This layaway is no longer active.')
    }

    const paid = dec(plan.paidAmount)
    const fee = dec(input.cancellationFee ?? 0)
    if (fee.isNegative()) {
      throw new ValidationError('A cancellation fee cannot be negative.')
    }
    if (fee.greaterThan(paid)) {
      throw new ValidationError(
        'The cancellation fee cannot exceed what the customer has paid.',
      )
    }

    // Waiving or charging a fee is a supervisory decision, so it is recorded as
    // an override rather than left implicit in the numbers.
    if (input.approverProfileId) {
      await opsRepo.recordOverride(
        tenantId,
        {
          posSaleId: plan.posSaleId,
          kind: 'DISCOUNT',
          method: 'PIN',
          requestedByProfileId: context.profileId,
          approvedByProfileId: input.approverProfileId,
          reasonCodeId: input.reasonCodeId ?? null,
          newValue: fee.toFixed(2),
          note: input.note ?? 'Layaway cancellation fee',
        },
        tx,
      )
    }

    const sale = await tx.posSale.findFirst({
      where: { id: plan.posSaleId, tenantId },
    })

    // The goods go back on sale.
    await releaseReservationsForSource(tx, tenantId, plan.posSaleId)

    const refund = paid.minus(fee)
    if (refund.greaterThan(0) && sale?.customerId) {
      // Store credit is the default because the money came in over weeks and
      // rarely matches what is in the drawer today.
      if (input.refundToStoreCredit !== false) {
        await issueStoreCreditInTx(tx, tenantId, {
          customerId: sale.customerId,
          amount: refund.toFixed(2),
          sourceDocType: 'POS_SALE',
          sourceDocId: plan.posSaleId,
          reference: plan.documentNumber ?? undefined,
          actorProfileId: context.profileId,
        })
      }

      await tx.posPayment.create({
        data: {
          tenantId,
          posSaleId: plan.posSaleId,
          method: 'WALLET',
          amount: refund.negated().toFixed(2),
          baseAmount: refund.negated().toFixed(2),
          tenderedAmount: refund.negated().toFixed(2),
          changeAmount: '0',
          status: 'CAPTURED',
          reference: plan.documentNumber,
          splitLabel: 'Cancellation refund',
          capturedAt: new Date(),
        },
      })
    }

    await opsRepo.updateLayawayPlan(
      tenantId,
      plan.id,
      { status: 'CANCELLED', cancellationFee: fee.toFixed(2), balanceDue: '0' },
      tx,
    )

    await tx.posSale.update({
      where: { id: plan.posSaleId },
      data: {
        status: 'VOIDED',
        voidedAt: new Date(),
        voidedByProfileId: context.profileId,
        voidReasonCodeId: input.reasonCodeId ?? null,
      },
    })

    await createAuditLog(
      {
        tenantId,
        actorProfileId: context.profileId,
        actorEmail: context.email,
        actionKey: 'pos.layaway_cancel',
        entityType: 'pos_layaway_plan',
        entityId: plan.id,
        newValues: {
          paidAmount: paid.toFixed(2),
          cancellationFee: fee.toFixed(2),
          refunded: refund.toFixed(2),
        },
      },
      tx,
    )

    return {
      planId: plan.id,
      status: 'CANCELLED' as const,
      refunded: refund.toFixed(2),
      cancellationFee: fee.toFixed(2),
    }
  })
}

export async function listLayaways(
  tenantId: string,
  filters: { status?: 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'DEFAULTED' } = {},
) {
  const rows = await opsRepo.listLayawayPlans(tenantId, filters)
  return rows.map(serializeLayawayPlan)
}

export async function getLayaway(
  context: CurrentUserContext,
  tenantId: string,
  planId: string,
) {
  const plan = await requirePlan(tenantId, planId)
  const sale = await prisma.posSale.findFirst({
    where: { id: plan.posSaleId, tenantId },
    include: {
      lines: { orderBy: { lineNo: 'asc' } },
      payments: { orderBy: { createdAt: 'asc' } },
    },
  })

  return {
    plan: serializeLayawayPlan(plan),
    sale: sale
      ? serializePosSaleFull(sale, serializeOptionsFor(context))
      : null,
  }
}
