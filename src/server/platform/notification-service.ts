import type { CampaignUpsertInput } from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import { ConflictError, NotFoundError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import type { Prisma } from '#/server/db/generated/prisma/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'

// Platform Notification Center: templates, campaigns, and delivery records.
// IN_APP deliveries are genuinely delivered (they power the platform inbox);
// external channels (email/SMS/…) are recorded as PENDING with an explicit
// "provider not configured" marker — never silently faked as sent.

const CHANNEL_MAP = {
  email: 'EMAIL',
  sms: 'SMS',
  push: 'PUSH',
  whatsapp: 'WHATSAPP',
  in_app: 'IN_APP',
  webhook: 'WEBHOOK',
} as const

const AUDIENCE_MAP = {
  all_tenants: 'ALL_TENANTS',
  plan: 'PLAN',
  tenant_list: 'TENANT_LIST',
  platform_users: 'PLATFORM_USERS',
} as const

export async function listNotificationTemplates() {
  const templates = await prisma.platNotificationTemplate.findMany({
    where: { deletedAt: null },
    orderBy: { key: 'asc' },
  })

  return templates.map((template) => ({
    id: template.id,
    key: template.key,
    name: template.name,
    channel: template.channel.toLowerCase(),
    subject: template.subject,
    body: template.body,
    locale: template.locale,
    variables: template.variables,
    isActive: template.isActive,
  }))
}

const campaignInclude = {
  template: { select: { id: true, key: true, name: true } },
  _count: { select: { deliveries: true } },
} satisfies Prisma.PlatCampaignInclude

type CampaignRow = Prisma.PlatCampaignGetPayload<{
  include: typeof campaignInclude
}>

function serializeCampaign(campaign: CampaignRow) {
  return {
    id: campaign.id,
    name: campaign.name,
    channel: campaign.channel.toLowerCase(),
    templateKey: campaign.template?.key ?? null,
    subject: campaign.subject,
    body: campaign.body,
    audienceType: campaign.audienceType.toLowerCase(),
    audienceFilter: campaign.audienceFilter,
    status: campaign.status.toLowerCase(),
    scheduledAt: campaign.scheduledAt?.toISOString() ?? null,
    startedAt: campaign.startedAt?.toISOString() ?? null,
    completedAt: campaign.completedAt?.toISOString() ?? null,
    totalRecipients: campaign.totalRecipients,
    sentCount: campaign.sentCount,
    failedCount: campaign.failedCount,
    deliveryCount: campaign._count.deliveries,
    createdAt: campaign.createdAt.toISOString(),
  }
}

export type PlatCampaignItem = ReturnType<typeof serializeCampaign>

export async function listCampaigns() {
  const campaigns = await prisma.platCampaign.findMany({
    where: { deletedAt: null },
    include: campaignInclude,
    orderBy: { createdAt: 'desc' },
  })

  return campaigns.map(serializeCampaign)
}

export async function upsertCampaign(
  context: PlatformUserContext,
  input: CampaignUpsertInput,
) {
  const audienceFilter = {
    planCode: input.audiencePlanCode ?? null,
    tenantIds: input.audienceTenantIds ?? [],
  }

  const data = {
    name: input.name,
    channel: CHANNEL_MAP[input.channel],
    subject: input.subject ?? null,
    body: input.body,
    audienceType: AUDIENCE_MAP[input.audienceType],
    audienceFilter,
    scheduledAt: input.scheduledAt ?? null,
    ...(input.scheduledAt ? { status: 'SCHEDULED' as const } : {}),
  }

  const campaignId = await prisma.$transaction(async (tx) => {
    if (input.campaignId) {
      const existing = await tx.platCampaign.findFirst({
        where: { id: input.campaignId, deletedAt: null },
        select: { id: true, status: true },
      })
      if (!existing) {
        throw new NotFoundError('Campaign not found.')
      }
      if (!['DRAFT', 'SCHEDULED'].includes(existing.status)) {
        throw new ConflictError('Only draft or scheduled campaigns can be edited.')
      }

      await tx.platCampaign.update({
        where: { id: existing.id },
        data,
      })

      return existing.id
    }

    const campaign = await tx.platCampaign.create({
      data: { ...data, createdBy: context.profileId },
    })

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.campaign_created',
        entityType: 'plat_campaign',
        entityId: campaign.id,
        newValues: { name: input.name, channel: input.channel },
      },
      tx,
    )

    return campaign.id
  })

  return listCampaigns().then(
    (campaigns) => campaigns.find((campaign) => campaign.id === campaignId)!,
  )
}

type Recipient = {
  tenantId: string | null
  recipientProfileId: string | null
  recipientAddress: string | null
}

