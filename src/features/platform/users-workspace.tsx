'use client'

import * as React from 'react'
import { KeyRound, MoreHorizontal, Plus, ShieldOff } from 'lucide-react'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import { FilterBar, FilterSearch, FilterTabs } from '#/components/data/filter-bar'
import { StatusChip } from '#/components/board/status-chip'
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
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import {
  getErrorMessage,
  notifyError,
  notifyInfo,
  notifySuccess,
} from '#/lib/toast/toast-store'
import {
  PLATFORM_ASSIGNABLE_ROLE_CODES,
} from '#/features/platform/platform-validation'
import { PLATFORM_PERMISSION_CODES } from '#/features/auth/rbac-catalog'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatUserMutations,
  usePlatUserOverrides,
  usePlatUsers,
} from '#/features/platform/use-plat-users'
import type { PlatUserRow } from '#/features/platform/use-plat-users'

type RoleCodeOption = (typeof PLATFORM_ASSIGNABLE_ROLE_CODES)[number]

function roleLabel(code: string) {
  return code
    .replace('platform:', '')
    .replaceAll('_', ' ')
    .replace(/^\w/, (letter) => letter.toUpperCase())
}

export function PlatformUsersWorkspace() {
  const { canPlatform, platform } = usePlatformAccess()
  const [statusTab, setStatusTab] = React.useState('all')
  const [search, setSearch] = React.useState('')
  const mutations = usePlatUserMutations()

  const [createOpen, setCreateOpen] = React.useState(false)
  const [createForm, setCreateForm] = React.useState({
    email: '',
    firstName: '',
    lastName: '',
    roleCode: 'platform:support' as RoleCodeOption,
    notes: '',
  })
  const [overridesFor, setOverridesFor] = React.useState<PlatUserRow | null>(
    null,
  )
  const [pendingDelete, setPendingDelete] = React.useState<PlatUserRow | null>(
    null,
  )

  const usersQuery = usePlatUsers({
    search: search.trim() || undefined,
    status:
      statusTab === 'all'
        ? undefined
        : (statusTab as 'active' | 'suspended' | 'disabled'),
  })
  const overridesQuery = usePlatUserOverrides(overridesFor?.id ?? null)

  if (!canPlatform('platform.user_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view platform users."
      />
    )
  }

  const canManage = canPlatform('platform.user_manage')
  const users = usersQuery.data ?? []

  const columns: Array<DataTableColumn<PlatUserRow>> = [
    {
      id: 'user',
      header: 'User',
      alwaysVisible: true,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{row.name}</p>
          <p className="truncate text-xs text-muted-foreground">{row.email}</p>
        </div>
      ),
      sortValue: (row) => row.email,
      exportValue: (row) => row.email,
    },
    {
      id: 'role',
      header: 'Role',
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <span className="text-sm">{row.roleLabel}</span>
          {row.isOwner ? <StatusChip tone="primary">owner</StatusChip> : null}
        </div>
      ),
      sortValue: (row) => row.roleCode,
      exportValue: (row) => row.roleCode,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusChip
          tone={
            row.status === 'active'
              ? 'success'
              : row.status === 'suspended'
                ? 'warning'
                : 'neutral'
          }
          dot
        >
          {row.status}
        </StatusChip>
      ),
      sortValue: (row) => row.status,
      exportValue: (row) => row.status,
    },
    {
      id: 'lastSeen',
      header: 'Last seen',
      cell: (row) =>
        row.lastSeenAt ? new Date(row.lastSeenAt).toLocaleString() : '—',
      sortValue: (row) => row.lastSeenAt ?? '',
      exportValue: (row) => row.lastSeenAt ?? '',
    },
    {
      id: 'created',
      header: 'Added',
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
            <Button variant="ghost" size="icon" aria-label="User actions">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{row.email}</DropdownMenuLabel>
            {canManage ? (
              <>
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  Role
                </DropdownMenuLabel>
                {PLATFORM_ASSIGNABLE_ROLE_CODES.filter(
                  (code) =>
                    code !== 'platform:owner' || platform?.isOwner,
                ).map((code) => (
                  <DropdownMenuItem
                    key={code}
                    disabled={row.roleCode === code}
                    onSelect={() =>
                      mutations.updateUser.mutate(
                        { platUserId: row.id, roleCode: code },
                        {
                          onSuccess: () => notifySuccess('Role updated.'),
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }
                  >
                    {roleLabel(code)}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setOverridesFor(row)}>
                  Permission overrides
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    mutations.updateUser.mutate(
                      {
                        platUserId: row.id,
                        status:
                          row.status === 'active' ? 'suspended' : 'active',
                      },
                      {
                        onSuccess: () => notifySuccess('Status updated.'),
                        onError: (error) =>
                          notifyError(getErrorMessage(error)),
                      },
                    )
                  }
                >
                  {row.status === 'active' ? 'Suspend' : 'Activate'}
                </DropdownMenuItem>
              </>
            ) : null}
            {canPlatform('platform.user_reset_password') ? (
              <DropdownMenuItem
                onSelect={() =>
                  mutations.applyAction.mutate(
                    { platUserId: row.id, action: 'reset_password' },
                    {
                      onSuccess: (result) => {
                        if (result.temporaryPassword) {
                          notifyInfo(
                            'Temporary password (share securely)',
                            result.temporaryPassword,
                          )
                        }
                      },
                      onError: (error) => notifyError(getErrorMessage(error)),
                    },
                  )
                }
              >
                <KeyRound className="size-4" /> Reset password
              </DropdownMenuItem>
            ) : null}
            {canPlatform('platform.user_force_logout') ? (
              <DropdownMenuItem
                onSelect={() =>
                  mutations.applyAction.mutate(
                    { platUserId: row.id, action: 'force_logout' },
                    {
                      onSuccess: () =>
                        notifySuccess(
                          'Sessions revoked (takes effect at next token refresh).',
                        ),
                      onError: (error) => notifyError(getErrorMessage(error)),
                    },
                  )
                }
              >
                <ShieldOff className="size-4" /> Force logout
              </DropdownMenuItem>
            ) : null}
            {canManage ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setPendingDelete(row)}
                >
                  Remove platform access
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
      eyebrow="Administration"
      title="Platform Users"
      description="SaaS operator staff: roles, permission overrides, sessions, and account actions."
      metrics={[
        {
          label: 'Staff',
          value: String(users.length),
          hint: 'Platform accounts',
          tone: 'red',
        },
        {
          label: 'Active',
          value: String(users.filter((user) => user.status === 'active').length),
          hint: 'Can sign in now',
          tone: 'accent',
        },
        {
          label: 'Owners',
          value: String(users.filter((user) => user.isOwner).length),
          hint: 'Root platform owners',
          tone: 'neutral',
        },
      ]}
      actions={
        canManage ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> Add platform user
          </Button>
        ) : undefined
      }
    >
      <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <FilterBar>
          <FilterTabs
            value={statusTab}
            onChange={setStatusTab}
            tabs={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
              { value: 'disabled', label: 'Disabled' },
            ]}
          />
          <FilterSearch
            value={search}
            onChange={setSearch}
            placeholder="Search name or email…"
          />
        </FilterBar>

        <DataTable
          columns={columns}
          rows={users}
          rowKey={(row) => row.id}
          isLoading={usersQuery.isPending}
          isError={usersQuery.isError}
          errorMessage="Platform users could not be loaded."
          emptyTitle="No platform users"
          emptyDescription="Add your first staff member to delegate platform operations."
          exportFileName="platform-users"
        />
      </div>

      <DrawerForm
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Add platform user"
        description="If no account exists for this email, one is provisioned and a temporary password is shown once."
        submitLabel="Add user"
        isPending={mutations.createUser.isPending}
        onSubmit={() =>
          mutations.createUser.mutate(
            {
              email: createForm.email.trim(),
              firstName: createForm.firstName.trim() || null,
              lastName: createForm.lastName.trim() || null,
              roleCode: createForm.roleCode,
              notes: createForm.notes.trim() || null,
            },
            {
              onSuccess: (result) => {
                notifySuccess(`${result.user.email} added.`)
                if (result.temporaryPassword) {
                  notifyInfo(
                    'Temporary password (share securely)',
                    result.temporaryPassword,
                  )
                }
                setCreateOpen(false)
                setCreateForm({
                  email: '',
                  firstName: '',
                  lastName: '',
                  roleCode: 'platform:support',
                  notes: '',
                })
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }
      >
        <Field label="Email" required>
          <input
            type="email"
            required
            value={createForm.email}
            onChange={(event) =>
              setCreateForm({ ...createForm, email: event.target.value })
            }
            className={fieldInputClassName}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name">
            <input
              value={createForm.firstName}
              onChange={(event) =>
                setCreateForm({ ...createForm, firstName: event.target.value })
              }
              className={fieldInputClassName}
            />
          </Field>
          <Field label="Last name">
            <input
              value={createForm.lastName}
              onChange={(event) =>
                setCreateForm({ ...createForm, lastName: event.target.value })
              }
              className={fieldInputClassName}
            />
          </Field>
        </div>
        <Field label="Role" required>
          <select
            value={createForm.roleCode}
            onChange={(event) =>
              setCreateForm({
                ...createForm,
                roleCode: event.target.value as RoleCodeOption,
              })
            }
            className={fieldInputClassName}
          >
            {PLATFORM_ASSIGNABLE_ROLE_CODES.filter(
              (code) => code !== 'platform:owner' || platform?.isOwner,
            ).map((code) => (
              <option key={code} value={code}>
                {roleLabel(code)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Notes">
          <textarea
            value={createForm.notes}
            onChange={(event) =>
              setCreateForm({ ...createForm, notes: event.target.value })
            }
            rows={2}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
          />
        </Field>
      </DrawerForm>

      <DrawerForm
        open={overridesFor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setOverridesFor(null)
          }
        }}
        title={`Overrides: ${overridesFor?.name ?? ''}`}
        description="Grant or deny individual platform permissions on top of the role. 'Inherit' removes the override."
        submitLabel="Done"
        onSubmit={() => setOverridesFor(null)}
        className="sm:max-w-xl"
      >
        {overridesFor ? (
          <div className="flex flex-col gap-1.5">
            {PLATFORM_PERMISSION_CODES.map((code) => {
              const override = (overridesQuery.data ?? []).find(
                (entry) => entry.permissionCode === code,
              )
              const value =
                override === undefined
                  ? 'inherit'
                  : override.isAllowed
                    ? 'allow'
                    : 'deny'

              return (
                <div
                  key={code}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-1.5"
                >
                  <span className="truncate text-sm">{code}</span>
                  <select
                    aria-label={`${code} override`}
                    value={value}
                    disabled={!canManage || mutations.setOverride.isPending}
                    onChange={(event) =>
                      mutations.setOverride.mutate(
                        {
                          platUserId: overridesFor.id,
                          permissionCode: code,
                          isAllowed:
                            event.target.value === 'inherit'
                              ? null
                              : event.target.value === 'allow',
                        },
                        {
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }
                    className="h-8 rounded-lg border border-border bg-card px-2 text-xs"
                  >
                    <option value="inherit">Inherit</option>
                    <option value="allow">Allow</option>
                    <option value="deny">Deny</option>
                  </select>
                </div>
              )
            })}
          </div>
        ) : null}
      </DrawerForm>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDelete(null)
          }
        }}
        title="Remove platform access"
        description={
          pendingDelete
            ? `${pendingDelete.email} loses all platform administration access. Their account and any tenant memberships are unaffected.`
            : undefined
        }
        tone="destructive"
        isPending={mutations.applyAction.isPending}
        onConfirm={() => {
          if (!pendingDelete) {
            return
          }
          mutations.applyAction.mutate(
            { platUserId: pendingDelete.id, action: 'delete' },
            {
              onSuccess: () => {
                notifySuccess('Platform access removed.')
                setPendingDelete(null)
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }}
      />
    </WorkspacePage>
  )
}
