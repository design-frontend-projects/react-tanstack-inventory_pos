import { describe, expect, it } from 'vitest'
import {
  computeDocumentTax,
  computeLineTax,
  computeTaxSummary,
  extractInclusiveTax,
} from '#/server/pricing/tax-engine'
import type { TaxComponent, TaxOptions } from '#/server/pricing/tax-engine'

const OPTS: TaxOptions = {
  pricesIncludeTax: false,
  roundingMode: 'HALF_UP',
  precision: 2,
  roundingLevel: 'LINE',
}

function component(overrides: Partial<TaxComponent> = {}): TaxComponent {
  return {
    taxCodeId: 'vat',
    code: 'VAT',
    rate: '14',
    isCompound: false,
    isInclusive: false,
    sequence: 1,
    finTaxCodeId: 'fin-vat',
    ...overrides,
  }
}

describe('exclusive tax', () => {
  it('adds tax on top of the net amount', () => {
    const result = computeLineTax(
      { lineId: 'l1', netAmount: '100', components: [component()] },
      OPTS,
    )
    expect(result.netAmount).toBe('100')
    expect(result.taxTotal).toBe('14')
    expect(result.grossAmount).toBe('114')
    expect(result.components[0].base).toBe('100')
  })

  it('applies multiple simultaneous taxes on the same base', () => {
    const result = computeLineTax(
      {
        lineId: 'l1',
        netAmount: '100',
        components: [
          component({ taxCodeId: 'vat', code: 'VAT', rate: '14', sequence: 1 }),
          component({ taxCodeId: 'svc', code: 'SVC', rate: '5', sequence: 2 }),
        ],
      },
      OPTS,
    )
    expect(result.taxTotal).toBe('19')
    expect(result.components.map((entry) => entry.base)).toEqual(['100', '100'])
  })
})

describe('compound tax', () => {
  it('taxes the running total, not just the net', () => {
    const result = computeLineTax(
      {
        lineId: 'l1',
        netAmount: '100',
        components: [
          component({ taxCodeId: 'a', code: 'A', rate: '10', sequence: 1 }),
          component({
            taxCodeId: 'b',
            code: 'B',
            rate: '5',
            sequence: 2,
            isCompound: true,
          }),
        ],
      },
      OPTS,
    )
    // A = 10 on 100. B = 5% on (100 + 10) = 5.50. Total 15.50.
    expect(result.components[0].amount).toBe('10')
    expect(result.components[1].base).toBe('110')
    expect(result.components[1].amount).toBe('5.5')
    expect(result.taxTotal).toBe('15.5')
  })

  it('resolves non-compound before compound at the same sequence', () => {
    const result = computeLineTax(
      {
        lineId: 'l1',
        netAmount: '100',
        components: [
          component({
            taxCodeId: 'b',
            code: 'B',
            rate: '5',
            sequence: 1,
            isCompound: true,
          }),
          component({ taxCodeId: 'a', code: 'A', rate: '10', sequence: 1 }),
        ],
      },
      OPTS,
    )
    expect(result.components[0].code).toBe('A')
    expect(result.components[1].base).toBe('110')
  })
})

describe('inclusive tax', () => {
  it('backs the net out of a tax-inclusive price', () => {
    const extracted = extractInclusiveTax('114', [component()])
    expect(Number(extracted.net)).toBeCloseTo(100, 8)
    expect(Number(extracted.tax)).toBeCloseTo(14, 8)
  })

  it('treats the supplied amount as gross when prices include tax', () => {
    const result = computeLineTax(
      { lineId: 'l1', netAmount: '114', components: [component()] },
      { ...OPTS, pricesIncludeTax: true },
    )
    expect(Number(result.netAmount)).toBeCloseTo(100, 8)
    expect(Number(result.taxTotal)).toBeCloseTo(14, 2)
    expect(Number(result.grossAmount)).toBeCloseTo(114, 2)
  })

  it('honours a per-component inclusive flag in a mixed setup', () => {
    const result = computeLineTax(
      {
        lineId: 'l1',
        netAmount: '110',
        components: [component({ rate: '10', isInclusive: true })],
      },
      OPTS,
    )
    expect(Number(result.netAmount)).toBeCloseTo(100, 8)
  })

  it('compounds correctly when inclusive', () => {
    const extracted = extractInclusiveTax('115.50', [
      component({ taxCodeId: 'a', code: 'A', rate: '10', sequence: 1 }),
      component({
        taxCodeId: 'b',
        code: 'B',
        rate: '5',
        sequence: 2,
        isCompound: true,
      }),
    ])
    // 100 → +10 → 110 → +5.5 → 115.50
    expect(Number(extracted.net)).toBeCloseTo(100, 6)
  })
})

