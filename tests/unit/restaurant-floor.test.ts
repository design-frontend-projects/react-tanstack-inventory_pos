import { describe, expect, it } from 'vitest'
import {
  floorAssignmentUpsertSchema,
  tablePositionsSchema,
  tableStatusSetSchema,
} from '#/features/restaurant/floor/validation'
import {
  flattenSectionOptions,
  isoFromLocalDateTimeInput,
  localDateTimeInputValue,
  nextDisplayOrder,
  upcomingReservationsByTable,
} from '#/features/restaurant/floor/floor-setup-helpers'
import { reservationCreateSchema } from '#/features/restaurant/guests/validation'

const uuid = (suffix: string) => `00000000-0000-4000-8000-00000000000${suffix}`

const baseAssignment = {
  branchId: uuid('1'),
  diningAreaId: uuid('2'),
  profileId: uuid('3'),
}

describe('floor assignment validation', () => {
  it('accepts an area-level floor manager', () => {
    const result = floorAssignmentUpsertSchema.safeParse({
      ...baseAssignment,
      role: 'FLOOR_MANAGER',
    })
    expect(result.success).toBe(true)
  })

  it('rejects a floor manager scoped to a section or table', () => {
    const withSection = floorAssignmentUpsertSchema.safeParse({
      ...baseAssignment,
      role: 'FLOOR_MANAGER',
      sectionId: uuid('4'),
    })
    expect(withSection.success).toBe(false)

    const withTable = floorAssignmentUpsertSchema.safeParse({
      ...baseAssignment,
      role: 'FLOOR_MANAGER',
      sectionId: uuid('4'),
      tableId: uuid('5'),
    })
    expect(withTable.success).toBe(false)
  })

  it('accepts waiters at area, section, and table scope', () => {
    expect(
      floorAssignmentUpsertSchema.safeParse({
        ...baseAssignment,
        role: 'WAITER',
      }).success,
    ).toBe(true)
    expect(
      floorAssignmentUpsertSchema.safeParse({
        ...baseAssignment,
        role: 'WAITER',
        sectionId: uuid('4'),
      }).success,
    ).toBe(true)
    expect(
      floorAssignmentUpsertSchema.safeParse({
        ...baseAssignment,
        role: 'WAITER',
        sectionId: uuid('4'),
        tableId: uuid('5'),
      }).success,
    ).toBe(true)
  })

  it('rejects a table assignment without its section', () => {
    const result = floorAssignmentUpsertSchema.safeParse({
      ...baseAssignment,
      role: 'WAITER',
      tableId: uuid('5'),
    })
    expect(result.success).toBe(false)
  })
})

describe('floor designer positions', () => {
  const position = {
    id: uuid('6'),
    posX: 0.5,
    posY: 0.25,
    width: 0.09,
    height: 0.09,
  }

  it('accepts a normalized batch', () => {
    const result = tablePositionsSchema.safeParse({
      branchId: uuid('1'),
      positions: [position, { ...position, id: uuid('7'), posX: 0, posY: 1 }],
    })
    expect(result.success).toBe(true)
  })

  it('rejects coordinates outside the [0,1] canvas', () => {
    expect(
      tablePositionsSchema.safeParse({
        branchId: uuid('1'),
        positions: [{ ...position, posX: 1.2 }],
      }).success,
    ).toBe(false)
    expect(
      tablePositionsSchema.safeParse({
        branchId: uuid('1'),
        positions: [{ ...position, posY: -0.1 }],
      }).success,
    ).toBe(false)
  })

  it('rejects a zero-sized table and an empty batch', () => {
    expect(
      tablePositionsSchema.safeParse({
        branchId: uuid('1'),
        positions: [{ ...position, width: 0 }],
      }).success,
    ).toBe(false)
    expect(
      tablePositionsSchema.safeParse({ branchId: uuid('1'), positions: [] })
        .success,
    ).toBe(false)
  })
})

