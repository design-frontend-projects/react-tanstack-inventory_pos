'use client'

// Display helpers for the POS screens. Money/elapsed formatting is shared with
// the restaurant module rather than copied — one source of truth means a change
// to currency rendering lands in both places. POS-only helpers live below.

export {
  elapsedMinutes,
  errorMessage,
  formatElapsed,
  formatMoney,
  titleCase,
  useNowTick,
} from '#/features/restaurant/shared/format'

const TENDER_LABELS: Record<string, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  GIFT_CARD: 'Gift card',
  STORE_CREDIT: 'Store credit',
  LOYALTY: 'Loyalty points',
  WALLET: 'Wallet',
  BANK_TRANSFER: 'Bank transfer',
  CREDIT: 'On account',
  OTHER: 'Other',
}

export function formatTenderLabel(kind: string, methodName?: string): string {
  if (methodName && methodName.trim().length > 0) {
    return methodName
  }

  return TENDER_LABELS[kind] ?? kind.replace(/_/g, ' ').toLowerCase()
}

// Drawer/session variance reads as an over/short figure, so the sign carries
// meaning and must survive formatting.
export function formatVariance(amount: string | number): string {
  const value = Number(amount)
  if (Number.isNaN(value)) {
    return String(amount)
  }

  const magnitude = Math.abs(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  if (value === 0) {
    return magnitude
  }

  return value > 0 ? `+${magnitude}` : `-${magnitude}`
}

export function varianceTone(
  amount: string | number,
): 'over' | 'short' | 'balanced' {
  const value = Number(amount)
  if (Number.isNaN(value) || value === 0) {
    return 'balanced'
  }

  return value > 0 ? 'over' : 'short'
}

export function formatReceiptNumber(
  receiptNumber: string | null | undefined,
  fallbackId?: string,
): string {
  if (receiptNumber && receiptNumber.trim().length > 0) {
    return receiptNumber
  }

  if (fallbackId) {
    return `#${fallbackId.slice(0, 8).toUpperCase()}`
  }

  return '—'
}

export function formatQty(qty: string | number): string {
  const value = Number(qty)
  if (Number.isNaN(value)) {
    return String(qty)
  }

  // Whole units are the common case at a till; only show decimals for scale
  // items (0.750 kg) so the cart stays scannable.
  return Number.isInteger(value)
    ? String(value)
    : value.toLocaleString(undefined, { maximumFractionDigits: 3 })
}
