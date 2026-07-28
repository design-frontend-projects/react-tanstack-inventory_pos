'use client'

import * as React from 'react'
import { Field, fieldInputClassName } from '#/components/forms/drawer-form'
import { StatusChip } from '#/components/board/status-chip'
import { Button } from '#/components/ui/button'
import {
  PRICE_TYPE_OPTIONS,
  WEEKDAY_LABELS,
} from '#/features/restaurant/menu/menu-constants'
import { useMenuMutations } from '#/features/restaurant/menu/use-menu-mutations'
import {
  priceRuleCreateSchema,
  priceRuleUpdateSchema,
} from '#/features/restaurant/menu/validation'
import {
  errorMessage,
  formatMoney,
  titleCase,
} from '#/features/restaurant/shared/format'

// Channel/time pricing overrides. The highest-priority matching rule wins at
// order time (see server/restaurant/menu/pricing-resolver.ts).

interface PriceRuleRow {
  id: string
  variantId: string | null
  serviceTypeId: string | null
  priceType: string
  channel: string | null
  amount: string
  scheduleJson: unknown
  priority: number
  startsAt: string | Date | null
  endsAt: string | Date | null
  isActive: boolean
}

interface VariantOption {
  id: string
  name: string
}

const emptyDraft = {
  priceType: 'HAPPY_HOUR',
  amount: '0',
  variantId: '',
  channel: '',
  priority: '0',
  weekdays: '',
  from: '',
  to: '',
  isActive: 'yes',
}

function describeSchedule(schedule: unknown): string {
  if (!schedule || typeof schedule !== 'object') {
    return 'Always'
  }
  const value = schedule as {
    weekdays?: Array<number>
    from?: string
    to?: string
  }
  const days =
    value.weekdays && value.weekdays.length > 0
      ? value.weekdays
          .map((day) => WEEKDAY_LABELS[day]?.slice(0, 3) ?? String(day))
          .join(', ')
      : 'Every day'
  const window =
    value.from && value.to ? `${value.from}–${value.to}` : 'all day'
  return `${days} · ${window}`
}

