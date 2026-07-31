import { prisma } from '#/server/db/client'
import { Prisma } from '#/server/db/generated/prisma/client'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '#/server/auth/errors'
import { dec } from '#/lib/money/decimal'
import { appendDomainEvent } from '#/server/events/event-outbox'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import { postMovement } from '#/server/inventory/movement-engine'
import { getEffectiveSettings } from '#/server/pos/config-service'
import { issueStoreCreditInTx } from '#/server/pos/store-credit-service'
import { reloadGiftCard } from '#/server/pricing/gift-card-service'
import { findGiftCardByCode } from '#/server/repos/res-growth-repo'
import {
  allocateRefundToOriginalTenders,
  assertReturnable,
  computeRefundLineAmounts,
  isFullyRefunded,
  refundShortfall,
  shouldRestock,
  sumRefundTotals,
  withinRefundWindow,
} from '#/server/pos/engine/refund-math'
import { serializeOptionsFor, serializePosSaleFull } from '#/server/pos/pos-dto'
import { broadcastPosEvent } from '#/server/realtime/broadcast'
import * as configRepo from '#/server/repos/pos-config-repo'
import * as opsRepo from '#/server/repos/pos-ops-repo'
import * as saleRepo from '#/server/repos/pos-sale-repo'
import type {
  OriginalLine,
  OriginalPayment,
} from '#/server/pos/engine/refund-math'
import type { PaymentMethod } from '#/server/db/generated/prisma/client'
import type { CurrentUserContext } from '#/types/auth'

// Returns, refunds, voids and exchanges.
//
// A refund is a NEW sale row of kind RETURN referencing the original — never a
// mutation of the original. The original is a filed document: a Z report has
// already counted it and (once the GL adapter runs) a journal entry has already
// posted it. Rewriting it would silently invalidate both. The original's status
// moves to REFUNDED / PARTIALLY_REFUNDED and its lines accumulate `refundedQty`,
// which is what caps a second return of the same goods.
//
// Money direction: the RETURN document carries POSITIVE magnitudes (it states
// "we refunded 120"), while its payment rows are NEGATIVE (cash left the
// drawer). That keeps `sumSessionCashTenders` — which sums payment amounts —
// correct without a special case.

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

export interface RefundLineInput {
  posSaleLineId?: string | null
  // Required only for a no-receipt refund, where there is no original line.
  productId?: string | null
  variantId?: string | null
  uomId?: string | null
  quantity: string
  unitPrice?: string | null
  restock?: boolean | null
  reasonCodeId?: string | null
  lotId?: string | null
  serialId?: string | null
}

export interface RefundTenderInput {
  methodCode: string
  amount: string
  reference?: string | null
}

export interface CreateRefundInput {
  // Omit for a no-receipt refund.
  originalSaleId?: string | null
  idempotencyKey?: string | null
  posSessionId?: string | null
  registerId?: string | null
  customerId?: string | null
  reasonCodeId?: string | null
  notes?: string | null
  lines: ReadonlyArray<RefundLineInput>
  // When omitted, the refund is routed back to the original tenders.
  refundTenders?: ReadonlyArray<RefundTenderInput>
  // Send the whole refund to store credit instead of the original tenders.
  refundToStoreCredit?: boolean
  // Set when a supervisor has already approved an exception (no receipt, outside
  // the refund window). Recorded as a PosOverride.
  approverProfileId?: string | null
  overrideNote?: string | null
}

function toOriginalLine(line: {
  id: string
  quantity: Prisma.Decimal
  refundedQty: Prisma.Decimal
  unitPrice: Prisma.Decimal
  discount: Prisma.Decimal
  taxAmount: Prisma.Decimal
  lineTotal: Prisma.Decimal
}): OriginalLine {
  return {
    id: line.id,
    quantity: line.quantity.toString(),
    refundedQty: line.refundedQty.toString(),
    unitPrice: line.unitPrice.toString(),
    discount: line.discount.toString(),
    taxAmount: line.taxAmount.toString(),
    lineTotal: line.lineTotal.toString(),
  }
}

