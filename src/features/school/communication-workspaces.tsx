'use client'

import * as React from 'react'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import type { DataTableColumn } from '#/components/data/data-table'
import { StatCard } from '#/components/data/stat-card'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  Field,
  KpiRow,
  RecordDialog,
  SchoolCrudScreen,
  SchoolListScreen,
  SearchFilter,
  SelectFilter,
  StatusBadge,
  WorkspaceEmptyState,
  WorkspacePanel,
  errorMessage,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  nameById,
  selectClassName,
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import {
  useGuardians,
  useSchoolStaff,
  useStudents,
} from '#/features/school/use-school-people'
import {
  useCommunicationAnalytics,
  useMessageTemplates,
  useNotificationRules,
  useParentMessages,
  useSchoolAnnouncement,
  useSchoolAnnouncements,
  useSchoolCampaigns,
  useSchoolCommunicationMutations,
  useSchoolTickets,
  useTicketSummary,
} from '#/features/school/use-school-operations'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// Parent communication screens: the delivery log, the announcement board,
// templates, campaigns, support tickets, and the notification automation rules.

const VIEW = ['school.crm.view']
const SEND = ['school.crm.send']
const SETTINGS = ['school.settings.manage']

const CHANNEL_OPTIONS = [
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'in_app', label: 'In-app' },
]

const CATEGORY_OPTIONS = [
  { value: 'general', label: 'General' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'finance', label: 'Finance' },
  { value: 'academics', label: 'Academics' },
  { value: 'admissions', label: 'Admissions' },
  { value: 'health', label: 'Health' },
  { value: 'discipline', label: 'Discipline' },
  { value: 'transport', label: 'Transport' },
]

// --- Message log + composer -------------------------------------------------

type MessageRow = NonNullable<
  ReturnType<typeof useParentMessages>['data']
>['rows'][number]