export function ItemPricingTab({
  menuItemId,
  priceRules,
  variants,
  canManage,
}: {
  menuItemId: string
  priceRules: Array<PriceRuleRow>
  variants: Array<VariantOption>
  canManage: boolean
}) {
  const mutations = useMenuMutations()
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [draft, setDraft] = React.useState<Record<string, string>>(emptyDraft)
  const [error, setError] = React.useState<string | null>(null)

  function value(key: string): string {
    return draft[key] ?? ''
  }
  function setValue(key: string, next: string) {
    setDraft((current) => ({ ...current, [key]: next }))
  }

  function startEdit(row: PriceRuleRow) {
    setError(null)
    setEditingId(row.id)
    const schedule = (row.scheduleJson ?? {}) as {
      weekdays?: Array<number>
      from?: string
      to?: string
    }
    setDraft({
      priceType: row.priceType,
      amount: row.amount,
      variantId: row.variantId ?? '',
      channel: row.channel ?? '',
      priority: String(row.priority),
      weekdays: (schedule.weekdays ?? []).join(','),
      from: schedule.from ?? '',
      to: schedule.to ?? '',
      isActive: row.isActive ? 'yes' : 'no',
    })
  }

  function resetDraft() {
    setEditingId(null)
    setDraft(emptyDraft)
  }

  function scheduleJson() {
    const weekdays = value('weekdays')
      .split(',')
      .map((part) => Number(part.trim()))
      .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    const from = value('from')
    const to = value('to')

    if (weekdays.length === 0 && !from && !to) {
      return null
    }
    return {
      ...(weekdays.length > 0 ? { weekdays } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    const shared = {
      priceType: value('priceType'),
      amount: value('amount'),
      variantId: value('variantId') || null,
      channel: value('channel') || null,
      priority: Number(value('priority') || '0'),
      scheduleJson: scheduleJson(),
    }

    try {
      if (editingId) {
        const parsed = priceRuleUpdateSchema.safeParse({
          ...shared,
          isActive: value('isActive') !== 'no',
        })
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Check the form')
          return
        }
        await mutations.updatePriceRule.mutateAsync({
          id: editingId,
          input: parsed.data,
        })
      } else {
        const parsed = priceRuleCreateSchema.safeParse({
          ...shared,
          menuItemId,
        })
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'Check the form')
          return
        }
        await mutations.createPriceRule.mutateAsync(parsed.data)
      }
      resetDraft()
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  async function retire(id: string) {
    setError(null)
    try {
      await mutations.deletePriceRule.mutateAsync(id)
      if (editingId === id) resetDraft()
    } catch (retireError: unknown) {
      setError(errorMessage(retireError))
    }
  }

  const variantName = new Map(
    variants.map((variant) => [variant.id, variant.name]),
  )
  const isPending =
    mutations.createPriceRule.isPending || mutations.updatePriceRule.isPending

  return (
    <div className="flex flex-col gap-4 pt-4">
      {priceRules.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No pricing rules. The item sells at its base price on every channel.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {priceRules.map((rule) => (
            <li
              key={rule.id}
              className="flex items-center gap-2 rounded-xl border border-border bg-card p-3"
            >
              <span className="flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <StatusChip tone={rule.isActive ? 'primary' : 'neutral'}>
                    {titleCase(rule.priceType)}
                  </StatusChip>
                  <span className="text-sm font-semibold">
                    {formatMoney(rule.amount)}
                  </span>
                  {rule.isActive ? null : (
                    <StatusChip tone="neutral">Retired</StatusChip>
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {describeSchedule(rule.scheduleJson)} · priority{' '}
                  {rule.priority}
                  {rule.channel ? ` · ${rule.channel}` : ''}
                  {rule.variantId
                    ? ` · ${variantName.get(rule.variantId) ?? 'variant'}`
                    : ''}
                </span>
              </span>
              {canManage ? (
                <span className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => startEdit(rule)}
                  >
                    Edit
                  </Button>
                  {rule.isActive ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => retire(rule.id)}
                    >
                      Retire
                    </Button>
                  ) : null}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <form
          className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3"
          onSubmit={submit}
        >
          <p className="text-sm font-semibold">
            {editingId ? 'Edit pricing rule' : 'Add pricing rule'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Price type" required>
              <select
                className={fieldInputClassName}
                value={value('priceType')}
                onChange={(event) => setValue('priceType', event.target.value)}
              >
                {PRICE_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount" required>
              <input
                type="number"
                step="0.01"
                min="0"
                className={fieldInputClassName}
                value={value('amount')}
                onChange={(event) => setValue('amount', event.target.value)}
                required
              />
            </Field>
            <Field label="Variant" hint="Leave empty to price every variant.">
              <select
                className={fieldInputClassName}
                value={value('variantId')}
                onChange={(event) => setValue('variantId', event.target.value)}
              >
                <option value="">All variants</option>
                {variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Channel" hint="e.g. talabat, website.">
              <input
                className={fieldInputClassName}
                value={value('channel')}
                onChange={(event) => setValue('channel', event.target.value)}
              />
            </Field>
            <Field label="Priority" hint="Highest matching rule wins.">
              <input
                type="number"
                className={fieldInputClassName}
                value={value('priority')}
                onChange={(event) => setValue('priority', event.target.value)}
              />
            </Field>
            <Field label="Weekdays" hint="0=Sun … 6=Sat, comma separated.">
              <input
                className={fieldInputClassName}
                placeholder="e.g. 4,5"
                value={value('weekdays')}
                onChange={(event) => setValue('weekdays', event.target.value)}
              />
            </Field>
            <Field label="From">
              <input
                type="time"
                className={fieldInputClassName}
                value={value('from')}
                onChange={(event) => setValue('from', event.target.value)}
              />
            </Field>
            <Field label="To">
              <input
                type="time"
                className={fieldInputClassName}
                value={value('to')}
                onChange={(event) => setValue('to', event.target.value)}
              />
            </Field>
            {editingId ? (
              <Field label="Status">
                <select
                  className={fieldInputClassName}
                  value={value('isActive')}
                  onChange={(event) => setValue('isActive', event.target.value)}
                >
                  <option value="yes">Active</option>
                  <option value="no">Retired</option>
                </select>
              </Field>
            ) : null}
          </div>

          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? 'Saving…' : editingId ? 'Save rule' : 'Add rule'}
            </Button>
            {editingId ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={resetDraft}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  )
}
