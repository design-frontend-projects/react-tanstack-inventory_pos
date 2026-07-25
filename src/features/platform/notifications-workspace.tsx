'use client'

import * as React from 'react'
import { Plus, Send } from 'lucide-react'
import { StatusChip } from '#/components/board/status-chip'
import type { StatusTone } from '#/components/board/status-chip'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspaceTimelineItem,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { ConfirmDialog } from '#/components/feedback/confirm-dialog'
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
  usePlatCampaignDeliveries,
  usePlatCampaigns,
  usePlatMyNotifications,
  usePlatNotificationMutations,
  usePlatTemplates,
} from '#/features/platform/use-plat-engagement'
import type { PlatCampaignRow } from '#/features/platform/use-plat-engagement'
import { usePlatPlans } from '#/features/platform/use-plat-plans'

const campaignStatusTone: Record<string, StatusTone> = {
  draft: 'neutral',
  scheduled: 'info',
  sending: 'warning',
  sent: 'success',
  canceled: 'danger',
  failed: 'danger',
}

const CHANNELS = [
  'in_app',
  'email',
  'sms',
  'push',
  'whatsapp',
  'webhook',
] as const

type CampaignForm = {
  campaignId: string | null
  name: string
  channel: (typeof CHANNELS)[number]
  subject: string
  body: string
  audienceType: 'all_tenants' | 'plan' | 'tenant_list' | 'platform_users'
  audiencePlanCode: string
  scheduledAt: string
}

const emptyCampaign: CampaignForm = {
  campaignId: null,
  name: '',
  channel: 'in_app',
  subject: '',
  body: '',
  audienceType: 'all_tenants',
  audiencePlanCode: '',
  scheduledAt: '',
}

