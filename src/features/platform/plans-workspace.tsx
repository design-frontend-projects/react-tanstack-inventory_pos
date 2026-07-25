'use client'

import * as React from 'react'
import { Check, Copy, Pencil, Plus, X } from 'lucide-react'
import { StatusChip } from '#/components/board/status-chip'
import {
  WorkspaceEmptyState,
  WorkspacePage,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Badge } from '#/components/ui/badge'
import {
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import {
  getErrorMessage,
  notifyError,
  notifySuccess,
} from '#/lib/toast/toast-store'
import {
  PLATFORM_LIMIT_DEFINITIONS,
  PLATFORM_MODULE_DEFINITIONS,
} from '#/features/platform/platform-catalog'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatPlanMutations,
  usePlatPlans,
} from '#/features/platform/use-plat-plans'
import type { PlatPlanRow } from '#/features/platform/use-plat-plans'

type BuilderState = {
  planId: string | null
  code: string
  name: string
  description: string
  priceMonthly: string
  priceYearly: string
  currency: string
  trialDays: string
  isDefault: boolean
  isPublic: boolean
  badge: string
  displayOrder: string
  moduleCodes: Array<string>
  limits: Record<string, string>
}

const emptyBuilder: BuilderState = {
  planId: null,
  code: '',
  name: '',
  description: '',
  priceMonthly: '0',
  priceYearly: '',
  currency: 'USD',
  trialDays: '14',
  isDefault: false,
  isPublic: true,
  badge: '',
  displayOrder: '0',
  moduleCodes: [],
  limits: {},
}

function builderFromPlan(plan: PlatPlanRow): BuilderState {
  return {
    planId: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description ?? '',
    priceMonthly: plan.priceMonthly,
    priceYearly: plan.priceYearly ?? '',
    currency: plan.currency,
    trialDays: String(plan.trialDays),
    isDefault: plan.isDefault,
    isPublic: plan.isPublic,
    badge: plan.badge ?? '',
    displayOrder: String(plan.displayOrder),
    moduleCodes: plan.modules.map((module) => module.code),
    limits: Object.fromEntries(
      plan.features
        .filter((feature) => feature.code.startsWith('limit.'))
        .map((feature) => [
          feature.code,
          feature.limitValue?.toString() ?? '',
        ]),
    ),
  }
}

