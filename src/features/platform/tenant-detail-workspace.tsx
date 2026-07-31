'use client'

import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCcw, UserRoundCog } from 'lucide-react'
import { StatusChip } from '#/components/board/status-chip'
import type { StatusTone } from '#/components/board/status-chip'
import {
  DetailMetaGrid,
  DetailPage,
  DetailPageHeader,
} from '#/components/layout/detail-page'
import {
  WorkspaceEmptyState,
  WorkspacePanel,
  WorkspaceTimelineItem,
} from '#/components/layout/workspace-page'
import { KpiGrid, StatCard } from '#/components/data/stat-card'
import { Button } from '#/components/ui/button'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '#/components/ui/tabs'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import {
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import { LookupOptionSelect } from '#/components/data/lookup-select'
import {
  usePlatCountries,
  usePlatCurrencies,
  usePlatLanguages,
  usePlatTimezones,
} from '#/features/platform/use-plat-lookups'
import type { LookupOption } from '#/features/lookups/lookup-types'
import {
  getErrorMessage,
  notifyError,
  notifySuccess,
} from '#/lib/toast/toast-store'
import { PLATFORM_LIMIT_DEFINITIONS } from '#/features/platform/platform-catalog'
import { getTenantActivityServerFn } from '#/features/platform/tenant-server-functions'
import { platformPayload } from '#/features/platform/use-platform-base'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatTenantDetail,
  usePlatTenantMutations,
} from '#/features/platform/use-plat-tenants'
import type { TenantLifecycleInput } from '#/features/platform/platform-validation'

const statusTone: Record<string, StatusTone> = {
  active: 'success',
  suspended: 'warning',
  archived: 'neutral',
}

function formatDate(value: string | null | undefined) {
  return value ? new Date(value).toLocaleDateString() : '—'
}