export function PlatformNotificationsWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const campaignsQuery = usePlatCampaigns()
  const templatesQuery = usePlatTemplates()
  const plansQuery = usePlatPlans()
  const mutations = usePlatNotificationMutations()
  const inboxQuery = usePlatMyNotifications(
    canPlatform('platform.notification_view'),
  )

  const [editor, setEditor] = React.useState<CampaignForm | null>(null)
  const [deliveriesFor, setDeliveriesFor] =
    React.useState<PlatCampaignRow | null>(null)
  const [sendTarget, setSendTarget] = React.useState<PlatCampaignRow | null>(
    null,
  )
  const deliveriesQuery = usePlatCampaignDeliveries(deliveriesFor?.id ?? null)

  if (!canPlatform('platform.notification_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view the notification center."
      />
    )
  }

  const canSend = canPlatform('platform.notification_send')
  const campaigns = campaignsQuery.data ?? []
  const unread = (inboxQuery.data ?? []).filter((entry) => !entry.isRead)

  return (
    <WorkspacePage
      eyebrow="Engagement"
      title="Notification Center"
      description="Templates, campaign builder, delivery history, and your in-app platform inbox."
      metrics={[
        {
          label: 'Campaigns',
          value: String(campaigns.length),
          hint: `${campaigns.filter((campaign) => campaign.status === 'sent').length} sent`,
          tone: 'red',
        },
        {
          label: 'Templates',
          value: String(templatesQuery.data?.length ?? '—'),
          hint: 'Seeded message templates',
          tone: 'neutral',
        },
        {
          label: 'Inbox unread',
          value: String(unread.length),
          hint: 'Your platform notifications',
          tone: 'accent',
        },
      ]}
      actions={
        canSend ? (
          <Button onClick={() => setEditor({ ...emptyCampaign })}>
            <Plus className="size-4" /> New campaign
          </Button>
        ) : undefined
      }
    >
      <Tabs defaultValue="campaigns">
        <TabsList>
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="inbox">
            Inbox{unread.length > 0 ? ` (${unread.length})` : ''}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="campaigns" className="mt-4">
          {campaigns.length === 0 ? (
            <WorkspaceEmptyState
              title="No campaigns"
              description="Create a campaign to notify tenants or platform staff."
            />
          ) : (
            <div className="flex flex-col gap-3">
              {campaigns.map((campaign) => (
                <article
                  key={campaign.id}
                  className="ops-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 md:p-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{campaign.name}</h3>
                      <StatusChip
                        tone={campaignStatusTone[campaign.status] ?? 'neutral'}
                        dot
                      >
                        {campaign.status}
                      </StatusChip>
                      <StatusChip tone="info">
                        {campaign.channel.replaceAll('_', ' ')}
                      </StatusChip>
                      <StatusChip tone="neutral">
                        {campaign.audienceType.replaceAll('_', ' ')}
                      </StatusChip>
                    </div>
                    <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                      {campaign.subject ?? campaign.body ?? ''}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {campaign.status === 'sent'
                        ? `${campaign.sentCount}/${campaign.totalRecipients} delivered`
                        : campaign.scheduledAt
                          ? `Scheduled ${new Date(campaign.scheduledAt).toLocaleString()}`
                          : `Created ${new Date(campaign.createdAt).toLocaleDateString()}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDeliveriesFor(campaign)}
                    >
                      Deliveries ({campaign.deliveryCount})
                    </Button>
                    {canSend &&
                    ['draft', 'scheduled'].includes(campaign.status) ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setEditor({
                              campaignId: campaign.id,
                              name: campaign.name,
                              channel:
                                campaign.channel as (typeof CHANNELS)[number],
                              subject: campaign.subject ?? '',
                              body: campaign.body ?? '',
                              audienceType:
                                campaign.audienceType as CampaignForm['audienceType'],
                              audiencePlanCode:
                                (campaign.audienceFilter as {
                                  planCode?: string
                                })?.planCode ?? '',
                              scheduledAt: '',
                            })
                          }
                        >
                          Edit
                        </Button>
                        <Button size="sm" onClick={() => setSendTarget(campaign)}>
                          <Send className="size-3.5" /> Send now
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() =>
                            mutations.campaignAction.mutate(
                              { campaignId: campaign.id, action: 'cancel' },
                              {
                                onSuccess: () =>
                                  notifySuccess('Campaign canceled.'),
                                onError: (error) =>
                                  notifyError(getErrorMessage(error)),
                              },
                            )
                          }
                        >
                          Cancel
                        </Button>
                      </>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="templates" className="mt-4">
          {(templatesQuery.data ?? []).length === 0 ? (
            <WorkspaceEmptyState
              title="No templates"
              description="Run pnpm db:seed to provision the default templates."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {(templatesQuery.data ?? []).map((template) => (
                <article
                  key={template.id}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-sm font-semibold">{template.key}</code>
                    <StatusChip tone="info">
                      {template.channel.replaceAll('_', ' ')}
                    </StatusChip>
                  </div>
                  {template.subject ? (
                    <p className="text-sm font-medium">{template.subject}</p>
                  ) : null}
                  <p className="text-sm text-muted-foreground">
                    {template.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="inbox" className="mt-4">
          {(inboxQuery.data ?? []).length === 0 ? (
            <WorkspaceEmptyState
              title="Inbox empty"
              description="In-app platform notifications addressed to you appear here."
            />
          ) : (
            <div className="flex flex-col gap-2">
              {(inboxQuery.data ?? []).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="text-start"
                  onClick={() => {
                    if (!entry.isRead) {
                      mutations.markRead.mutate({ deliveryId: entry.id })
                    }
                  }}
                >
                  <WorkspaceTimelineItem
                    leading={new Date(entry.createdAt).toLocaleDateString()}
                    title={entry.title ?? 'Notification'}
                    description={entry.body}
                    className={entry.isRead ? 'opacity-70' : 'border-primary/40'}
                  />
                </button>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <DrawerForm
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditor(null)
          }
        }}
        title={editor?.campaignId ? 'Edit campaign' : 'New campaign'}
        description="In-app campaigns deliver immediately; external channels are recorded and marked pending until a provider is configured in Global Settings."
        submitLabel="Save campaign"
        isPending={mutations.upsertCampaign.isPending}
        onSubmit={() => {
          if (!editor) {
            return
          }
          mutations.upsertCampaign.mutate(
            {
              campaignId: editor.campaignId,
              name: editor.name.trim(),
              channel: editor.channel,
              subject: editor.subject.trim() || null,
              body: editor.body.trim(),
              audienceType: editor.audienceType,
              audiencePlanCode:
                editor.audienceType === 'plan'
                  ? editor.audiencePlanCode || null
                  : null,
              scheduledAt: editor.scheduledAt
                ? new Date(editor.scheduledAt)
                : null,
            },
            {
              onSuccess: () => {
                notifySuccess('Campaign saved.')
                setEditor(null)
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }}
      >
        {editor ? (
          <>
            <Field label="Name" required>
              <input
                required
                value={editor.name}
                onChange={(event) =>
                  setEditor({ ...editor, name: event.target.value })
                }
                className={fieldInputClassName}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Channel">
                <select
                  value={editor.channel}
                  onChange={(event) =>
                    setEditor({
                      ...editor,
                      channel: event.target.value as CampaignForm['channel'],
                    })
                  }
                  className={fieldInputClassName}
                >
                  {CHANNELS.map((channel) => (
                    <option key={channel} value={channel}>
                      {channel.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Audience">
                <select
                  value={editor.audienceType}
                  onChange={(event) =>
                    setEditor({
                      ...editor,
                      audienceType: event.target
                        .value as CampaignForm['audienceType'],
                    })
                  }
                  className={fieldInputClassName}
                >
                  <option value="all_tenants">All tenants</option>
                  <option value="plan">By plan</option>
                  <option value="platform_users">Platform staff</option>
                </select>
              </Field>
            </div>
            {editor.audienceType === 'plan' ? (
              <Field label="Plan" required>
                <select
                  value={editor.audiencePlanCode}
                  onChange={(event) =>
                    setEditor({
                      ...editor,
                      audiencePlanCode: event.target.value,
                    })
                  }
                  className={fieldInputClassName}
                >
                  <option value="">Select a plan…</option>
                  {(plansQuery.data ?? []).map((plan) => (
                    <option key={plan.id} value={plan.code}>
                      {plan.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field label="Subject">
              <input
                value={editor.subject}
                onChange={(event) =>
                  setEditor({ ...editor, subject: event.target.value })
                }
                className={fieldInputClassName}
              />
            </Field>
            <Field label="Message" required>
              <textarea
                required
                value={editor.body}
                onChange={(event) =>
                  setEditor({ ...editor, body: event.target.value })
                }
                rows={5}
                className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary/50"
              />
            </Field>
            <Field label="Schedule (optional)" hint="Leave empty to keep as draft">
              <input
                type="datetime-local"
                value={editor.scheduledAt}
                onChange={(event) =>
                  setEditor({ ...editor, scheduledAt: event.target.value })
                }
                className={fieldInputClassName}
              />
            </Field>
          </>
        ) : null}
      </DrawerForm>

      <DrawerForm
        open={deliveriesFor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeliveriesFor(null)
          }
        }}
        title={`Deliveries: ${deliveriesFor?.name ?? ''}`}
        description="Per-recipient delivery status for this campaign."
        submitLabel="Close"
        onSubmit={() => setDeliveriesFor(null)}
        className="sm:max-w-xl"
      >
        {deliveriesQuery.isPending ? (
          <p className="text-sm text-muted-foreground">Loading deliveries…</p>
        ) : (deliveriesQuery.data ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No deliveries"
            description="Send the campaign to create delivery records."
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            {(deliveriesQuery.data ?? []).map((delivery) => (
              <div
                key={delivery.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
              >
                <span className="truncate">
                  {delivery.tenantName ?? delivery.recipientAddress ?? '—'}
                </span>
                <StatusChip
                  tone={
                    delivery.status === 'sent' || delivery.status === 'read'
                      ? 'success'
                      : delivery.status === 'pending'
                        ? 'warning'
                        : 'danger'
                  }
                >
                  {delivery.status}
                </StatusChip>
              </div>
            ))}
          </div>
        )}
      </DrawerForm>

      <ConfirmDialog
        open={sendTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSendTarget(null)
          }
        }}
        title="Send campaign"
        description={
          sendTarget
            ? `Send "${sendTarget.name}" to its ${sendTarget.audienceType.replaceAll('_', ' ')} audience now?`
            : undefined
        }
        isPending={mutations.campaignAction.isPending}
        onConfirm={() => {
          if (!sendTarget) {
            return
          }
          mutations.campaignAction.mutate(
            { campaignId: sendTarget.id, action: 'send' },
            {
              onSuccess: () => {
                notifySuccess('Campaign sent.')
                setSendTarget(null)
              },
              onError: (error) => notifyError(getErrorMessage(error)),
            },
          )
        }}
      />
    </WorkspacePage>
  )
}
