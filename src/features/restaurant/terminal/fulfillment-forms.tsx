'use client'

import * as React from 'react'
import { Bike, Building2, ShoppingBag } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { useGuestMutations } from '#/features/restaurant/guests/use-guests'
import {
  useDeliveryZones,
  useDrivers,
} from '#/features/restaurant/delivery/use-delivery'
import { errorMessage, formatMoney } from '#/features/restaurant/shared/format'
import {
  useDeliveryPartners,
  useTerminalMutations,
} from '#/features/restaurant/terminal/use-terminal'
import { cn } from '#/lib/utils'

// Pre-flight capture for the two non-dine-in flows.
//   Takeaway: guest name/phone + promised pickup time → order + ResPickup.
//   Delivery: contact + address + zone, then own driver OR third-party
//   partner — the partner list only shows when the branch has partners, and
//   the two options are mutually exclusive.

const selectClassName =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-primary/50'

const fieldLabelClassName =
  'mb-1 block text-xs font-medium text-muted-foreground'

export function TakeawayForm({
  branchId,
  onCreated,
}: {
  branchId: string
  onCreated: (orderId: string) => void
}) {
  const { openOrder } = useTerminalMutations()
  const { createPickup } = useGuestMutations()
  const [guestName, setGuestName] = React.useState('')
  const [guestPhone, setGuestPhone] = React.useState('')
  const [minutes, setMinutes] = React.useState('20')
  const [notes, setNotes] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    try {
      const contact = [guestName.trim(), guestPhone.trim()]
        .filter(Boolean)
        .join(' · ')
      const order = await openOrder.mutateAsync({
        branchId,
        orderType: 'TAKEAWAY',
        guestCount: 1,
        notes: [contact, notes.trim()].filter(Boolean).join(' — ') || null,
      })
      const promisedAt = new Date(
        Date.now() + Math.max(5, Number(minutes) || 20) * 60_000,
      ).toISOString()
      await createPickup.mutateAsync({
        branchId,
        orderId: order.id,
        promisedAt,
      })
      onCreated(order.id)
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto flex w-full max-w-md flex-col gap-4"
    >
      <div className="flex items-center gap-2 text-lg font-semibold">
        <ShoppingBag className="size-5 text-primary" /> Takeaway order
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className={fieldLabelClassName}>Guest name</span>
          <Input
            value={guestName}
            onChange={(event) => setGuestName(event.target.value)}
            placeholder="Walk-in"
          />
        </label>
        <label>
          <span className={fieldLabelClassName}>Phone</span>
          <Input
            value={guestPhone}
            onChange={(event) => setGuestPhone(event.target.value)}
            placeholder="Optional"
          />
        </label>
      </div>
      <label>
        <span className={fieldLabelClassName}>Ready in (minutes)</span>
        <Input
          type="number"
          min={5}
          max={240}
          value={minutes}
          onChange={(event) => setMinutes(event.target.value)}
        />
      </label>
      <label>
        <span className={fieldLabelClassName}>Notes (optional)</span>
        <Textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={2}
        />
      </label>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-12" disabled={openOrder.isPending}>
        Start takeaway order
      </Button>
    </form>
  )
}

