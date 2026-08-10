import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { prisma } from '#/server/db/client'
import { Prisma } from '#/server/db/generated/prisma/client'
import { NotFoundError, ValidationError } from '#/server/auth/errors'
import {
  buildOrderInvoiceDocument,
  DEFAULT_INVOICE_TEMPLATE,
} from '#/server/restaurant/orders/invoice-render'
import type {
  InvoiceBranchProfile,
  InvoiceOrderInput,
  InvoiceTemplateInput,
  OrderInvoiceDocument,
} from '#/server/restaurant/orders/invoice-render'
import { computeOrderTax } from '#/server/restaurant/orders/order-tax'
import * as sequenceRepo from '#/server/repos/res-number-sequence-repo'
import * as taxConfigRepo from '#/server/repos/res-tax-config-repo'
import type { CurrentUserContext } from '#/types/auth'
import type { PrismaClientLike } from '#/server/db/types'

// Builds the printable/on-screen invoice for a settled order and owns the
// print/paperless bookkeeping. The invoice number is issued ONCE from the
// existing INVOICE sequence and persisted — a reprint always carries the same
// number, which is what makes it an invoice rather than a ticket.

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  WALLET: 'Wallet',
  LOYALTY: 'Loyalty',
  GIFT_CARD: 'Gift card',
  ONLINE: 'Online',
  THIRD_PARTY: 'Third party',
}

// ResReceiptTemplate.layoutJson is tenant-configured free-form JSON — parse
// defensively and fall back to the default 80MM ticket on anything malformed.
const layoutSchema = z
  .object({
    paperWidth: z.enum(['58MM', '80MM', 'A4']).optional(),
    headerText: z.string().max(500).nullish(),
    footerText: z.string().max(500).nullish(),
    showTaxBreakdown: z.boolean().optional(),
    showWaiter: z.boolean().optional(),
    showCustomer: z.boolean().optional(),
    showQr: z.boolean().optional(),
  })
  .partial()

async function resolveTemplate(
  tenantId: string,
  branchId: string,
): Promise<InvoiceTemplateInput> {
  // Branch-specific default wins over the tenant-wide default.
  const templates = await prisma.resReceiptTemplate.findMany({
    where: {
      tenantId,
      deletedAt: null,
      isActive: true,
      templateType: 'RECEIPT',
      OR: [{ branchId }, { branchId: null }],
    },
    orderBy: { isDefault: 'desc' },
  })
  const chosen =
    templates.find((t) => t.branchId === branchId && t.isDefault) ??
    templates.find((t) => t.isDefault) ??
    templates[0]
  if (!chosen?.layoutJson) {
    return DEFAULT_INVOICE_TEMPLATE
  }
  const parsed = layoutSchema.safeParse(chosen.layoutJson)
  if (!parsed.success) {
    return DEFAULT_INVOICE_TEMPLATE
  }
  return { ...DEFAULT_INVOICE_TEMPLATE, ...parsed.data }
}

function branchAddress(addressJson: unknown): string | null {
  if (typeof addressJson !== 'object' || addressJson === null) {
    return null
  }
  const record = addressJson as Record<string, unknown>
  const parts = ['line1', 'line2', 'city', 'country']
    .map((key) => record[key])
    .filter(
      (value): value is string => typeof value === 'string' && value.length > 0,
    )
  return parts.length > 0 ? parts.join(', ') : null
}

async function loadProfileName(
  profileId: string | null,
): Promise<string | null> {
  if (!profileId) {
    return null
  }
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    select: { firstName: true, lastName: true, email: true },
  })
  if (!profile) {
    return null
  }
  return (
    [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
    profile.email
  )
}

interface LoadedOrderDocumentInput {
  order: InvoiceOrderInput
  branch: InvoiceBranchProfile
  template: InvoiceTemplateInput
  shareUrl: string | null
}

