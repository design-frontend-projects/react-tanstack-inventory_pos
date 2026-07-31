import { describe, expect, it } from 'vitest'
import { posPostingAdapter } from '#/server/finance/adapters/pos-posting-adapter'

const TENANT = '11111111-1111-1111-1111-111111111111'
const SALE = '22222222-2222-2222-2222-222222222222'

function completedPayload(overrides: Record<string, unknown> = {}) {
  return {
    saleId: SALE,
    documentNumber: 'POS-000123',
    customerId: null,
    warehouseId: '33333333-3333-3333-3333-333333333333',
    registerId: '44444444-4444-4444-4444-444444444444',
    currencyCode: 'EGP',
    subtotal: '1000.00',
    discountTotal: '100.00',
    taxTotal: '126.00',
    serviceChargeTotal: '0.00',
    tipTotal: '0.00',
    roundingTotal: '0.00',
    grandTotal: '1026.00',
    costTotal: '600.00',
    amountPaid: '1026.00',
    settlements: [{ methodCode: 'CASH', amount: '1026.00' }],
    ...overrides,
  }
}

async function build(eventType: string, payload: unknown) {
  return posPostingAdapter.buildContext({
    tenantId: TENANT,
    eventType,
    aggregateId: SALE,
    payload,
  })
}

describe('posPostingAdapter', () => {
  it('declares the events it handles', () => {
    expect(posPostingAdapter.eventTypes).toContain('pos_sale.completed')
    expect(posPostingAdapter.eventTypes).toContain('pos_sale.refunded')
  })

  it('ignores events it does not own', async () => {
    expect(await build('supplier_invoice.posted', {})).toBeNull()
  })

  it('exposes the amount pool a posting rule selects from', async () => {
    const context = await build('pos_sale.completed', completedPayload())

    expect(context).not.toBeNull()
    expect(context?.amounts).toMatchObject({
      subtotal: '1000.00',
      discount_total: '100.00',
      // net = subtotal - discount, which is the revenue credit
      net_total: '900.00',
      tax_total: '126.00',
      gross_total: '1026.00',
      cost_total: '600.00',
      paid_total: '1026.00',
    })
  })

  it('balances: revenue + tax equals the gross the customer paid', async () => {
    const context = await build('pos_sale.completed', completedPayload())
    const amounts = context!.amounts

    const credits = Number(amounts.net_total) + Number(amounts.tax_total)
    expect(credits).toBeCloseTo(Number(amounts.gross_total), 2)
    expect(Number(amounts['settlement:CASH'])).toBeCloseTo(
      Number(amounts.gross_total),
      2,
    )
  })

  it('fans a split payment out to one amount per tender', async () => {
    const context = await build(
      'pos_sale.completed',
      completedPayload({
        settlements: [
          { methodCode: 'CASH', amount: '400.00' },
          { methodCode: 'VISA', amount: '626.00' },
        ],
      }),
    )

    expect(context?.amounts['settlement:CASH']).toBe('400.00')
    expect(context?.amounts['settlement:VISA']).toBe('626.00')

    const settled =
      Number(context!.amounts['settlement:CASH']) +
      Number(context!.amounts['settlement:VISA'])
    expect(settled).toBeCloseTo(Number(context!.amounts.gross_total), 2)
  })

  it('sums repeats of the same tender rather than letting one overwrite the other', async () => {
    // Two cards on one sale is ordinary; keying by method code alone would
    // silently drop the first payment.
    const context = await build(
      'pos_sale.completed',
      completedPayload({
        settlements: [
          { methodCode: 'VISA', amount: '500.00' },
          { methodCode: 'VISA', amount: '526.00' },
        ],
      }),
    )

    expect(context?.amounts['settlement:VISA']).toBe('1026.00')
  })

  it('offers each tender as a mapping candidate so accounts stay configurable', async () => {
    const context = await build(
      'pos_sale.completed',
      completedPayload({
        settlements: [
          { methodCode: 'CASH', amount: '400.00' },
          { methodCode: 'VISA', amount: '626.00' },
        ],
      }),
    )

    const codes = context!.mappingCandidates
      .filter((candidate) => candidate.entityType === 'pos_payment_method')
      .map((candidate) => candidate.entityCode)

    expect(codes).toEqual(['CASH', 'VISA'])
  })

  it('carries the warehouse so a multi-store tenant can post per branch', async () => {
    const context = await build('pos_sale.completed', completedPayload())

    expect(context?.warehouseId).toBe('33333333-3333-3333-3333-333333333333')
    expect(context?.mappingCandidates).toContainEqual({
      entityType: 'warehouse',
      entityId: '33333333-3333-3333-3333-333333333333',
    })
  })

  it('names a subledger party only when the sale has a customer', async () => {
    const anonymous = await build('pos_sale.completed', completedPayload())
    expect(anonymous?.partyType).toBeNull()
    expect(anonymous?.partyId).toBeNull()

    const identified = await build(
      'pos_sale.completed',
      completedPayload({ customerId: '55555555-5555-5555-5555-555555555555' }),
    )
    expect(identified?.partyType).toBe('customer')
    expect(identified?.partyId).toBe('55555555-5555-5555-5555-555555555555')
  })

  it('keeps a zero-cost service sale postable', async () => {
    const context = await build(
      'pos_sale.completed',
      completedPayload({ costTotal: null }),
    )
    // No COGS to post, but the sale itself still books revenue and tax.
    expect(context?.amounts.cost_total).toBe('0.00')
    expect(context?.amounts.net_total).toBe('900.00')
  })

  it('skips a sale that settled to nothing rather than writing a zero entry', async () => {
    expect(
      await build(
        'pos_sale.completed',
        completedPayload({ grandTotal: '0.00' }),
      ),
    ).toBeNull()
  })

  it('posts a refund as positive amounts, leaving the sides to the rule', async () => {
    const context = await build('pos_sale.refunded', {
      documentNumber: 'RET-000045',
      amount: '226.00',
    })

    expect(context?.eventType).toBe('pos_sale.refunded')
    expect(context?.sourceDocNumber).toBe('RET-000045')
    // Negative money in a journal line is a double-counting bug waiting to
    // happen; the rule inverts the debit/credit sides instead.
    expect(context?.amounts.gross_total).toBe('226.00')
    expect(Number(context?.amounts.gross_total)).toBeGreaterThan(0)
  })

  it('skips a zero-value refund', async () => {
    expect(
      await build('pos_sale.refunded', { documentNumber: 'R', amount: '0' }),
    ).toBeNull()
  })

  it('tags the source document so posting stays idempotent per sale', async () => {
    const context = await build('pos_sale.completed', completedPayload())
    expect(context?.sourceDocType).toBe('pos_sale')
    expect(context?.sourceDocId).toBe(SALE)
  })
})