export function PlatformPlansWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const plansQuery = usePlatPlans()
  const mutations = usePlatPlanMutations()
  const [builder, setBuilder] = React.useState<BuilderState | null>(null)
  const [cloneSource, setCloneSource] = React.useState<PlatPlanRow | null>(null)
  const [cloneCode, setCloneCode] = React.useState('')
  const [cloneName, setCloneName] = React.useState('')
  const [archiveTarget, setArchiveTarget] = React.useState<PlatPlanRow | null>(
    null,
  )

  if (!canPlatform('platform.plan_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view subscription plans."
      />
    )
  }

  const canManage = canPlatform('platform.plan_manage')
  const plans = plansQuery.data ?? []
  const activePlans = plans.filter((plan) => !plan.isArchived)
  const archivedPlans = plans.filter((plan) => plan.isArchived)

  const saveBuilder = () => {
    if (!builder) {
      return
    }

    mutations.upsertPlan.mutate(
      {
        planId: builder.planId,
        code: builder.code.trim(),
        name: builder.name.trim(),
        description: builder.description.trim() || null,
        priceMonthly: builder.priceMonthly || '0',
        priceYearly: builder.priceYearly.trim() === '' ? null : builder.priceYearly,
        currency: builder.currency.trim().toUpperCase() || 'USD',
        trialDays: Number(builder.trialDays) || 0,
        isDefault: builder.isDefault,
        isPublic: builder.isPublic,
        badge: builder.badge.trim() || null,
        displayOrder: Number(builder.displayOrder) || 0,
      },
      {
        onSuccess: (plan) => {
          const followUps: Array<Promise<unknown>> = [
            mutations.setModules.mutateAsync({
              planId: plan.id,
              moduleCodes: builder.moduleCodes,
            }),
            mutations.setFeatures.mutateAsync({
              planId: plan.id,
              features: PLATFORM_LIMIT_DEFINITIONS.map((limit) => ({
                code: limit.code,
                name: limit.name,
                description: limit.description,
                isIncluded: true,
                limitValue:
                  builder.limits[limit.code] &&
                  builder.limits[limit.code].trim() !== ''
                    ? Number(builder.limits[limit.code])
                    : null,
              })),
            }),
          ]

          void Promise.all(followUps)
            .then(() => {
              notifySuccess(`Plan "${plan.name}" saved.`)
              setBuilder(null)
            })
            .catch((error: unknown) => notifyError(getErrorMessage(error)))
        },
        onError: (error) => notifyError(getErrorMessage(error)),
      },
    )
  }

  return (
    <WorkspacePage
      eyebrow="Billing"
      title="Subscription Plans"
      description="Design the plans tenants subscribe to: pricing, trials, limits, and module bundles."
      metrics={[
        {
          label: 'Active plans',
          value: String(activePlans.length),
          hint: `${archivedPlans.length} archived`,
          tone: 'red',
        },
        {
          label: 'Default plan',
          value: activePlans.find((plan) => plan.isDefault)?.name ?? '—',
          hint: 'Assigned to new tenants',
          tone: 'accent',
        },
        {
          label: 'Subscribers',
          value: String(
            plans.reduce((total, plan) => total + plan.subscriberCount, 0),
          ),
          hint: 'Across all plans',
          tone: 'neutral',
        },
      ]}
      actions={
        canManage ? (
          <Button onClick={() => setBuilder({ ...emptyBuilder })}>
            <Plus className="size-4" /> New plan
          </Button>
        ) : undefined
      }
    >
      {plansQuery.isPending ? (
        <WorkspaceEmptyState
          title="Loading plans…"
          description="Fetching the plan catalog."
        />
      ) : plans.length === 0 ? (
        <WorkspaceEmptyState
          title="No plans"
          description="Create your first subscription plan to get started."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className={`ops-panel flex flex-col gap-3 rounded-2xl p-5 ${plan.isArchived ? 'opacity-60' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold">{plan.name}</h3>
                    {plan.badge ? (
                      <Badge variant="secondary">{plan.badge}</Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">{plan.code}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {plan.isDefault ? (
                    <StatusChip tone="primary">default</StatusChip>
                  ) : null}
                  {plan.isArchived ? (
                    <StatusChip tone="neutral">archived</StatusChip>
                  ) : !plan.isPublic ? (
                    <StatusChip tone="warning">hidden</StatusChip>
                  ) : null}
                </div>
              </div>

              <div className="flex items-baseline gap-1">
                <strong className="text-3xl font-semibold tabular-nums">
                  {plan.priceMonthly}
                </strong>
                <span className="text-sm text-muted-foreground">
                  {plan.currency}/mo
                </span>
                {plan.priceYearly ? (
                  <span className="ms-2 text-xs text-muted-foreground">
                    ({plan.priceYearly} {plan.currency}/yr)
                  </span>
                ) : null}
              </div>

              <p className="text-sm text-muted-foreground">
                {plan.description ?? 'No description.'}
              </p>

              <div className="text-xs text-muted-foreground">
                Trial: {plan.trialDays} days · Subscribers:{' '}
                {plan.subscriberCount}
              </div>

              <div className="flex flex-wrap gap-1">
                {plan.modules.length > 0 ? (
                  plan.modules.map((module) => (
                    <StatusChip key={module.code} tone="info">
                      {module.name}
                    </StatusChip>
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground">
                    No module bundle
                  </span>
                )}
              </div>

              <ul className="flex flex-col gap-1 text-sm">
                {plan.features
                  .filter((feature) => feature.code.startsWith('limit.'))
                  .slice(0, 5)
                  .map((feature) => (
                    <li
                      key={feature.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        {feature.isIncluded ? (
                          <Check className="size-3.5 text-emerald-600" />
                        ) : (
                          <X className="size-3.5 text-muted-foreground" />
                        )}
                        {feature.name}
                      </span>
                      <span className="tabular-nums">
                        {feature.limitValue ?? '∞'}
                      </span>
                    </li>
                  ))}
              </ul>

              {canManage ? (
                <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setBuilder(builderFromPlan(plan))}
                  >
                    <Pencil className="size-3.5" /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCloneSource(plan)
                      setCloneCode(`${plan.code}-copy`)
                      setCloneName(`${plan.name} (Copy)`)
                    }}
                  >
                    <Copy className="size-3.5" /> Clone
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className={plan.isArchived ? '' : 'text-destructive'}
                    onClick={() => setArchiveTarget(plan)}
                  >
                    {plan.isArchived ? 'Restore' : 'Archive'}
                  </Button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <DrawerForm
        open={builder !== null}
        onOpenChange={(open) => {
          if (!open) {
            setBuilder(null)
          }
        }}
        title={builder?.planId ? 'Edit plan' : 'New plan'}
        description="Pricing, trial, visibility, module bundle, and workspace limits."
        submitLabel="Save plan"
        isPending={
          mutations.upsertPlan.isPending ||
          mutations.setFeatures.isPending ||
          mutations.setModules.isPending
        }
        onSubmit={saveBuilder}
        className="sm:max-w-2xl"
      >
        {builder ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Code" required hint="Lowercase, dashes/underscores">
                <input
                  required
                  value={builder.code}
                  onChange={(event) =>
                    setBuilder({ ...builder, code: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Name" required>
                <input
                  required
                  value={builder.name}
                  onChange={(event) =>
                    setBuilder({ ...builder, name: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
            </div>
            <Field label="Description">
              <textarea
                value={builder.description}
                onChange={(event) =>
                  setBuilder({ ...builder, description: event.target.value })
                }
                rows={2}
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <Field label="Monthly price" required>
                <input
                  required
                  value={builder.priceMonthly}
                  onChange={(event) =>
                    setBuilder({ ...builder, priceMonthly: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Yearly price">
                <input
                  value={builder.priceYearly}
                  onChange={(event) =>
                    setBuilder({ ...builder, priceYearly: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Currency">
                <input
                  value={builder.currency}
                  maxLength={3}
                  onChange={(event) =>
                    setBuilder({ ...builder, currency: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Trial days">
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={builder.trialDays}
                  onChange={(event) =>
                    setBuilder({ ...builder, trialDays: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <Field label="Badge" hint="e.g. Popular">
                <input
                  value={builder.badge}
                  onChange={(event) =>
                    setBuilder({ ...builder, badge: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Sort order">
                <input
                  type="number"
                  min={0}
                  value={builder.displayOrder}
                  onChange={(event) =>
                    setBuilder({ ...builder, displayOrder: event.target.value })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <label className="flex items-center gap-2 pt-6 text-sm">
                <input
                  type="checkbox"
                  checked={builder.isDefault}
                  onChange={(event) =>
                    setBuilder({ ...builder, isDefault: event.target.checked })
                  }
                />
                Default plan
              </label>
              <label className="flex items-center gap-2 pt-6 text-sm">
                <input
                  type="checkbox"
                  checked={builder.isPublic}
                  onChange={(event) =>
                    setBuilder({ ...builder, isPublic: event.target.checked })
                  }
                />
                Publicly visible
              </label>
            </div>

            <Field
              label="Module bundle"
              hint="Modules included with this plan"
            >
              <div className="grid grid-cols-2 gap-1.5">
                {PLATFORM_MODULE_DEFINITIONS.filter(
                  (module) => !module.isMandatory,
                ).map((module) => (
                  <label
                    key={module.code}
                    className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={builder.moduleCodes.includes(module.code)}
                      onChange={(event) =>
                        setBuilder({
                          ...builder,
                          moduleCodes: event.target.checked
                            ? [...builder.moduleCodes, module.code]
                            : builder.moduleCodes.filter(
                                (code) => code !== module.code,
                              ),
                        })
                      }
                    />
                    {module.name}
                  </label>
                ))}
              </div>
            </Field>

            <Field label="Limits" hint="Empty = unlimited">
              <div className="flex flex-col gap-1.5">
                {PLATFORM_LIMIT_DEFINITIONS.map((limit) => (
                  <div
                    key={limit.code}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-sm text-muted-foreground">
                      {limit.name}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={builder.limits[limit.code] ?? ''}
                      onChange={(event) =>
                        setBuilder({
                          ...builder,
                          limits: {
                            ...builder.limits,
                            [limit.code]: event.target.value,
                          },
                        })
                      }
                      className={`${fieldInputClassName} w-28`}
                      placeholder="∞"
                    />
                  </div>
                ))}
              </div>
            </Field>
          </>
        ) : null}
      </DrawerForm>

      <DrawerForm
        open={cloneSource !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCloneSource(null)
          }
        }}
        title={`Clone "${cloneSource?.name ?? ''}"`}
        description="Copies pricing, features, limits, and the module bundle."
        submitLabel="Clone plan"
        isPending={mutations.clonePlan.isPending}
        onSubmit={() => {
          if (!cloneSource) {
            return
          }
          mutations.clonePlan.mutate(
            { planId: cloneSource.id, code: cloneCode.trim(), name: cloneName.trim() },
            {
              onSuccess: () => {
                notifySuccess('Plan cloned.')
                setCloneSource(null)
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }}
      >
        <Field label="New code" required>
          <input
            required
            value={cloneCode}
            onChange={(event) => setCloneCode(event.target.value)}
            className={fieldInputClassName}
          />
        </Field>
        <Field label="New name" required>
          <input
            required
            value={cloneName}
            onChange={(event) => setCloneName(event.target.value)}
            className={fieldInputClassName}
          />
        </Field>
      </DrawerForm>

      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setArchiveTarget(null)
          }
        }}
        title={
          archiveTarget?.isArchived ? 'Restore plan' : 'Archive plan'
        }
        description={
          archiveTarget
            ? archiveTarget.isArchived
              ? `Restore "${archiveTarget.name}" so it can be assigned again.`
              : `Archive "${archiveTarget.name}". Existing subscribers keep it; new tenants cannot select it.`
            : undefined
        }
        tone={archiveTarget?.isArchived ? 'default' : 'destructive'}
        isPending={mutations.archivePlan.isPending}
        onConfirm={() => {
          if (!archiveTarget) {
            return
          }
          mutations.archivePlan.mutate(
            { planId: archiveTarget.id, archive: !archiveTarget.isArchived },
            {
              onSuccess: () => {
                notifySuccess(
                  archiveTarget.isArchived ? 'Plan restored.' : 'Plan archived.',
                )
                setArchiveTarget(null)
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }}
      />
    </WorkspacePage>
  )
}
