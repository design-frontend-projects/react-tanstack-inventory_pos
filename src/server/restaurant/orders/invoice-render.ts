// Restaurant invoice document builder — pure, no I/O, browser-safe.
//
// Invoices are DERIVED, not stored: `res_orders` keeps `invoiceNumber`,
// `printCount`, `lastPrintedAt` and (for paperless guests) `receiptToken`. This
// module turns an order into a structured block list; React renders the blocks
// for the on-screen preview and the public /receipt/$token page, and
// invoice-print.ts renders them into the print window. The block union is
// shared with the POS receipt so the two stay print-compatible — and unlike the
// POS pairing, the terminal's renderer handles EVERY kind here (the POS client
// silently drops `kv` and `line`; tests assert this builder never emits a kind
// its renderer cannot draw).
import { dec } from '#/lib/money/decimal'
import type { ReceiptBlock } from '#/server/pos/receipt-render'

export type InvoiceBlock = ReceiptBlock

export interface OrderInvoiceDocument {
  paperWidth: '58MM' | '80MM' | 'A4'
  title: string
  blocks: Array<InvoiceBlock>
  // Public receipt URL when the guest went paperless; rendered as the QR value.
  shareUrl?: string | null
}

export interface InvoiceOrderLine {
  name: string
  quantity: string
  unitPrice: string
  lineTotal: string
  modifiers: ReadonlyArray<{
    name: string
    priceDelta: string
    quantity: number
  }>
  specialRequest?: string | null
}

export interface InvoiceTaxRow {
  code: string
  rate: string
  amount: string
}

export interface InvoiceOrderInput {
  orderNumber: string
  invoiceNumber?: string | null
  orderType: string
  channel: string
  status: string
  openedAt: Date
  completedAt?: Date | null
  currencyCode: string
  guestCount: number
  tableCode?: string | null
  areaName?: string | null
  waiterName?: string | null
  customerName?: string | null
  lines: ReadonlyArray<InvoiceOrderLine>
  subtotal: string
  discountTotal: string
  taxTotal: string
  serviceChargeTotal: string
  deliveryFee: string
  tipTotal: string
  roundingTotal: string
  grandTotal: string
  amountPaid: string
  taxRows?: ReadonlyArray<InvoiceTaxRow>
  payments?: ReadonlyArray<{
    label: string
    amount: string
    reference?: string | null
  }>
  refunds?: ReadonlyArray<{ refundNumber: string; amount: string }>
  delivery?: {
    addressLine: string
    contactName?: string | null
    contactPhone?: string | null
    driverName?: string | null
    partnerName?: string | null
  } | null
  pickupCode?: string | null
  isReprint?: boolean
}

export interface InvoiceBranchProfile {
  name: string
  legalName?: string | null
  taxRegistrationNo?: string | null
  addressLine?: string | null
  phone?: string | null
  headerText?: string | null
  footerText?: string | null
}

export interface InvoiceTemplateInput {
  paperWidth: '58MM' | '80MM' | 'A4'
  headerText?: string | null
  footerText?: string | null
  showTaxBreakdown: boolean
  showWaiter: boolean
  showCustomer: boolean
  showQr: boolean
}

export const DEFAULT_INVOICE_TEMPLATE: InvoiceTemplateInput = {
  paperWidth: '80MM',
  showTaxBreakdown: true,
  showWaiter: true,
  showCustomer: true,
  showQr: true,
}

export interface InvoiceRenderOptions {
  // Public pages never show staff names or internal references.
  isPublic?: boolean
  shareUrl?: string | null
}

const ORDER_TYPE_LABELS: Record<string, string> = {
  DINE_IN: 'Dine-in',
  TAKEAWAY: 'Takeaway',
  PICKUP: 'Pickup',
  DELIVERY: 'Delivery',
  DRIVE_THRU: 'Drive-thru',
}

function money(value: string | null | undefined, currency: string): string {
  return `${currency} ${dec(value).toFixed(2)}`
}