describe('floor setup helpers', () => {
  const areas = [
    {
      id: uuid('1'),
      name: 'Ground floor',
      displayOrder: 0,
      sections: [
        { id: uuid('2'), name: 'Window', displayOrder: 0 },
        { id: uuid('3'), name: 'Bar', displayOrder: 1 },
      ],
    },
    {
      id: uuid('4'),
      name: 'Terrace',
      displayOrder: 1,
      sections: [{ id: uuid('5'), name: 'Garden', displayOrder: 0 }],
    },
  ]

  it('appends new rows after the existing ones', () => {
    expect(nextDisplayOrder([])).toBe(0)
    expect(nextDisplayOrder(areas)).toBe(2)
    expect(nextDisplayOrder([{ displayOrder: 7 }, { displayOrder: 3 }])).toBe(8)
  })

  it('flattens sections into area-qualified picker options', () => {
    const options = flattenSectionOptions(areas)
    expect(options).toHaveLength(3)
    expect(options[0]).toEqual({
      id: uuid('2'),
      areaId: uuid('1'),
      label: 'Ground floor · Window',
    })
    expect(options[2].label).toBe('Terrace · Garden')
  })

  it('round-trips a datetime-local value into an ISO string the schema accepts', () => {
    const value = localDateTimeInputValue(new Date('2026-07-30T16:30:00Z'))
    expect(value).toHaveLength(16)

    const iso = isoFromLocalDateTimeInput(value)
    expect(iso).not.toBeNull()
    expect(new Date(iso as string).getTime()).toBe(
      new Date('2026-07-30T16:30:00Z').getTime(),
    )
  })

  it('returns null for an empty or unparseable datetime input', () => {
    expect(isoFromLocalDateTimeInput('')).toBeNull()
    expect(isoFromLocalDateTimeInput('   ')).toBeNull()
    expect(isoFromLocalDateTimeInput('not-a-date')).toBeNull()
  })
})

describe('quick table reservation payload', () => {
  const now = new Date('2026-07-30T18:00:00Z')

  it('accepts a booking pinned to one table', () => {
    const result = reservationCreateSchema.safeParse({
      branchId: uuid('1'),
      guestName: 'Sara Ahmed',
      partySize: 4,
      requestedAt: now.toISOString(),
      durationMinutes: 90,
      source: 'WALK_IN',
      tableIds: [uuid('6')],
    })
    expect(result.success).toBe(true)
  })

  it('rejects a raw datetime-local value, a bad table id, and a too-short sitting', () => {
    const base = {
      branchId: uuid('1'),
      guestName: 'Sara Ahmed',
      requestedAt: now.toISOString(),
      tableIds: [uuid('6')],
    }

    expect(
      reservationCreateSchema.safeParse({
        ...base,
        requestedAt: '2026-07-30T18:00',
      }).success,
    ).toBe(false)
    expect(
      reservationCreateSchema.safeParse({ ...base, tableIds: ['T1'] }).success,
    ).toBe(false)
    expect(
      reservationCreateSchema.safeParse({ ...base, durationMinutes: 10 })
        .success,
    ).toBe(false)
  })
})

describe('upcoming reservations per table', () => {
  const now = new Date('2026-07-30T18:00:00Z')
  const at = (minutes: number) =>
    new Date(now.getTime() + minutes * 60_000).toISOString()

  const rows = [
    {
      id: 'later',
      tableIds: [uuid('1')],
      requestedAt: at(120),
      status: 'CONFIRMED',
    },
    {
      id: 'soon',
      tableIds: [uuid('1'), uuid('2')],
      requestedAt: at(30),
      status: 'REQUESTED',
    },
    {
      id: 'past',
      tableIds: [uuid('1')],
      requestedAt: at(-90),
      status: 'CONFIRMED',
    },
    {
      id: 'cancelled',
      tableIds: [uuid('1')],
      requestedAt: at(60),
      status: 'CANCELLED',
    },
    {
      id: 'beyond-horizon',
      tableIds: [uuid('1')],
      requestedAt: at(600),
      status: 'CONFIRMED',
    },
  ]

  it('buckets live bookings by table in time order', () => {
    const byTable = upcomingReservationsByTable(rows, {
      now,
      horizonMinutes: 480,
    })

    expect(byTable.get(uuid('1'))?.map((row) => row.id)).toEqual([
      'soon',
      'later',
    ])
    expect(byTable.get(uuid('2'))?.map((row) => row.id)).toEqual(['soon'])
  })

  it('drops seated, cancelled, stale, and far-future rows', () => {
    const byTable = upcomingReservationsByTable(
      [
        ...rows,
        {
          id: 'seated',
          tableIds: [uuid('3')],
          requestedAt: at(15),
          status: 'SEATED',
        },
      ],
      { now, horizonMinutes: 480 },
    )

    expect(byTable.has(uuid('3'))).toBe(false)
    const forTableOne = byTable.get(uuid('1')) ?? []
    expect(forTableOne.map((row) => row.id)).not.toContain('past')
    expect(forTableOne.map((row) => row.id)).not.toContain('cancelled')
    expect(forTableOne.map((row) => row.id)).not.toContain('beyond-horizon')
  })
})

describe('manual table statuses', () => {
  it('never allows OCCUPIED to be set manually', () => {
    expect(tableStatusSetSchema.safeParse('AVAILABLE').success).toBe(true)
    expect(tableStatusSetSchema.safeParse('RESERVED').success).toBe(true)
    expect(tableStatusSetSchema.safeParse('BLOCKED').success).toBe(true)
    expect(tableStatusSetSchema.safeParse('OCCUPIED').success).toBe(false)
  })
})
