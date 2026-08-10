import { describe, expect, it } from 'vitest'
import {
  canSeatTable,
  seatWarningFor,
  tableActionFor,
} from '#/features/restaurant/terminal/table-selection-guards'
import type { SelectableTable } from '#/features/restaurant/terminal/table-selection-guards'

function table(overrides: Partial<SelectableTable> = {}): SelectableTable {
  return {
    id: 't-1',
    code: 'T1',
    seats: 4,
    minCapacity: null,
    effectiveStatus: 'AVAILABLE',
    activeOrder: null,
    ...overrides,
  }
}

describe('tableActionFor', () => {
  it('resumes when the table already carries an order', () => {
    expect(
      tableActionFor(
        table({
          effectiveStatus: 'OCCUPIED',
          activeOrder: { id: 'o1', orderNumber: '42', status: 'OPEN' },
        }),
      ),
    ).toBe('resume')
  })

  it('blocks blocked tables and seats free ones', () => {
    expect(tableActionFor(table({ effectiveStatus: 'BLOCKED' }))).toBe(
      'blocked',
    )
    expect(tableActionFor(table())).toBe('seat')
    // RESERVED without an order is still seatable (host's call).
    expect(tableActionFor(table({ effectiveStatus: 'RESERVED' }))).toBe('seat')
  })
})

describe('canSeatTable', () => {
  it('rejects over-capacity parties', () => {
    const check = canSeatTable(table({ seats: 2 }), 5)
    expect(check.ok).toBe(false)
    expect(check.reason).toContain('seats 2')
  })

  it('honours the minimum-capacity floor', () => {
    const check = canSeatTable(table({ seats: 10, minCapacity: 6 }), 2)
    expect(check.ok).toBe(false)
    expect(check.reason).toContain('6+')
    expect(canSeatTable(table({ seats: 10, minCapacity: 6 }), 6).ok).toBe(true)
  })

  it('rejects occupied, blocked, and zero-guest seatings', () => {
    expect(
      canSeatTable(
        table({ activeOrder: { id: 'o1', orderNumber: '1', status: 'OPEN' } }),
        2,
      ).ok,
    ).toBe(false)
    expect(canSeatTable(table({ effectiveStatus: 'BLOCKED' }), 2).ok).toBe(
      false,
    )
    expect(canSeatTable(table(), 0).ok).toBe(false)
  })

  it('seats a fitting party', () => {
    expect(canSeatTable(table(), 4).ok).toBe(true)
  })
})

describe('seatWarningFor', () => {
  it('warns on reserved tables only', () => {
    expect(seatWarningFor(table({ effectiveStatus: 'RESERVED' }))).toContain(
      'reserved',
    )
    expect(seatWarningFor(table())).toBeNull()
  })
})
