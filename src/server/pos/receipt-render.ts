// Receipt document builder — pure, no I/O, browser-safe.
//
// Receipts are DERIVED, not stored: `pos_sales` keeps only `receiptNumber`,
// `printCount` and `lastPrintedAt`. This module turns a sale plus a template
// into a structured block list. `receipt-service.ts` renders those blocks to
// HTML for the print window; React renders the same blocks for the on-screen
// preview and the offline reprint. Keeping it pure means receipt layout is
// unit-testable without a printer.
import { dec } from '#/lib/money/decimal'

export type ReceiptBlock =
  | {
      kind: 'text'
      value: string
      align?: 'left' | 'center' | 'right'
      emphasis?: 'normal' | 'bold' | 'large'
    }
  | { kind: 'divider'; style?: 'solid' | 'dashed' }
  | { kind: 'kv'; label: string; value: string; emphasis?: 'normal' | 'bold' }
  | {
      kind: 'line'
      name: string
      qty: string
      unitPrice: string
      amount: string
      note?: string | null
      strikePrice?: string | null
    }
  | { kind: 'barcode'; value: string; label?: string | null }
  | { kind: 'qr'; value: string; label?: string | null }
  | { kind: 'spacer'; size?: number }

export interface ReceiptDocument {
  paperWidth: '58MM' | '80MM' | 'A4'
  title: string
  blocks: Array<ReceiptBlock>
}

export interface ReceiptSaleLine {
  name: string
  sku?: string | null
  quantity: string
  unitPrice: string
  originalUnitPrice?: string | null
  discountTotal?: string | null
  lineTotal: string
  note?: string | null
}

export interface ReceiptTaxRow {
  code: string
  rate: string
  base: string
  amount: string
}

export interface ReceiptPayment {
  label: string
  amount: string
  reference?: string | null
}

export interface ReceiptSaleInput {
  documentNumber: string
  receiptNumber?: string | null
  // Offline sales print a provisional ticket id until they sync.
  provisionalTicketId?: string | null
  saleDate: Date
  cashierName?: string | null
  registerName?: string | null
  customerName?: string | null
  customerPhone?: string | null
  currencyCode: string
  lines: ReadonlyArray<ReceiptSaleLine>
  subtotal: string
  discountTotal: string
  taxTotal: string
  serviceChargeTotal?: string | null
  deliveryFee?: string | null
  tipTotal?: string | null
  roundingTotal?: string | null
  grandTotal: string
  amountPaid: string
  changeDue: string
  taxRows?: ReadonlyArray<ReceiptTaxRow>
  payments?: ReadonlyArray<ReceiptPayment>
  loyaltyPointsEarned?: number | null
  loyaltyPointsBalance?: number | null
  isReprint?: boolean
  isRefund?: boolean
}

export interface ReceiptTemplateInput {
  name: string
  paperWidth: '58MM' | '80MM' | 'A4'
  headerText?: string | null
  footerText?: string | null
  showLogo: boolean
  logoUrl?: string | null
  showTaxBreakdown: boolean
  showCashier: boolean
  showCustomer: boolean
  showBarcode: boolean
  showQr: boolean
  showLoyalty: boolean
  qrPayloadTemplate?: string | null
}

export interface ReceiptStoreProfile {
  legalName: string
  taxRegistrationNo?: string | null
  addressLine?: string | null
  phone?: string | null
  receiptHeader?: string | null
}

function money(value: string | null | undefined, currency: string): string {
  return `${currency} ${dec(value).toFixed(2)}`
}

function isNonZero(value: string | null | undefined): boolean {
  return !dec(value).isZero()
}

function formatDateTime(value: Date): string {
  const pad = (input: number) => String(input).padStart(2, '0')
  return (
    `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}` +
    ` ${pad(value.getHours())}:${pad(value.getMinutes())}`
  )
}

