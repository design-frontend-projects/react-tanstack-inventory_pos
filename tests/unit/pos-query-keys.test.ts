import { describe, expect, it } from 'vitest'
import { POS_KEYS } from '#/features/pos/shared/use-pos-query'
import {
  formatQty,
  formatReceiptNumber,
  formatTenderLabel,
  formatVariance,
  varianceTone,
} from '#/features/pos/shared/format'

describe('POS_KEYS', () => {
  it('exposes unique cache prefixes', () => {
    const values = Object.values(POS_KEYS)
    expect(new Set(values).size).toBe(values.length)
  })

  it('uses kebab-case prefixes so query keys stay readable', () => {
    for (const value of Object.values(POS_KEYS)) {
      expect(value).toMatch(/^[a-z]+(-[a-z]+)*$/)
    }
  })

  it('covers the surfaces the POS screens invalidate', () => {
    // A missing prefix silently means "this mutation never refreshes that
    // screen", which is the failure mode this map exists to prevent.
    for (const required of [
      'sales',
      'sessions',
      'shift-reports',
      'dashboard',
      'settings',
      'sync-log',
    ]) {
      expect(Object.values(POS_KEYS)).toContain(required)
    }
  })
})

describe('formatTenderLabel', () => {
  it('prefers the configured payment-method name', () => {
    expect(formatTenderLabel('CARD', 'Visa / Mastercard')).toBe(
      'Visa / Mastercard',
    )
  })

  it('falls back to a readable label for known tender kinds', () => {
    expect(formatTenderLabel('STORE_CREDIT')).toBe('Store credit')
    expect(formatTenderLabel('GIFT_CARD', '   ')).toBe('Gift card')
  })

  it('humanises unknown tender kinds rather than showing the raw enum', () => {
    expect(formatTenderLabel('CRYPTO_WALLET')).toBe('crypto wallet')
  })
})

describe('formatVariance', () => {
  it('keeps the over/short sign, which carries the meaning', () => {
    expect(formatVariance(12.5)).toBe('+12.50')
    expect(formatVariance(-12.5)).toBe('-12.50')
    expect(formatVariance(0)).toBe('0.00')
  })

  it('classifies the drawer outcome', () => {
    expect(varianceTone('4.00')).toBe('over')
    expect(varianceTone('-4.00')).toBe('short')
    expect(varianceTone('0')).toBe('balanced')
  })
})

describe('formatReceiptNumber', () => {
  it('uses the assigned receipt number when present', () => {
    expect(formatReceiptNumber('R-000123')).toBe('R-000123')
  })

  it('falls back to a short id so offline sales are still identifiable', () => {
    expect(formatReceiptNumber(null, 'abcdef12-3456-7890')).toBe('#ABCDEF12')
  })

  it('renders a dash when there is nothing to show', () => {
    expect(formatReceiptNumber(undefined)).toBe('—')
  })
})

describe('formatQty', () => {
  it('shows whole units without decimals', () => {
    expect(formatQty(3)).toBe('3')
  })

  it('keeps decimals for scale items', () => {
    expect(formatQty(0.75)).toBe('0.75')
  })
})
