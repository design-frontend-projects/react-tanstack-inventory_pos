import { describe, expect, it } from 'vitest'
import {
  buildOrderInvoiceDocument,
  DEFAULT_INVOICE_TEMPLATE,
} from '#/server/restaurant/orders/invoice-render'
import type { InvoiceOrderInput } from '#/server/restaurant/orders/invoice-render'
import { RENDERED_BLOCK_KINDS } from '#/features/restaurant/terminal/invoice-print'

function order(overrides: Partial<InvoiceOrderInput> = {}): InvoiceOrderInput {
  return {
    orderNumber: 'ORD-001',
    invoiceNumber: 'INV-042',
    orderType: 'DINE_IN',
    channel: 'POS',
    status: 'COMPLETED',
    openedAt: new Date('2026-07-31T12:00:00Z'),
    completedAt: new Date('2026-07-31T13:00:00Z'),
    currencyCode: 'USD',
    guestCount: 3,
    tableCode: 'T5',
    areaName: 'Terrace',
    waiterName: 'Sam Waiter',
    customerName: null,
    lines: [
      {
        name: 'Margherita',
        quantity: '2',
        unitPrice: '12',
        lineTotal: '26.4',
        modifiers: [{ name: 'Extra cheese', priceDelta: '1', quantity: 2 }],
        specialRequest: 'Well done',
      },
    ],
    subtotal: '26',
    discountTotal: '0',
    taxTotal: '2.4',
    serviceChargeTotal: '2.6',
    deliveryFee: '0',
    tipTotal: '0',
    roundingTotal: '0',
    grandTotal: '31.4',
    amountPaid: '40',
    taxRows: [{ code: 'VAT', rate: '10', amount: '2.4' }],
    payments: [{ label: 'Cash', amount: '40' }],
    refunds: [],
    delivery: null,
    pickupCode: null,
    ...overrides,
  }
}

const branch = {
  name: 'Downtown Branch',
  legalName: 'Bluewave Restaurants LLC',
  taxRegistrationNo: '123-456-789',
  addressLine: '1 Main St, Springfield',
  phone: '+1 555 0100',
}

describe('block-kind contract (the POS blank-receipt regression guard)', () => {
  it('never emits a block kind the terminal renderer cannot draw', () => {
    const documents = [
      buildOrderInvoiceDocument(order(), DEFAULT_INVOICE_TEMPLATE, branch, {
        shareUrl: '/receipt/abc123def456ghi789jkl012',
      }),
      buildOrderInvoiceDocument(
        order({
          orderType: 'DELIVERY',
          tableCode: null,
          delivery: {
            addressLine: '9 Elm St',
            contactName: 'Dana Guest',
            contactPhone: '+1 555 0111',
            driverName: 'Rider One',
            partnerName: null,
          },
        }),
        DEFAULT_INVOICE_TEMPLATE,
        branch,
      ),
      buildOrderInvoiceDocument(
        order({ pickupCode: '4821', orderType: 'TAKEAWAY', tableCode: null }),
        DEFAULT_INVOICE_TEMPLATE,
        branch,
        { isPublic: true },
      ),
    ]
    const rendered = new Set<string>(RENDERED_BLOCK_KINDS)
    for (const document of documents) {
      for (const block of document.blocks) {
        expect(rendered.has(block.kind)).toBe(true)
      }
    }
  })
})

