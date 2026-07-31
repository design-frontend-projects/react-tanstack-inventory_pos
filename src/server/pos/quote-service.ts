import { prisma } from '#/server/db/client'
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '#/server/auth/errors'
import { dec } from '#/lib/money/decimal'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import { getEffectiveSettings } from '#/server/pos/config-service'
import { priceCart } from '#/server/pos/price-cart-service'
import { serializeOptionsFor, serializePosSaleFull } from '#/server/pos/pos-dto'
import type { PriceCartInput } from '#/server/pos/price-cart-service'
import type { PosOrderType } from '#/server/db/generated/prisma/client'
import type { CurrentUserContext } from '#/types/auth'

// Quotes are priced, saved carts that hold no stock and take no money. They are
// stored as `PosSale` rows of kind QUOTE so the same document, line, discount and
// tax machinery applies — a quote that prices differently from the sale it turns
// into would be worse than useless.
//
// Prices are NOT frozen. `quoteExpiresAt` states how long the quote is honoured
// for, and conversion re-prices and reports any drift so the cashier decides
// whether to honour the old figure. Silently replaying a stale price is how a
// promotion that ended last month keeps being given away.

export interface CreateQuoteInput extends PriceCartInput {
  posSessionId?: string | null
  customerName?: string | null
  notes?: string | null
  validUntil?: string | null
}

export async function createQuote(
  context: CurrentUserContext,
  tenantId: string,
  input: CreateQuoteInput,
) {
  if (input.lines.length === 0) {
    throw new ValidationError('A quote needs at least one line.')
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

  const expiresAt = input.validUntil
    ? new Date(input.validUntil)
    : new Date(Date.now() + settings.quoteValidityDays * 86_400_000)

  const sale = await prisma.$transaction(async (tx) => {
    const documentNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SALES_ORDER',
      scope: 'pos_quote',
    })

    const created = await tx.posSale.create({
      data: {
        tenantId,
        documentNumber,
        posSessionId: input.posSessionId ?? null,
        customerId: input.customerId ?? null,
        customerNameSnapshot: input.customerName ?? null,
        warehouseId,
        locationId,
        cashierProfileId: context.profileId,
        orderType: (input.orderType ??
          settings.defaultOrderType) as PosOrderType,
        saleKind: 'QUOTE',
        // A quote is never COMPLETED — it is an open document until it converts
        // or lapses, which is what keeps it out of every sales aggregate.
        status: 'OPEN',
        saleDate: new Date(),
        quoteExpiresAt: expiresAt,
        currencyCode: priced.currencyCode,
        baseCurrencyCode: priced.currencyCode,
        priceListId: priced.priceListId,
        subtotal: priced.totals.subtotal,
        discountTotal: priced.totals.discountTotal,
        taxTotal: priced.totals.taxTotal,
        grandTotal: priced.totals.grandTotal,
        baseGrandTotal: priced.totals.grandTotal,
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
      include: {
        lines: { orderBy: { lineNo: 'asc' } },
        payments: true,
      },
    })

    await createAuditLog(
      {
        tenantId,
        actorProfileId: context.profileId,
        actorEmail: context.email,
        actionKey: 'pos.quote_create',
        entityType: 'pos_sale',
        entityId: created.id,
        newValues: {
          documentNumber,
          grandTotal: priced.totals.grandTotal,
          expiresAt: expiresAt.toISOString(),
        },
      },
      tx,
    )

    return created
  })

  return serializePosSaleFull(sale, serializeOptionsFor(context))
}