function isNonZero(value: string | null | undefined): boolean {
  return value != null && !dec(value).isZero()
}

export function buildOrderInvoiceDocument(
  order: InvoiceOrderInput,
  template: InvoiceTemplateInput,
  branch: InvoiceBranchProfile,
  options: InvoiceRenderOptions = {},
): OrderInvoiceDocument {
  const currency = order.currencyCode
  const blocks: Array<InvoiceBlock> = []
  const isPublic = options.isPublic ?? false

  // --- Header -------------------------------------------------------------
  blocks.push({
    kind: 'text',
    value: branch.legalName ?? branch.name,
    align: 'center',
    emphasis: 'large',
  })
  if (branch.addressLine) {
    blocks.push({ kind: 'text', value: branch.addressLine, align: 'center' })
  }
  if (branch.phone) {
    blocks.push({ kind: 'text', value: branch.phone, align: 'center' })
  }
  if (branch.taxRegistrationNo) {
    blocks.push({
      kind: 'text',
      value: `Tax Reg. ${branch.taxRegistrationNo}`,
      align: 'center',
    })
  }
  const header = template.headerText ?? branch.headerText
  if (header) {
    blocks.push({ kind: 'text', value: header, align: 'center' })
  }
  blocks.push({ kind: 'divider', style: 'solid' })

  // --- Order identity -----------------------------------------------------
  blocks.push({
    kind: 'text',
    value: order.isReprint ? 'TAX INVOICE (REPRINT)' : 'TAX INVOICE',
    align: 'center',
    emphasis: 'bold',
  })
  if (order.invoiceNumber) {
    blocks.push({
      kind: 'kv',
      label: 'Invoice',
      value: order.invoiceNumber,
      emphasis: 'bold',
    })
  }
  blocks.push({ kind: 'kv', label: 'Order', value: order.orderNumber })
  blocks.push({
    kind: 'kv',
    label: 'Service',
    value: ORDER_TYPE_LABELS[order.orderType] ?? order.orderType,
  })
  const stamped = order.completedAt ?? order.openedAt
  blocks.push({
    kind: 'kv',
    label: 'Date',
    value: stamped.toLocaleString('en-GB'),
  })
  if (order.tableCode) {
    blocks.push({
      kind: 'kv',
      label: 'Table',
      value: order.areaName
        ? `${order.tableCode} — ${order.areaName}`
        : order.tableCode,
    })
    blocks.push({
      kind: 'kv',
      label: 'Guests',
      value: String(order.guestCount),
    })
  }
  if (!isPublic && template.showWaiter && order.waiterName) {
    blocks.push({ kind: 'kv', label: 'Served by', value: order.waiterName })
  }
  if (template.showCustomer && order.customerName) {
    blocks.push({ kind: 'kv', label: 'Guest', value: order.customerName })
  }

  // --- Fulfilment ---------------------------------------------------------
  if (order.delivery) {
    blocks.push({ kind: 'divider', style: 'dashed' })
    blocks.push({ kind: 'text', value: 'DELIVERY', emphasis: 'bold' })
    if (order.delivery.contactName) {
      blocks.push({
        kind: 'kv',
        label: 'Deliver to',
        value: order.delivery.contactName,
      })
    }
    if (order.delivery.contactPhone) {
      blocks.push({
        kind: 'kv',
        label: 'Phone',
        value: order.delivery.contactPhone,
      })
    }
    blocks.push({
      kind: 'kv',
      label: 'Address',
      value: order.delivery.addressLine,
    })
    if (order.delivery.partnerName) {
      blocks.push({
        kind: 'kv',
        label: 'Courier',
        value: order.delivery.partnerName,
      })
    } else if (!isPublic && order.delivery.driverName) {
      blocks.push({
        kind: 'kv',
        label: 'Driver',
        value: order.delivery.driverName,
      })
    }
  }
  if (order.pickupCode) {
    blocks.push({ kind: 'divider', style: 'dashed' })
    blocks.push({
      kind: 'kv',
      label: 'Pickup code',
      value: order.pickupCode,
      emphasis: 'bold',
    })
  }

  // --- Lines --------------------------------------------------------------
  blocks.push({ kind: 'divider', style: 'solid' })
  for (const line of order.lines) {
    blocks.push({
      kind: 'line',
      name: line.name,
      qty: dec(line.quantity).toFixed(0),
      unitPrice: money(line.unitPrice, currency),
      amount: money(line.lineTotal, currency),
      note: line.specialRequest ?? null,
    })
    for (const modifier of line.modifiers) {
      const delta = dec(modifier.priceDelta)
      blocks.push({
        kind: 'kv',
        label: `  + ${modifier.name}${modifier.quantity > 1 ? ` ×${modifier.quantity}` : ''}`,
        value: delta.isZero()
          ? ''
          : money(delta.times(modifier.quantity).toString(), currency),
      })
    }
  }

  // --- Totals -------------------------------------------------------------
  blocks.push({ kind: 'divider', style: 'solid' })
  blocks.push({
    kind: 'kv',
    label: 'Subtotal',
    value: money(order.subtotal, currency),
  })
  if (isNonZero(order.discountTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Discount',
      value: `-${money(order.discountTotal, currency)}`,
    })
  }
  if (isNonZero(order.serviceChargeTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Service charge',
      value: money(order.serviceChargeTotal, currency),
    })
  }
  if (isNonZero(order.deliveryFee)) {
    blocks.push({
      kind: 'kv',
      label: 'Delivery fee',
      value: money(order.deliveryFee, currency),
    })
  }
  if (isNonZero(order.taxTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Tax',
      value: money(order.taxTotal, currency),
    })
  }
  if (template.showTaxBreakdown && order.taxRows && order.taxRows.length > 0) {
    for (const row of order.taxRows) {
      blocks.push({
        kind: 'kv',
        label: `  ${row.code} (${dec(row.rate).toFixed(2)}%)`,
        value: money(row.amount, currency),
      })
    }
  }
  if (isNonZero(order.tipTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Tip',
      value: money(order.tipTotal, currency),
    })
  }
  if (isNonZero(order.roundingTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Rounding',
      value: money(order.roundingTotal, currency),
    })
  }
  blocks.push({ kind: 'divider', style: 'dashed' })
  blocks.push({
    kind: 'kv',
    label: 'TOTAL',
    value: money(order.grandTotal, currency),
    emphasis: 'bold',
  })

  // --- Payments -----------------------------------------------------------
  if (order.payments && order.payments.length > 0) {
    blocks.push({ kind: 'spacer', size: 1 })
    for (const payment of order.payments) {
      blocks.push({
        kind: 'kv',
        label: payment.label,
        value: money(payment.amount, currency),
      })
    }
    const change = dec(order.amountPaid).minus(dec(order.grandTotal))
    if (change.greaterThan(0)) {
      blocks.push({
        kind: 'kv',
        label: 'Change',
        value: money(change.toString(), currency),
      })
    }
  }
  if (order.refunds && order.refunds.length > 0) {
    blocks.push({ kind: 'divider', style: 'dashed' })
    for (const refund of order.refunds) {
      blocks.push({
        kind: 'kv',
        label: `Refund ${refund.refundNumber}`,
        value: `-${money(refund.amount, currency)}`,
      })
    }
  }

  // --- Footer -------------------------------------------------------------
  const shareUrl = options.shareUrl ?? null
  if (template.showQr && shareUrl) {
    blocks.push({ kind: 'spacer', size: 1 })
    blocks.push({
      kind: 'qr',
      value: shareUrl,
      label: 'Scan for your digital receipt',
    })
  }
  const footer = template.footerText ?? branch.footerText
  blocks.push({ kind: 'spacer', size: 1 })
  blocks.push({
    kind: 'text',
    value: footer ?? 'Thank you for dining with us!',
    align: 'center',
  })

  return {
    paperWidth: template.paperWidth,
    title: order.invoiceNumber ?? order.orderNumber,
    blocks,
    shareUrl,
  }
}