// Shared assembly for the authenticated invoice and the public receipt. The
// public path passes `isPublic` so staff names never leak.
export async function loadOrderDocumentInput(
  tenantId: string,
  orderId: string,
  options: { isReprint?: boolean } = {},
): Promise<LoadedOrderDocumentInput> {
  const order = await prisma.resOrder.findFirst({
    where: { id: orderId, tenantId, deletedAt: null },
    include: {
      items: { include: { modifiers: true }, orderBy: { createdAt: 'asc' } },
      payments: true,
      charges: true,
      discounts: true,
      refunds: { orderBy: { createdAt: 'asc' } },
    },
  })
  if (!order) {
    throw new NotFoundError('Order not found')
  }

  const [branch, table, waiterName, delivery, pickup, customer] =
    await Promise.all([
      prisma.resBranch.findFirst({
        where: { id: order.branchId, tenantId },
        select: { name: true, phone: true, addressJson: true },
      }),
      order.tableId
        ? prisma.resTable.findFirst({
            where: { id: order.tableId, tenantId },
            select: { code: true, sectionId: true },
          })
        : null,
      loadProfileName(order.openedByProfileId),
      prisma.resDelivery.findFirst({ where: { orderId: order.id, tenantId } }),
      prisma.resPickup.findFirst({ where: { orderId: order.id, tenantId } }),
      order.customerId
        ? prisma.customer.findFirst({
            where: { id: order.customerId, tenantId },
            select: { name: true },
          })
        : null,
    ])
  if (!branch) {
    throw new NotFoundError('Branch not found')
  }

  // ResTable carries only scalar ids — resolve the area name through the
  // section by hand.
  let areaName: string | null = null
  if (table?.sectionId) {
    const section = await prisma.resTableSection.findFirst({
      where: { id: table.sectionId, tenantId },
      select: { diningAreaId: true },
    })
    if (section) {
      const area = await prisma.resDiningArea.findFirst({
        where: { id: section.diningAreaId, tenantId },
        select: { name: true },
      })
      areaName = area?.name ?? null
    }
  }

  const [driverName, partnerName] = await Promise.all([
    delivery?.driverId
      ? prisma.resDriver
          .findFirst({
            where: { id: delivery.driverId, tenantId },
            select: { name: true },
          })
          .then((driver) => driver?.name ?? null)
      : null,
    delivery?.partnerId
      ? prisma.resDeliveryPartner
          .findFirst({
            where: { id: delivery.partnerId, tenantId },
            select: { name: true },
          })
          .then((partner) => partner?.name ?? null)
      : null,
  ])

  const liveItems = order.items.filter((item) => item.status !== 'VOIDED')

  // Per-code tax breakdown is derived, not stored: run the same engine the
  // totals recomputation used over the persisted rows.
  const taxConfigRows = await taxConfigRepo.listEffectiveTaxConfigs(
    tenantId,
    order.branchId,
  )
  const orderDiscountTotal = order.discounts
    .reduce(
      (sum, d) => sum.plus(new Prisma.Decimal(d.amount)),
      new Prisma.Decimal(0),
    )
    .toString()
  const taxSummary = computeOrderTax({
    lines: liveItems.map((item) => ({
      lineId: item.id,
      amount: new Prisma.Decimal(item.quantity)
        .times(item.unitPrice)
        .plus(
          item.modifiers.reduce(
            (sum, m) =>
              sum.plus(new Prisma.Decimal(m.priceDelta).times(m.quantity)),
            new Prisma.Decimal(0),
          ),
        )
        .minus(item.lineDiscount)
        .toString(),
    })),
    charges: order.charges.map((c) => ({
      chargeId: c.id,
      kind: c.kind,
      amount: c.amount.toString(),
      isTaxable: c.isTaxable,
    })),
    orderDiscountTotal,
    taxConfigs: taxConfigRows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      rate: row.rate.toString(),
      isInclusive: row.isInclusive,
      isCompound: row.isCompound,
      sequence: row.sequence,
      appliesTo: row.appliesTo,
      branchId: row.branchId,
    })),
  }).summary

  const template = await resolveTemplate(tenantId, order.branchId)

  const documentOrder: InvoiceOrderInput = {
    orderNumber: order.orderNumber,
    invoiceNumber: order.invoiceNumber,
    orderType: order.orderType,
    channel: order.channel,
    status: order.status,
    openedAt: order.createdAt,
    completedAt: order.completedAt,
    currencyCode: order.currencyCode,
    guestCount: order.guestCount,
    tableCode: table?.code ?? null,
    areaName,
    waiterName,
    customerName: customer?.name ?? delivery?.contactName ?? null,
    lines: liveItems.map((item) => ({
      name: item.name,
      quantity: item.quantity.toString(),
      unitPrice: item.unitPrice.toString(),
      lineTotal: item.lineTotal.toString(),
      modifiers: item.modifiers.map((m) => ({
        name: m.name,
        priceDelta: m.priceDelta.toString(),
        quantity: m.quantity,
      })),
      specialRequest: item.specialRequest,
    })),
    subtotal: order.subtotal.toString(),
    discountTotal: order.discountTotal.toString(),
    taxTotal: order.taxTotal.toString(),
    serviceChargeTotal: order.serviceChargeTotal.toString(),
    deliveryFee: order.deliveryFee.toString(),
    tipTotal: order.tipTotal.toString(),
    roundingTotal: order.roundingTotal.toString(),
    grandTotal: order.grandTotal.toString(),
    amountPaid: order.amountPaid.toString(),
    taxRows: taxSummary.map((row) => ({
      code: row.code,
      rate: row.rate,
      amount: row.amount,
    })),
    payments: order.payments
      .filter((payment) => payment.status === 'CAPTURED')
      .map((payment) => ({
        label: PAYMENT_METHOD_LABELS[payment.method] ?? payment.method,
        amount: payment.amount.toString(),
        reference: payment.reference,
      })),
    refunds: order.refunds.map((refund) => ({
      refundNumber: refund.refundNumber,
      amount: refund.grandTotal.toString(),
    })),
    delivery: delivery
      ? {
          addressLine: delivery.addressLine,
          contactName: delivery.contactName,
          contactPhone: delivery.contactPhone,
          driverName,
          partnerName,
        }
      : null,
    pickupCode: pickup?.verificationCode ?? null,
    isReprint: options.isReprint ?? false,
  }

  return {
    order: documentOrder,
    branch: {
      name: branch.name,
      addressLine: branchAddress(branch.addressJson),
      phone: branch.phone,
    },
    template,
    shareUrl: order.receiptToken ? buildShareUrl(order.receiptToken) : null,
  }
}

