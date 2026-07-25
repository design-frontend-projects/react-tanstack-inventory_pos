'use client'

import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { MoreHorizontal, Plus, UserRoundCog } from 'lucide-react'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import {
  FilterBar,
  FilterSearch,
  FilterTabs,
} from '#/components/data/filter-bar'
import { StatusChip } from '#/components/board/status-chip'
import type { StatusTone } from '#/components/board/status-chip'
import {
  WorkspaceEmptyState,
  WorkspacePage,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
import {
  getErrorMessage,
  notifyError,
  notifySuccess,
} from '#/lib/toast/toast-store'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatTenantMutations,
  usePlatTenants,
} from '#/features/platform/use-plat-tenants'
import type { PlatTenantRow } from '#/features/platform/use-plat-tenants'
import type { TenantLifecycleInput } from '#/features/platform/platform-validation'

const statusTone: Record<string, StatusTone> = {
  active: 'success',
  suspended: 'warning',
  archived: 'neutral',
}

const subscriptionTone: Record<string, StatusTone> = {
  active: 'success',
  trialing: 'info',
  past_due: 'warning',
  canceled: 'danger',
  expired: 'danger',
}

type PendingLifecycle = {
  tenant: PlatTenantRow
  action: TenantLifecycleInput['action']
}

const lifecycleCopy: Record<
  TenantLifecycleInput['action'],
  { title: string; description: string; destructive: boolean }
> = {
  suspend: {
    title: 'Suspend tenant',
    description:
      'Members of this workspace lose access until it is reactivated.',
    destructive: true,
  },
  activate: {
    title: 'Activate tenant',
    description: 'Restore full access for this workspace.',
    destructive: false,
  },
  archive: {
    title: 'Archive tenant',
    description:
      'The workspace is hidden and inaccessible, but its data is kept.',
    destructive: true,
  },
  restore: {
    title: 'Restore tenant',
    description: 'Bring this archived workspace back to active service.',
    destructive: false,
  },
  delete: {
    title: 'Delete tenant',
    description:
      'Soft-deletes the workspace. It disappears from every list and can only be recovered by an engineer.',
    destructive: true,
  },
}

