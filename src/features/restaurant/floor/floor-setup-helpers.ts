// Pure helpers backing the live-floor setup buttons and the quick-reserve
// drawer. Kept free of React and server imports so they stay unit-testable.

export interface SetupSection {
  id: string
  name: string
  displayOrder: number
}

export interface SetupArea {
  id: string
  name: string
  displayOrder: number
  sections: Array<SetupSection>
}

export interface SectionOption {
  id: string
  areaId: string
  label: string
}

// New rows land at the end of their group instead of colliding on 0.
export function nextDisplayOrder(
  items: ReadonlyArray<{ displayOrder: number }>,
): number {
  return items.reduce((max, item) => Math.max(max, item.displayOrder + 1), 0)
}

// Flat "Ground floor · Window" options for the section picker.
export function flattenSectionOptions(
  areas: ReadonlyArray<SetupArea>,
): Array<SectionOption> {
  return areas.flatMap((area) =>
    area.sections.map((section) => ({
      id: section.id,
      areaId: area.id,
      label: `${area.name} · ${section.name}`,
    })),
  )
}

// `datetime-local` inputs speak local wall-clock time, so shift by the offset
// before slicing the ISO string (same trick the reservations workspace uses).
export function localDateTimeInputValue(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return shifted.toISOString().slice(0, 16)
}

// Guards the round trip: `reservationCreateSchema` requires a real ISO string,
// and an empty or half-typed input would otherwise fail server-side.
export function isoFromLocalDateTimeInput(value: string): string | null {
  const trimmed = value.trim()
  if (trimmed === '') {
    return null
  }

  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  return parsed.toISOString()
}

export interface UpcomingReservationRow {
  id: string
  tableIds: Array<string>
  requestedAt: string | Date
  status: string
}

const UPCOMING_STATUSES = ['REQUESTED', 'CONFIRMED']

// Buckets live bookings by table so the floor grid and the table sheet can show
// "who is coming" without a per-table query.
export function upcomingReservationsByTable<T extends UpcomingReservationRow>(
  rows: ReadonlyArray<T>,
  options: { now: Date; horizonMinutes?: number; graceMinutes?: number },
): Map<string, Array<T>> {
  const nowMs = options.now.getTime()
  const from = nowMs - (options.graceMinutes ?? 30) * 60_000
  const to = nowMs + (options.horizonMinutes ?? 720) * 60_000

  const relevant = rows
    .filter((row) => UPCOMING_STATUSES.includes(row.status))
    .filter((row) => {
      const at = new Date(row.requestedAt).getTime()
      return !Number.isNaN(at) && at >= from && at <= to
    })
    .slice()
    .sort(
      (a, b) =>
        new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime(),
    )

  const byTable = new Map<string, Array<T>>()
  for (const row of relevant) {
    for (const tableId of row.tableIds) {
      const bucket = byTable.get(tableId)
      if (bucket) {
        bucket.push(row)
      } else {
        byTable.set(tableId, [row])
      }
    }
  }

  return byTable
}

export function formatReservationTime(value: string | Date): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })
}