// The share URL is relative-origin: the client prefixes window.location.origin
// so the QR works on whatever host the app is served from.
export function buildShareUrl(token: string): string {
  return `/receipt/${token}`
}

export interface GetOrderInvoiceInput {
  orderId: string
  isReprint?: boolean
}

export async function getOrderInvoice(
  _context: CurrentUserContext,
  tenantId: string,
  input: GetOrderInvoiceInput,
): Promise<OrderInvoiceDocument> {
  const loaded = await loadOrderDocumentInput(tenantId, input.orderId, {
    isReprint: input.isReprint,
  })

  // Issue the invoice number exactly once, when the first invoice for a settled
  // order is built. Open orders preview without a number; a reprint reuses the
  // persisted one — that stability is what makes it an invoice.
  const invoiceNumber =
    !loaded.order.invoiceNumber &&
    (loaded.order.status === 'COMPLETED' || loaded.order.status === 'REFUNDED')
      ? await prisma.$transaction(async (tx) => {
          const fresh = await tx.resOrder.findFirst({
            where: { id: input.orderId, tenantId },
            select: { invoiceNumber: true, branchId: true },
          })
          if (!fresh) {
            throw new NotFoundError('Order not found')
          }
          if (fresh.invoiceNumber) {
            return fresh.invoiceNumber
          }
          const issued = await sequenceRepo.issueNextNumber(
            tenantId,
            { branchId: fresh.branchId, sequenceType: 'INVOICE' },
            tx,
          )
          await tx.resOrder.updateMany({
            where: { id: input.orderId, tenantId },
            data: { invoiceNumber: issued.formatted },
          })
          return issued.formatted
        })
      : loaded.order.invoiceNumber

  return buildOrderInvoiceDocument(
    { ...loaded.order, invoiceNumber },
    loaded.template,
    loaded.branch,
    { shareUrl: loaded.shareUrl },
  )
}

// Print bookkeeping — called by the client after the print window opens so a
// blocked pop-up does not count as a print.
export async function recordInvoicePrint(
  _context: CurrentUserContext,
  tenantId: string,
  orderId: string,
  client: PrismaClientLike = prisma,
) {
  const result = await client.resOrder.updateMany({
    where: { id: orderId, tenantId, deletedAt: null },
    data: { printCount: { increment: 1 }, lastPrintedAt: new Date() },
  })
  if (result.count === 0) {
    throw new NotFoundError('Order not found')
  }
  return { ok: true }
}

// Go green: mint the public receipt token instead of printing. Idempotent —
// the same token comes back on every call so the QR never changes.
export async function markOrderPaperless(
  _context: CurrentUserContext,
  tenantId: string,
  orderId: string,
) {
  const order = await prisma.resOrder.findFirst({
    where: { id: orderId, tenantId, deletedAt: null },
    select: { id: true, status: true, receiptToken: true },
  })
  if (!order) {
    throw new NotFoundError('Order not found')
  }
  if (order.status !== 'COMPLETED' && order.status !== 'REFUNDED') {
    throw new ValidationError('Only settled orders can go paperless')
  }
  if (order.receiptToken) {
    return {
      receiptToken: order.receiptToken,
      shareUrl: buildShareUrl(order.receiptToken),
    }
  }

  // 24 random bytes, base64url — the token IS the authorization for the public
  // receipt page, so entropy is the only guard that matters.
  const token = randomBytes(24).toString('base64url')
  await prisma.resOrder.updateMany({
    where: { id: orderId, tenantId },
    data: { receiptToken: token, paperlessAt: new Date() },
  })
  return { receiptToken: token, shareUrl: buildShareUrl(token) }
}