export function PlatformTenantsWorkspace() {
  const navigate = useNavigate()
  const { canPlatform } = usePlatformAccess()
  const [statusTab, setStatusTab] = React.useState('all')
  const [search, setSearch] = React.useState('')
  const [debouncedSearch, setDebouncedSearch] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [pendingLifecycle, setPendingLifecycle] =
    React.useState<PendingLifecycle | null>(null)
  const mutations = usePlatTenantMutations()

  React.useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(handle)
  }, [search])

  const filters = React.useMemo(
    () => ({
      search: debouncedSearch.length > 0 ? debouncedSearch : undefined,
      status: statusTab as 'all' | 'active' | 'suspended' | 'archived',
      page,
      pageSize: 25,
      sortBy: 'createdAt' as const,
      sortDir: 'desc' as const,
    }),
    [debouncedSearch, statusTab, page],
  )
  const tenantsQuery = usePlatTenants(filters)
  const payload = tenantsQuery.data

  if (!canPlatform('platform.tenant_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view tenant management."
      />
    )
  }

  const runLifecycle = () => {
    if (!pendingLifecycle) {
      return
    }

    mutations.lifecycleAction.mutate(
      {
        tenantId: pendingLifecycle.tenant.id,
        action: pendingLifecycle.action,
        reason: null,
      },
      {
        onSuccess: () => {
          notifySuccess(
            `${lifecycleCopy[pendingLifecycle.action].title} — ${pendingLifecycle.tenant.name}`,
          )
          setPendingLifecycle(null)
        },
        onError: (error) => notifyError(getErrorMessage(error)),
      },
    )
  }

  const columns: Array<DataTableColumn<PlatTenantRow>> = [
    {
      id: 'name',
      header: 'Tenant',
      alwaysVisible: true,
      cell: (row) => (
        <div className="min-w-0">
          <Link
            to="/platform/tenants/$tenantId"
            params={{ tenantId: row.id }}
            className="font-medium text-foreground hover:text-primary"
          >
            {row.name}
          </Link>
          <p className="truncate text-xs text-muted-foreground">{row.slug}</p>
        </div>
      ),
      sortValue: (row) => row.name,
      exportValue: (row) => row.name,
    },
    {
      id: 'owner',
      header: 'Owner',
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm">{row.owner?.name ?? '—'}</p>
          <p className="truncate text-xs text-muted-foreground">
            {row.owner?.email ?? 'No owner attached'}
          </p>
        </div>
      ),
      sortValue: (row) => row.owner?.email ?? '',
      exportValue: (row) => row.owner?.email ?? '',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusChip tone={statusTone[row.status] ?? 'neutral'} dot>
          {row.status}
        </StatusChip>
      ),
      sortValue: (row) => row.status,
      exportValue: (row) => row.status,
    },
    {
      id: 'plan',
      header: 'Plan',
      cell: (row) =>
        row.subscription ? (
          <div className="flex flex-col gap-1">
            <span className="text-sm">{row.subscription.planName}</span>
            <StatusChip
              tone={subscriptionTone[row.subscription.status] ?? 'neutral'}
              className="w-fit"
            >
              {row.subscription.status}
            </StatusChip>
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">No plan</span>
        ),
      sortValue: (row) => row.subscription?.planName ?? '',
      exportValue: (row) => row.subscription?.planCode ?? '',
    },
    {
      id: 'members',
      header: 'Members',
      align: 'end',
      cell: (row) => (
        <span className="tabular-nums">{row.membersCount}</span>
      ),
      sortValue: (row) => row.membersCount,
      exportValue: (row) => row.membersCount,
    },
    {
      id: 'country',
      header: 'Country',
      defaultHidden: true,
      cell: (row) => row.country ?? '—',
      sortValue: (row) => row.country ?? '',
      exportValue: (row) => row.country ?? '',
    },
    {
      id: 'createdAt',
      header: 'Created',
      cell: (row) => new Date(row.createdAt).toLocaleDateString(),
      sortValue: (row) => row.createdAt,
      exportValue: (row) => row.createdAt.slice(0, 10),
    },
    {
      id: 'actions',
      header: '',
      alwaysVisible: true,
      align: 'end',
      cell: (row) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Tenant actions">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{row.name}</DropdownMenuLabel>
            <DropdownMenuItem
              onSelect={() =>
                void navigate({
                  to: '/platform/tenants/$tenantId',
                  params: { tenantId: row.id },
                })
              }
            >
              Open details
            </DropdownMenuItem>
            {canPlatform('platform.tenant_impersonate') &&
            row.status === 'active' ? (
              <DropdownMenuItem
                onSelect={() =>
                  mutations.startImpersonation.mutate(
                    { tenantId: row.id, reason: null },
                    {
                      onSuccess: () =>
                        notifySuccess(`Impersonating ${row.name}.`),
                      onError: (error) =>
                        notifyError(getErrorMessage(error)),
                    },
                  )
                }
              >
                <UserRoundCog className="size-4" /> Impersonate
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            {canPlatform('platform.tenant_suspend') ? (
              row.status === 'active' ? (
                <DropdownMenuItem
                  onSelect={() =>
                    setPendingLifecycle({ tenant: row, action: 'suspend' })
                  }
                >
                  Suspend
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onSelect={() =>
                    setPendingLifecycle({ tenant: row, action: 'activate' })
                  }
                >
                  Activate
                </DropdownMenuItem>
              )
            ) : null}
            {canPlatform('platform.tenant_archive') ? (
              row.status === 'archived' ? (
                <DropdownMenuItem
                  onSelect={() =>
                    setPendingLifecycle({ tenant: row, action: 'restore' })
                  }
                >
                  Restore
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onSelect={() =>
                    setPendingLifecycle({ tenant: row, action: 'archive' })
                  }
                >
                  Archive
                </DropdownMenuItem>
              )
            ) : null}
            {canPlatform('platform.tenant_delete') ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() =>
                    setPendingLifecycle({ tenant: row, action: 'delete' })
                  }
                >
                  Delete
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Platform Administration"
      title="Tenant Management"
      description="Every workspace on the platform: search, inspect, and control lifecycle, plans, and access."
      metrics={[
        {
          label: 'Tenants',
          value: String(payload?.total ?? '—'),
          hint: 'Matching current filters',
          tone: 'red',
        },
        {
          label: 'Page',
          value: `${payload?.page ?? 1}`,
          hint: `${payload?.pageSize ?? 25} per page`,
          tone: 'neutral',
        },
        {
          label: 'View',
          value: statusTab === 'all' ? 'All' : statusTab,
          hint: 'Lifecycle filter',
          tone: 'accent',
        },
      ]}
      actions={
        canPlatform('platform.tenant_create') ? (
          <Button asChild>
            <Link to="/platform/tenants/new">
              <Plus className="size-4" /> New tenant
            </Link>
          </Button>
        ) : undefined
      }
    >
      <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <FilterBar>
          <FilterTabs
            value={statusTab}
            onChange={(value) => {
              setStatusTab(value)
              setPage(1)
            }}
            tabs={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
              { value: 'archived', label: 'Archived' },
            ]}
          />
          <FilterSearch
            value={search}
            onChange={setSearch}
            placeholder="Search name, slug, or owner email…"
          />
        </FilterBar>

        <DataTable
          columns={columns}
          rows={payload?.rows ?? []}
          rowKey={(row) => row.id}
          isLoading={tenantsQuery.isPending}
          isError={tenantsQuery.isError}
          errorMessage="Tenants could not be loaded."
          emptyTitle="No tenants found"
          emptyDescription="No workspaces match the current filters."
          enableColumnVisibility
          exportFileName={
            canPlatform('platform.tenant_export') ? 'platform-tenants' : undefined
          }
          pagination={{
            mode: 'server',
            page: payload?.page ?? 1,
            pageSize: payload?.pageSize ?? 25,
            total: payload?.total ?? 0,
            onPageChange: setPage,
          }}
        />
      </div>

      <ConfirmDialog
        open={pendingLifecycle !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingLifecycle(null)
          }
        }}
        title={
          pendingLifecycle ? lifecycleCopy[pendingLifecycle.action].title : ''
        }
        description={
          pendingLifecycle
            ? `${pendingLifecycle.tenant.name} — ${lifecycleCopy[pendingLifecycle.action].description}`
            : undefined
        }
        tone={
          pendingLifecycle && lifecycleCopy[pendingLifecycle.action].destructive
            ? 'destructive'
            : 'default'
        }
        isPending={mutations.lifecycleAction.isPending}
        onConfirm={runLifecycle}
      />
    </WorkspacePage>
  )
}