async function resolveAudience(campaign: {
  audienceType: 'ALL_TENANTS' | 'PLAN' | 'TENANT_LIST' | 'PLATFORM_USERS'
  audienceFilter: unknown
}): Promise<Array<Recipient>> {
  const filter = (campaign.audienceFilter ?? {}) as {
    planCode?: string | null
    tenantIds?: Array<string>
  }

  if (campaign.audienceType === 'PLATFORM_USERS') {
    const platUsers = await prisma.platUser.findMany({
      where: { deletedAt: null, status: 'ACTIVE' },
      select: { profile: { select: { id: true, email: true } } },
    })

    return platUsers.map((user) => ({
      tenantId: null,
      recipientProfileId: user.profile.id,
      recipientAddress: user.profile.email,
    }))
  }

  const tenants = await prisma.tenantAccount.findMany({
    where: {
      deletedAt: null,
      status: 'ACTIVE',
      ...(campaign.audienceType === 'TENANT_LIST'
        ? { id: { in: filter.tenantIds ?? [] } }
        : {}),
      ...(campaign.audienceType === 'PLAN' && filter.planCode
        ? { subscription: { plan: { code: filter.planCode } } }
        : {}),
    },
    select: {
      id: true,
      ownerProfile: { select: { id: true, email: true } },
      contactEmail: true,
    },
  })

  return tenants.map((tenant) => ({
    tenantId: tenant.id,
    recipientProfileId: tenant.ownerProfile?.id ?? null,
    recipientAddress: tenant.ownerProfile?.email ?? tenant.contactEmail,
  }))
}

export async function applyCampaignAction(
  context: PlatformUserContext,
  input: { campaignId: string; action: 'send' | 'cancel' },
) {
  const campaign = await prisma.platCampaign.findFirst({
    where: { id: input.campaignId, deletedAt: null },
  })
  if (!campaign) {
    throw new NotFoundError('Campaign not found.')
  }

  if (input.action === 'cancel') {
    if (!['DRAFT', 'SCHEDULED'].includes(campaign.status)) {
      throw new ConflictError('Only draft or scheduled campaigns can be canceled.')
    }

    await prisma.platCampaign.update({
      where: { id: campaign.id },
      data: { status: 'CANCELED' },
    })
    await createAuditLog({
      tenantId: null,
      actorProfileId: context.profileId,
      actionKey: 'platform.campaign_canceled',
      entityType: 'plat_campaign',
      entityId: campaign.id,
    })

    return listCampaigns()
  }

  if (!['DRAFT', 'SCHEDULED'].includes(campaign.status)) {
    throw new ConflictError('This campaign has already been sent or canceled.')
  }

  const recipients = await resolveAudience({
    audienceType: campaign.audienceType,
    audienceFilter: campaign.audienceFilter,
  })
  const isInApp = campaign.channel === 'IN_APP'
  const now = new Date()

  await prisma.$transaction(async (tx) => {
    await tx.platCampaign.update({
      where: { id: campaign.id },
      data: { status: 'SENDING', startedAt: now },
    })

    if (recipients.length > 0) {
      await tx.platNotificationDelivery.createMany({
        data: recipients.map((recipient) => ({
          campaignId: campaign.id,
          channel: campaign.channel,
          tenantId: recipient.tenantId,
          recipientProfileId: recipient.recipientProfileId,
          recipientAddress: recipient.recipientAddress,
          title: campaign.subject ?? campaign.name,
          body: campaign.body ?? '',
          status: isInApp ? 'SENT' : 'PENDING',
          ...(isInApp
            ? { sentAt: now }
            : { error: 'Delivery provider not configured.' }),
        })),
      })
    }

    await tx.platCampaign.update({
      where: { id: campaign.id },
      data: {
        status: 'SENT',
        completedAt: new Date(),
        totalRecipients: recipients.length,
        sentCount: isInApp ? recipients.length : 0,
        failedCount: 0,
      },
    })

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.campaign_sent',
        entityType: 'plat_campaign',
        entityId: campaign.id,
        newValues: {
          recipients: recipients.length,
          channel: campaign.channel.toLowerCase(),
          delivered: isInApp,
        },
      },
      tx,
    )
  })

  return listCampaigns()
}

export async function listMyPlatformNotifications(profileId: string) {
  const deliveries = await prisma.platNotificationDelivery.findMany({
    where: {
      channel: 'IN_APP',
      recipientProfileId: profileId,
      status: { in: ['SENT', 'READ'] },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  return deliveries.map((delivery) => ({
    id: delivery.id,
    title: delivery.title,
    body: delivery.body,
    isRead: delivery.status === 'READ',
    createdAt: delivery.createdAt.toISOString(),
  }))
}

export async function markPlatformNotificationRead(
  profileId: string,
  deliveryId: string,
) {
  await prisma.platNotificationDelivery.updateMany({
    where: { id: deliveryId, recipientProfileId: profileId, channel: 'IN_APP' },
    data: { status: 'READ', readAt: new Date() },
  })

  return listMyPlatformNotifications(profileId)
}

export async function listCampaignDeliveries(campaignId: string) {
  const deliveries = await prisma.platNotificationDelivery.findMany({
    where: { campaignId },
    include: { tenant: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })

  return deliveries.map((delivery) => ({
    id: delivery.id,
    tenantName: delivery.tenant?.name ?? null,
    recipientAddress: delivery.recipientAddress,
    status: delivery.status.toLowerCase(),
    error: delivery.error,
    sentAt: delivery.sentAt?.toISOString() ?? null,
    readAt: delivery.readAt?.toISOString() ?? null,
  }))
}
