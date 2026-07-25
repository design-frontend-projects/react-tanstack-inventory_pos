'use client'

import * as React from 'react'
import { Plus } from 'lucide-react'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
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
  usePlatKbArticles,
  usePlatSupportMutations,
  usePlatTicketDetail,
  usePlatTickets,
} from '#/features/platform/use-plat-engagement'
import type {
  PlatKbArticleRow,
  PlatTicketRow,
} from '#/features/platform/use-plat-engagement'
import { usePlatUsers } from '#/features/platform/use-plat-users'

const ticketStatusTone: Record<string, StatusTone> = {
  open: 'info',
  in_progress: 'primary',
  pending_customer: 'warning',
  escalated: 'danger',
  resolved: 'success',
  closed: 'neutral',
}

const priorityTone: Record<string, StatusTone> = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
}

export function PlatformSupportWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const mutations = usePlatSupportMutations()
  const [statusTab, setStatusTab] = React.useState('all')
  const [priorityFilter, setPriorityFilter] = React.useState('')
  const [search, setSearch] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [openTicketId, setOpenTicketId] = React.useState<string | null>(null)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [createForm, setCreateForm] = React.useState({
    subject: '',
    description: '',
    requesterEmail: '',
    type: 'question' as 'question' | 'incident' | 'problem' | 'feature_request' | 'billing',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
  })
  const [replyBody, setReplyBody] = React.useState('')
  const [replyInternal, setReplyInternal] = React.useState(false)
  const [articleEditor, setArticleEditor] = React.useState<{
    articleId: string | null
    slug: string
    title: string
    body: string
    category: string
    status: 'draft' | 'published' | 'archived'
  } | null>(null)

  const ticketsQuery = usePlatTickets({
    search: search.trim() || undefined,
    status: statusTab as
      | 'all'
      | 'open'
      | 'in_progress'
      | 'pending_customer'
      | 'escalated'
      | 'resolved'
      | 'closed',
    priority:
      priorityFilter === ''
        ? undefined
        : (priorityFilter as 'low' | 'medium' | 'high' | 'urgent'),
    page,
    pageSize: 25,
  })
  const detailQuery = usePlatTicketDetail(openTicketId)
  const kbQuery = usePlatKbArticles()
  const staffQuery = usePlatUsers({})

  if (!canPlatform('platform.support_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view the support center."
      />
    )
  }

  const canManage = canPlatform('platform.support_manage')
  const payload = ticketsQuery.data
  const detail = detailQuery.data

  const columns: Array<DataTableColumn<PlatTicketRow>> = [
    {
      id: 'number',
      header: 'Ticket',
      alwaysVisible: true,
      cell: (row) => (
        <div className="min-w-0">
          <p className="text-sm font-medium">{row.number}</p>
          <p className="truncate text-xs text-muted-foreground">
            {row.subject}
          </p>
        </div>
      ),
      sortValue: (row) => row.number,
      exportValue: (row) => row.number,
    },
    {
      id: 'requester',
      header: 'Requester',
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm">
            {row.requesterName ?? row.tenantName ?? '—'}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {row.requesterEmail ?? ''}
          </p>
        </div>
      ),
      sortValue: (row) => row.requesterEmail ?? '',
      exportValue: (row) => row.requesterEmail ?? '',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusChip tone={ticketStatusTone[row.status] ?? 'neutral'} dot>
          {row.status.replaceAll('_', ' ')}
        </StatusChip>
      ),
      sortValue: (row) => row.status,
      exportValue: (row) => row.status,
    },
    {
      id: 'priority',
      header: 'Priority',
      cell: (row) => (
        <StatusChip tone={priorityTone[row.priority] ?? 'neutral'}>
          {row.priority}
        </StatusChip>
      ),
      sortValue: (row) => row.priority,
      exportValue: (row) => row.priority,
    },
    {
      id: 'assignee',
      header: 'Agent',
      cell: (row) => row.assigneeName ?? '—',
      sortValue: (row) => row.assigneeName ?? '',
      exportValue: (row) => row.assigneeName ?? '',
    },
    {
      id: 'messages',
      header: 'Replies',
      align: 'end',
      cell: (row) => <span className="tabular-nums">{row.messageCount}</span>,
      sortValue: (row) => row.messageCount,
      exportValue: (row) => row.messageCount,
    },
    {
      id: 'created',
      header: 'Created',
      cell: (row) => new Date(row.createdAt).toLocaleDateString(),
      sortValue: (row) => row.createdAt,
      exportValue: (row) => row.createdAt.slice(0, 10),
    },
  ]

  return (
    <WorkspacePage
      eyebrow="Engagement"
      title="Support Center"
      description="Tickets, replies, internal notes, assignments, escalations, and the knowledge base."
      metrics={[
        {
          label: 'Tickets',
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
          label: 'KB articles',
          value: String(kbQuery.data?.length ?? '—'),
          hint: 'Knowledge base',
          tone: 'neutral',
        },
      ]}
      actions={
        canManage ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> New ticket
          </Button>
        ) : undefined
      }
    >
      <Tabs defaultValue="tickets">
        <TabsList>
          <TabsTrigger value="tickets">Tickets</TabsTrigger>
          <TabsTrigger value="kb">Knowledge Base</TabsTrigger>
        </TabsList>

        <TabsContent value="tickets" className="mt-4">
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
                  { value: 'open', label: 'Open' },
                  { value: 'in_progress', label: 'In progress' },
                  { value: 'escalated', label: 'Escalated' },
                  { value: 'resolved', label: 'Resolved' },
                  { value: 'closed', label: 'Closed' },
                ]}
              />
              <FilterSelect
                label="Priority"
                value={priorityFilter}
                onChange={setPriorityFilter}
                allLabel="Any priority"
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
              />
              <FilterSearch
                value={search}
                onChange={setSearch}
                placeholder="Search number, subject, requester…"
              />
            </FilterBar>

            <DataTable
              columns={columns}
              rows={payload?.rows ?? []}
              rowKey={(row) => row.id}
              isLoading={ticketsQuery.isPending}
              isError={ticketsQuery.isError}
              errorMessage="Tickets could not be loaded."
              emptyTitle="No tickets"
              emptyDescription="No support tickets match the current filters."
              exportFileName="platform-tickets"
              onRowClick={(row) => {
                setReplyBody('')
                setOpenTicketId(row.id)
              }}
              pagination={{
                mode: 'server',
                page: payload?.page ?? 1,
                pageSize: payload?.pageSize ?? 25,
                total: payload?.total ?? 0,
                onPageChange: setPage,
              }}
            />
          </div>
        </TabsContent>

        <TabsContent value="kb" className="mt-4">
          <div className="ops-panel flex flex-col gap-4 rounded-2xl p-5 md:p-6">
            {canManage ? (
              <div>
                <Button
                  size="sm"
                  onClick={() =>
                    setArticleEditor({
                      articleId: null,
                      slug: '',
                      title: '',
                      body: '',
                      category: '',
                      status: 'draft',
                    })
                  }
                >
                  <Plus className="size-4" /> New article
                </Button>
              </div>
            ) : null}
            {(kbQuery.data ?? []).length === 0 ? (
              <WorkspaceEmptyState
                title="No articles"
                description="Knowledge base articles help agents answer faster."
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {(kbQuery.data ?? []).map((article: PlatKbArticleRow) => (
                  <article
                    key={article.id}
                    className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-medium">{article.title}</h3>
                      <StatusChip
                        tone={
                          article.status === 'published'
                            ? 'success'
                            : article.status === 'draft'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {article.status}
                      </StatusChip>
                    </div>
                    <p className="line-clamp-3 text-sm text-muted-foreground">
                      {article.body}
                    </p>
                    <div className="mt-auto flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {article.category ?? 'Uncategorized'} · {article.slug}
                      </span>
                      {canManage ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setArticleEditor({
                              articleId: article.id,
                              slug: article.slug,
                              title: article.title,
                              body: article.body,
                              category: article.category ?? '',
                              status: article.status,
                            })
                          }
                        >
                          Edit
                        </Button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <DrawerForm
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="New support ticket"
        description="Log a ticket on behalf of a customer or an internal report."
        submitLabel="Create ticket"
        isPending={mutations.createTicket.isPending}
        onSubmit={() =>
          mutations.createTicket.mutate(
            {
              subject: createForm.subject.trim(),
              description: createForm.description.trim(),
              requesterEmail: createForm.requesterEmail.trim() || null,
              type: createForm.type,
              priority: createForm.priority,
              tags: [],
            },
            {
              onSuccess: (ticket) => {
                notifySuccess(`Ticket ${ticket.number} created.`)
                setCreateOpen(false)
                setCreateForm({
                  subject: '',
                  description: '',
                  requesterEmail: '',
                  type: 'question',
                  priority: 'medium',
                })
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }
      >
        <Field label="Subject" required>
          <input
            required
            value={createForm.subject}
            onChange={(event) =>
              setCreateForm({ ...createForm, subject: event.target.value })
            }
            className={fieldInputClassName}
          />
        </Field>
        <Field label="Requester email">
          <input
            type="email"
            value={createForm.requesterEmail}
            onChange={(event) =>
              setCreateForm({
                ...createForm,
                requesterEmail: event.target.value,
              })
            }
            className={fieldInputClassName}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <select
              value={createForm.type}
              onChange={(event) =>
                setCreateForm({
                  ...createForm,
                  type: event.target.value as typeof createForm.type,
                })
              }
              className={fieldInputClassName}
            >
              <option value="question">Question</option>
              <option value="incident">Incident</option>
              <option value="problem">Problem</option>
              <option value="feature_request">Feature request</option>
              <option value="billing">Billing</option>
            </select>
          </Field>
          <Field label="Priority">
            <select
              value={createForm.priority}
              onChange={(event) =>
                setCreateForm({
                  ...createForm,
                  priority: event.target.value as typeof createForm.priority,
                })
              }
              className={fieldInputClassName}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </Field>
        </div>
        <Field label="Description" required>
          <textarea
            required
            value={createForm.description}
            onChange={(event) =>
              setCreateForm({ ...createForm, description: event.target.value })
            }
            rows={4}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
          />
        </Field>
      </DrawerForm>

      <DrawerForm
        open={openTicketId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setOpenTicketId(null)
          }
        }}
        title={detail ? `${detail.number} — ${detail.subject}` : 'Ticket'}
        description={
          detail
            ? `${detail.requesterName ?? detail.requesterEmail ?? 'Unknown requester'}${detail.tenantName ? ` · ${detail.tenantName}` : ''}`
            : undefined
        }
        submitLabel="Close"
        onSubmit={() => setOpenTicketId(null)}
        className="sm:max-w-2xl"
      >
        {detailQuery.isPending ? (
          <p className="text-sm text-muted-foreground">Loading ticket…</p>
        ) : detail ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone={ticketStatusTone[detail.status] ?? 'neutral'} dot>
                {detail.status.replaceAll('_', ' ')}
              </StatusChip>
              <StatusChip tone={priorityTone[detail.priority] ?? 'neutral'}>
                {detail.priority}
              </StatusChip>
              {canManage ? (
                <>
                  <select
                    aria-label="Ticket status"
                    value={detail.status}
                    onChange={(event) =>
                      mutations.updateTicket.mutate(
                        {
                          ticketId: detail.id,
                          status: event.target.value as
                            | 'open'
                            | 'in_progress'
                            | 'pending_customer'
                            | 'escalated'
                            | 'resolved'
                            | 'closed',
                        },
                        {
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }
                    className="h-8 rounded-lg border border-border bg-card px-2 text-xs"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="pending_customer">Pending customer</option>
                    <option value="escalated">Escalated</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                  <select
                    aria-label="Assign agent"
                    value={detail.assignedPlatUserId ?? ''}
                    onChange={(event) =>
                      mutations.updateTicket.mutate(
                        {
                          ticketId: detail.id,
                          assignedPlatUserId: event.target.value || null,
                        },
                        {
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }
                    className="h-8 rounded-lg border border-border bg-card px-2 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {(staffQuery.data ?? []).map((staff) => (
                      <option key={staff.id} value={staff.id}>
                        {staff.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : null}
            </div>

            <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
              {detail.description}
            </div>

            <div className="flex flex-col gap-2">
              {detail.messages.map((message) => (
                <div
                  key={message.id}
                  className={`rounded-lg border px-4 py-3 text-sm ${
                    message.isInternal
                      ? 'border-amber-300/60 bg-amber-500/10'
                      : message.authorType === 'platform'
                        ? 'border-primary/30 bg-primary/5'
                        : 'border-border bg-card'
                  }`}
                >
                  <p className="mb-1 text-xs text-muted-foreground">
                    {message.authorName ?? message.authorType}
                    {message.isInternal ? ' · internal note' : ''} ·{' '}
                    {new Date(message.createdAt).toLocaleString()}
                  </p>
                  <p className="whitespace-pre-wrap">{message.body}</p>
                </div>
              ))}
            </div>

            {canManage && detail.status !== 'closed' ? (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <textarea
                  value={replyBody}
                  onChange={(event) => setReplyBody(event.target.value)}
                  rows={3}
                  placeholder="Write a reply…"
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={replyInternal}
                      onChange={(event) =>
                        setReplyInternal(event.target.checked)
                      }
                    />
                    Internal note (not visible to the customer)
                  </label>
                  <Button
                    size="sm"
                    disabled={
                      replyBody.trim().length === 0 || mutations.reply.isPending
                    }
                    onClick={() =>
                      mutations.reply.mutate(
                        {
                          ticketId: detail.id,
                          body: replyBody.trim(),
                          isInternal: replyInternal,
                        },
                        {
                          onSuccess: () => {
                            setReplyBody('')
                            setReplyInternal(false)
                          },
                          onError: (error) =>
                            notifyError(getErrorMessage(error)),
                        },
                      )
                    }
                  >
                    {replyInternal ? 'Add note' : 'Send reply'}
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <WorkspaceEmptyState
            title="Ticket unavailable"
            description="This ticket could not be loaded."
          />
        )}
      </DrawerForm>

      <DrawerForm
        open={articleEditor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setArticleEditor(null)
          }
        }}
        title={articleEditor?.articleId ? 'Edit article' : 'New article'}
        description="Knowledge base article for support agents and customers."
        submitLabel="Save article"
        isPending={mutations.upsertArticle.isPending}
        onSubmit={() => {
          if (!articleEditor) {
            return
          }
          mutations.upsertArticle.mutate(
            {
              articleId: articleEditor.articleId,
              slug: articleEditor.slug.trim(),
              title: articleEditor.title.trim(),
              body: articleEditor.body.trim(),
              category: articleEditor.category.trim() || null,
              tags: [],
              status: articleEditor.status,
            },
            {
              onSuccess: () => {
                notifySuccess('Article saved.')
                setArticleEditor(null)
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }}
      >
        {articleEditor ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Title" required>
                <input
                  required
                  value={articleEditor.title}
                  onChange={(event) =>
                    setArticleEditor({
                      ...articleEditor,
                      title: event.target.value,
                    })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Slug" required>
                <input
                  required
                  value={articleEditor.slug}
                  onChange={(event) =>
                    setArticleEditor({
                      ...articleEditor,
                      slug: event.target.value,
                    })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Category">
                <input
                  value={articleEditor.category}
                  onChange={(event) =>
                    setArticleEditor({
                      ...articleEditor,
                      category: event.target.value,
                    })
                  }
                  className={fieldInputClassName}
                />
              </Field>
              <Field label="Status">
                <select
                  value={articleEditor.status}
                  onChange={(event) =>
                    setArticleEditor({
                      ...articleEditor,
                      status: event.target.value as
                        | 'draft'
                        | 'published'
                        | 'archived',
                    })
                  }
                  className={fieldInputClassName}
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </Field>
            </div>
            <Field label="Body" required>
              <textarea
                required
                value={articleEditor.body}
                onChange={(event) =>
                  setArticleEditor({
                    ...articleEditor,
                    body: event.target.value,
                  })
                }
                rows={10}
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
              />
            </Field>
          </>
        ) : null}
      </DrawerForm>
    </WorkspacePage>
  )
}