// Interpolate `{token}` placeholders in the QR payload template against the sale.
function renderQrPayload(
  template: string,
  sale: ReceiptSaleInput,
  store: ReceiptStoreProfile,
): string {
  const tokens: Record<string, string> = {
    documentNumber: sale.documentNumber,
    grandTotal: dec(sale.grandTotal).toFixed(2),
    taxTotal: dec(sale.taxTotal).toFixed(2),
    date: sale.saleDate.toISOString(),
    seller: store.legalName,
    taxNumber: store.taxRegistrationNo ?? '',
  }
  return template.replace(
    /\{(\w+)\}/g,
    (match, key: string) => tokens[key] ?? match,
  )
}

export function buildReceiptDocument(
  sale: ReceiptSaleInput,
  template: ReceiptTemplateInput,
  store: ReceiptStoreProfile,
): ReceiptDocument {
  const currency = sale.currencyCode
  const blocks: Array<ReceiptBlock> = []

  // --- Header ---------------------------------------------------------------
  blocks.push({
    kind: 'text',
    value: store.legalName,
    align: 'center',
    emphasis: 'large',
  })
  if (store.addressLine) {
    blocks.push({ kind: 'text', value: store.addressLine, align: 'center' })
  }
  if (store.phone) {
    blocks.push({ kind: 'text', value: store.phone, align: 'center' })
  }
  if (store.taxRegistrationNo) {
    blocks.push({
      kind: 'text',
      value: `Tax Reg. ${store.taxRegistrationNo}`,
      align: 'center',
    })
  }
  const headerText = template.headerText ?? store.receiptHeader
  if (headerText) {
    blocks.push({ kind: 'text', value: headerText, align: 'center' })
  }
  blocks.push({ kind: 'divider' })

  if (sale.isRefund) {
    blocks.push({
      kind: 'text',
      value: 'REFUND',
      align: 'center',
      emphasis: 'large',
    })
  }
  if (sale.isReprint) {
    blocks.push({
      kind: 'text',
      value: '*** REPRINT ***',
      align: 'center',
      emphasis: 'bold',
    })
  }

  // --- Meta -----------------------------------------------------------------
  blocks.push({
    kind: 'kv',
    label: 'Receipt',
    value: sale.receiptNumber ?? sale.documentNumber,
  })
  if (sale.provisionalTicketId) {
    // An offline sale prints its provisional ticket until ingestion assigns the
    // real document number; the reprint after sync shows both.
    blocks.push({
      kind: 'kv',
      label: 'Ticket',
      value: sale.provisionalTicketId,
    })
  }
  blocks.push({
    kind: 'kv',
    label: 'Date',
    value: formatDateTime(sale.saleDate),
  })
  if (template.showCashier && sale.cashierName) {
    blocks.push({ kind: 'kv', label: 'Cashier', value: sale.cashierName })
  }
  if (sale.registerName) {
    blocks.push({ kind: 'kv', label: 'Register', value: sale.registerName })
  }
  if (template.showCustomer && sale.customerName) {
    blocks.push({ kind: 'kv', label: 'Customer', value: sale.customerName })
    if (sale.customerPhone) {
      blocks.push({ kind: 'kv', label: 'Phone', value: sale.customerPhone })
    }
  }
  blocks.push({ kind: 'divider' })

  // --- Lines ----------------------------------------------------------------
  for (const line of sale.lines) {
    blocks.push({
      kind: 'line',
      name: line.name,
      qty: dec(line.quantity).toString(),
      unitPrice: dec(line.unitPrice).toFixed(2),
      amount: dec(line.lineTotal).toFixed(2),
      note: line.note ?? null,
      strikePrice:
        line.originalUnitPrice &&
        !dec(line.originalUnitPrice).equals(dec(line.unitPrice))
          ? dec(line.originalUnitPrice).toFixed(2)
          : null,
    })
  }
  blocks.push({ kind: 'divider' })

  // --- Totals ---------------------------------------------------------------
  blocks.push({
    kind: 'kv',
    label: 'Subtotal',
    value: money(sale.subtotal, currency),
  })
  if (isNonZero(sale.discountTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Discount',
      value: `-${money(sale.discountTotal, currency)}`,
    })
  }
  if (isNonZero(sale.serviceChargeTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Service',
      value: money(sale.serviceChargeTotal, currency),
    })
  }
  if (isNonZero(sale.deliveryFee)) {
    blocks.push({
      kind: 'kv',
      label: 'Delivery',
      value: money(sale.deliveryFee, currency),
    })
  }
  if (isNonZero(sale.taxTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Tax',
      value: money(sale.taxTotal, currency),
    })
  }
  if (isNonZero(sale.tipTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Tip',
      value: money(sale.tipTotal, currency),
    })
  }
  if (isNonZero(sale.roundingTotal)) {
    blocks.push({
      kind: 'kv',
      label: 'Rounding',
      value: money(sale.roundingTotal, currency),
    })
  }
  blocks.push({
    kind: 'kv',
    label: 'TOTAL',
    value: money(sale.grandTotal, currency),
    emphasis: 'bold',
  })

  // --- Tax breakdown --------------------------------------------------------
  if (template.showTaxBreakdown && sale.taxRows?.length) {
    blocks.push({ kind: 'divider', style: 'dashed' })
    blocks.push({ kind: 'text', value: 'Tax breakdown' })
    for (const row of sale.taxRows) {
      blocks.push({
        kind: 'kv',
        label: `${row.code} ${dec(row.rate).toString()}% on ${dec(row.base).toFixed(2)}`,
        value: dec(row.amount).toFixed(2),
      })
    }
  }

  // --- Tenders --------------------------------------------------------------
  if (sale.payments?.length) {
    blocks.push({ kind: 'divider', style: 'dashed' })
    for (const payment of sale.payments) {
      blocks.push({
        kind: 'kv',
        label: payment.reference
          ? `${payment.label} (${payment.reference})`
          : payment.label,
        value: money(payment.amount, currency),
      })
    }
  }
  blocks.push({
    kind: 'kv',
    label: 'Paid',
    value: money(sale.amountPaid, currency),
  })
  if (isNonZero(sale.changeDue)) {
    blocks.push({
      kind: 'kv',
      label: 'Change',
      value: money(sale.changeDue, currency),
      emphasis: 'bold',
    })
  }

  // --- Loyalty --------------------------------------------------------------
  if (
    template.showLoyalty &&
    (sale.loyaltyPointsEarned || sale.loyaltyPointsBalance)
  ) {
    blocks.push({ kind: 'divider', style: 'dashed' })
    if (sale.loyaltyPointsEarned) {
      blocks.push({
        kind: 'kv',
        label: 'Points earned',
        value: String(sale.loyaltyPointsEarned),
      })
    }
    if (
      sale.loyaltyPointsBalance !== null &&
      sale.loyaltyPointsBalance !== undefined
    ) {
      blocks.push({
        kind: 'kv',
        label: 'Points balance',
        value: String(sale.loyaltyPointsBalance),
      })
    }
  }

  // --- Footer ---------------------------------------------------------------
  blocks.push({ kind: 'divider' })
  if (template.showBarcode) {
    blocks.push({
      kind: 'barcode',
      value: sale.documentNumber,
      label: sale.documentNumber,
    })
  }
  if (template.showQr) {
    blocks.push({
      kind: 'qr',
      value: template.qrPayloadTemplate
        ? renderQrPayload(template.qrPayloadTemplate, sale, store)
        : sale.documentNumber,
      label: null,
    })
  }
  if (template.footerText) {
    blocks.push({ kind: 'text', value: template.footerText, align: 'center' })
  }
  blocks.push({ kind: 'spacer', size: 3 })

  return {
    paperWidth: template.paperWidth,
    title: sale.receiptNumber ?? sale.documentNumber,
    blocks,
  }
}
