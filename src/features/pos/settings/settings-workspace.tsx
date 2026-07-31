'use client'

import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getAccessToken } from '#/features/auth/browser-auth'
import { usePermissions } from '#/features/auth/use-permissions'
import { useSessionBootstrap } from '#/features/auth/use-session-bootstrap'
import {
  getPosSettingsServerFn,
  listPosPaymentMethodsServerFn,
  listPosReasonCodesServerFn,
  listPosReceiptTemplatesServerFn,
  setPosOperatorPinServerFn,
  updatePosSettingsServerFn,
} from '#/features/pos/config-server-functions'
import {
  POS_KEYS,
  usePosQuery,
  usePosTenantId,
} from '#/features/pos/shared/use-pos-query'
import { errorMessage } from '#/features/pos/shared/format'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/features/pos/shared/field-label'

// Where the POS stops being generic and becomes this tenant's POS.
//
// Every rule the till enforces is read from here — discount ceilings, whether a
// price may be overridden, refund window, which tenders survive offline. Nothing
// in the sell screen hardcodes a policy; if a behaviour cannot be changed on this
// page, that is a bug in the settings model rather than a feature of the code.

type Tab =
  | 'general'
  | 'discounts'
  | 'tenders'
  | 'reasons'
  | 'receipts'
  | 'offline'
  | 'security'

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'discounts', label: 'Discounts & prices' },
  { id: 'tenders', label: 'Payment methods' },
  { id: 'reasons', label: 'Reason codes' },
  { id: 'receipts', label: 'Receipts' },
  { id: 'offline', label: 'Offline' },
  { id: 'security', label: 'Supervisor PINs' },
]