export function DeliveryForm({
  branchId,
  currencyCode,
  onCreated,
}: {
  branchId: string
  currencyCode?: string
  onCreated: (orderId: string) => void
}) {
  const { openOrder, createDelivery } = useTerminalMutations()
  const driversQuery = useDrivers(branchId)
  const zonesQuery = useDeliveryZones(branchId)
  const partnersQuery = useDeliveryPartners(branchId)

  const [contactName, setContactName] = React.useState('')
  const [contactPhone, setContactPhone] = React.useState('')
  const [addressLine, setAddressLine] = React.useState('')
  const [addressNotes, setAddressNotes] = React.useState('')
  const [zoneId, setZoneId] = React.useState('')
  const [mode, setMode] = React.useState<'driver' | 'partner'>('driver')
  const [driverId, setDriverId] = React.useState('')
  const [partnerId, setPartnerId] = React.useState('')
  const [feeOverride, setFeeOverride] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  const drivers = (driversQuery.data ?? []).filter(
    (driver) => driver.status === 'AVAILABLE',
  )
  const zones = zonesQuery.data ?? []
  const partners = partnersQuery.data ?? []
  const zone = zones.find((candidate) => candidate.id === zoneId)

  // A branch without partners hides that path entirely; a branch without an
  // own fleet defaults to the partner hand-off.
  React.useEffect(() => {
    if (partners.length === 0) {
      setMode('driver')
    } else if (drivers.length === 0 && partners.length > 0) {
      setMode('partner')
    }
  }, [drivers.length, partners.length])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    try {
      const order = await openOrder.mutateAsync({
        branchId,
        orderType: 'DELIVERY',
        guestCount: 1,
      })
      await createDelivery.mutateAsync({
        branchId,
        orderId: order.id,
        zoneId: zoneId || null,
        partnerId: mode === 'partner' && partnerId ? partnerId : null,
        driverId: mode === 'driver' && driverId ? driverId : null,
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        feeAmount: feeOverride.trim() === '' ? null : feeOverride.trim(),
        addressLine: addressLine.trim(),
        addressNotes: addressNotes.trim() === '' ? null : addressNotes.trim(),
      })
      onCreated(order.id)
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto flex w-full max-w-md flex-col gap-4"
    >
      <div className="flex items-center gap-2 text-lg font-semibold">
        <Bike className="size-5 text-primary" /> Delivery order
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className={fieldLabelClassName}>Customer name</span>
          <Input
            required
            value={contactName}
            onChange={(event) => setContactName(event.target.value)}
          />
        </label>
        <label>
          <span className={fieldLabelClassName}>Phone</span>
          <Input
            required
            value={contactPhone}
            onChange={(event) => setContactPhone(event.target.value)}
          />
        </label>
      </div>
      <label>
        <span className={fieldLabelClassName}>Delivery address</span>
        <Textarea
          required
          value={addressLine}
          onChange={(event) => setAddressLine(event.target.value)}
          rows={2}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className={fieldLabelClassName}>Zone</span>
          <select
            value={zoneId}
            onChange={(event) => setZoneId(event.target.value)}
            className={selectClassName}
          >
            <option value="">No zone</option>
            {zones.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name} —{' '}
                {formatMoney(candidate.feeAmount, currencyCode)} ·{' '}
                {candidate.etaMinutes}m
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={fieldLabelClassName}>
            Delivery fee
            {zone
              ? ` (zone: ${formatMoney(zone.feeAmount, currencyCode)})`
              : ''}
          </span>
          <Input
            type="number"
            min={0}
            step="0.01"
            value={feeOverride}
            onChange={(event) => setFeeOverride(event.target.value)}
            placeholder={zone ? zone.feeAmount : '0.00'}
          />
        </label>
      </div>
      <label>
        <span className={fieldLabelClassName}>Address notes (optional)</span>
        <Input
          value={addressNotes}
          onChange={(event) => setAddressNotes(event.target.value)}
          placeholder="Floor, landmark…"
        />
      </label>

      {/* Fulfilment: own fleet vs third-party */}
      {partners.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('driver')}
            className={cn(
              'pin-card flex items-center justify-center gap-2 border p-3 text-sm font-medium',
              mode === 'driver'
                ? 'border-primary/50 bg-primary/10 text-primary'
                : 'border-border',
            )}
          >
            <Bike className="size-4" /> Our driver
          </button>
          <button
            type="button"
            onClick={() => setMode('partner')}
            className={cn(
              'pin-card flex items-center justify-center gap-2 border p-3 text-sm font-medium',
              mode === 'partner'
                ? 'border-primary/50 bg-primary/10 text-primary'
                : 'border-border',
            )}
          >
            <Building2 className="size-4" /> Delivery company
          </button>
        </div>
      ) : null}

      {mode === 'driver' ? (
        <label>
          <span className={fieldLabelClassName}>
            Assign driver (optional — dispatch can assign later)
          </span>
          <select
            value={driverId}
            onChange={(event) => setDriverId(event.target.value)}
            className={selectClassName}
          >
            <option value="">Assign later</option>
            {drivers.map((driver) => (
              <option key={driver.id} value={driver.id}>
                {driver.name}
                {driver.vehicle ? ` — ${driver.vehicle}` : ''}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label>
          <span className={fieldLabelClassName}>Delivery company</span>
          <select
            required
            value={partnerId}
            onChange={(event) => setPartnerId(event.target.value)}
            className={selectClassName}
          >
            <option value="">Choose a company…</option>
            {partners.map((partner) => (
              <option key={partner.id} value={partner.id}>
                {partner.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button
        type="submit"
        className="h-12"
        disabled={openOrder.isPending || createDelivery.isPending}
      >
        Start delivery order
      </Button>
    </form>
  )
}
