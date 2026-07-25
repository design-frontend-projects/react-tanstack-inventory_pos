'use client'

import * as React from 'react'
import { Building2 } from 'lucide-react'
import { StatusChip } from '#/components/board/status-chip'
import type { StatusTone } from '#/components/board/status-chip'
import {
  WorkspaceEmptyState,
  WorkspacePage,
} from '#/components/layout/workspace-page'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { FilterSearch } from '#/components/data/filter-bar'
import {
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import {
  getErrorMessage,
  notifyError,
  notifySuccess,
} from '#/lib/toast/toast-store'
import { resolveNavIcon } from '#/lib/navigation/icon-map'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatMarketplace,
  usePlatMarketplaceMutations,
  usePlatTenantModuleStates,
} from '#/features/platform/use-plat-marketplace'
import type { PlatMarketplaceModuleRow } from '#/features/platform/use-plat-marketplace'

const moduleStatusTone: Record<string, StatusTone> = {
  active: 'success',
  beta: 'info',
  coming_soon: 'neutral',
  deprecated: 'danger',
}

export function PlatformMarketplaceWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const marketplaceQuery = usePlatMarketplace()
  const mutations = usePlatMarketplaceMutations()
  const [tenantDialogModule, setTenantDialogModule] =
    React.useState<PlatMarketplaceModuleRow | null>(null)
  const [tenantSearch, setTenantSearch] = React.useState('')
  const tenantStatesQuery = usePlatTenantModuleStates(
    tenantDialogModule?.id ?? null,
    tenantSearch,
  )

  if (!canPlatform('platform.module_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view the module marketplace."
      />
    )
  }

  const canManage = canPlatform('platform.module_manage')
  const payload = marketplaceQuery.data
  const modules = payload?.modules ?? []
  const categories = Array.from(
    new Set(modules.map((module) => module.category ?? 'Other')),
  )

  return (
    <WorkspacePage
      eyebrow="Modules"
      title="Module Marketplace"
      description="Every ERP module on the platform: availability, tier, global switches, and per-tenant enablement."
      metrics={[
        {
          label: 'Modules',
          value: String(modules.length),
          hint: `${modules.filter((module) => module.status === 'active').length} generally available`,
          tone: 'red',
        },
        {
          label: 'Coming soon',
          value: String(
            modules.filter((module) => module.status === 'coming_soon').length,
          ),
          hint: 'On the roadmap',
          tone: 'accent',
        },
        {
          label: 'Active tenants',
          value: String(payload?.totalActiveTenants ?? '—'),
          hint: 'Potential module audience',
          tone: 'neutral',
        },
      ]}
    >
      {marketplaceQuery.isPending ? (
        <WorkspaceEmptyState
          title="Loading marketplace…"
          description="Fetching the module registry."
        />
      ) : (
        categories.map((category) => (
          <section key={category} className="flex flex-col gap-3">
            <h2 className="ops-kicker">{category}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {modules
                .filter((module) => (module.category ?? 'Other') === category)
                .map((module) => {
                  const ModuleIcon = resolveNavIcon(module.icon)

                  return (
                    <article
                      key={module.id}
                      className="ops-panel flex flex-col gap-3 rounded-2xl p-5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-primary">
                            <ModuleIcon className="size-5" />
                          </span>
                          <div>
                            <h3 className="font-semibold">{module.name}</h3>
                            <p className="text-xs text-muted-foreground">
                              {module.code}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <StatusChip
                            tone={moduleStatusTone[module.status] ?? 'neutral'}
                            dot
                          >
                            {module.status.replaceAll('_', ' ')}
                          </StatusChip>
                          {module.tier === 'premium' ? (
                            <Badge variant="secondary">Premium</Badge>
                          ) : null}
                          {module.isMandatory ? (
                            <Badge>Mandatory</Badge>
                          ) : null}
                        </div>
                      </div>

                      <p className="text-sm text-muted-foreground">
                        {module.description ?? 'No description.'}
                      </p>

                      <p className="text-xs text-muted-foreground">
                        {module.enabledTenants} tenant override
                        {module.enabledTenants === 1 ? '' : 's'} enabled ·{' '}
                        {module.planAssignments} plan bundle
                        {module.planAssignments === 1 ? '' : 's'}
                      </p>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        <label className="flex items-center gap-2 text-sm">
                          <Switch
                            checked={module.isGloballyEnabled}
                            disabled={!canManage || module.isMandatory}
                            onCheckedChange={(checked) =>
                              mutations.updateModule.mutate(
                                {
                                  platModuleId: module.id,
                                  isGloballyEnabled: checked,
                                },
                                {
                                  onSuccess: () =>
                                    notifySuccess(
                                      `${module.name} ${checked ? 'enabled' : 'disabled'} globally.`,
                                    ),
                                  onError: (error) =>
                                    notifyError(getErrorMessage(error)),
                                },
                              )
                            }
                          />
                          Global
                        </label>
                        <div className="flex gap-2">
                          {canManage ? (
                            <select
                              aria-label={`${module.name} status`}
                              value={module.status}
                              onChange={(event) =>
                                mutations.updateModule.mutate(
                                  {
                                    platModuleId: module.id,
                                    status: event.target.value as
                                      | 'active'
                                      | 'beta'
                                      | 'coming_soon'
                                      | 'deprecated',
                                  },
                                  {
                                    onError: (error) =>
                                      notifyError(getErrorMessage(error)),
                                  },
                                )
                              }
                              className="h-8 rounded-lg border border-border bg-card px-2 text-xs"
                            >
                              <option value="active">Active</option>
                              <option value="beta">Beta</option>
                              <option value="coming_soon">Coming soon</option>
                              <option value="deprecated">Deprecated</option>
                            </select>
                          ) : null}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setTenantSearch('')
                              setTenantDialogModule(module)
                            }}
                          >
                            <Building2 className="size-3.5" /> Tenants
                          </Button>
                        </div>
                      </div>
                    </article>
                  )
                })}
            </div>
          </section>
        ))
      )}

      <DrawerForm
        open={tenantDialogModule !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTenantDialogModule(null)
          }
        }}
        title={`Per-tenant: ${tenantDialogModule?.name ?? ''}`}
        description="Enable, disable, or grant a trial of this module per tenant. Changes sync to tenant navigation immediately."
        submitLabel="Done"
        onSubmit={() => setTenantDialogModule(null)}
        className="sm:max-w-2xl"
      >
        <Field label="Search tenants">
          <FilterSearch
            value={tenantSearch}
            onChange={setTenantSearch}
            placeholder="Tenant name…"
          />
        </Field>

        {tenantStatesQuery.isPending ? (
          <p className="text-sm text-muted-foreground">Loading tenants…</p>
        ) : (tenantStatesQuery.data ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No tenants"
            description="No tenants match the search."
          />
        ) : (
          <div className="flex flex-col gap-2">
            {(tenantStatesQuery.data ?? []).map((row) => (
              <div
                key={row.tenantId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {row.tenantName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {row.state}
                    {row.hasOverride ? ' (override)' : ' (inherited)'}
                    {row.trialEndsAt
                      ? ` · trial ends ${new Date(row.trialEndsAt).toLocaleDateString()}`
                      : ''}
                  </p>
                </div>
                {canManage && tenantDialogModule ? (
                  <select
                    aria-label={`${row.tenantName} module state`}
                    value={row.state}
                    onChange={(event) => {
                      const state = event.target.value as
                        | 'enabled'
                        | 'disabled'
                        | 'trial'
                      mutations.setTenantState.mutate(
                        {
                          tenantId: row.tenantId,
                          platModuleId: tenantDialogModule.id,
                          state,
                          trialEndsAt:
                            state === 'trial'
                              ? new Date(
                                  Date.now() + 14 * 24 * 60 * 60 * 1000,
                                )
                              : null,
                        },
                        {
                          onSuccess: () =>
                            notifySuccess(
                              `${row.tenantName}: module ${state}.`,
                            ),
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }}
                    className={`${fieldInputClassName} h-8 w-32 px-2 text-xs`}
                  >
                    <option value="enabled">Enabled</option>
                    <option value="trial">Trial (14d)</option>
                    <option value="disabled">Disabled</option>
                  </select>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </DrawerForm>
    </WorkspacePage>
  )
}