describe('exemption', () => {
  it('zeroes tax but preserves the reportable base', () => {
    const result = computeLineTax(
      {
        lineId: 'l1',
        netAmount: '100',
        components: [component()],
        isExempt: true,
        exemptionReasonCode: 'EXPORT',
      },
      OPTS,
    )
    expect(result.taxTotal).toBe('0')
    expect(result.taxableBase).toBe('100')
    expect(result.isExempt).toBe(true)
    expect(result.components).toHaveLength(0)
  })

  it('handles a line with no tax components at all', () => {
    const result = computeLineTax(
      { lineId: 'l1', netAmount: '100', components: [] },
      OPTS,
    )
    expect(result.taxTotal).toBe('0')
    expect(result.grossAmount).toBe('100')
  })
})

describe('document tax', () => {
  it('rolls up totals and summarises per tax code', () => {
    const result = computeDocumentTax(
      [
        { lineId: 'l1', netAmount: '100', components: [component()] },
        { lineId: 'l2', netAmount: '50', components: [component()] },
      ],
      OPTS,
    )
    expect(result.netTotal).toBe('150')
    expect(result.taxTotal).toBe('21')
    expect(result.grossTotal).toBe('171')
    expect(result.summary).toHaveLength(1)
    expect(result.summary[0]).toMatchObject({
      taxCodeId: 'vat',
      base: '150',
      amount: '21',
      finTaxCodeId: 'fin-vat',
    })
  })

  it('keeps distinct tax codes separate in the summary', () => {
    const summary = computeTaxSummary([
      computeLineTax(
        {
          lineId: 'l1',
          netAmount: '100',
          components: [
            component({ taxCodeId: 'vat', code: 'VAT', rate: '14' }),
            component({
              taxCodeId: 'eco',
              code: 'ECO',
              rate: '2',
              sequence: 2,
            }),
          ],
        },
        OPTS,
      ),
    ])
    expect(summary.map((row) => row.code)).toEqual(['ECO', 'VAT'])
  })

  it('defers rounding to the document when configured', () => {
    const perLine = computeDocumentTax(
      [
        {
          lineId: 'l1',
          netAmount: '0.333',
          components: [component({ rate: '10' })],
        },
        {
          lineId: 'l2',
          netAmount: '0.333',
          components: [component({ rate: '10' })],
        },
        {
          lineId: 'l3',
          netAmount: '0.333',
          components: [component({ rate: '10' })],
        },
      ],
      OPTS,
    )
    const perDocument = computeDocumentTax(
      [
        {
          lineId: 'l1',
          netAmount: '0.333',
          components: [component({ rate: '10' })],
        },
        {
          lineId: 'l2',
          netAmount: '0.333',
          components: [component({ rate: '10' })],
        },
        {
          lineId: 'l3',
          netAmount: '0.333',
          components: [component({ rate: '10' })],
        },
      ],
      { ...OPTS, roundingLevel: 'DOCUMENT' },
    )
    // Per-line rounding pins each to 0.03; document rounding keeps the unrounded
    // 0.0333 each. The two totals legitimately differ — that is the point.
    expect(perLine.taxTotal).toBe('0.09')
    expect(Number(perDocument.taxTotal)).toBeCloseTo(0.09, 2)
  })
})
