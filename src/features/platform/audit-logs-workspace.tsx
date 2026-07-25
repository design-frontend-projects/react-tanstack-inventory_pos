'use client'

import * as React from 'react'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import {
  FilterBar,
  FilterSearch,
  FilterSelect,
} from '#/components/data/filter-bar'
import {
  WorkspaceEmptyState,
  WorkspacePage,
} from '#/components/layout/workspace-page'
import { DrawerForm } from '#/components/forms/drawer-form'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import { usePlatAuditLog } from '#/features/platform/use-plat-insight'
import type { PlatAuditLogRow } from '#/features/platform/use-plat-insight'

const ACTION_PREFIXES = [
  { value: 'platform.', label: 'Platform administration' },
  { value: 'finance.', label: 'Finance' },
  { value: 'purchase.', label: 'Purchasing' },
  { value: 'hr.', label: 'HR' },
  { value: 'subscription.', label: 'Subscriptions' },
  { value: 'user.', label: 'Users' },
]

export function PlatformAuditLogsWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const [search, setSearch] = React.useState('')
  const [actionPrefix, setActionPrefix] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [detail, setDetail] = React.useState<PlatAuditLogRow | null>(null)

  const auditQuery = usePlatAuditLog({
    search: search.trim() || undefined,
    actionPrefix: actionPrefix || undefined,
    page,
    pageSize: 50,
  })

  if (!canPlatform('platform.audit_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view audit logs."
      />
    )
  }

  const payload = auditQuery.data

  const columns: Array<DataTableColumn<PlatAuditLogRow>> = [
    {
      id: 'time',
      header: 'Time',
      alwaysVisible: true,
      cell: (row) => (
        <span className="whitespace-nowrap text-xs tabular-nums">
          {new Date(row.createdAt).toLocaleString()}
        </span>
      ),
      sortValue: (row) => row.createdAt,
      exportValue: (row) => row.createdAt,
    },
    {
      id: 'action',
      header: 'Action',
      cell: (row) => (
        <code className="text-xs">{row.actionKey}</code>
      ),
      sortValue: (row) => row.actionKey,
      exportValue: (row) => row.actionKey,
    },
    {
      id: 'entity',
      header: 'Entity',
      cell: (row) => row.entityType,
      sortValue: (row) => row.entityType,
      exportValue: (row) => row.entityType,
    },
    {
      id: 'tenant',
      header: 'Tenant',
      cell: (row) => row.tenantName ?? '—',
      sortValue: (row) => row.tenantName ?? '',
      exportValue: (row) => row.tenantName ?? '',
    },
    {
      id: 'actor',
      header: 'Actor',
      cell: (row) => (
        <span className="truncate text-sm">{row.actorEmail}</span>
      ),
      sortValue: (row) => row.actorEmail,
      exportValue: (row) => row.actorEmail,
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Insight"
      title="Audit Logs"
      description="Every audited action across the platform and all tenants — click a row for the old/new value diff."
      metrics={[
        {
          label: 'Entries',
          value: String(payload?.total ?? '—'),
          hint: 'Matching current filters',
          tone: 'red',
        },
        {
          label: 'Scope',
          value:
            ACTION_PREFIXES.find((prefix) => prefix.value === actionPrefix)
              ?.label ?? 'All modules',
          hint: 'Module filter',
          tone: 'accent',
        },
        {
          label: 'Page',
          value: String(payload?.page ?? 1),
          hint: '50 per page',
          tone: 'neutral',
        },
      ]}
    >
      <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <FilterBar>
          <FilterSelect
            label="Module"
            value={actionPrefix}
            onChange={(value) => {
              setActionPrefix(value)
              setPage(1)
            }}
            allLabel="All modules"
            options={ACTION_PREFIXES}
          />
          <FilterSearch
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search action, actor, entity…"
          />
        </FilterBar>

        <DataTable
          columns={columns}
          rows={payload?.rows ?? []}
          rowKey={(row) => row.id}
          isLoading={auditQuery.isPending}
          isError={auditQuery.isError}
          errorMessage="Audit logs could not be loaded."
          emptyTitle="No audit entries"
          emptyDescription="Audited actions will appear here as they happen."
          exportFileName="platform-audit-logs"
          onRowClick={setDetail}
          pagination={{
            mode: 'server',
            page: payload?.page ?? 1,
            pageSize: payload?.pageSize ?? 50,
            total: payload?.total ?? 0,
            onPageChange: setPage,
          }}
        />
      </div>

      <DrawerForm
        open={detail !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetail(null)
          }
        }}
        title={detail?.actionKey ?? ''}
        description={
          detail
            ? `${detail.actorEmail} · ${new Date(detail.createdAt).toLocaleString()}`
            : undefined
        }
        submitLabel="Close"
        onSubmit={() => setDetail(null)}
        className="sm:max-w-xl"
      >
        {detail ? (
          <>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="ops-panel-label">Entity</p>
                <p>{detail.entityType}</p>
              </div>
              <div>
                <p className="ops-panel-label">Entity ID</p>
                <p className="truncate text-xs">{detail.entityId ?? '—'}</p>
              </div>
              <div>
                <p className="ops-panel-label">Tenant</p>
                <p>{detail.tenantName ?? 'Platform-level'}</p>
              </div>
              <div>
                <p className="ops-panel-label">IP</p>
                <p>{detail.ipAddress ?? 'not tracked'}</p>
              </div>
            </div>
            <div>
              <p className="ops-panel-label mb-1">Old values</p>
              <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-muted/40 p-3 text-xs">
                {detail.oldValues
                  ? JSON.stringify(detail.oldValues, null, 2)
                  : '—'}
              </pre>
            </div>
            <div>
              <p className="ops-panel-label mb-1">New values</p>
              <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-muted/40 p-3 text-xs">
                {detail.newValues
                  ? JSON.stringify(detail.newValues, null, 2)
                  : '—'}
              </pre>
            </div>
          </>
        ) : null}
      </DrawerForm>
    </WorkspacePage>
  )
}