export async function getSaleForReturn(
  context: CurrentUserContext,
  tenantId: string,
  lookup: { saleId?: string | null; receiptNumber?: string | null },
) {
  const sale = lookup.saleId
    ? await saleRepo.findSaleById(tenantId, lookup.saleId)
    : await prisma.posSale.findFirst({
        where: {
          tenantId,
          OR: [
            { receiptNumber: lookup.receiptNumber ?? '' },
            { documentNumber: lookup.receiptNumber ?? '' },
          ],
        },
        include: {
          lines: { orderBy: { lineNo: 'asc' } },
          payments: { orderBy: { createdAt: 'asc' } },
        },
      })

  if (!sale) {
    throw new NotFoundError('Sale not found')
  }
  if (sale.saleKind === 'RETURN') {
    throw new ValidationError('A refund cannot itself be returned.')
  }

  const settings = await getEffectiveSettings(tenantId, sale.posRegisterId)
  const withinWindow = withinRefundWindow(
    sale.saleDate,
    new Date(),
    settings.refundWindowDays,
  )

  return {
    sale: serializePosSaleFull(sale, serializeOptionsFor(context)),
    withinWindow,
    refundWindowDays: settings.refundWindowDays,
    lines: sale.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      variantId: line.variantId,
      uomId: line.uomId,
      name: line.itemNameSnapshot,
      sku: line.skuSnapshot,
      quantity: line.quantity.toString(),
      refundedQty: line.refundedQty.toString(),
      returnableQty: dec(line.quantity).minus(dec(line.refundedQty)).toString(),
      unitPrice: line.unitPrice.toString(),
      lineTotal: line.lineTotal.toString(),
      lotId: line.lotId,
      serialId: line.serialId,
      issuesStock: line.issuesStock,
    })),
  }
}