// Quotes carry no cost or margin, so unlike the sale reads this needs no
// permission-aware redaction.
export async function listQuotes(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { customerId?: string; includeExpired?: boolean } = {},
) {
  const rows = await prisma.posSale.findMany({
    where: {
      tenantId,
      saleKind: 'QUOTE',
      status: 'OPEN',
      ...(filters.customerId ? { customerId: filters.customerId } : {}),
      ...(filters.includeExpired
        ? {}
        : {
            OR: [
              { quoteExpiresAt: null },
              { quoteExpiresAt: { gte: new Date() } },
            ],
          }),
    },
    orderBy: { saleDate: 'desc' },
    take: 200,
  })

  const now = Date.now()
  return rows.map((row) => ({
    id: row.id,
    documentNumber: row.documentNumber,
    customerId: row.customerId,
    customerName: row.customerNameSnapshot,
    grandTotal: row.grandTotal.toString(),
    currencyCode: row.currencyCode,
    saleDate: row.saleDate,
    quoteExpiresAt: row.quoteExpiresAt,
    expired: row.quoteExpiresAt ? row.quoteExpiresAt.getTime() < now : false,
    convertedToSaleId: row.convertedToSaleId,
  }))
}

// Re-prices the quote against today's catalog and reports the difference. The
// caller loads the result into the cart and checks out normally, which is what
// keeps a converted quote indistinguishable from any other sale.
export async function prepareQuoteConversion(
  context: CurrentUserContext,
  tenantId: string,
  quoteId: string,
) {
  const quote = await prisma.posSale.findFirst({
    where: { id: quoteId, tenantId, saleKind: 'QUOTE' },
    include: { lines: { orderBy: { lineNo: 'asc' } } },
  })
  if (!quote) {
    throw new NotFoundError('Quote not found')
  }
  if (quote.convertedToSaleId) {
    throw new ConflictError('This quote has already been converted.')
  }

  const expired = quote.quoteExpiresAt
    ? quote.quoteExpiresAt.getTime() < Date.now()
    : false

  const repriced = await priceCart(context, tenantId, {
    registerId: null,
    warehouseId: quote.warehouseId,
    customerId: quote.customerId,
    orderType: quote.orderType,
    lines: quote.lines
      .filter((line) => !line.isBundleComponent)
      .map((line) => ({
        lineId: line.id,
        productId: line.productId,
        variantId: line.variantId,
        uomId: line.uomId,
        quantity: line.quantity.toString(),
      })),
  })

  const quotedTotal = quote.grandTotal.toString()
  const currentTotal = repriced.totals.grandTotal
  const difference = dec(currentTotal).minus(dec(quotedTotal)).toFixed(2)

  return {
    quoteId: quote.id,
    documentNumber: quote.documentNumber,
    customerId: quote.customerId,
    warehouseId: quote.warehouseId,
    expired,
    quoteExpiresAt: quote.quoteExpiresAt,
    quotedTotal,
    currentTotal,
    // Non-zero means the catalog moved since the quote was given. The cashier
    // decides whether to honour the original figure.
    difference,
    hasDrift: !dec(difference).isZero(),
    lines: repriced.lines.map((line) => ({
      lineId: line.lineId,
      productId: line.productId,
      variantId: line.variantId,
      uomId: line.uomId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.lineTotal,
    })),
  }
}

export async function markQuoteConverted(
  context: CurrentUserContext,
  tenantId: string,
  quoteId: string,
  saleId: string,
) {
  const result = await prisma.posSale.updateMany({
    where: {
      id: quoteId,
      tenantId,
      saleKind: 'QUOTE',
      convertedToSaleId: null,
    },
    data: { convertedToSaleId: saleId, status: 'COMPLETED' },
  })
  if (result.count === 0) {
    throw new ConflictError('This quote has already been converted.')
  }

  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.quote_convert',
    entityType: 'pos_sale',
    entityId: quoteId,
    newValues: { convertedToSaleId: saleId },
  })

  return { id: quoteId, convertedToSaleId: saleId }
}

// Quotes lapse rather than being deleted, so the audit trail survives. Swept
// lazily on list rather than by a scheduled job — there is no cron here, and a
// lapsed quote only matters when someone looks for it.
export async function expireQuotes(tenantId: string) {
  const result = await prisma.posSale.updateMany({
    where: {
      tenantId,
      saleKind: 'QUOTE',
      status: 'OPEN',
      convertedToSaleId: null,
      quoteExpiresAt: { lt: new Date() },
    },
    data: { status: 'VOIDED' },
  })

  return { expired: result.count }
}