export function PlatformTenantDetailWorkspace({
  tenantId,
}: {
  tenantId: string
}) {
  const { canPlatform } = usePlatformAccess()
  const detailQuery = usePlatTenantDetail(tenantId)
  const mutations = usePlatTenantMutations()
  const tenant = detailQuery.data

  const [editOpen, setEditOpen] = React.useState(false)
  const [transferOpen, setTransferOpen] = React.useState(false)
  const [transferEmail, setTransferEmail] = React.useState('')
  const [pendingAction, setPendingAction] =
    React.useState<TenantLifecycleInput['action'] | null>(null)
  const [domainInput, setDomainInput] = React.useState('')

  const activityQuery = useQuery({
    queryKey: ['plat-tenant-activity', tenantId],
    queryFn: async () =>
      getTenantActivityServerFn({
        data: { ...(await platformPayload()), input: { tenantId } },
      }),
    enabled: Boolean(tenant),
  })

  if (!canPlatform('platform.tenant_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view tenant details."
      />
    )
  }

  const canUpdate = canPlatform('platform.tenant_update')

  const runLifecycle = () => {
    if (!pendingAction) {
      return
    }

    mutations.lifecycleAction.mutate(
      { tenantId, action: pendingAction, reason: null },
      {
        onSuccess: () => {
          notifySuccess(`Tenant ${pendingAction} applied.`)
          setPendingAction(null)
        },
        onError: (error) => notifyError(getErrorMessage(error)),
      },
    )
  }

  return (
    <DetailPage
      isLoading={detailQuery.isPending}
      isError={detailQuery.isError && !detailQuery.isPending}
      notFound={!detailQuery.isPending && !detailQuery.isError && !tenant}
      header={
        <DetailPageHeader
          eyebrow="Tenant Management"
          title={tenant?.name ?? 'Tenant'}
          description={tenant ? `Workspace slug: ${tenant.slug}` : undefined}
          backTo="/platform/tenants"
          backLabel="All tenants"
          status={
            tenant ? (
              <StatusChip tone={statusTone[tenant.status] ?? 'neutral'} dot>
                {tenant.status}
              </StatusChip>
            ) : null
          }
          actions={
            tenant ? (
              <>
                {canPlatform('platform.tenant_impersonate') &&
                tenant.status === 'active' ? (
                  <Button
                    variant="outline"
                    disabled={mutations.startImpersonation.isPending}
                    onClick={() =>
                      mutations.startImpersonation.mutate(
                        { tenantId, reason: null },
                        {
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }
                  >
                    <UserRoundCog className="size-4" /> Impersonate
                  </Button>
                ) : null}
                {canUpdate ? (
                  <Button variant="outline" onClick={() => setEditOpen(true)}>
                    Edit
                  </Button>
                ) : null}
                {canPlatform('platform.tenant_transfer') ? (
                  <Button
                    variant="outline"
                    onClick={() => setTransferOpen(true)}
                  >
                    Transfer ownership
                  </Button>
                ) : null}
                {canPlatform('platform.tenant_suspend') ? (
                  tenant.status === 'active' ? (
                    <Button
                      variant="destructive"
                      onClick={() => setPendingAction('suspend')}
                    >
                      Suspend
                    </Button>
                  ) : (
                    <Button onClick={() => setPendingAction('activate')}>
                      Activate
                    </Button>
                  )
                ) : null}
              </>
            ) : null
          }
        />
      }
    >
      {tenant ? (
        <>
          <DetailMetaGrid
            entries={[
              { label: 'Owner', value: tenant.owner?.email ?? 'No owner' },
              {
                label: 'Plan',
                value: tenant.subscription
                  ? `${tenant.subscription.planName} (${tenant.subscription.status})`
                  : 'No subscription',
              },
              { label: 'Created', value: formatDate(tenant.createdAt) },
              { label: 'Country', value: tenant.country ?? '—' },
              { label: 'Currency', value: tenant.defaultCurrency ?? '—' },
              { label: 'Locale', value: tenant.defaultLocale ?? '—' },
              { label: 'Timezone', value: tenant.timezone ?? '—' },
              { label: 'Industry', value: tenant.industry ?? '—' },
            ]}
          />

          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="limits">Limits</TabsTrigger>
              <TabsTrigger value="domains">Domains</TabsTrigger>
              <TabsTrigger value="billing">Billing</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="mt-4 flex flex-col gap-6">
              <WorkspacePanel
                eyebrow="Usage"
                title="Workspace footprint"
                description="Live record counts across the workspace's modules."
              >
                <KpiGrid columns={4}>
                  <StatCard label="Members" value={tenant.counts.members} />
                  <StatCard label="Products" value={tenant.counts.products} />
                  <StatCard
                    label="Warehouses"
                    value={tenant.counts.warehouses}
                  />
                  <StatCard label="Employees" value={tenant.counts.employees} />
                  <StatCard
                    label="Sales orders"
                    value={tenant.counts.salesOrders}
                  />
                  <StatCard
                    label="Restaurant orders"
                    value={tenant.counts.restaurantOrders}
                  />
                  <StatCard label="Customers" value={tenant.counts.customers} />
                  <StatCard label="Suppliers" value={tenant.counts.suppliers} />
                </KpiGrid>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutations.recomputeUsage.isPending}
                    onClick={() =>
                      mutations.recomputeUsage.mutate(
                        { tenantId },
                        {
                          onSuccess: () => notifySuccess('Usage recomputed.'),
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }
                  >
                    <RefreshCcw className="size-4" /> Recompute usage snapshot
                  </Button>
                  {tenant.usage ? (
                    <span className="text-xs text-muted-foreground">
                      Last snapshot: {tenant.usage.snapshotDate} ·{' '}
                      {tenant.usage.usersCount} users ·{' '}
                      {tenant.usage.productsCount} products
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      No usage snapshot yet.
                    </span>
                  )}
                </div>
              </WorkspacePanel>

              <WorkspacePanel
                eyebrow="Company"
                title="Workspace information"
                description="Registration and contact details."
              >
                <DetailMetaGrid
                  entries={[
                    { label: 'Tax number', value: tenant.taxNumber ?? '—' },
                    {
                      label: 'Registration no.',
                      value: tenant.registrationNumber ?? '—',
                    },
                    {
                      label: 'Contact email',
                      value: tenant.contactEmail ?? '—',
                    },
                    {
                      label: 'Contact phone',
                      value: tenant.contactPhone ?? '—',
                    },
                    { label: 'Website', value: tenant.website ?? '—' },
                    {
                      label: 'Business activity',
                      value: tenant.activityOption?.name ?? tenant.activity ?? '—',
                    },
                    {
                      label: 'Suspended',
                      value: tenant.suspendedAt
                        ? `${formatDate(tenant.suspendedAt)} (${tenant.suspendReason ?? 'no reason'})`
                        : 'No',
                    },
                    {
                      label: 'Archived',
                      value: tenant.archivedAt
                        ? formatDate(tenant.archivedAt)
                        : 'No',
                    },
                  ]}
                />
                {tenant.notes ? (
                  <p className="mt-4 whitespace-pre-wrap rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                    {tenant.notes}
                  </p>
                ) : null}
              </WorkspacePanel>
            </TabsContent>

            <TabsContent value="limits" className="mt-4">
              <WorkspacePanel
                eyebrow="Limits"
                title="Workspace limits"
                description="Per-tenant overrides on top of the subscription plan's limits. Empty means the plan value (or unlimited) applies."
              >
                <div className="flex flex-col gap-2">
                  {PLATFORM_LIMIT_DEFINITIONS.map((limit) => {
                    const override = tenant.limitOverrides.find(
                      (entry) => entry.limitCode === limit.code,
                    )

                    return (
                      <LimitRow
                        key={limit.code}
                        name={limit.name}
                        description={limit.description}
                        unit={limit.unit}
                        value={override?.limitValue ?? null}
                        canEdit={canUpdate}
                        isPending={mutations.setLimitOverride.isPending}
                        onSave={(value) =>
                          mutations.setLimitOverride.mutate(
                            {
                              tenantId,
                              limitCode: limit.code,
                              limitValue: value,
                            },
                            {
                              onSuccess: () => notifySuccess('Limit updated.'),
                              onError: (error) =>
                                notifyError(getErrorMessage(error)),
                            },
                          )
                        }
                      />
                    )
                  })}
                </div>
              </WorkspacePanel>
            </TabsContent>

            <TabsContent value="domains" className="mt-4">
              <WorkspacePanel
                eyebrow="Domains"
                title="Custom domains"
                description="Domains attached to this workspace."
              >
                {canUpdate ? (
                  <form
                    className="mb-4 flex flex-wrap items-center gap-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      if (!domainInput.trim()) {
                        return
                      }
                      mutations.addDomain.mutate(
                        {
                          tenantId,
                          domain: domainInput.trim().toLowerCase(),
                          isPrimary: tenant.domains.length === 0,
                        },
                        {
                          onSuccess: () => {
                            notifySuccess('Domain added.')
                            setDomainInput('')
                          },
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }}
                  >
                    <input
                      value={domainInput}
                      onChange={(event) => setDomainInput(event.target.value)}
                      placeholder="pos.customer-domain.com"
                      className={`${fieldInputClassName} max-w-xs`}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={mutations.addDomain.isPending}
                    >
                      Add domain
                    </Button>
                  </form>
                ) : null}

                {tenant.domains.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {tenant.domains.map((domain) => (
                      <div
                        key={domain.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {domain.domain}
                          </span>
                          {domain.isPrimary ? (
                            <StatusChip tone="primary">primary</StatusChip>
                          ) : null}
                          <StatusChip
                            tone={
                              domain.status === 'verified'
                                ? 'success'
                                : domain.status === 'pending'
                                  ? 'warning'
                                  : 'neutral'
                            }
                          >
                            {domain.status}
                          </StatusChip>
                        </div>
                        {canUpdate ? (
                          <div className="flex flex-wrap gap-1">
                            {domain.status !== 'verified' ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  mutations.updateDomain.mutate(
                                    { domainId: domain.id, action: 'verify' },
                                    {
                                      onError: (error) =>
                                        notifyError(getErrorMessage(error)),
                                    },
                                  )
                                }
                              >
                                Mark verified
                              </Button>
                            ) : null}
                            {!domain.isPrimary ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  mutations.updateDomain.mutate(
                                    {
                                      domainId: domain.id,
                                      action: 'make_primary',
                                    },
                                    {
                                      onError: (error) =>
                                        notifyError(getErrorMessage(error)),
                                    },
                                  )
                                }
                              >
                                Make primary
                              </Button>
                            ) : null}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive"
                              onClick={() =>
                                mutations.updateDomain.mutate(
                                  { domainId: domain.id, action: 'delete' },
                                  {
                                    onSuccess: () =>
                                      notifySuccess('Domain removed.'),
                                    onError: (error) =>
                                      notifyError(getErrorMessage(error)),
                                  },
                                )
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <WorkspaceEmptyState
                    title="No domains"
                    description="This workspace has no custom domains attached."
                  />
                )}
              </WorkspacePanel>
            </TabsContent>

            <TabsContent value="billing" className="mt-4">
              <WorkspacePanel
                eyebrow="Billing"
                title="Subscription"
                description="The workspace's current plan and billing state. Full lifecycle management lives in the Subscriptions screen (Phase 2)."
              >
                {tenant.subscription ? (
                  <DetailMetaGrid
                    entries={[
                      { label: 'Plan', value: tenant.subscription.planName },
                      {
                        label: 'Status',
                        value: (
                          <StatusChip
                            tone={
                              tenant.subscription.status === 'active'
                                ? 'success'
                                : tenant.subscription.status === 'trialing'
                                  ? 'info'
                                  : 'warning'
                            }
                          >
                            {tenant.subscription.status}
                          </StatusChip>
                        ),
                      },
                      {
                        label: 'Billing cycle',
                        value: tenant.subscription.billingCycle,
                      },
                      {
                        label: 'Price',
                        value: `${tenant.subscription.priceMonthly} ${tenant.subscription.currency}/mo`,
                      },
                      {
                        label: 'Started',
                        value: formatDate(tenant.subscription.startedAt),
                      },
                      {
                        label: 'Trial ends',
                        value: formatDate(tenant.subscription.trialEndsAt),
                      },
                      {
                        label: 'Period ends',
                        value: formatDate(tenant.subscription.currentPeriodEnd),
                      },
                      {
                        label: 'Auto-renew',
                        value: tenant.subscription.autoRenew ? 'Yes' : 'No',
                      },
                    ]}
                  />
                ) : (
                  <WorkspaceEmptyState
                    title="No subscription"
                    description="This workspace has no subscription assigned."
                  />
                )}
              </WorkspacePanel>
            </TabsContent>

            <TabsContent value="activity" className="mt-4">
              <WorkspacePanel
                eyebrow="Timeline"
                title="Activity timeline"
                description="Recent audited actions in this workspace."
              >
                {activityQuery.isPending ? (
                  <WorkspaceEmptyState
                    title="Loading activity…"
                    description="Fetching the latest audit entries."
                  />
                ) : activityQuery.data && activityQuery.data.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {activityQuery.data.map((entry) => (
                      <WorkspaceTimelineItem
                        key={entry.id}
                        leading={new Date(entry.createdAt).toLocaleDateString()}
                        title={entry.actionKey.replaceAll('_', ' ')}
                        description={`${entry.entityType}${entry.actorEmail ? ` · ${entry.actorEmail}` : ''}`}
                      />
                    ))}
                  </div>
                ) : (
                  <WorkspaceEmptyState
                    title="No activity"
                    description="No audit entries recorded for this workspace yet."
                  />
                )}
              </WorkspacePanel>
            </TabsContent>
          </Tabs>

          <TenantEditDrawer
            open={editOpen}
            onOpenChange={setEditOpen}
            tenant={tenant}
            isPending={mutations.updateTenant.isPending}
            onSubmit={(values) =>
              mutations.updateTenant.mutate(
                { tenantId, ...values },
                {
                  onSuccess: () => {
                    notifySuccess('Tenant updated.')
                    setEditOpen(false)
                  },
                  onError: (error) => notifyError(getErrorMessage(error)),
                },
              )
            }
          />

          <DrawerForm
            open={transferOpen}
            onOpenChange={setTransferOpen}
            title="Transfer ownership"
            description="The new owner must already have a profile (signed in at least once). They receive the super admin role in this workspace."
            submitLabel="Transfer"
            isPending={mutations.transferOwnership.isPending}
            onSubmit={() =>
              mutations.transferOwnership.mutate(
                { tenantId, newOwnerEmail: transferEmail.trim() },
                {
                  onSuccess: () => {
                    notifySuccess('Ownership transferred.')
                    setTransferOpen(false)
                    setTransferEmail('')
                  },
                  onError: (error) => notifyError(getErrorMessage(error)),
                },
              )
            }
          >
            <Field label="New owner email" required>
              <input
                type="email"
                required
                value={transferEmail}
                onChange={(event) => setTransferEmail(event.target.value)}
                className={fieldInputClassName}
                placeholder="owner@company.com"
              />
            </Field>
          </DrawerForm>

          <ConfirmDialog
            open={pendingAction !== null}
            onOpenChange={(open) => {
              if (!open) {
                setPendingAction(null)
              }
            }}
            title={`Confirm ${pendingAction ?? ''}`}
            description={`Apply "${pendingAction ?? ''}" to ${tenant.name}?`}
            tone={
              pendingAction === 'suspend' || pendingAction === 'delete'
                ? 'destructive'
                : 'default'
            }
            isPending={mutations.lifecycleAction.isPending}
            onConfirm={runLifecycle}
          />
        </>
      ) : (
        <div />
      )}
    </DetailPage>
  )
}

function LimitRow({
  name,
  description,
  unit,
  value,
  canEdit,
  isPending,
  onSave,
}: {
  name: string
  description: string
  unit: string
  value: number | null
  canEdit: boolean
  isPending: boolean
  onSave: (value: number | null) => void
}) {
  const [draft, setDraft] = React.useState(value?.toString() ?? '')

  React.useEffect(() => {
    setDraft(value?.toString() ?? '')
  }, [value])

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">{name}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={0}
          value={draft}
          disabled={!canEdit}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Unlimited"
          className={`${fieldInputClassName} w-32`}
          aria-label={`${name} (${unit})`}
        />
        <span className="w-16 text-xs text-muted-foreground">{unit}</span>
        {canEdit ? (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() =>
                onSave(draft.trim() === '' ? null : Number(draft.trim()))
              }
            >
              Save
            </Button>
            {value !== null ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={isPending}
                onClick={() => onSave(null)}
              >
                Clear
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  )
}

type TenantEditValues = {
  name: string
  country: string | null
  defaultCurrency: string | null
  defaultLocale: 'en' | 'ar' | null
  timezone: string | null
  industry: string | null
  contactEmail: string | null
  contactPhone: string | null
  website: string | null
  taxNumber: string | null
  registrationNumber: string | null
  notes: string | null
}

// Minimal LookupOption shape for the platform catalogs, which have no tenant
// overrides to merge.
function toPlatOption(id: string, code: string, label: string): LookupOption {
  return {
    id,
    code,
    label,
    labelAr: null,
    description: null,
    color: null,
    icon: null,
    sortOrder: 0,
    isDefault: false,
    isSystem: true,
    isOverridden: false,
    isHidden: false,
    isActive: true,
    isFavorite: false,
    parentCode: null,
    metadata: null,
  }
}

function TenantEditDrawer({
  open,
  onOpenChange,
  tenant,
  isPending,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tenant: {
    name: string
    country: string | null
    defaultCurrency: string | null
    defaultLocale: string | null
    timezone: string | null
    industry: string | null
    contactEmail: string | null
    contactPhone: string | null
    website: string | null
    taxNumber: string | null
    registrationNumber: string | null
    notes: string | null
  }
  isPending: boolean
  onSubmit: (values: TenantEditValues) => void
}) {
  const [values, setValues] = React.useState<TenantEditValues>(() => ({
    name: tenant.name,
    country: tenant.country,
    defaultCurrency: tenant.defaultCurrency,
    defaultLocale: (tenant.defaultLocale as 'en' | 'ar' | null) ?? null,
    timezone: tenant.timezone,
    industry: tenant.industry,
    contactEmail: tenant.contactEmail,
    contactPhone: tenant.contactPhone,
    website: tenant.website,
    taxNumber: tenant.taxNumber,
    registrationNumber: tenant.registrationNumber,
    notes: tenant.notes,
  }))

  React.useEffect(() => {
    if (open) {
      setValues({
        name: tenant.name,
        country: tenant.country,
        defaultCurrency: tenant.defaultCurrency,
        defaultLocale: (tenant.defaultLocale as 'en' | 'ar' | null) ?? null,
        timezone: tenant.timezone,
        industry: tenant.industry,
        contactEmail: tenant.contactEmail,
        contactPhone: tenant.contactPhone,
        website: tenant.website,
        taxNumber: tenant.taxNumber,
        registrationNumber: tenant.registrationNumber,
        notes: tenant.notes,
      })
    }
  }, [open, tenant])

  const setText =
    (key: keyof TenantEditValues) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues((previous) => ({
        ...previous,
        [key]: event.target.value.length > 0 ? event.target.value : null,
      }))

  // Platform-scoped reads: this drawer runs under `_platform`, where there is
  // no active tenant, so the tenant-scoped geo hooks would return nothing.
  const countries = usePlatCountries()
  const currencies = usePlatCurrencies()
  const timezones = usePlatTimezones()
  const languages = usePlatLanguages()

  const countryOptions = React.useMemo(
    () =>
      (countries.data ?? []).map((row) =>
        toPlatOption(row.id, row.code, `${row.flagEmoji ?? ''} ${row.name}`.trim()),
      ),
    [countries.data],
  )
  const currencyOptions = React.useMemo(
    () =>
      (currencies.data ?? []).map((row) =>
        toPlatOption(row.id, row.code, `${row.code} — ${row.name}`),
      ),
    [currencies.data],
  )
  const timezoneOptions = React.useMemo(
    () =>
      (timezones.data ?? []).map((row) =>
        toPlatOption(row.id, row.ianaName, row.ianaName),
      ),
    [timezones.data],
  )
  // Only locales the app actually ships a UI translation for.
  const localeOptions = React.useMemo(
    () =>
      (languages.data ?? [])
        .filter((row) => row.isAppLocale)
        .map((row) => toPlatOption(row.id, row.code, row.nativeName ?? row.name)),
    [languages.data],
  )

  return (
    <DrawerForm
      open={open}
      onOpenChange={onOpenChange}
      title="Edit tenant"
      description="Workspace information visible across the platform tier."
      isPending={isPending}
      onSubmit={() => onSubmit(values)}
    >
      <Field label="Name" required>
        <input
          required
          value={values.name}
          onChange={(event) =>
            setValues((previous) => ({ ...previous, name: event.target.value }))
          }
          className={fieldInputClassName}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Country">
          <LookupOptionSelect
            value={values.country}
            onChange={(code) =>
              setValues((previous) => ({ ...previous, country: code }))
            }
            options={countryOptions}
            isLoading={countries.isLoading}
            searchable
            placeholder="Select country"
          />
        </Field>
        <Field label="Currency" hint="ISO 4217">
          <LookupOptionSelect
            value={values.defaultCurrency}
            onChange={(code) =>
              setValues((previous) => ({ ...previous, defaultCurrency: code }))
            }
            options={currencyOptions}
            isLoading={currencies.isLoading}
            searchable
            placeholder="Select currency"
          />
        </Field>
        <Field label="Locale">
          <LookupOptionSelect
            value={values.defaultLocale}
            onChange={(code) =>
              setValues((previous) => ({
                ...previous,
                defaultLocale: (code as 'en' | 'ar' | null) ?? null,
              }))
            }
            options={localeOptions}
            isLoading={languages.isLoading}
            placeholder="Select locale"
          />
        </Field>
        <Field label="Timezone">
          <LookupOptionSelect
            value={values.timezone}
            onChange={(code) =>
              setValues((previous) => ({ ...previous, timezone: code }))
            }
            options={timezoneOptions}
            isLoading={timezones.isLoading}
            searchable
            placeholder="Select timezone"
          />
        </Field>
      </div>
      <Field label="Industry">
        <input
          value={values.industry ?? ''}
          onChange={setText('industry')}
          className={fieldInputClassName}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tax number">
          <input
            value={values.taxNumber ?? ''}
            onChange={setText('taxNumber')}
            className={fieldInputClassName}
          />
        </Field>
        <Field label="Registration no.">
          <input
            value={values.registrationNumber ?? ''}
            onChange={setText('registrationNumber')}
            className={fieldInputClassName}
          />
        </Field>
        <Field label="Contact email">
          <input
            type="email"
            value={values.contactEmail ?? ''}
            onChange={setText('contactEmail')}
            className={fieldInputClassName}
          />
        </Field>
        <Field label="Contact phone">
          <input
            value={values.contactPhone ?? ''}
            onChange={setText('contactPhone')}
            className={fieldInputClassName}
          />
        </Field>
      </div>
      <Field label="Website">
        <input
          type="url"
          value={values.website ?? ''}
          onChange={setText('website')}
          className={fieldInputClassName}
          placeholder="https://"
        />
      </Field>
      <Field label="Notes">
        <textarea
          value={values.notes ?? ''}
          onChange={setText('notes')}
          rows={3}
          className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
        />
      </Field>
    </DrawerForm>
  )
}