export async function createRefund(
  context: CurrentUserContext,
  tenantId: string,
  input: CreateRefundInput,
) {
  if (input.lines.length === 0) {
    throw new ValidationError('A refund needs at least one line.')
  }

  const settings = await getEffectiveSettings(
    tenantId,
    input.registerId ?? null,
  )

  return prisma.$transaction(
    async (tx) => {
      // Idempotency first — an offline replay or a double-tap must not refund
      // twice.
      if (input.idempotencyKey) {
        const existing = await tx.posSale.findFirst({
          where: { tenantId, idempotencyKey: input.idempotencyKey },
          include: {
            lines: { orderBy: { lineNo: 'asc' } },
            payments: { orderBy: { createdAt: 'asc' } },
          },
        })
        if (existing) {
          return {
            sale: serializePosSaleFull(existing, serializeOptionsFor(context)),
            duplicate: true,
          }
        }
      }

      const original = input.originalSaleId
        ? await tx.posSale.findFirst({
            where: { id: input.originalSaleId, tenantId },
            include: {
              lines: { orderBy: { lineNo: 'asc' } },
              payments: { orderBy: { createdAt: 'asc' } },
            },
          })
        : null

      if (input.originalSaleId && !original) {
        throw new NotFoundError('Original sale not found')
      }
      if (original && original.status === 'VOIDED') {
        throw new ConflictError('A voided sale has nothing to refund.')
      }
      if (original && original.status === 'REFUNDED') {
        throw new ConflictError('This sale has already been fully refunded.')
      }

      // --- Exception gates ----------------------------------------------------
      const needsOverride: Array<string> = []

      if (!original) {
        if (!settings.allowRefundWithoutReceipt) {
          throw new ValidationError(
            'Refunds without a receipt are disabled for this tenant.',
          )
        }
        if (!context.permissions.includes('pos.refund_without_receipt')) {
          throw new ForbiddenError(
            'You are not allowed to refund without a receipt.',
          )
        }
        needsOverride.push('no_receipt')
      }

      if (
        original &&
        !withinRefundWindow(
          original.saleDate,
          new Date(),
          settings.refundWindowDays,
        )
      ) {
        needsOverride.push('outside_refund_window')
      }

      if (needsOverride.length > 0 && !input.approverProfileId) {
        throw new ForbiddenError(
          `This refund needs supervisor approval (${needsOverride.join(', ')}).`,
        )
      }

      // --- Line amounts -------------------------------------------------------
      const originalLineById = new Map(
        (original?.lines ?? []).map((line) => [line.id, line]),
      )

      const refundLines = input.lines.map((requested) => {
        if (!original) {
          if (!requested.productId || !requested.uomId) {
            throw new ValidationError(
              'A no-receipt refund line needs a product and unit of measure.',
            )
          }
          const unitPrice = dec(requested.unitPrice ?? 0)
          if (!unitPrice.greaterThan(0)) {
            throw new ValidationError(
              'A no-receipt refund line needs a refund price.',
            )
          }
          const lineTotal = unitPrice.times(dec(requested.quantity))
          return {
            requested,
            originalLine: null,
            amounts: {
              posSaleLineId: '',
              quantity: dec(requested.quantity).toFixed(4),
              unitPrice: unitPrice.toFixed(4),
              discount: '0.00',
              // Without the original document there is no tax basis to
              // reconstruct, so a no-receipt refund returns the goods value only.
              taxAmount: '0.00',
              lineTotal: lineTotal.toFixed(2),
            },
          }
        }

        if (!requested.posSaleLineId) {
          throw new ValidationError(
            'Each refund line must reference a sale line.',
          )
        }
        const line = originalLineById.get(requested.posSaleLineId)
        if (!line) {
          throw new ValidationError('Refund line does not belong to this sale.')
        }

        const check = assertReturnable(toOriginalLine(line), requested.quantity)
        if (!check.ok) {
          throw new ValidationError(check.reason)
        }

        return {
          requested,
          originalLine: line,
          amounts: computeRefundLineAmounts(
            toOriginalLine(line),
            requested.quantity,
          ),
        }
      })

      const totals = sumRefundTotals(refundLines.map((entry) => entry.amounts))
      if (!dec(totals.grandTotal).greaterThan(0)) {
        throw new ValidationError('The refund total must be greater than zero.')
      }

      // --- Refund routing -----------------------------------------------------
      const originalPayments: Array<OriginalPayment> = await Promise.all(
        (original?.payments ?? [])
          .filter((payment) => dec(payment.amount).greaterThan(0))
          .map(async (payment) => {
            const method = payment.posPaymentMethodId
              ? await tx.posPaymentMethod.findFirst({
                  where: { id: payment.posPaymentMethodId, tenantId },
                })
              : null
            return {
              methodCode: method?.code ?? payment.method,
              kind: method?.kind ?? payment.method,
              amount: payment.amount.toString(),
            }
          }),
      )

      let allocations = input.refundTenders?.length
        ? input.refundTenders.map((tender) => ({
            methodCode: tender.methodCode,
            kind: tender.methodCode,
            amount: dec(tender.amount).toFixed(2),
          }))
        : allocateRefundToOriginalTenders(originalPayments, totals.grandTotal)

      if (input.refundToStoreCredit) {
        if (!context.permissions.includes('pos.refund_to_store_credit')) {
          throw new ForbiddenError(
            'You are not allowed to refund to store credit.',
          )
        }
        allocations = [
          {
            methodCode: 'STORE_CREDIT',
            kind: 'STORE_CREDIT',
            amount: totals.grandTotal,
          },
        ]
      }

      // A no-receipt refund has no original tenders to route back to, so it must
      // be settled explicitly (typically store credit).
      const shortfall = refundShortfall(totals.grandTotal, allocations)
      if (dec(shortfall).greaterThan(0)) {
        if (!settings.storeCreditEnabled) {
          throw new ValidationError(
            'The refund could not be routed to the original tenders. Choose a refund method.',
          )
        }
        allocations = [
          ...allocations,
          {
            methodCode: 'STORE_CREDIT',
            kind: 'STORE_CREDIT',
            amount: shortfall,
          },
        ]
      }

      // --- Document -----------------------------------------------------------
      const now = new Date()
      const documentNumber = await nextDocumentNumber(tx, {
        tenantId,
        documentType: 'SALES_RETURN',
      })

      const warehouseId =
        original?.warehouseId ?? settings.defaultWarehouseId ?? null
      const locationId =
        original?.locationId ?? settings.defaultLocationId ?? null
      if (!warehouseId || !locationId) {
        throw new ValidationError(
          'POS settings must define a default warehouse and location',
        )
      }

      const refundSale = await tx.posSale.create({
        data: {
          tenantId,
          documentNumber,
          receiptNumber: documentNumber,
          posSessionId: input.posSessionId ?? null,
          posRegisterId: original?.posRegisterId ?? null,
          customerId: input.customerId ?? original?.customerId ?? null,
          warehouseId,
          locationId,
          cashierProfileId: context.profileId,
          orderType: original?.orderType ?? 'COUNTER',
          saleKind: 'RETURN',
          originChannel: 'ONLINE',
          status: 'COMPLETED',
          saleDate: now,
          completedAt: now,
          currencyCode: original?.currencyCode ?? settings.currencyCode,
          baseCurrencyCode: original?.currencyCode ?? settings.currencyCode,
          referenceSaleId: original?.id ?? null,
          idempotencyKey: input.idempotencyKey ?? null,
          subtotal: totals.subtotal,
          discountTotal: totals.discountTotal,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          baseGrandTotal: totals.grandTotal,
          amountPaid: totals.grandTotal,
          notes: input.notes ?? null,
          createdByProfileId: context.profileId,
        },
      })

      let lineNo = 0
      let restockedCost = dec(0)

      for (const entry of refundLines) {
        lineNo += 1
        const created = await tx.posSaleLine.create({
          data: {
            tenantId,
            posSaleId: refundSale.id,
            lineNo,
            productId:
              entry.originalLine?.productId ??
              (entry.requested.productId as string),
            variantId:
              entry.originalLine?.variantId ??
              entry.requested.variantId ??
              null,
            uomId:
              entry.originalLine?.uomId ?? (entry.requested.uomId as string),
            quantity: entry.amounts.quantity,
            unitPrice: entry.amounts.unitPrice,
            originalUnitPrice: entry.amounts.unitPrice,
            discount: entry.amounts.discount,
            taxAmount: entry.amounts.taxAmount,
            lineTotal: entry.amounts.lineTotal,
            itemNameSnapshot: entry.originalLine?.itemNameSnapshot ?? null,
            skuSnapshot: entry.originalLine?.skuSnapshot ?? null,
            issuesStock: entry.originalLine?.issuesStock ?? true,
          },
        })

        // Cap a second return of the same goods.
        if (entry.originalLine) {
          await saleRepo.incrementLineRefundedQty(
            entry.originalLine.id,
            entry.amounts.quantity,
            tx,
          )
        }

        // Resaleable goods go back on the shelf; damaged or expired ones are
        // written off. That is a per-line judgement the cashier makes at the
        // counter, so it travels on the line rather than being inferred.
        const restock = shouldRestock({ requested: entry.requested.restock })

        const issuesStock = entry.originalLine?.issuesStock ?? true
        if (
          restock &&
          issuesStock &&
          dec(entry.amounts.quantity).greaterThan(0)
        ) {
          const movement = await postMovement(tx, {
            tenantId,
            productId: created.productId,
            variantId: created.variantId,
            warehouseId,
            locationId,
            lotId: entry.requested.lotId ?? entry.originalLine?.lotId ?? null,
            serialId:
              entry.requested.serialId ?? entry.originalLine?.serialId ?? null,
            movementType: 'SALES_RETURN',
            direction: 'IN',
            quantity: new Prisma.Decimal(entry.amounts.quantity),
            uomId: created.uomId,
            sourceDocType: 'POS_SALE',
            sourceDocId: refundSale.id,
            sourceDocLineId: created.id,
            sourceDocNumber: documentNumber,
            performedByProfileId: context.profileId,
            occurredAt: now,
            // Goods coming back can always be received; refusing would leave the
            // customer's money and the stock both outside the system.
            allowNegative: true,
          })
          await tx.posSaleLine.update({
            where: { id: created.id },
            data: { costAtSale: movement.movementUnitCost },
          })
          restockedCost = restockedCost.plus(
            dec(movement.movementUnitCost ?? 0).times(
              dec(entry.amounts.quantity),
            ),
          )
        }
      }

      await tx.posSale.update({
        where: { id: refundSale.id },
        data: { costTotal: restockedCost.toFixed(6) },
      })

      // --- Settle -------------------------------------------------------------
      const settlements: Array<{ methodCode: string; amount: string }> = []

      for (const allocation of allocations) {
        if (!dec(allocation.amount).greaterThan(0)) {
          continue
        }
        const method = await configRepo.findPaymentMethodByCode(
          tenantId,
          allocation.methodCode,
          tx,
        )
        const kind = method?.kind ?? allocation.kind

        if (kind === 'STORE_CREDIT') {
          const customerId = input.customerId ?? original?.customerId
          if (!customerId) {
            throw new ValidationError(
              'Refunding to store credit needs a customer on the sale.',
            )
          }
          await issueStoreCreditInTx(tx, tenantId, {
            customerId,
            amount: allocation.amount,
            sourceDocType: 'POS_SALE',
            sourceDocId: refundSale.id,
            reference: documentNumber,
            actorProfileId: context.profileId,
          })
        }

        await tx.posPayment.create({
          data: {
            tenantId,
            posSaleId: refundSale.id,
            method: TENDER_KIND_TO_LEGACY[kind] ?? 'CASH',
            posPaymentMethodId: method?.id ?? null,
            // Negative: this money is leaving the drawer. `sumSessionCashTenders`
            // sums payment amounts, so the shift's cash position nets correctly
            // without a refund-specific branch.
            amount: dec(allocation.amount).negated().toFixed(2),
            baseAmount: dec(allocation.amount).negated().toFixed(2),
            tenderedAmount: dec(allocation.amount).negated().toFixed(2),
            changeAmount: '0',
            currencyCode: original?.currencyCode ?? settings.currencyCode,
            status: 'CAPTURED',
            reference: documentNumber,
            capturedAt: now,
          },
        })

        settlements.push({
          methodCode: allocation.methodCode,
          amount: allocation.amount,
        })
      }

      // --- Original document status ------------------------------------------
      if (original) {
        const refreshed = await tx.posSaleLine.findMany({
          where: { posSaleId: original.id },
        })
        // `refundedQty` has already been incremented above, so nothing further is
        // pending — the question is simply whether every line is now exhausted.
        const fully = isFullyRefunded(refreshed.map(toOriginalLine), [])
        await tx.posSale.update({
          where: { id: original.id },
          data: { status: fully ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
        })
      }

      // --- Override, audit, event --------------------------------------------
      if (needsOverride.length > 0 && input.approverProfileId) {
        await opsRepo.recordOverride(
          tenantId,
          {
            posSaleId: refundSale.id,
            kind: 'REFUND_NO_RECEIPT',
            method: 'PIN',
            requestedByProfileId: context.profileId,
            approvedByProfileId: input.approverProfileId,
            reasonCodeId: input.reasonCodeId ?? null,
            newValue: totals.grandTotal,
            note: input.overrideNote ?? needsOverride.join(', '),
          },
          tx,
        )
      }

      await createAuditLog(
        {
          tenantId,
          actorProfileId: context.profileId,
          actorEmail: context.email,
          actionKey: 'pos.refund',
          entityType: 'pos_sale',
          entityId: refundSale.id,
          newValues: {
            documentNumber,
            originalSaleId: original?.id ?? null,
            grandTotal: totals.grandTotal,
            settlements,
            exceptions: needsOverride,
          },
        },
        tx,
      )

      await appendDomainEvent(tx, {
        tenantId,
        eventType: 'pos_sale.refunded',
        aggregateType: 'pos_sale',
        aggregateId: refundSale.id,
        customerId: input.customerId ?? original?.customerId ?? null,
        actorProfileId: context.profileId,
        payload: {
          documentNumber,
          amount: totals.grandTotal,
        },
      })

      const complete = await tx.posSale.findFirst({
        where: { id: refundSale.id },
        include: {
          lines: { orderBy: { lineNo: 'asc' } },
          payments: { orderBy: { createdAt: 'asc' } },
        },
      })

      queueMicrotask(() => broadcastPosEvent(tenantId, ['sales', 'cash']))

      return {
        sale: serializePosSaleFull(complete!, serializeOptionsFor(context)),
        duplicate: false,
      }
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: 30_000,
    },
  )
}

// A void cancels a sale that never really happened — a mis-ring caught before the
// customer left. It is only available before the shift is closed, because a Z
// report has already counted the sale and cannot be rewritten. After that, the
// correct instrument is a refund.
export async function voidSale(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    posSaleId: string
    reasonCodeId?: string | null
    approverProfileId?: string | null
    note?: string | null
  },
) {
  return prisma.$transaction(async (tx) => {
    const sale = await tx.posSale.findFirst({
      where: { id: input.posSaleId, tenantId },
      include: { lines: true, payments: true },
    })
    if (!sale) {
      throw new NotFoundError('Sale not found')
    }
    if (sale.status === 'VOIDED') {
      throw new ConflictError('This sale is already voided.')
    }
    if (sale.status === 'REFUNDED' || sale.status === 'PARTIALLY_REFUNDED') {
      throw new ConflictError('A refunded sale cannot be voided.')
    }

    if (sale.posSessionId) {
      const zReport = await opsRepo.hasZReport(tenantId, sale.posSessionId, tx)
      if (zReport) {
        throw new ConflictError(
          'This shift has been closed off with a Z report. Refund the sale instead of voiding it.',
        )
      }
    }

    // Put the goods back — a void means the sale never happened.
    for (const line of sale.lines) {
      if (!line.issuesStock || !dec(line.quantity).greaterThan(0)) {
        continue
      }
      await postMovement(tx, {
        tenantId,
        productId: line.productId,
        variantId: line.variantId,
        warehouseId: sale.warehouseId,
        locationId: sale.locationId,
        lotId: line.lotId,
        serialId: line.serialId,
        movementType: 'SALES_RETURN',
        direction: 'IN',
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
    }

    await tx.posSale.update({
      where: { id: sale.id },
      data: {
        status: 'VOIDED',
        voidedAt: new Date(),
        voidedByProfileId: context.profileId,
        voidReasonCodeId: input.reasonCodeId ?? null,
      },
    })

    if (input.approverProfileId) {
      await opsRepo.recordOverride(
        tenantId,
        {
          posSaleId: sale.id,
          kind: 'VOID_SALE',
          method: 'PIN',
          requestedByProfileId: context.profileId,
          approvedByProfileId: input.approverProfileId,
          reasonCodeId: input.reasonCodeId ?? null,
          note: input.note ?? null,
        },
        tx,
      )
    }

    await createAuditLog(
      {
        tenantId,
        actorProfileId: context.profileId,
        actorEmail: context.email,
        actionKey: 'pos.void_sale',
        entityType: 'pos_sale',
        entityId: sale.id,
        newValues: {
          documentNumber: sale.documentNumber,
          grandTotal: sale.grandTotal.toString(),
          reasonCodeId: input.reasonCodeId ?? null,
        },
      },
      tx,
    )

    await appendDomainEvent(tx, {
      tenantId,
      eventType: 'pos_sale.voided',
      aggregateType: 'pos_sale',
      aggregateId: sale.id,
      customerId: sale.customerId,
      actorProfileId: context.profileId,
      payload: { documentNumber: sale.documentNumber },
    })

    queueMicrotask(() => broadcastPosEvent(tenantId, ['sales']))
    return { id: sale.id, status: 'VOIDED' as const }
  })
}

// An exchange is a refund and a sale that must both happen or neither. The
// replacement sale is created by the checkout service (so it prices, reserves and
// issues stock exactly like any other sale); this joins the two documents and
// records the net difference.
export async function linkExchange(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    originalSaleId: string
    returnSaleId: string
    replacementSaleId: string
    netDifference: string
  },
) {
  const exchange = await opsRepo.createExchange(tenantId, {
    originalSaleId: input.originalSaleId,
    // The POS return document doubles as the sales-return record for the link.
    salesReturnId: input.returnSaleId,
    replacementSaleId: input.replacementSaleId,
    netDifference: input.netDifference,
    processedByProfileId: context.profileId,
  })

  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.exchange',
    entityType: 'pos_exchange',
    entityId: exchange.id,
    newValues: {
      originalSaleId: input.originalSaleId,
      returnSaleId: input.returnSaleId,
      replacementSaleId: input.replacementSaleId,
      netDifference: input.netDifference,
    },
  })

  return {
    id: exchange.id,
    originalSaleId: exchange.originalSaleId,
    returnSaleId: exchange.salesReturnId,
    replacementSaleId: exchange.replacementSaleId,
    netDifference: exchange.netDifference.toString(),
    processedByProfileId: exchange.processedByProfileId,
    createdAt: exchange.createdAt,
  }
}

// Refund a gift-card-funded sale back onto the card rather than as cash. The
// cashier scans the card, so this resolves the code the customer is holding to
// the card the reload service works against.
export async function refundToGiftCard(
  context: CurrentUserContext,
  tenantId: string,
  input: { code: string; amount: string },
) {
  const card = await findGiftCardByCode(tenantId, input.code)
  if (!card) {
    throw new NotFoundError('Gift card not found')
  }

  return reloadGiftCard(context, tenantId, {
    id: card.id,
    amount: input.amount,
  })
}