export function ParentMessagesScreen() {
  const reference = useSchoolReferenceData()
  const templates = useMessageTemplates()
  const students = useStudents({ statusCode: 'active' }, { take: 300 })
  const guardians = useGuardians(undefined, { take: 300 })
  const analytics = useCommunicationAnalytics()
  const [channelCode, setChannelCode] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useParentMessages(
    {
      channelCode: channelCode || undefined,
      statusCode: statusCode || undefined,
      search: search || undefined,
    },
    { take: 100 },
  )
  const { sendMessages } = useSchoolCommunicationMutations()
  const { can } = usePermissions()
  const canSend = can(SEND)

  const [composeOpen, setComposeOpen] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [compose, setCompose] = React.useState({
    channelCode: 'email' as 'email' | 'sms' | 'whatsapp' | 'in_app',
    messageType: 'direct' as
      | 'announcement'
      | 'reminder'
      | 'alert'
      | 'direct'
      | 'campaign',
    templateId: null as string | null,
    subject: null as string | null,
    body: '' as string,
    sectionIds: [] as Array<string>,
    studentIds: [] as Array<string>,
  })

  const rows = query.data?.rows ?? []
  const sections = reference.data?.sections ?? []
  const templateRows = templates.data ?? []
  const studentRows = students.data?.rows ?? []
  const guardianRows = guardians.data?.rows ?? []

  const guardianLabel = (id: string | null) =>
    nameById(guardianRows, id, (row) => `${row.firstName} ${row.lastName}`)

  const channelSeries = (analytics.data?.byChannel ?? []).map((row) => ({
    channel: row.channelCode,
    delivered: row.delivered,
    failed: row.failed,
    queued: row.queued,
  }))

  const submitCompose = async () => {
    setError(null)
    try {
      const result = await sendMessages.mutateAsync({
        input: {
          channelCode: compose.channelCode,
          messageType: compose.messageType,
          templateId: compose.templateId,
          subject: compose.subject,
          body: compose.body || null,
          sectionIds: compose.sectionIds.length
            ? compose.sectionIds
            : undefined,
          studentIds: compose.studentIds.length
            ? compose.studentIds
            : undefined,
        },
      })
      notifySuccess(
        `${result.queued} message(s) queued${result.unreachable > 0 ? `, ${result.unreachable} unreachable` : ''}`,
      )
      setComposeOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<MessageRow>> = [
    {
      id: 'sent',
      header: 'Queued',
      alwaysVisible: true,
      cell: (row) => formatDateTime(row.createdAt),
      sortValue: (row) => formatDateTime(row.createdAt),
    },
    {
      id: 'recipient',
      header: 'Recipient',
      cell: (row) => (
        <span className="font-medium">
          {row.recipientName ?? guardianLabel(row.guardianId)}
        </span>
      ),
    },
    {
      id: 'address',
      header: 'Address',
      cell: (row) => row.recipientAddress ?? '—',
      defaultHidden: true,
    },
    { id: 'channel', header: 'Channel', cell: (row) => row.channelCode },
    { id: 'type', header: 'Type', cell: (row) => row.messageType },
    { id: 'subject', header: 'Subject', cell: (row) => row.subject ?? '—' },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'delivered',
      header: 'Delivered',
      cell: (row) => formatDateTime(row.deliveredAt),
      defaultHidden: true,
    },
    {
      id: 'failure',
      header: 'Failure',
      cell: (row) =>
        row.failureReason ? (
          <span className="text-destructive">{row.failureReason}</span>
        ) : (
          '—'
        ),
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Communication"
      title="Every message, per recipient."
      description="A broadcast is journalled once per guardian, not as a single 'sent to all' row — so delivery is auditable per family. Guardians who opted out are excluded, and anyone with no address on the chosen channel is reported back rather than left in the queue."
      viewPermissions={VIEW}
      actions={
        canSend ? (
          <Button
            onClick={() => {
              setError(null)
              setComposeOpen(true)
            }}
          >
            Compose
          </Button>
        ) : null
      }
      panelTitle="Message log"
      panelDescription="Newest first."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Subject or recipient"
          />
          <SelectFilter
            label="Channel"
            value={channelCode}
            onChange={setChannelCode}
            options={CHANNEL_OPTIONS}
            allLabel="All channels"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'queued', label: 'Queued' },
              { value: 'sent', label: 'Sent' },
              { value: 'delivered', label: 'Delivered' },
              { value: 'failed', label: 'Failed' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Messages',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Queued',
          value: String(
            rows.filter((row) => row.statusCode === 'queued').length,
          ),
          hint: 'Awaiting dispatch',
          tone: 'accent',
        },
        {
          label: 'Failed',
          value: String(
            rows.filter((row) => row.statusCode === 'failed').length,
          ),
          hint: 'Need attention',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No messages"
      emptyDescription="Compose one, or publish an announcement."
      exportFileName="school-messages"
    >
      <WorkspacePanel
        eyebrow="Delivery"
        title="By channel"
        description="Delivery performance over the last 30 days."
      >
        {channelSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No delivery data"
            description="Send a message to build the picture."
          />
        ) : (
          <>
            <SimpleBarChart
              data={channelSeries}
              xKey="channel"
              series={[
                { key: 'delivered', label: 'Delivered' },
                { key: 'failed', label: 'Failed' },
                { key: 'queued', label: 'Queued' },
              ]}
            />
            <KpiRow>
              {(analytics.data?.byChannel ?? []).map((row) => (
                <StatCard
                  key={row.channelCode}
                  label={row.channelCode.replace(/_/g, ' ')}
                  value={formatPercent(row.deliveryPercent)}
                  hint={`${formatNumber(row.delivered)} delivered · ${formatNumber(row.failed)} failed`}
                  tone={row.deliveryPercent >= 90 ? 'success' : 'warning'}
                />
              ))}
            </KpiRow>
          </>
        )}
      </WorkspacePanel>

      <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Compose message</DialogTitle>
            <DialogDescription>
              Pick a template or write the body. Placeholders like{' '}
              <code>{'{{studentName}}'}</code> are filled per recipient.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Channel">
              <select
                className={selectClassName}
                value={compose.channelCode}
                onChange={(event) =>
                  setCompose((current) => ({
                    ...current,
                    channelCode: event.target
                      .value as (typeof current)['channelCode'],
                  }))
                }
              >
                {CHANNEL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Message type">
              <select
                className={selectClassName}
                value={compose.messageType}
                onChange={(event) =>
                  setCompose((current) => ({
                    ...current,
                    messageType: event.target
                      .value as (typeof current)['messageType'],
                  }))
                }
              >
                <option value="direct">Direct</option>
                <option value="announcement">Announcement</option>
                <option value="reminder">Reminder</option>
                <option value="alert">Alert</option>
              </select>
            </Field>
            <Field
              label="Template"
              hint="Optional — its body is used when you leave the body blank."
            >
              <select
                className={selectClassName}
                value={compose.templateId ?? ''}
                onChange={(event) =>
                  setCompose((current) => ({
                    ...current,
                    templateId: event.target.value || null,
                  }))
                }
              >
                <option value="">No template</option>
                {templateRows.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name} ({row.channelCode})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Subject">
              <Input
                value={compose.subject ?? ''}
                onChange={(event) =>
                  setCompose((current) => ({
                    ...current,
                    subject: event.target.value || null,
                  }))
                }
              />
            </Field>
          </div>

          <Field label="Body">
            <Textarea
              rows={5}
              value={compose.body}
              onChange={(event) =>
                setCompose((current) => ({
                  ...current,
                  body: event.target.value,
                }))
              }
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Sections"
              hint="Every guardian of every student in the section."
            >
              <select
                className={`${selectClassName} h-32`}
                multiple
                value={compose.sectionIds}
                onChange={(event) =>
                  setCompose((current) => ({
                    ...current,
                    sectionIds: [...event.target.selectedOptions].map(
                      (option) => option.value,
                    ),
                  }))
                }
              >
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Individual students">
              <select
                className={`${selectClassName} h-32`}
                multiple
                value={compose.studentIds}
                onChange={(event) =>
                  setCompose((current) => ({
                    ...current,
                    studentIds: [...event.target.selectedOptions].map(
                      (option) => option.value,
                    ),
                  }))
                }
              >
                {studentRows.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.firstName} {row.lastName}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setComposeOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void submitCompose()}
              disabled={sendMessages.isPending}
            >
              {sendMessages.isPending ? 'Queueing…' : 'Send'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </SchoolListScreen>
  )
}

// --- Announcement board -----------------------------------------------------

type AnnouncementRow = NonNullable<
  ReturnType<typeof useSchoolAnnouncements>['data']
>['rows'][number]

type AnnouncementValues = {
  title: string
  body: string
  categoryCode:
    | 'general'
    | 'attendance'
    | 'finance'
    | 'academics'
    | 'admissions'
    | 'health'
    | 'discipline'
    | 'transport'
    | 'event'
  audienceCode: 'all' | 'guardians' | 'students' | 'staff' | 'section'
  sectionId: string | null
  gradeLevelId: string | null
  templateId: string | null
  priorityCode: 'low' | 'normal' | 'high' | 'urgent'
  isPinned: boolean
  publishAt: string | null
  expiresAt: string | null
  attachmentPath: string | null
}

export function AnnouncementsScreen() {
  const reference = useSchoolReferenceData()
  const templates = useMessageTemplates()
  const [statusCode, setStatusCode] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useSchoolAnnouncements(
    {
      statusCode: statusCode || undefined,
      search: search || undefined,
    },
    { take: 100 },
  )
  const {
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    publishAnnouncement,
  } = useSchoolCommunicationMutations()
  const { can } = usePermissions()
  const canSend = can(SEND)
  const [detailFor, setDetailFor] = React.useState<string | null>(null)

  const rows = query.data?.rows ?? []
  const byStatus = query.data?.byStatus ?? []
  const sections = reference.data?.sections ?? []
  const grades = reference.data?.gradeLevels ?? []
  const templateRows = templates.data ?? []

  const countOf = (code: string) =>
    byStatus.find((row) => row.statusCode === code)?.count ?? 0

  const columns: Array<DataTableColumn<AnnouncementRow>> = [
    {
      id: 'pinned',
      header: '',
      cell: (row) => (row.isPinned ? '📌' : ''),
      alwaysVisible: true,
    },
    {
      id: 'title',
      header: 'Announcement',
      alwaysVisible: true,
      cell: (row) => (
        <button
          type="button"
          className="text-left font-medium underline-offset-2 hover:underline"
          onClick={() => setDetailFor(row.id)}
        >
          {row.title}
        </button>
      ),
      sortValue: (row) => row.title,
    },
    {
      id: 'number',
      header: 'Ref',
      cell: (row) => (
        <span className="font-mono text-xs">{row.announcementNumber}</span>
      ),
      defaultHidden: true,
    },
    { id: 'category', header: 'Category', cell: (row) => row.categoryCode },
    { id: 'audience', header: 'Audience', cell: (row) => row.audienceCode },
    {
      id: 'section',
      header: 'Section',
      cell: (row) =>
        nameById(sections, row.sectionId, (section) => section.name),
    },
    {
      id: 'priority',
      header: 'Priority',
      cell: (row) => <StatusBadge code={row.priorityCode} />,
    },
    {
      id: 'publish',
      header: 'Publish at',
      cell: (row) => formatDate(row.publishAt),
    },
    {
      id: 'expires',
      header: 'Expires',
      cell: (row) => formatDate(row.expiresAt),
    },
    {
      id: 'reach',
      header: 'Reach',
      align: 'end',
      cell: (row) => formatNumber(row.recipientCount),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'publishAction',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canSend && row.statusCode !== 'published' ? (
          <Button
            size="xs"
            onClick={() => {
              void publishAnnouncement
                .mutateAsync({ id: row.id })
                .then((result) =>
                  notifySuccess(
                    `Published to ${result.queued} recipient(s)${result.unreachable > 0 ? `, ${result.unreachable} unreachable` : ''}`,
                  ),
                )
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
          >
            Publish
          </Button>
        ) : null,
    },
  ]

  const fields: Array<FormFieldSpec<AnnouncementValues>> = [
    { key: 'title', label: 'Title', kind: 'text', required: true, span: 2 },
    { key: 'body', label: 'Body', kind: 'textarea', required: true, span: 2 },
    {
      key: 'categoryCode',
      label: 'Category',
      kind: 'select',
      options: [...CATEGORY_OPTIONS, { value: 'event', label: 'Event' }],
    },
    {
      key: 'audienceCode',
      label: 'Audience',
      kind: 'select',
      options: [
        { value: 'all', label: 'Everyone' },
        { value: 'guardians', label: 'Guardians' },
        { value: 'students', label: 'Students' },
        { value: 'staff', label: 'Staff' },
        { value: 'section', label: 'One section' },
      ],
    },
    {
      key: 'sectionId',
      label: 'Section',
      kind: 'select',
      options: toOptions(sections, (section) => section.name),
      hint: 'Required when the audience is one section.',
    },
    {
      key: 'gradeLevelId',
      label: 'Grade level',
      kind: 'select',
      options: toOptions(grades, (grade) => grade.name),
    },
    {
      key: 'priorityCode',
      label: 'Priority',
      kind: 'select',
      options: [
        { value: 'low', label: 'Low' },
        { value: 'normal', label: 'Normal' },
        { value: 'high', label: 'High' },
        { value: 'urgent', label: 'Urgent' },
      ],
    },
    {
      key: 'templateId',
      label: 'Template',
      kind: 'select',
      options: toOptions(templateRows, (row) => row.name),
    },
    { key: 'publishAt', label: 'Publish at', kind: 'date' },
    { key: 'expiresAt', label: 'Expires at', kind: 'date' },
    { key: 'isPinned', label: 'Pin to the top', kind: 'checkbox' },
    { key: 'attachmentPath', label: 'Attachment path', kind: 'text' },
  ]

  return (
    <SchoolCrudScreen<AnnouncementRow, AnnouncementValues>
      eyebrow="Communication"
      title="The announcement board."
      description="A notice has its own lifecycle: draft, then published. Publishing is what fans it out to the audience as individual messages — an unpublished draft never reaches a parent, and publishing twice is refused rather than double-sending."
      entityLabel="announcement"
      viewPermissions={VIEW}
      managePermissions={SEND}
      panelTitle="Announcements"
      panelDescription="Pinned notices float to the top."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Title or reference"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'published', label: 'Published' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Announcements',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Drafts',
          value: formatNumber(countOf('draft')),
          hint: 'Not yet sent',
          tone: 'accent',
        },
        {
          label: 'Published',
          value: formatNumber(countOf('published')),
          hint: 'Delivered to families',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-announcements"
      fields={fields}
      emptyValues={{
        title: '',
        body: '',
        categoryCode: 'general',
        audienceCode: 'all',
        sectionId: null,
        gradeLevelId: null,
        templateId: null,
        priorityCode: 'normal',
        isPinned: false,
        publishAt: new Date().toISOString().slice(0, 10),
        expiresAt: null,
        attachmentPath: null,
      }}
      toFormValues={(row) => ({
        title: row.title,
        body: row.body,
        categoryCode: row.categoryCode as AnnouncementValues['categoryCode'],
        audienceCode: row.audienceCode as AnnouncementValues['audienceCode'],
        sectionId: row.sectionId,
        gradeLevelId: row.gradeLevelId,
        templateId: row.templateId,
        priorityCode: row.priorityCode as AnnouncementValues['priorityCode'],
        isPinned: row.isPinned,
        publishAt: toDateInputValue(row.publishAt),
        expiresAt: toDateInputValue(row.expiresAt),
        attachmentPath: row.attachmentPath,
      })}
      onCreate={(values) =>
        createAnnouncement.mutateAsync({
          input: {
            ...values,
            publishAt: values.publishAt ? new Date(values.publishAt) : null,
            expiresAt: values.expiresAt ? new Date(values.expiresAt) : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateAnnouncement.mutateAsync({
          id,
          input: {
            ...values,
            publishAt: values.publishAt ? new Date(values.publishAt) : null,
            expiresAt: values.expiresAt ? new Date(values.expiresAt) : null,
          },
        })
      }
      onDelete={(row) => deleteAnnouncement.mutateAsync({ id: row.id })}
      isSaving={createAnnouncement.isPending || updateAnnouncement.isPending}
    >
      <AnnouncementDetailDialog
        announcementId={detailFor}
        onClose={() => setDetailFor(null)}
      />
    </SchoolCrudScreen>
  )
}

function AnnouncementDetailDialog({
  announcementId,
  onClose,
}: {
  announcementId: string | null
  onClose: () => void
}) {
  const detail = useSchoolAnnouncement(announcementId)

  const announcement = detail.data?.announcement
  const deliveries = detail.data?.deliveries ?? []

  return (
    <Dialog
      open={announcementId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{announcement?.title ?? 'Announcement'}</DialogTitle>
          <DialogDescription>
            {announcement
              ? `${announcement.announcementNumber} · ${announcement.statusCode} · ${announcement.audienceCode}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : announcement ? (
          <div className="space-y-4">
            <KpiRow>
              <StatCard
                label="Recipients"
                value={formatNumber(announcement.recipientCount)}
                hint="Queued at publish"
              />
              <StatCard
                label="Delivered"
                value={formatNumber(
                  deliveries.filter((row) => row.statusCode === 'delivered')
                    .length,
                )}
                hint="Confirmed delivery"
                tone="success"
              />
              <StatCard
                label="Failed"
                value={formatNumber(
                  deliveries.filter((row) => row.statusCode === 'failed')
                    .length,
                )}
                hint="Could not deliver"
                tone="danger"
              />
              <StatCard
                label="Published"
                value={
                  announcement.publishedAt
                    ? formatDate(announcement.publishedAt)
                    : 'Not yet'
                }
                hint={announcement.priorityCode}
              />
            </KpiRow>

            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Body
              </h3>
              <p className="whitespace-pre-wrap rounded-lg border border-border bg-card px-3 py-2 text-sm">
                {announcement.body}
              </p>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Delivery log
              </h3>
              {deliveries.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nothing sent yet — publish the announcement to fan it out.
                </p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {deliveries.slice(0, 50).map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <span>{row.recipientName ?? '—'}</span>
                      <span className="text-xs text-muted-foreground">
                        {row.channelCode} · {row.statusCode}
                        {row.recipientAddress
                          ? ` · ${row.recipientAddress}`
                          : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

// --- Templates --------------------------------------------------------------

type TemplateRow = NonNullable<
  ReturnType<typeof useMessageTemplates>['data']
>[number]

type TemplateValues = {
  code: string
  name: string
  channelCode: 'email' | 'sms' | 'whatsapp' | 'in_app'
  languageCode: 'en' | 'ar'
  subject: string | null
  bodyTemplate: string
  categoryCode:
    | 'general'
    | 'attendance'
    | 'finance'
    | 'academics'
    | 'admissions'
    | 'health'
    | 'discipline'
    | 'transport'
  isActive: boolean
}

export function MessageTemplatesScreen() {
  const [categoryCode, setCategoryCode] = React.useState('')
  const [channelCode, setChannelCode] = React.useState('')
  const query = useMessageTemplates({
    categoryCode: categoryCode || undefined,
    channelCode: channelCode || undefined,
  })
  const { createTemplate, updateTemplate, deleteTemplate } =
    useSchoolCommunicationMutations()

  const rows = query.data ?? []

  const columns: Array<DataTableColumn<TemplateRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Template',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    { id: 'channel', header: 'Channel', cell: (row) => row.channelCode },
    { id: 'language', header: 'Language', cell: (row) => row.languageCode },
    { id: 'category', header: 'Category', cell: (row) => row.categoryCode },
    { id: 'subject', header: 'Subject', cell: (row) => row.subject ?? '—' },
    {
      id: 'body',
      header: 'Body',
      cell: (row) => (
        <span className="line-clamp-1 text-muted-foreground">
          {row.bodyTemplate}
        </span>
      ),
    },
    {
      id: 'system',
      header: 'System',
      cell: (row) => (row.isSystem ? 'Yes' : 'No'),
    },
    {
      id: 'active',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<TemplateValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'channelCode',
      label: 'Channel',
      kind: 'select',
      options: CHANNEL_OPTIONS,
    },
    {
      key: 'languageCode',
      label: 'Language',
      kind: 'select',
      options: [
        { value: 'en', label: 'English' },
        { value: 'ar', label: 'Arabic' },
      ],
    },
    {
      key: 'categoryCode',
      label: 'Category',
      kind: 'select',
      options: CATEGORY_OPTIONS,
    },
    { key: 'subject', label: 'Subject', kind: 'text' },
    {
      key: 'bodyTemplate',
      label: 'Body',
      kind: 'textarea',
      required: true,
      span: 2,
      hint: 'Use {{guardianName}}, {{studentName}}, or {{studentCode}}. An unknown placeholder is left intact rather than blanked.',
    },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<TemplateRow, TemplateValues>
      eyebrow="Communication"
      title="Message templates."
      description="Reusable bodies for the routine messages — fee reminders, absence alerts, result notices. System templates cannot be deleted, only deactivated, because the automation rules reference them."
      entityLabel="template"
      viewPermissions={VIEW}
      managePermissions={SEND}
      panelTitle="Templates"
      panelDescription="Grouped by category."
      toolbar={
        <>
          <SelectFilter
            label="Category"
            value={categoryCode}
            onChange={setCategoryCode}
            options={CATEGORY_OPTIONS}
            allLabel="All categories"
          />
          <SelectFilter
            label="Channel"
            value={channelCode}
            onChange={setChannelCode}
            options={CHANNEL_OPTIONS}
            allLabel="All channels"
          />
        </>
      }
      metrics={[
        {
          label: 'Templates',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Active',
          value: String(rows.filter((row) => row.isActive).length),
          hint: 'Available to send',
          tone: 'accent',
        },
        {
          label: 'System',
          value: String(rows.filter((row) => row.isSystem).length),
          hint: 'Seeded, cannot be deleted',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-templates"
      fields={fields}
      emptyValues={{
        code: '',
        name: '',
        channelCode: 'email',
        languageCode: 'en',
        subject: null,
        bodyTemplate: '',
        categoryCode: 'general',
        isActive: true,
      }}
      toFormValues={(row) => ({
        code: row.code,
        name: row.name,
        channelCode: row.channelCode as TemplateValues['channelCode'],
        languageCode: row.languageCode as TemplateValues['languageCode'],
        subject: row.subject,
        bodyTemplate: row.bodyTemplate,
        categoryCode: row.categoryCode as TemplateValues['categoryCode'],
        isActive: row.isActive,
      })}
      onCreate={(values) => createTemplate.mutateAsync({ input: values })}
      onUpdate={(id, values) =>
        updateTemplate.mutateAsync({ id, input: values })
      }
      onDelete={(row) => deleteTemplate.mutateAsync({ id: row.id })}
      isSaving={createTemplate.isPending || updateTemplate.isPending}
    />
  )
}

// --- Campaigns --------------------------------------------------------------

type CampaignRow = NonNullable<
  ReturnType<typeof useSchoolCampaigns>['data']
>[number]

type CampaignValues = {
  code: string
  name: string
  campaignType: 'admissions' | 'retention' | 'fundraising' | 'event' | 'other'
  audienceCode: 'guardians' | 'students' | 'staff' | 'leads'
  templateId: string | null
  academicYearId: string | null
  gradeLevelId: string | null
  startsAt: string | null
  endsAt: string | null
}

export function SchoolCampaignsScreen() {
  const reference = useSchoolReferenceData()
  const templates = useMessageTemplates()
  const [statusCode, setStatusCode] = React.useState('')
  const [campaignType, setCampaignType] = React.useState('')
  const query = useSchoolCampaigns({
    statusCode: statusCode || undefined,
    campaignType: campaignType || undefined,
  })
  const { createCampaign, updateCampaign } = useSchoolCommunicationMutations()

  const rows = query.data ?? []
  const years = reference.data?.academicYears ?? []
  const grades = reference.data?.gradeLevels ?? []
  const templateRows = templates.data ?? []

  const columns: Array<DataTableColumn<CampaignRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Campaign',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    { id: 'type', header: 'Type', cell: (row) => row.campaignType },
    { id: 'audience', header: 'Audience', cell: (row) => row.audienceCode },
    {
      id: 'window',
      header: 'Window',
      cell: (row) => `${formatDate(row.startsAt)} → ${formatDate(row.endsAt)}`,
    },
    {
      id: 'target',
      header: 'Target',
      align: 'end',
      cell: (row) => formatNumber(row.targetCount),
    },
    {
      id: 'sent',
      header: 'Sent',
      align: 'end',
      cell: (row) => formatNumber(row.sentCount),
    },
    {
      id: 'delivered',
      header: 'Delivered',
      align: 'end',
      cell: (row) => formatNumber(row.deliveredCount),
    },
    {
      id: 'conversion',
      header: 'Converted',
      align: 'end',
      cell: (row) =>
        row.sentCount === 0
          ? '—'
          : formatPercent(
              Math.round((row.conversionCount / row.sentCount) * 1000) / 10,
            ),
    },
    {
      id: 'crm',
      header: 'CRM link',
      cell: (row) => (row.crmCampaignId ? 'Linked' : '—'),
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
  ]

  const fields: Array<FormFieldSpec<CampaignValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'campaignType',
      label: 'Type',
      kind: 'select',
      options: [
        { value: 'admissions', label: 'Admissions' },
        { value: 'retention', label: 'Retention' },
        { value: 'fundraising', label: 'Fundraising' },
        { value: 'event', label: 'Event' },
        { value: 'other', label: 'Other' },
      ],
    },
    {
      key: 'audienceCode',
      label: 'Audience',
      kind: 'select',
      options: [
        { value: 'guardians', label: 'Guardians' },
        { value: 'students', label: 'Students' },
        { value: 'staff', label: 'Staff' },
        { value: 'leads', label: 'Leads' },
      ],
    },
    {
      key: 'templateId',
      label: 'Template',
      kind: 'select',
      options: toOptions(templateRows, (row) => row.name),
    },
    {
      key: 'academicYearId',
      label: 'Academic year',
      kind: 'select',
      options: toOptions(years, (year) => year.name),
    },
    {
      key: 'gradeLevelId',
      label: 'Grade level',
      kind: 'select',
      options: toOptions(grades, (grade) => grade.name),
    },
    { key: 'startsAt', label: 'Starts', kind: 'date' },
    { key: 'endsAt', label: 'Ends', kind: 'date' },
  ]

  return (
    <SchoolCrudScreen<CampaignRow, CampaignValues>
      eyebrow="Communication"
      title="Campaigns."
      description="Multi-message outreach — open days, re-enrolment pushes, fundraising. Counts are stamped as messages are queued against the campaign, and the CRM link keeps the marketing module as the single source of campaign truth."
      entityLabel="campaign"
      viewPermissions={VIEW}
      managePermissions={SEND}
      panelTitle="Campaigns"
      panelDescription="Reach and conversion per campaign."
      toolbar={
        <>
          <SelectFilter
            label="Type"
            value={campaignType}
            onChange={setCampaignType}
            options={[
              { value: 'admissions', label: 'Admissions' },
              { value: 'retention', label: 'Retention' },
              { value: 'fundraising', label: 'Fundraising' },
              { value: 'event', label: 'Event' },
            ]}
            allLabel="All types"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'active', label: 'Active' },
              { value: 'completed', label: 'Completed' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Campaigns',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Messages sent',
          value: formatNumber(
            rows.reduce((total, row) => total + row.sentCount, 0),
          ),
          hint: 'Across all campaigns',
          tone: 'accent',
        },
        {
          label: 'Conversions',
          value: formatNumber(
            rows.reduce((total, row) => total + row.conversionCount, 0),
          ),
          hint: 'Attributed outcomes',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-campaigns"
      fields={fields}
      emptyValues={{
        code: '',
        name: '',
        campaignType: 'admissions',
        audienceCode: 'guardians',
        templateId: null,
        academicYearId: years.find((year) => year.isCurrent)?.id ?? null,
        gradeLevelId: null,
        startsAt: null,
        endsAt: null,
      }}
      toFormValues={(row) => ({
        code: row.code,
        name: row.name,
        campaignType: row.campaignType as CampaignValues['campaignType'],
        audienceCode: row.audienceCode as CampaignValues['audienceCode'],
        templateId: row.templateId,
        academicYearId: row.academicYearId,
        gradeLevelId: row.gradeLevelId,
        startsAt: toDateInputValue(row.startsAt),
        endsAt: toDateInputValue(row.endsAt),
      })}
      onCreate={(values) =>
        createCampaign.mutateAsync({
          input: {
            ...values,
            startsAt: values.startsAt ? new Date(values.startsAt) : null,
            endsAt: values.endsAt ? new Date(values.endsAt) : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateCampaign.mutateAsync({
          id,
          input: {
            ...values,
            startsAt: values.startsAt ? new Date(values.startsAt) : null,
            endsAt: values.endsAt ? new Date(values.endsAt) : null,
          },
        })
      }
      isSaving={createCampaign.isPending || updateCampaign.isPending}
    />
  )
}

// --- Support tickets --------------------------------------------------------

type TicketRow = NonNullable<
  ReturnType<typeof useSchoolTickets>['data']
>['rows'][number]

export function SchoolTicketsScreen() {
  const students = useStudents({}, { take: 300 })
  const guardians = useGuardians(undefined, { take: 300 })
  const staff = useSchoolStaff({}, { take: 300 })
  const summary = useTicketSummary()
  const [statusCode, setStatusCode] = React.useState('')
  const [priorityCode, setPriorityCode] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useSchoolTickets(
    {
      statusCode: statusCode || undefined,
      priorityCode: priorityCode || undefined,
      search: search || undefined,
    },
    { take: 100 },
  )
  const { createTicket, updateTicket } = useSchoolCommunicationMutations()
  const { can } = usePermissions()
  const canView = can(VIEW)

  const [createOpen, setCreateOpen] = React.useState(false)
  const [createError, setCreateError] = React.useState<string | null>(null)
  const [updateFor, setUpdateFor] = React.useState<TicketRow | null>(null)
  const [updateError, setUpdateError] = React.useState<string | null>(null)
  const [createValues, setCreateValues] = React.useState({
    subjectType: 'guardian' as 'student' | 'guardian' | 'staff' | 'other',
    studentId: null as string | null,
    guardianId: null as string | null,
    staffProfileId: null as string | null,
    categoryCode: 'general' as
      | 'general'
      | 'academics'
      | 'finance'
      | 'transport'
      | 'facilities'
      | 'behaviour'
      | 'complaint',
    priorityCode: 'normal' as 'low' | 'normal' | 'high' | 'urgent',
    title: '',
    description: null as string | null,
    assignedStaffId: null as string | null,
    dueAt: null as string | null,
  })
  const [updateValues, setUpdateValues] = React.useState({
    statusCode: 'in_progress' as
      | 'open'
      | 'in_progress'
      | 'waiting'
      | 'resolved'
      | 'closed',
    priorityCode: 'normal' as 'low' | 'normal' | 'high' | 'urgent',
    assignedStaffId: null as string | null,
    resolutionNote: null as string | null,
    satisfactionScore: null as number | null,
  })

  const rows = query.data?.rows ?? []
  const studentRows = students.data?.rows ?? []
  const guardianRows = guardians.data?.rows ?? []
  const staffRows = staff.data?.rows ?? []
  const summaryRows = summary.data ?? []

  const countOf = (code: string) =>
    summaryRows.find((row) => row.statusCode === code)?.count ?? 0

  const subjectLabel = (row: TicketRow) => {
    if (row.studentId) {
      return nameById(
        studentRows,
        row.studentId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    if (row.guardianId) {
      return nameById(
        guardianRows,
        row.guardianId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    if (row.staffProfileId) {
      return nameById(
        staffRows,
        row.staffProfileId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    return '—'
  }

  const submitCreate = async () => {
    setCreateError(null)
    try {
      await createTicket.mutateAsync({
        input: {
          ...createValues,
          dueAt: createValues.dueAt ? new Date(createValues.dueAt) : null,
        },
      })
      notifySuccess('Ticket raised')
      setCreateOpen(false)
    } catch (caught) {
      setCreateError(errorMessage(caught))
    }
  }

  const submitUpdate = async () => {
    if (!updateFor) return
    setUpdateError(null)
    try {
      await updateTicket.mutateAsync({ id: updateFor.id, input: updateValues })
      notifySuccess('Ticket updated')
      setUpdateFor(null)
    } catch (caught) {
      setUpdateError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<TicketRow>> = [
    {
      id: 'number',
      header: 'Ticket',
      cell: (row) => (
        <span className="font-mono text-xs">{row.ticketNumber}</span>
      ),
    },
    {
      id: 'title',
      header: 'Subject',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.title}</span>,
      sortValue: (row) => row.title,
    },
    { id: 'about', header: 'Raised for', cell: (row) => subjectLabel(row) },
    { id: 'category', header: 'Category', cell: (row) => row.categoryCode },
    {
      id: 'priority',
      header: 'Priority',
      cell: (row) => <StatusBadge code={row.priorityCode} />,
    },
    {
      id: 'assigned',
      header: 'Assigned to',
      cell: (row) =>
        nameById(
          staffRows,
          row.assignedStaffId,
          (item) => `${item.firstName} ${item.lastName}`,
        ),
    },
    {
      id: 'due',
      header: 'Due',
      cell: (row) => formatDateTime(row.dueAt),
    },
    {
      id: 'satisfaction',
      header: 'Rating',
      align: 'end',
      cell: (row) =>
        row.satisfactionScore === null ? '—' : `${row.satisfactionScore}/5`,
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canView && row.statusCode !== 'closed' ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setUpdateValues({
                statusCode:
                  row.statusCode as (typeof updateValues)['statusCode'],
                priorityCode:
                  row.priorityCode as (typeof updateValues)['priorityCode'],
                assignedStaffId: row.assignedStaffId,
                resolutionNote: row.resolutionNote,
                satisfactionScore: row.satisfactionScore,
              })
              setUpdateError(null)
              setUpdateFor(row)
            }}
          >
            Update
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="Communication"
      title="Parent and staff tickets."
      description="Queries, complaints, and requests. Every ticket must be attached to a student, guardian, or staff member so it is always answerable to someone; moving it to resolved or closed stamps the resolution time automatically."
      viewPermissions={VIEW}
      actions={
        canView ? (
          <Button
            onClick={() => {
              setCreateError(null)
              setCreateOpen(true)
            }}
          >
            Raise ticket
          </Button>
        ) : null
      }
      panelTitle="Tickets"
      panelDescription="Filter by status or priority to work the queue."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Ticket number or title"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'open', label: 'Open' },
              { value: 'in_progress', label: 'In progress' },
              { value: 'waiting', label: 'Waiting' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'closed', label: 'Closed' },
            ]}
            allLabel="All statuses"
          />
          <SelectFilter
            label="Priority"
            value={priorityCode}
            onChange={setPriorityCode}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'normal', label: 'Normal' },
              { value: 'high', label: 'High' },
              { value: 'urgent', label: 'Urgent' },
            ]}
            allLabel="Any priority"
          />
        </>
      }
      metrics={[
        {
          label: 'Open',
          value: summary.isLoading ? '—' : formatNumber(countOf('open')),
          hint: 'Not yet picked up',
          tone: 'red',
        },
        {
          label: 'In progress',
          value: formatNumber(countOf('in_progress')),
          hint: 'Being worked',
          tone: 'accent',
        },
        {
          label: 'Resolved',
          value: formatNumber(countOf('resolved')),
          hint: `${formatNumber(countOf('closed'))} closed`,
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No tickets"
      emptyDescription="Raise one on behalf of a family or staff member."
      exportFileName="school-tickets"
    >
      <RecordDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Raise ticket"
        description="Attach it to a student, guardian, or staff member."
        fields={[
          {
            key: 'title',
            label: 'Title',
            kind: 'text',
            required: true,
            span: 2,
          },
          {
            key: 'subjectType',
            label: 'Raised for',
            kind: 'select',
            options: [
              { value: 'student', label: 'Student' },
              { value: 'guardian', label: 'Guardian' },
              { value: 'staff', label: 'Staff' },
              { value: 'other', label: 'Other' },
            ],
          },
          {
            key: 'categoryCode',
            label: 'Category',
            kind: 'select',
            options: [
              { value: 'general', label: 'General' },
              { value: 'academics', label: 'Academics' },
              { value: 'finance', label: 'Finance' },
              { value: 'transport', label: 'Transport' },
              { value: 'facilities', label: 'Facilities' },
              { value: 'behaviour', label: 'Behaviour' },
              { value: 'complaint', label: 'Complaint' },
            ],
          },
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'guardianId',
            label: 'Guardian',
            kind: 'select',
            options: guardianRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'staffProfileId',
            label: 'Staff member',
            kind: 'select',
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'priorityCode',
            label: 'Priority',
            kind: 'select',
            options: [
              { value: 'low', label: 'Low' },
              { value: 'normal', label: 'Normal' },
              { value: 'high', label: 'High' },
              { value: 'urgent', label: 'Urgent' },
            ],
          },
          {
            key: 'assignedStaffId',
            label: 'Assign to',
            kind: 'select',
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          { key: 'dueAt', label: 'Due date', kind: 'date' },
          {
            key: 'description',
            label: 'Description',
            kind: 'textarea',
            span: 2,
          },
        ]}
        values={createValues}
        onChange={setCreateValues}
        onSubmit={submitCreate}
        isPending={createTicket.isPending}
        error={createError}
        submitLabel="Raise"
      />

      <RecordDialog
        open={updateFor !== null}
        onOpenChange={(next) => {
          if (!next) setUpdateFor(null)
        }}
        title={updateFor ? `Update ${updateFor.ticketNumber}` : 'Update ticket'}
        description="Resolving or closing the ticket stamps the resolution time."
        fields={[
          {
            key: 'statusCode',
            label: 'Status',
            kind: 'select',
            options: [
              { value: 'open', label: 'Open' },
              { value: 'in_progress', label: 'In progress' },
              { value: 'waiting', label: 'Waiting' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'closed', label: 'Closed' },
            ],
          },
          {
            key: 'priorityCode',
            label: 'Priority',
            kind: 'select',
            options: [
              { value: 'low', label: 'Low' },
              { value: 'normal', label: 'Normal' },
              { value: 'high', label: 'High' },
              { value: 'urgent', label: 'Urgent' },
            ],
          },
          {
            key: 'assignedStaffId',
            label: 'Assign to',
            kind: 'select',
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'satisfactionScore',
            label: 'Satisfaction (1–5)',
            kind: 'number',
            min: 1,
            max: 5,
          },
          {
            key: 'resolutionNote',
            label: 'Resolution note',
            kind: 'textarea',
            span: 2,
          },
        ]}
        values={updateValues}
        onChange={setUpdateValues}
        onSubmit={submitUpdate}
        isPending={updateTicket.isPending}
        error={updateError}
        submitLabel="Update"
      />
    </SchoolListScreen>
  )
}

// --- Notification automation ------------------------------------------------

type RuleRow = NonNullable<
  ReturnType<typeof useNotificationRules>['data']
>[number]

type RuleValues = {
  code: string
  name: string
  triggerCode: string
  templateId: string | null
  audienceCode: 'guardians' | 'students' | 'staff' | 'admins'
  delayMinutes: number
  quietHoursFrom: string | null
  quietHoursTo: string | null
  isActive: boolean
}

const TRIGGER_OPTIONS = [
  { value: 'student.absent', label: 'Student marked absent' },
  { value: 'student.late', label: 'Student marked late' },
  { value: 'invoice.issued', label: 'Invoice issued' },
  { value: 'invoice.overdue', label: 'Invoice overdue' },
  { value: 'payment.received', label: 'Payment received' },
  { value: 'results.published', label: 'Results published' },
  { value: 'health.incident', label: 'Clinic visit' },
  { value: 'discipline.incident', label: 'Discipline incident' },
  { value: 'application.decided', label: 'Application decided' },
]

export function NotificationRulesScreen() {
  const templates = useMessageTemplates()
  const [triggerCode, setTriggerCode] = React.useState('')
  const query = useNotificationRules({
    triggerCode: triggerCode || undefined,
  })
  const { createRule, updateRule, deleteRule } =
    useSchoolCommunicationMutations()

  const rows = query.data ?? []
  const templateRows = templates.data ?? []

  const columns: Array<DataTableColumn<RuleRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Rule',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    { id: 'trigger', header: 'Trigger', cell: (row) => row.triggerCode },
    { id: 'audience', header: 'Audience', cell: (row) => row.audienceCode },
    {
      id: 'template',
      header: 'Template',
      cell: (row) =>
        nameById(templateRows, row.templateId, (item) => item.name),
    },
    {
      id: 'delay',
      header: 'Delay',
      align: 'end',
      cell: (row) =>
        row.delayMinutes === 0 ? 'Immediate' : `${row.delayMinutes} min`,
    },
    {
      id: 'quiet',
      header: 'Quiet hours',
      cell: (row) =>
        row.quietHoursFrom && row.quietHoursTo
          ? `${row.quietHoursFrom}–${row.quietHoursTo}`
          : '—',
    },
    {
      id: 'lastFired',
      header: 'Last fired',
      cell: (row) => formatDateTime(row.lastFiredAt),
    },
    {
      id: 'active',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<RuleValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'triggerCode',
      label: 'Trigger',
      kind: 'select',
      required: true,
      options: TRIGGER_OPTIONS,
    },
    {
      key: 'audienceCode',
      label: 'Audience',
      kind: 'select',
      options: [
        { value: 'guardians', label: 'Guardians' },
        { value: 'students', label: 'Students' },
        { value: 'staff', label: 'Staff' },
        { value: 'admins', label: 'Administrators' },
      ],
    },
    {
      key: 'templateId',
      label: 'Template',
      kind: 'select',
      options: toOptions(templateRows, (row) => row.name),
    },
    {
      key: 'delayMinutes',
      label: 'Delay (minutes)',
      kind: 'number',
      min: 0,
      max: 10080,
      hint: 'Zero sends immediately.',
    },
    {
      key: 'quietHoursFrom',
      label: 'Quiet hours from',
      kind: 'time',
      hint: 'Messages inside the quiet window are held.',
    },
    { key: 'quietHoursTo', label: 'Quiet hours to', kind: 'time' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<RuleRow, RuleValues>
      eyebrow="Communication"
      title="Notification automation."
      description="What the school sends without anyone pressing send: absence alerts, fee reminders, result notices. The quiet-hours window holds a message rather than dropping it, so a late-night absence still reaches the family in the morning."
      entityLabel="rule"
      viewPermissions={VIEW}
      managePermissions={SETTINGS}
      panelTitle="Automation rules"
      panelDescription="One rule per trigger and audience."
      toolbar={
        <SelectFilter
          label="Trigger"
          value={triggerCode}
          onChange={setTriggerCode}
          options={TRIGGER_OPTIONS}
          allLabel="All triggers"
        />
      }
      metrics={[
        {
          label: 'Rules',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Active',
          value: String(rows.filter((row) => row.isActive).length),
          hint: 'Currently firing',
          tone: 'accent',
        },
        {
          label: 'Never fired',
          value: String(rows.filter((row) => !row.lastFiredAt).length),
          hint: 'No trigger yet',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-notification-rules"
      fields={fields}
      emptyValues={{
        code: '',
        name: '',
        triggerCode: 'student.absent',
        templateId: null,
        audienceCode: 'guardians',
        delayMinutes: 0,
        quietHoursFrom: null,
        quietHoursTo: null,
        isActive: true,
      }}
      toFormValues={(row) => ({
        code: row.code,
        name: row.name,
        triggerCode: row.triggerCode,
        templateId: row.templateId,
        audienceCode: row.audienceCode as RuleValues['audienceCode'],
        delayMinutes: row.delayMinutes,
        quietHoursFrom: row.quietHoursFrom,
        quietHoursTo: row.quietHoursTo,
        isActive: row.isActive,
      })}
      onCreate={(values) => createRule.mutateAsync({ input: values })}
      onUpdate={(id, values) => updateRule.mutateAsync({ id, input: values })}
      onDelete={(row) => deleteRule.mutateAsync({ id: row.id })}
      isSaving={createRule.isPending || updateRule.isPending}
    />
  )
}