describe('dine-in invoice', () => {
  it('carries table, area, guests, waiter, and the tax breakdown', () => {
    const document = buildOrderInvoiceDocument(
      order(),
      DEFAULT_INVOICE_TEMPLATE,
      branch,
    )
    const kv = document.blocks.filter(
      (block): block is Extract<typeof block, { kind: 'kv' }> =>
        block.kind === 'kv',
    )
    expect(
      kv.some((block) => block.label === 'Table' && block.value.includes('T5')),
    ).toBe(true)
    expect(
      kv.some((block) => block.label === 'Guests' && block.value === '3'),
    ).toBe(true)
    expect(kv.some((block) => block.label === 'Served by')).toBe(true)
    expect(kv.some((block) => block.label.includes('VAT'))).toBe(true)
    expect(
      kv.some(
        (block) => block.label === 'Invoice' && block.value === 'INV-042',
      ),
    ).toBe(true)
    // Change due: paid 40 against 31.4.
    expect(kv.some((block) => block.label === 'Change')).toBe(true)
  })

  it('renders line items as line blocks with modifiers as indented kv rows', () => {
    const document = buildOrderInvoiceDocument(
      order(),
      DEFAULT_INVOICE_TEMPLATE,
      branch,
    )
    const lines = document.blocks.filter((block) => block.kind === 'line')
    expect(lines).toHaveLength(1)
    const modifierRows = document.blocks.filter(
      (block) => block.kind === 'kv' && block.label.includes('Extra cheese'),
    )
    expect(modifierRows).toHaveLength(1)
  })
})

describe('delivery invoice', () => {
  it('carries the address, contact, and courier', () => {
    const document = buildOrderInvoiceDocument(
      order({
        orderType: 'DELIVERY',
        tableCode: null,
        delivery: {
          addressLine: '9 Elm St',
          contactName: 'Dana Guest',
          contactPhone: '+1 555 0111',
          driverName: null,
          partnerName: 'FastFleet',
        },
      }),
      DEFAULT_INVOICE_TEMPLATE,
      branch,
    )
    const kv = document.blocks.filter(
      (block): block is Extract<typeof block, { kind: 'kv' }> =>
        block.kind === 'kv',
    )
    expect(
      kv.some(
        (block) => block.label === 'Address' && block.value === '9 Elm St',
      ),
    ).toBe(true)
    expect(
      kv.some(
        (block) => block.label === 'Courier' && block.value === 'FastFleet',
      ),
    ).toBe(true)
  })
})

describe('public rendering', () => {
  it('suppresses staff names and the internal driver on public documents', () => {
    const document = buildOrderInvoiceDocument(
      order({
        delivery: {
          addressLine: '9 Elm St',
          contactName: 'Dana Guest',
          contactPhone: null,
          driverName: 'Rider One',
          partnerName: null,
        },
      }),
      DEFAULT_INVOICE_TEMPLATE,
      branch,
      { isPublic: true },
    )
    const kv = document.blocks.filter(
      (block): block is Extract<typeof block, { kind: 'kv' }> =>
        block.kind === 'kv',
    )
    expect(kv.some((block) => block.label === 'Served by')).toBe(false)
    expect(kv.some((block) => block.label === 'Driver')).toBe(false)
  })
})

describe('go-green QR', () => {
  it('emits the share QR only when a share URL exists', () => {
    const withQr = buildOrderInvoiceDocument(
      order(),
      DEFAULT_INVOICE_TEMPLATE,
      branch,
      {
        shareUrl: '/receipt/abc123def456ghi789jkl012',
      },
    )
    expect(withQr.blocks.some((block) => block.kind === 'qr')).toBe(true)
    expect(withQr.shareUrl).toBe('/receipt/abc123def456ghi789jkl012')

    const withoutQr = buildOrderInvoiceDocument(
      order(),
      DEFAULT_INVOICE_TEMPLATE,
      branch,
    )
    expect(withoutQr.blocks.some((block) => block.kind === 'qr')).toBe(false)
  })
})

describe('reprint', () => {
  it('labels reprints distinctly', () => {
    const document = buildOrderInvoiceDocument(
      order({ isReprint: true }),
      DEFAULT_INVOICE_TEMPLATE,
      branch,
    )
    expect(
      document.blocks.some(
        (block) => block.kind === 'text' && block.value.includes('REPRINT'),
      ),
    ).toBe(true)
  })
})
