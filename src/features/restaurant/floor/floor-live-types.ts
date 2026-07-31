// Structural view types for the live-floor screens. They mirror the payload
// `getFloorStatusServerFn` returns without importing server modules into the
// client bundle (same convention the reservations workspace uses).

export interface LiveStaffChip {
  assignmentId: string
  profileId: string
  displayName: string
}

export interface LiveActiveOrder {
  id: string
  orderNumber: string
  status: string
  orderType: string
  guestCount: number
  grandTotal: string
  itemCount: number
  openedAt: string
}

export interface LiveTable {
  id: string
  code: string
  seats: number
  minCapacity: number | null
  shape: string | null
  storedStatus: string
  effectiveStatus: string
  waiters: Array<LiveStaffChip>
  activeOrder: LiveActiveOrder | null
}

export interface LiveSection {
  id: string
  code: string
  name: string
  displayOrder: number
  waiters: Array<LiveStaffChip>
  tables: Array<LiveTable>
}

export interface LiveArea {
  id: string
  code: string
  name: string
  displayOrder: number
  floorManager: { profileId: string; displayName: string } | null
  waiters: Array<LiveStaffChip>
  sections: Array<LiveSection>
}

export interface LiveTableEntry {
  table: LiveTable
  area: LiveArea
  section: LiveSection
}

export interface LiveReservation {
  id: string
  code: string
  guestName: string
  guestPhone: string | null
  partySize: number
  requestedAt: string | Date
  durationMinutes: number
  status: string
  tableIds: Array<string>
}
