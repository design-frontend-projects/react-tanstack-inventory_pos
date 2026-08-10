// Pure predicates for the dine-in floor → table selection flow — no I/O, no
// React, unit-tested. The data comes from getFloorStatusServerFn's
// FloorTableStatus rows.

export interface SelectableTable {
  id: string
  code: string
  seats: number
  minCapacity: number | null
  effectiveStatus: string
  activeOrder: { id: string; orderNumber: string; status: string } | null
}

export type TableAction = 'seat' | 'resume' | 'blocked'

// What tapping a table on the picker should do:
//   seat    → open a fresh order on it
//   resume  → jump into the order it already carries
//   blocked → nothing (out of service / reserved elsewhere)
export function tableActionFor(table: SelectableTable): TableAction {
  if (table.activeOrder) {
    return 'resume'
  }
  if (table.effectiveStatus === 'BLOCKED') {
    return 'blocked'
  }
  return 'seat'
}

export interface SeatCheck {
  ok: boolean
  reason: string | null
}

// Capacity + status gate before opening an order on a free table. RESERVED
// tables can still be seated — the reservation host decides, the terminal only
// warns — but BLOCKED tables never seat.
export function canSeatTable(
  table: SelectableTable,
  guestCount: number,
): SeatCheck {
  if (table.activeOrder) {
    return {
      ok: false,
      reason: `Table ${table.code} already has an open order`,
    }
  }
  if (table.effectiveStatus === 'BLOCKED') {
    return { ok: false, reason: `Table ${table.code} is blocked` }
  }
  if (guestCount < 1) {
    return { ok: false, reason: 'At least one guest is required' }
  }
  if (guestCount > table.seats) {
    return {
      ok: false,
      reason: `Table ${table.code} seats ${table.seats} — party of ${guestCount} will not fit`,
    }
  }
  if (table.minCapacity !== null && guestCount < table.minCapacity) {
    return {
      ok: false,
      reason: `Table ${table.code} is reserved for parties of ${table.minCapacity}+`,
    }
  }
  return { ok: true, reason: null }
}

// Soft warning shown (not enforced) when seating a RESERVED table.
export function seatWarningFor(table: SelectableTable): string | null {
  return table.effectiveStatus === 'RESERVED'
    ? `Table ${table.code} is reserved — confirm with the host before seating`
    : null
}
