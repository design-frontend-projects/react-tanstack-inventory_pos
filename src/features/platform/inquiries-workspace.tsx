'use client'

import * as React from 'react'
import { MoreHorizontal, Plus } from 'lucide-react'
import { DataTable } from '#/components/data/data-table'
import type { DataTableColumn } from '#/components/data/data-table'
import {
  FilterBar,
  FilterSearch,
  FilterSelect,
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
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import {
  usePlatInquiries,
  usePlatInquiryMutations,
} from '#/features/platform/use-plat-engagement'
import type { PlatInquiryRow } from '#/features/platform/use-plat-engagement'

const inquiryStatusTone: Record<string, StatusTone> = {
  new: 'info',
  in_review: 'primary',
  qualified: 'success',
  converted: 'success',
  closed: 'neutral',
  spam: 'danger',
}

const INQUIRY_TYPES = [
  'sales',
  'demo',
  'support',
  'feature_request',
  'partnership',
  'contact',
  'reseller',
  'consultation',
] as const

export function PlatformInquiriesWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const mutations = usePlatInquiryMutations()
  const [statusTab, setStatusTab] = React.useState('all')
  const [typeFilter, setTypeFilter] = React.useState('')
  const [search, setSearch] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [createForm, setCreateForm] = React.useState({
    type: 'sales' as (typeof INQUIRY_TYPES)[number],
    name: '',
    email: '',
    company: '',
    country: '',
    message: '',
  })
  const [viewInquiry, setViewInquiry] = React.useState<PlatInquiryRow | null>(
    null,
  )

  const inquiriesQuery = usePlatInquiries({
    search: search.trim() || undefined,
    status: statusTab as
      | 'all'
      | 'new'
      | 'in_review'
      | 'qualified'
      | 'converted'
      | 'closed'
      | 'spam',
    type:
      typeFilter === ''
        ? undefined
        : (typeFilter as (typeof INQUIRY_TYPES)[number]),
    page,
    pageSize: 25,
  })

  if (!canPlatform('platform.inquiry_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view the inquiry center."
      />
    )
  }

  const canManage = canPlatform('platform.inquiry_manage')
  const payload = inquiriesQuery.data

  const setStatus = (
    inquiry: PlatInquiryRow,
    status: 'in_review' | 'qualified' | 'closed' | 'spam',
  ) =>
    mutations.updateInquiry.mutate(
      { inquiryId: inquiry.id, status },
      {
        onSuccess: () => notifySuccess(`Inquiry marked ${status.replaceAll('_', ' ')}.`),
        onError: (error) => notifyError(getErrorMessage(error)),
      },
    )

  const convert = (inquiry: PlatInquiryRow, target: 'tenant' | 'support_ticket') =>
    mutations.convertInquiry.mutate(
      { inquiryId: inquiry.id, target },
      {
        onSuccess: () =>
          notifySuccess(
            target === 'tenant'
              ? 'Inquiry converted into a tenant workspace.'
              : 'Inquiry converted into a support ticket.',
          ),
        onError: (error) => notifyError(getErrorMessage(error)),
      },
    )

  const columns: Array<DataTableColumn<PlatInquiryRow>> = [
    {
      id: 'contact',
      header: 'Contact',
      alwaysVisible: true,
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{row.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {row.email}
            {row.company ? ` · ${row.company}` : ''}
          </p>
        </div>
      ),
      sortValue: (row) => row.email,
      exportValue: (row) => row.email,
    },
    {
      id: 'type',
      header: 'Type',
      cell: (row) => (
        <StatusChip tone="info">{row.type.replaceAll('_', ' ')}</StatusChip>
      ),
      sortValue: (row) => row.type,
      exportValue: (row) => row.type,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusChip tone={inquiryStatusTone[row.status] ?? 'neutral'} dot>
          {row.status.replaceAll('_', ' ')}
        </StatusChip>
      ),
      sortValue: (row) => row.status,
      exportValue: (row) => row.status,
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
      id: 'created',
      header: 'Received',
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
            <Button variant="ghost" size="icon" aria-label="Inquiry actions">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{row.name}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => setViewInquiry(row)}>
              View message
            </DropdownMenuItem>
            {canManage && row.status !== 'converted' ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setStatus(row, 'in_review')}>
                  Mark in review
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setStatus(row, 'qualified')}>
                  Mark qualified
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => convert(row, 'tenant')}>
                  Convert → Tenant
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => convert(row, 'support_ticket')}
                >
                  Convert → Support ticket
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setStatus(row, 'closed')}>
                  Close
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setStatus(row, 'spam')}
                >
                  Mark spam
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
      eyebrow="Engagement"
      title="Inquiry Center"
      description="Sales, demo, partnership, and contact inquiries — qualify them and convert into tenants or tickets."
      metrics={[
        {
          label: 'Inquiries',
          value: String(payload?.total ?? '—'),
          hint: 'Matching current filters',
          tone: 'red',
        },
        {
          label: 'View',
          value: statusTab === 'all' ? 'All' : statusTab.replaceAll('_', ' '),
          hint: 'Status filter',
          tone: 'accent',
        },
        {
          label: 'Page',
          value: String(payload?.page ?? 1),
          hint: `${payload?.pageSize ?? 25} per page`,
          tone: 'neutral',
        },
      ]}
      actions={
        canManage ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> Log inquiry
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
              { value: 'new', label: 'New' },
              { value: 'in_review', label: 'In review' },
              { value: 'qualified', label: 'Qualified' },
              { value: 'converted', label: 'Converted' },
              { value: 'closed', label: 'Closed' },
            ]}
          />
          <FilterSelect
            label="Type"
            value={typeFilter}
            onChange={setTypeFilter}
            allLabel="All types"
            options={INQUIRY_TYPES.map((type) => ({
              value: type,
              label: type.replaceAll('_', ' '),
            }))}
          />
          <FilterSearch
            value={search}
            onChange={setSearch}
            placeholder="Search name, email, company…"
          />
        </FilterBar>

        <DataTable
          columns={columns}
          rows={payload?.rows ?? []}
          rowKey={(row) => row.id}
          isLoading={inquiriesQuery.isPending}
          isError={inquiriesQuery.isError}
          errorMessage="Inquiries could not be loaded."
          emptyTitle="No inquiries"
          emptyDescription="Incoming inquiries will appear here."
          exportFileName="platform-inquiries"
          pagination={{
            mode: 'server',
            page: payload?.page ?? 1,
            pageSize: payload?.pageSize ?? 25,
            total: payload?.total ?? 0,
            onPageChange: setPage,
          }}
        />
      </div>

      <DrawerForm
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Log inquiry"
        description="Record an inquiry received outside the product (call, email, event)."
        submitLabel="Save inquiry"
        isPending={mutations.createInquiry.isPending}
        onSubmit={() =>
          mutations.createInquiry.mutate(
            {
              type: createForm.type,
              name: createForm.name.trim(),
              email: createForm.email.trim(),
              company: createForm.company.trim() || null,
              country: createForm.country.trim() || null,
              message: createForm.message.trim(),
              source: 'manual',
            },
            {
              onSuccess: () => {
                notifySuccess('Inquiry logged.')
                setCreateOpen(false)
                setCreateForm({
                  type: 'sales',
                  name: '',
                  email: '',
                  company: '',
                  country: '',
                  message: '',
                })
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type" required>
            <select
              value={createForm.type}
              onChange={(event) =>
                setCreateForm({
                  ...createForm,
                  type: event.target.value as (typeof INQUIRY_TYPES)[number],
                })
              }
              className={fieldInputClassName}
            >
              {INQUIRY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Name" required>
            <input
              required
              value={createForm.name}
              onChange={(event) =>
                setCreateForm({ ...createForm, name: event.target.value })
              }
              className={fieldInputClassName}
            />
          </Field>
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
          <Field label="Company">
            <input
              value={createForm.company}
              onChange={(event) =>
                setCreateForm({ ...createForm, company: event.target.value })
              }
              className={fieldInputClassName}
            />
          </Field>
          <Field label="Country">
            <input
              value={createForm.country}
              onChange={(event) =>
                setCreateForm({ ...createForm, country: event.target.value })
              }
              className={fieldInputClassName}
            />
          </Field>
        </div>
        <Field label="Message" required>
          <textarea
            required
            value={createForm.message}
            onChange={(event) =>
              setCreateForm({ ...createForm, message: event.target.value })
            }
            rows={4}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
          />
        </Field>
      </DrawerForm>

      <DrawerForm
        open={viewInquiry !== null}
        onOpenChange={(open) => {
          if (!open) {
            setViewInquiry(null)
          }
        }}
        title={viewInquiry ? `${viewInquiry.name} — ${viewInquiry.type}` : ''}
        description={viewInquiry?.email}
        submitLabel="Close"
        onSubmit={() => setViewInquiry(null)}
      >
        {viewInquiry ? (
          <>
            {viewInquiry.subject ? (
              <p className="font-medium">{viewInquiry.subject}</p>
            ) : null}
            <p className="whitespace-pre-wrap rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
              {viewInquiry.message}
            </p>
            {viewInquiry.notes ? (
              <p className="text-sm text-muted-foreground">
                Notes: {viewInquiry.notes}
              </p>
            ) : null}
            {viewInquiry.convertedEntityType ? (
              <p className="text-sm text-emerald-600">
                Converted into {viewInquiry.convertedEntityType.replaceAll('_', ' ')}.
              </p>
            ) : null}
          </>
        ) : null}
      </DrawerForm>
    </WorkspacePage>
  )
}
