import { dec } from '#/lib/money/decimal'

// Pure arithmetic behind shift close-out. Kept out of `shift-service.ts` so the
// reconciliation rules — the part that decides whether a cashier is short — can
// be tested without a database.
//
// Sign convention (set by `recordPosCashMovementServerFn`): cash movements are
// stored SIGNED, with the direction derived from the kind, never from the client.
// CASH_IN / OPENING_FLOAT / PETTY_CASH are positive; CASH_OUT, SAFE_DROP, PICKUP,
// PAID_OUT and BANK_DEPOSIT are negative.

export interface DenominationLine {
  denomination: string
  denominationKind?: string
  quantity: number
}

export interface CountedDenomination extends DenominationLine {
  subtotal: string
}

export interface CashMovementTotal {
  kind: string
  amount: string
}

export interface CashPosition {
  openingFloat: string
  // CASH tenders taken on completed sales, already net of change handed back.
  netCashSales: string
  // Every non-opening movement, signed.
  movementsTotal: string
  expectedCash: string
}

export interface ShiftTenderLine {
  method: string
  amount: string
  changeAmount: string
  txnCount: number
}

export interface ShiftSalesTotals {
  grossSales: string
  netSales: string
  discountTotal: string
  taxTotal: string
  serviceChargeTotal: string
  tipTotal: string
  roundingTotal: string
  costTotal: string
  txnCount: number
}

export interface ShiftSnapshotInput {
  sales: ShiftSalesTotals
  refundTotal: string
  voidTotal: string
  tenders: ReadonlyArray<ShiftTenderLine>
  movements: ReadonlyArray<CashMovementTotal>
  cash: CashPosition
  countedCash: string | null
}

export interface ShiftSnapshot extends ShiftSnapshotInput {
  variance: string
}

// The opening float is excluded here because it is added explicitly by
// `computeCashPosition`; counting it in both places is the classic way a drawer
// appears to be over by exactly the float.
const OPENING_KIND = 'OPENING_FLOAT'

export function computeDenominationSubtotal(line: DenominationLine): string {
  return dec(line.denomination).times(line.quantity).toFixed(2)
}

export function computeCountedTotal(
  lines: ReadonlyArray<DenominationLine>,
): string {
  return lines
    .reduce(
      (total, line) => total.plus(dec(computeDenominationSubtotal(line))),
      dec(0),
    )
    .toFixed(2)
}

export function withSubtotals(
  lines: ReadonlyArray<DenominationLine>,
): Array<CountedDenomination> {
  return lines.map((line) => ({
    ...line,
    subtotal: computeDenominationSubtotal(line),
  }))
}

export function computeMovementsTotal(
  movements: ReadonlyArray<CashMovementTotal>,
  { includeOpeningFloat = false }: { includeOpeningFloat?: boolean } = {},
): string {
  return movements
    .filter((movement) => includeOpeningFloat || movement.kind !== OPENING_KIND)
    .reduce((total, movement) => total.plus(dec(movement.amount)), dec(0))
    .toFixed(2)
}

export function computeCashPosition(input: {
  openingFloat: string
  cashTendered: string
  cashChangeGiven: string
  movements: ReadonlyArray<CashMovementTotal>
}): CashPosition {
  const netCashSales = dec(input.cashTendered).minus(dec(input.cashChangeGiven))
  const movementsTotal = dec(computeMovementsTotal(input.movements))
  const expectedCash = dec(input.openingFloat)
    .plus(netCashSales)
    .plus(movementsTotal)

  return {
    openingFloat: dec(input.openingFloat).toFixed(2),
    netCashSales: netCashSales.toFixed(2),
    movementsTotal: movementsTotal.toFixed(2),
    expectedCash: expectedCash.toFixed(2),
  }
}

// Positive = drawer is OVER, negative = SHORT. The sign is the whole point, so
// it is never absolute-valued on the way out.
export function computeDrawerVariance(
  countedTotal: string,
  expectedAmount: string | null | undefined,
): string | null {
  if (expectedAmount === null || expectedAmount === undefined) {
    return null
  }

  return dec(countedTotal).minus(dec(expectedAmount)).toFixed(2)
}

export function exceedsVarianceThreshold(
  variance: string | null,
  threshold: string | null | undefined,
): boolean {
  if (variance === null || threshold === null || threshold === undefined) {
    return false
  }

  const limit = dec(threshold)
  if (limit.lessThanOrEqualTo(0)) {
    return false
  }

  return dec(variance).absoluteValue().greaterThan(limit)
}

export function buildShiftSnapshot(input: ShiftSnapshotInput): ShiftSnapshot {
  return {
    ...input,
    variance:
      computeDrawerVariance(
        input.countedCash ?? '0',
        input.cash.expectedCash,
      ) ?? '0.00',
  }
}

// A blind count hides the expected figure from the cashier so the count is a
// genuine measurement rather than a number typed to match. The expected amount
// is still stored — it is filled in at reconciliation, not at count time.
export function expectedForCount(
  isBlind: boolean,
  expectedCash: string,
): string | null {
  return isBlind ? null : expectedCash
}
