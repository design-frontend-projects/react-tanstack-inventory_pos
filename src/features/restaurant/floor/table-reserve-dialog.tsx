'use client'

import * as React from 'react'
import {
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import {
  isoFromLocalDateTimeInput,
  localDateTimeInputValue,
} from '#/features/restaurant/floor/floor-setup-helpers'
import { useFloorMutations } from '#/features/restaurant/floor/use-floor'
import { useGuestMutations } from '#/features/restaurant/guests/use-guests'
import { reservationCreateSchema } from '#/features/restaurant/guests/validation'
import { errorMessage } from '#/features/restaurant/shared/format'

// Books a table straight from the live floor. Parses the same zod schema the
// server function validates, matching the floor-plan dialog convention.

const DEFAULT_LEAD_MINUTES = 30

function firstIssue(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? 'Check the form'
}

export function TableReserveDialog({
  open,
  onOpenChange,
  branchId,
  table,
  canHoldTable = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  branchId: string
  table: { id: string; code: string; seats: number }
  canHoldTable?: boolean
}) {
  const { createReservation } = useGuestMutations()
  const { setTableStatus } = useFloorMutations()

  const [guestName, setGuestName] = React.useState('')
  const [guestPhone, setGuestPhone] = React.useState('')
  const [partySize, setPartySize] = React.useState('2')
  const [requestedAt, setRequestedAt] = React.useState('')
  const [durationMinutes, setDurationMinutes] = React.useState('90')
  const [source, setSource] = React.useState('WALK_IN')
  const [notes, setNotes] = React.useState('')
  const [holdTable, setHoldTable] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const isPending = createReservation.isPending || setTableStatus.isPending

  React.useEffect(() => {
    if (open) {
      setGuestName('')
      setGuestPhone('')
      setPartySize(String(Math.min(2, table.seats)))
      setRequestedAt(
        localDateTimeInputValue(
          new Date(Date.now() + DEFAULT_LEAD_MINUTES * 60_000),
        ),
      )
      setDurationMinutes('90')
      setSource('WALK_IN')
      setNotes('')
      setHoldTable(false)
      setError(null)
    }
  }, [open, table.seats])

  async function submit() {
    setError(null)

    const requestedAtIso = isoFromLocalDateTimeInput(requestedAt)
    if (!requestedAtIso) {
      setError('Pick a valid date and time.')
      return
    }

    const parsed = reservationCreateSchema.safeParse({
      branchId,
      guestName: guestName.trim(),
      guestPhone: guestPhone.trim() === '' ? null : guestPhone.trim(),
      partySize: Number(partySize) || 1,
      requestedAt: requestedAtIso,
      durationMinutes: Number(durationMinutes) || 90,
      source,
      notes: notes.trim() === '' ? null : notes.trim(),
      tableIds: [table.id],
    })
    if (!parsed.success) {
      setError(firstIssue(parsed.error))
      return
    }

    try {
      await createReservation.mutateAsync(parsed.data)
      // Booking a future slot does not take the table out of service, so
      // holding it is an explicit, separate call.
      if (holdTable && canHoldTable) {
        await setTableStatus.mutateAsync({
          tableId: table.id,
          status: 'RESERVED',
        })
      }
      onOpenChange(false)
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  return (
    <DrawerForm
      open={open}
      onOpenChange={onOpenChange}
      title={`Reserve table ${table.code}`}
      description="Books this table for a guest. It stays available until you hold it or the party is seated."
      submitLabel="Save reservation"
      onSubmit={submit}
      isPending={isPending}
      error={error}
    >
      <Field label="Guest name" required>
        <input
          className={fieldInputClassName}
          value={guestName}
          onChange={(event) => setGuestName(event.target.value)}
          placeholder="Sara Ahmed"
          required
        />
      </Field>
      <Field label="Phone">
        <input
          className={fieldInputClassName}
          value={guestPhone}
          onChange={(event) => setGuestPhone(event.target.value)}
          placeholder="+20 100 000 0000"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Party size" required>
          <input
            type="number"
            min={1}
            max={200}
            className={fieldInputClassName}
            value={partySize}
            onChange={(event) => setPartySize(event.target.value)}
            required
          />
        </Field>
        <Field label="Duration (min)">
          <input
            type="number"
            min={15}
            max={720}
            step={15}
            className={fieldInputClassName}
            value={durationMinutes}
            onChange={(event) => setDurationMinutes(event.target.value)}
          />
        </Field>
      </div>
      <Field label="Date & time" required>
        <input
          type="datetime-local"
          className={fieldInputClassName}
          value={requestedAt}
          onChange={(event) => setRequestedAt(event.target.value)}
          required
        />
      </Field>
      <Field label="Source">
        <select
          className={fieldInputClassName}
          value={source}
          onChange={(event) => setSource(event.target.value)}
        >
          <option value="WALK_IN">Walk-in</option>
          <option value="PHONE">Phone</option>
          <option value="ONLINE">Online</option>
          <option value="QR">QR</option>
        </select>
      </Field>
      <Field label="Notes" hint="Allergies, occasion, seating requests.">
        <textarea
          className="min-h-20 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      {canHoldTable ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 rounded border-border"
            checked={holdTable}
            onChange={(event) => setHoldTable(event.target.checked)}
          />
          Hold this table now (marks it reserved on the floor)
        </label>
      ) : null}
    </DrawerForm>
  )
}
