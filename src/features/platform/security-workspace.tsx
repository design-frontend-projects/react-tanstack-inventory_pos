'use client'

import * as React from 'react'
import { KeyRound, Plus, ShieldAlert } from 'lucide-react'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import {
  FilterBar,
  FilterSearch,
  FilterSelect,
} from '#/components/data/filter-bar'
import { StatusChip } from '#/components/board/status-chip'
import {
  WorkspaceEmptyState,
  WorkspacePage,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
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
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatApiKeys,
  usePlatIpRules,
  usePlatLoginEvents,
  usePlatSecurityEvents,
  usePlatSecurityMutations,
} from '#/features/platform/use-plat-insight'
import type { PlatLoginEventRow } from '#/features/platform/use-plat-insight'

export function PlatformSecurityWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const mutations = usePlatSecurityMutations()

  const [loginSearch, setLoginSearch] = React.useState('')
  const [loginType, setLoginType] = React.useState('')
  const [loginPage, setLoginPage] = React.useState(1)
  const loginQuery = usePlatLoginEvents({
    search: loginSearch.trim() || undefined,
    eventType:
      loginType === ''
        ? undefined
        : (loginType as
            | 'sign_in'
            | 'sign_out'
            | 'failed'
            | 'password_reset'
            | 'forced_logout'),
    page: loginPage,
    pageSize: 25,
  })

  const ipRulesQuery = usePlatIpRules()
  const apiKeysQuery = usePlatApiKeys()
  const [eventsPage, setEventsPage] = React.useState(1)
  const [includeResolved, setIncludeResolved] = React.useState(false)
  const eventsQuery = usePlatSecurityEvents({
    includeResolved,
    page: eventsPage,
    pageSize: 25,
  })

  const [ipRuleOpen, setIpRuleOpen] = React.useState(false)
  const [ipRuleForm, setIpRuleForm] = React.useState({
    type: 'block' as 'allow' | 'block',
    cidr: '',
    reason: '',
  })
  const [apiKeyOpen, setApiKeyOpen] = React.useState(false)
  const [apiKeyName, setApiKeyName] = React.useState('')

  if (!canPlatform('platform.security_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view the security center."
      />
    )
  }

  const canManage = canPlatform('platform.security_manage')
  const canManageKeys = canPlatform('platform.api_key_manage')

  const loginColumns: Array<DataTableColumn<PlatLoginEventRow>> = [
    {
      id: 'email',
      header: 'Account',
      cell: (row) => row.email,
      sortValue: (row) => row.email,
      exportValue: (row) => row.email,
    },
    {
      id: 'event',
      header: 'Event',
      cell: (row) => (
        <StatusChip
          tone={
            row.eventType === 'sign_in'
              ? 'success'
              : row.eventType === 'failed'
                ? 'danger'
                : 'neutral'
          }
        >
          {row.eventType.replaceAll('_', ' ')}
        </StatusChip>
      ),
      sortValue: (row) => row.eventType,
      exportValue: (row) => row.eventType,
    },
    {
      id: 'device',
      header: 'Device',
      cell: (row) => (
        <span className="line-clamp-1 max-w-80 text-xs text-muted-foreground">
          {row.userAgent ?? '—'}
        </span>
      ),
      exportValue: (row) => row.userAgent ?? '',
    },
    {
      id: 'ip',
      header: 'IP',
      cell: (row) => row.ipAddress ?? 'not tracked',
      exportValue: (row) => row.ipAddress ?? '',
    },
    {
      id: 'time',
      header: 'Time',
      cell: (row) => new Date(row.createdAt).toLocaleString(),
      sortValue: (row) => row.createdAt,
      exportValue: (row) => row.createdAt,
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Insight"
      title="Security"
      description="Login history, IP restrictions, API keys, and security events."
      metrics={[
        {
          label: 'Login events',
          value: String(loginQuery.data?.total ?? '—'),
          hint: 'Recorded sign-ins/outs',
          tone: 'red',
        },
        {
          label: 'IP rules',
          value: String(ipRulesQuery.data?.length ?? '—'),
          hint: 'Allow/block entries',
          tone: 'neutral',
        },
        {
          label: 'Open events',
          value: String(eventsQuery.data?.total ?? '—'),
          hint: includeResolved ? 'Including resolved' : 'Unresolved',
          tone: 'accent',
        },
      ]}
    >
      <Tabs defaultValue="logins">
        <TabsList>
          <TabsTrigger value="logins">Login history</TabsTrigger>
          <TabsTrigger value="ip">IP restrictions</TabsTrigger>
          <TabsTrigger value="keys">API keys</TabsTrigger>
          <TabsTrigger value="events">Security events</TabsTrigger>
        </TabsList>

        <TabsContent value="logins" className="mt-4">
          <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
            <FilterBar>
              <FilterSelect
                label="Event type"
                value={loginType}
                onChange={(value) => {
                  setLoginType(value)
                  setLoginPage(1)
                }}
                allLabel="All events"
                options={[
                  { value: 'sign_in', label: 'Sign in' },
                  { value: 'sign_out', label: 'Sign out' },
                  { value: 'forced_logout', label: 'Forced logout' },
                ]}
              />
              <FilterSearch
                value={loginSearch}
                onChange={(value) => {
                  setLoginSearch(value)
                  setLoginPage(1)
                }}
                placeholder="Search email…"
              />
            </FilterBar>
            <DataTable
              columns={loginColumns}
              rows={loginQuery.data?.rows ?? []}
              rowKey={(row) => row.id}
              isLoading={loginQuery.isPending}
              isError={loginQuery.isError}
              emptyTitle="No login events"
              emptyDescription="Sign-ins are recorded from the app going forward."
              exportFileName="platform-login-history"
              pagination={{
                mode: 'server',
                page: loginQuery.data?.page ?? 1,
                pageSize: loginQuery.data?.pageSize ?? 25,
                total: loginQuery.data?.total ?? 0,
                onPageChange: setLoginPage,
              }}
            />
          </div>
        </TabsContent>

        <TabsContent value="ip" className="mt-4">
          <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
            {canManage ? (
              <div>
                <Button size="sm" onClick={() => setIpRuleOpen(true)}>
                  <Plus className="size-4" /> Add IP rule
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">
                  Rules are enforced on platform sign-in once
                  security.enforce_ip_rules is enabled in Global Settings and a
                  proxy provides client IPs.
                </p>
              </div>
            ) : null}
            {(ipRulesQuery.data ?? []).length === 0 ? (
              <WorkspaceEmptyState
                title="No IP rules"
                description="Allow or block CIDR ranges for platform access."
              />
            ) : (
              <div className="flex flex-col gap-2">
                {(ipRulesQuery.data ?? []).map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3"
                  >
                    <div className="flex items-center gap-2">
                      <StatusChip
                        tone={rule.type === 'block' ? 'danger' : 'success'}
                        dot
                      >
                        {rule.type}
                      </StatusChip>
                      <code className="text-sm">{rule.cidr}</code>
                      {rule.reason ? (
                        <span className="text-xs text-muted-foreground">
                          {rule.reason}
                        </span>
                      ) : null}
                    </div>
                    {canManage ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        disabled={mutations.deleteIpRule.isPending}
                        onClick={() =>
                          mutations.deleteIpRule.mutate(
                            { ruleId: rule.id },
                            {
                              onSuccess: () => notifySuccess('IP rule removed.'),
                              onError: (error) =>
                                notifyError(getErrorMessage(error)),
                            },
                          )
                        }
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="keys" className="mt-4">
          <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
            {canManageKeys ? (
              <div>
                <Button size="sm" onClick={() => setApiKeyOpen(true)}>
                  <KeyRound className="size-4" /> Create API key
                </Button>
              </div>
            ) : null}
            {(apiKeysQuery.data ?? []).length === 0 ? (
              <WorkspaceEmptyState
                title="No API keys"
                description="Keys are stored as hashes; the plaintext is shown once at creation."
              />
            ) : (
              <div className="flex flex-col gap-2">
                {(apiKeysQuery.data ?? []).map((key) => (
                  <div
                    key={key.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {key.name}{' '}
                        <code className="text-xs text-muted-foreground">
                          {key.prefix}.…
                        </code>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Created {new Date(key.createdAt).toLocaleDateString()}
                        {key.expiresAt
                          ? ` · expires ${new Date(key.expiresAt).toLocaleDateString()}`
                          : ''}
                        {key.lastUsedAt
                          ? ` · last used ${new Date(key.lastUsedAt).toLocaleDateString()}`
                          : ' · never used'}
                      </p>
                    </div>
                    {key.revokedAt ? (
                      <StatusChip tone="danger">revoked</StatusChip>
                    ) : canManageKeys ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        disabled={mutations.revokeApiKey.isPending}
                        onClick={() =>
                          mutations.revokeApiKey.mutate(
                            { apiKeyId: key.id },
                            {
                              onSuccess: () => notifySuccess('API key revoked.'),
                              onError: (error) =>
                                notifyError(getErrorMessage(error)),
                            },
                          )
                        }
                      >
                        Revoke
                      </Button>
                    ) : (
                      <StatusChip tone="success">active</StatusChip>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="events" className="mt-4">
          <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={includeResolved}
                onChange={(event) => {
                  setIncludeResolved(event.target.checked)
                  setEventsPage(1)
                }}
              />
              Include resolved events
            </label>
            {(eventsQuery.data?.rows ?? []).length === 0 ? (
              <WorkspaceEmptyState
                title="No security events"
                description="Sensitive platform actions (impersonation, suspensions, key changes) generate events here."
              />
            ) : (
              <div className="flex flex-col gap-2">
                {(eventsQuery.data?.rows ?? []).map((event) => (
                  <div
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <ShieldAlert className="size-4 text-muted-foreground" />
                        <p className="text-sm font-medium">{event.title}</p>
                        <StatusChip
                          tone={
                            event.severity === 'critical'
                              ? 'danger'
                              : event.severity === 'warning'
                                ? 'warning'
                                : 'neutral'
                          }
                          dot
                        >
                          {event.severity}
                        </StatusChip>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {event.category}
                        {event.tenantName ? ` · ${event.tenantName}` : ''} ·{' '}
                        {new Date(event.createdAt).toLocaleString()}
                        {event.resolvedAt ? ' · resolved' : ''}
                      </p>
                    </div>
                    {canManage && !event.resolvedAt ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={mutations.resolveEvent.isPending}
                        onClick={() =>
                          mutations.resolveEvent.mutate(
                            { eventId: event.id },
                            {
                              onSuccess: () => notifySuccess('Event resolved.'),
                              onError: (error) =>
                                notifyError(getErrorMessage(error)),
                            },
                          )
                        }
                      >
                        Resolve
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <DrawerForm
        open={ipRuleOpen}
        onOpenChange={setIpRuleOpen}
        title="Add IP rule"
        description="Allow or block an IPv4 address or CIDR range."
        submitLabel="Add rule"
        isPending={mutations.createIpRule.isPending}
        onSubmit={() =>
          mutations.createIpRule.mutate(
            {
              type: ipRuleForm.type,
              cidr: ipRuleForm.cidr.trim(),
              reason: ipRuleForm.reason.trim() || null,
            },
            {
              onSuccess: () => {
                notifySuccess('IP rule added.')
                setIpRuleOpen(false)
                setIpRuleForm({ type: 'block', cidr: '', reason: '' })
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }
      >
        <Field label="Type" required>
          <select
            value={ipRuleForm.type}
            onChange={(event) =>
              setIpRuleForm({
                ...ipRuleForm,
                type: event.target.value as 'allow' | 'block',
              })
            }
            className={fieldInputClassName}
          >
            <option value="block">Block</option>
            <option value="allow">Allow</option>
          </select>
        </Field>
        <Field label="IP / CIDR" required hint="e.g. 203.0.113.0/24">
          <input
            required
            value={ipRuleForm.cidr}
            onChange={(event) =>
              setIpRuleForm({ ...ipRuleForm, cidr: event.target.value })
            }
            className={fieldInputClassName}
          />
        </Field>
        <Field label="Reason">
          <input
            value={ipRuleForm.reason}
            onChange={(event) =>
              setIpRuleForm({ ...ipRuleForm, reason: event.target.value })
            }
            className={fieldInputClassName}
          />
        </Field>
      </DrawerForm>

      <DrawerForm
        open={apiKeyOpen}
        onOpenChange={setApiKeyOpen}
        title="Create API key"
        description="The plaintext key is shown once — store it securely."
        submitLabel="Create key"
        isPending={mutations.createApiKey.isPending}
        onSubmit={() =>
          mutations.createApiKey.mutate(
            { name: apiKeyName.trim(), scopes: [] },
            {
              onSuccess: (result) => {
                notifyInfo('API key (copy now)', result.plaintextKey)
                setApiKeyOpen(false)
                setApiKeyName('')
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }
      >
        <Field label="Name" required>
          <input
            required
            value={apiKeyName}
            onChange={(event) => setApiKeyName(event.target.value)}
            className={fieldInputClassName}
            placeholder="Integration name"
          />
        </Field>
      </DrawerForm>
    </WorkspacePage>
  )
}