export function PosSettingsWorkspace() {
  const tenantId = usePosTenantId()
  const { can } = usePermissions()
  const queryClient = useQueryClient()

  const [tab, setTab] = React.useState<Tab>('general')
  const [draft, setDraft] = React.useState<Record<string, unknown>>({})
  const [banner, setBanner] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const settings = usePosQuery(
    [POS_KEYS.settings, 'tenant'],
    getPosSettingsServerFn,
  )
  const paymentMethods = usePosQuery(
    [POS_KEYS.paymentMethods],
    listPosPaymentMethodsServerFn,
  )
  const reasonCodes = usePosQuery(
    [POS_KEYS.reasonCodes],
    listPosReasonCodesServerFn,
  )
  const templates = usePosQuery(
    [POS_KEYS.receiptTemplates],
    listPosReceiptTemplatesServerFn,
  )

  const current = settings.data as Record<string, unknown> | undefined
  const canManage = can(['pos.settings_manage'])

  function value<T>(key: string, fallback: T): T {
    if (key in draft) {
      return draft[key] as T
    }
    return (current?.[key] as T) ?? fallback
  }

  function set(key: string, next: unknown) {
    setDraft((state) => ({ ...state, [key]: next }))
  }

  async function save() {
    if (Object.keys(draft).length === 0 || !tenantId) {
      return
    }
    const accessToken = await getAccessToken()
    if (!accessToken) {
      setBanner('Your session has expired. Sign in again.')
      return
    }

    setBusy(true)
    setBanner(null)
    try {
      await updatePosSettingsServerFn({
        data: { accessToken, tenantId, input: draft as never },
      })
      setDraft({})
      setBanner('Settings saved. Tills pick these up on their next refresh.')
      void queryClient.invalidateQueries({
        queryKey: ['pos', POS_KEYS.settings],
      })
    } catch (cause) {
      setBanner(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const dirty = Object.keys(draft).length > 0

  return (
    <WorkspacePage
      eyebrow="Point of sale"
      title="POS settings"
      description="Tenant-wide till policy. Registers may override a whitelisted subset."
      metrics={[
        {
          label: 'Payment methods',
          value: String((paymentMethods.data ?? []).length),
          hint: 'Tenders offered at the till',
          tone: 'red' as const,
        },
        {
          label: 'Reason codes',
          value: String((reasonCodes.data ?? []).length),
          hint: 'For voids, discounts and cash',
        },
        {
          label: 'Receipt templates',
          value: String((templates.data ?? []).length),
          hint: 'Printed layouts',
        },
      ]}
      actions={
        <div className="flex flex-wrap gap-2">
          {TABS.map((entry) => (
            <Button
              key={entry.id}
              size="sm"
              variant={tab === entry.id ? 'default' : 'outline'}
              onClick={() => setTab(entry.id)}
            >
              {entry.label}
            </Button>
          ))}
        </div>
      }
    >
      {banner && (
        <div className="ops-panel rounded-xl px-4 py-3 text-sm">{banner}</div>
      )}

      {!canManage && (
        <div className="ops-panel rounded-xl px-4 py-3 text-sm">
          You can view these settings but not change them.
        </div>
      )}

      {tab === 'general' && (
        <WorkspacePanel
          eyebrow="Defaults"
          title="Trading defaults"
          description="What a till assumes when nothing more specific applies."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Currency"
              value={value('currencyCode', 'EGP')}
              disabled={!canManage}
              onChange={(next) => set('currencyCode', next)}
            />
            <Toggle
              label="Prices include tax"
              hint="Shelf prices are tax-inclusive."
              checked={value('pricesIncludeTax', false)}
              disabled={!canManage}
              onChange={(next) => set('pricesIncludeTax', next)}
            />
            <Field
              label="Cash rounding increment"
              hint="0 disables cash rounding."
              value={String(value('cashRoundingIncrement', '0'))}
              disabled={!canManage}
              onChange={(next) => set('cashRoundingIncrement', next)}
            />
            <Field
              label="Parked basket expiry (minutes)"
              value={String(value('parkedOrderTtlMinutes', 720))}
              disabled={!canManage}
              onChange={(next) => set('parkedOrderTtlMinutes', Number(next))}
            />
            <Field
              label="Quote validity (days)"
              value={String(value('quoteValidityDays', 30))}
              disabled={!canManage}
              onChange={(next) => set('quoteValidityDays', Number(next))}
            />
            <Field
              label="Refund window (days)"
              hint="0 means no time limit."
              value={String(value('refundWindowDays', 30))}
              disabled={!canManage}
              onChange={(next) => set('refundWindowDays', Number(next))}
            />
            <Toggle
              label="Allow selling into negative stock"
              hint="Off means the till refuses to oversell."
              checked={value('allowNegativeSale', false)}
              disabled={!canManage}
              onChange={(next) => set('allowNegativeSale', next)}
            />
            <Toggle
              label="Allow refunds without a receipt"
              hint="Still needs the no-receipt permission and a supervisor."
              checked={value('allowRefundWithoutReceipt', false)}
              disabled={!canManage}
              onChange={(next) => set('allowRefundWithoutReceipt', next)}
            />
          </div>
        </WorkspacePanel>
      )}

      {tab === 'discounts' && (
        <WorkspacePanel
          eyebrow="Policy"
          title="Discounts and price overrides"
          description="Ceilings the till enforces, and where a supervisor is needed."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Max line discount %"
              value={String(value('maxLineDiscountPercent', '100'))}
              disabled={!canManage}
              onChange={(next) => set('maxLineDiscountPercent', next)}
            />
            <Field
              label="Max order discount %"
              value={String(value('maxSaleDiscountPercent', '100'))}
              disabled={!canManage}
              onChange={(next) => set('maxSaleDiscountPercent', next)}
            />
            <Field
              label="Approval needed above %"
              value={String(value('discountApprovalAbovePercent', '20'))}
              disabled={!canManage}
              onChange={(next) => set('discountApprovalAbovePercent', next)}
            />
            <Field
              label="Approval needed above amount"
              value={String(value('discountApprovalAboveAmount', '0'))}
              disabled={!canManage}
              onChange={(next) => set('discountApprovalAboveAmount', next)}
            />
            <Toggle
              label="Allow discounting below cost"
              checked={value('allowDiscountBelowCost', false)}
              disabled={!canManage}
              onChange={(next) => set('allowDiscountBelowCost', next)}
            />
            <Toggle
              label="Require a reason for discounts"
              checked={value('discountReasonRequired', true)}
              disabled={!canManage}
              onChange={(next) => set('discountReasonRequired', next)}
            />
            <Toggle
              label="Allow price override"
              checked={value('allowPriceOverride', false)}
              disabled={!canManage}
              onChange={(next) => set('allowPriceOverride', next)}
            />
            <Toggle
              label="Price override needs approval"
              checked={value('priceOverrideRequiresApproval', true)}
              disabled={!canManage}
              onChange={(next) => set('priceOverrideRequiresApproval', next)}
            />
          </div>
        </WorkspacePanel>
      )}

      {tab === 'tenders' && (
        <WorkspacePanel
          eyebrow="Money"
          title="Payment methods"
          description="Each code is also the entity code the GL settlement line maps on."
        >
          {(paymentMethods.data ?? []).length === 0 ? (
            <WorkspaceEmptyState
              title="No tenders configured"
              description="A till cannot take payment until at least one method exists."
            />
          ) : (
            <ul className="space-y-2 text-sm">
              {(paymentMethods.data ?? []).map((method) => (
                <li
                  key={method.id}
                  className="flex items-center justify-between rounded-lg border border-border px-4 py-3"
                >
                  <div>
                    <p className="font-medium">{method.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {method.code} · {method.kind}
                      {method.allowChange ? ' · gives change' : ''}
                      {method.requiresReference ? ' · needs reference' : ''}
                      {method.allowOffline ? ' · offline' : ''}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {method.isActive ? 'Active' : 'Inactive'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </WorkspacePanel>
      )}

      {tab === 'reasons' && (
        <WorkspacePanel
          eyebrow="Audit"
          title="Reason codes"
          description="Why an exception happened — attached to voids, discounts and cash moves."
        >
          {(reasonCodes.data ?? []).length === 0 ? (
            <WorkspaceEmptyState
              title="No reason codes"
              description="Add codes so exceptions can be explained consistently."
            />
          ) : (
            <ul className="space-y-2 text-sm">
              {(reasonCodes.data ?? []).map((reason) => (
                <li
                  key={reason.id}
                  className="flex items-center justify-between rounded-lg border border-border px-4 py-2"
                >
                  <div>
                    <p className="font-medium">{reason.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {reason.scope} · {reason.code}
                    </p>
                  </div>
                  {reason.requiresApproval && (
                    <span className="text-xs text-muted-foreground">
                      Needs approval
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </WorkspacePanel>
      )}

      {tab === 'receipts' && (
        <WorkspacePanel
          eyebrow="Print"
          title="Receipt templates"
          description="Paper width and which blocks appear on the ticket."
        >
          {(templates.data ?? []).length === 0 ? (
            <WorkspaceEmptyState
              title="No templates"
              description="Sales still print on a plain default ticket until one is defined."
            />
          ) : (
            <ul className="space-y-2 text-sm">
              {(templates.data ?? []).map((template) => (
                <li
                  key={template.id}
                  className="flex items-center justify-between rounded-lg border border-border px-4 py-2"
                >
                  <div>
                    <p className="font-medium">{template.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {template.paperWidth} · {template.kind}
                    </p>
                  </div>
                  {template.isDefault && (
                    <span className="pin-pill text-xs">Default</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </WorkspacePanel>
      )}

      {tab === 'offline' && (
        <WorkspacePanel
          eyebrow="Resilience"
          title="Offline selling"
          description="What a till may do when it cannot reach the server."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Toggle
              label="Allow offline selling"
              checked={value('offlineEnabled', true)}
              disabled={!canManage}
              onChange={(next) => set('offlineEnabled', next)}
            />
            <Field
              label="Queue lifetime (hours)"
              hint="Queued sales older than this stop replaying."
              value={String(value('offlineMaxQueueHours', 24))}
              disabled={!canManage}
              onChange={(next) => set('offlineMaxQueueHours', Number(next))}
            />
            <Field
              label="Price variance tolerance"
              hint="Offline totals within this of the server's are accepted silently."
              value={String(value('offlinePriceToleranceAmount', '1'))}
              disabled={!canManage}
              onChange={(next) => set('offlinePriceToleranceAmount', next)}
            />
            <Toggle
              label="Cache supervisor PINs on the device"
              hint="Makes offline overrides possible — and a stolen tablet more valuable. Off by default."
              checked={value('offlinePinCacheEnabled', false)}
              disabled={!canManage}
              onChange={(next) => set('offlinePinCacheEnabled', next)}
            />
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Offline tendering is restricted to the tender codes listed in
            settings — gift cards and loyalty cannot be validated without a
            balance check, so widening that list is an explicit acceptance of
            fraud risk.
          </p>
        </WorkspacePanel>
      )}

      {tab === 'security' && (
        <OperatorPinPanel
          canManage={can(['pos.pin_manage'])}
          onSaved={(message) => setBanner(message)}
        />
      )}

      {dirty && canManage && (
        <div className="sticky bottom-4 flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 shadow-lg">
          <p className="text-sm">
            {Object.keys(draft).length} unsaved change
            {Object.keys(draft).length === 1 ? '' : 's'}
          </p>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              onClick={() => setDraft({})}
              disabled={busy}
            >
              Discard
            </Button>
            <Button onClick={() => void save()} disabled={busy}>
              {busy ? 'Saving…' : 'Save settings'}
            </Button>
          </div>
        </div>
      )}
    </WorkspacePage>
  )
}

function Field({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  value: string
  disabled?: boolean
  onChange: (next: string) => void
}) {
  const id = React.useId()
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-11"
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label className="flex items-start gap-3 rounded-lg border border-border p-3">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && (
          <span className="block text-xs text-muted-foreground">{hint}</span>
        )}
      </span>
    </label>
  )
}

function OperatorPinPanel({
  canManage,
  onSaved,
}: {
  canManage: boolean
  onSaved: (message: string) => void
}) {
  const tenantId = usePosTenantId()
  // A supervisor sets their OWN PIN. Letting one person set another's would
  // defeat the point of the PIN naming who authorised an exception.
  const session = useSessionBootstrap()
  const profileId = session.context?.profileId ?? null
  const [pin, setPin] = React.useState('')
  const [confirmPin, setConfirmPin] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function save() {
    if (pin !== confirmPin) {
      setError('The two PINs do not match.')
      return
    }
    if (!/^\d{4,8}$/.test(pin)) {
      setError('A PIN must be 4 to 8 digits.')
      return
    }

    const accessToken = await getAccessToken()
    if (!accessToken || !tenantId || !profileId) {
      setError('Your session has expired. Sign in again.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      await setPosOperatorPinServerFn({
        data: { accessToken, tenantId, input: { profileId, pin } },
      })
      setPin('')
      setConfirmPin('')
      onSaved('Supervisor PIN updated.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspacePanel
      eyebrow="Security"
      title="Your supervisor PIN"
      description="Used to authorise exceptions at the counter without signing a cashier out."
    >
      {!canManage ? (
        <WorkspaceEmptyState
          title="Not permitted"
          description="Managing supervisor PINs needs the PIN management permission."
        />
      ) : (
        <div className="grid max-w-md gap-4">
          <div className="space-y-1">
            <Label htmlFor="pin-new">New PIN</Label>
            <Input
              id="pin-new"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              className="h-12 tracking-[0.4em]"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pin-confirm">Confirm PIN</Label>
            <Input
              id="pin-confirm"
              type="password"
              inputMode="numeric"
              value={confirmPin}
              onChange={(event) => setConfirmPin(event.target.value)}
              className="h-12 tracking-[0.4em]"
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <p className="text-xs text-muted-foreground">
            Stored as a salted scrypt hash with a lockout after repeated
            failures — never in plain text, and never sent back to a device.
          </p>

          <Button
            onClick={() => void save()}
            disabled={busy || pin.length === 0}
          >
            {busy ? 'Saving…' : 'Set PIN'}
          </Button>
        </div>
      )}
    </WorkspacePanel>
  )
}
