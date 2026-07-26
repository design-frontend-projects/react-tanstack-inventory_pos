import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for parent communication: message templates, the
// per-recipient message log, campaign links (mirroring CRM campaigns), support
// ticket links, and the notification automation rules.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Templates --------------------------------------------------------------

export interface MessageTemplateWriteInput {
  code: string
  name: string
  channelCode?: string
  languageCode?: string
  subject?: string | null
  bodyTemplate: string
  categoryCode?: string
  variables?: JsonInput
  isSystem?: boolean
  isActive?: boolean
}

export function listMessageTemplates(
  tenantId: string,
  filters: {
    categoryCode?: string
    channelCode?: string
    languageCode?: string
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolMessageTemplate.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.categoryCode ? { categoryCode: filters.categoryCode } : {}),
      ...(filters.channelCode ? { channelCode: filters.channelCode } : {}),
      ...(filters.languageCode ? { languageCode: filters.languageCode } : {}),
    },
    orderBy: [{ categoryCode: 'asc' }, { name: 'asc' }],
  })
}

export function findMessageTemplateById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolMessageTemplate.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function findMessageTemplateByCode(
  tenantId: string,
  code: string,
  languageCode: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolMessageTemplate.findFirst({
    where: { ...alive(tenantId), code, languageCode, isActive: true },
  })
}

export function createMessageTemplate(
  tenantId: string,
  input: MessageTemplateWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolMessageTemplate.create({
    data: {
      tenantId,
      ...input,
      variables: input.variables ?? [],
      ...auditCreate(actorId),
    },
  })
}

export async function updateMessageTemplate(
  tenantId: string,
  id: string,
  input: Partial<MessageTemplateWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolMessageTemplate.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findMessageTemplateById(tenantId, id, client)
}

export async function softDeleteMessageTemplate(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  // System templates are referenced by notification rules and stay put.
  const result = await client.schoolMessageTemplate.updateMany({
    where: { id, ...alive(tenantId), isSystem: false },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}

// --- Announcements ----------------------------------------------------------

export interface AnnouncementWriteInput {
  campusId?: string | null
  academicYearId?: string | null
  announcementNumber: string
  title: string
  body: string
  categoryCode?: string
  audienceCode?: string
  gradeLevelId?: string | null
  sectionId?: string | null
  templateId?: string | null
  channelCodes?: JsonInput
  priorityCode?: string
  isPinned?: boolean
  attachmentPath?: string | null
  publishAt?: Date | null
  expiresAt?: Date | null
}

export interface AnnouncementFilters {
  statusCode?: string
  categoryCode?: string
  audienceCode?: string
  isPinned?: boolean
  search?: string
}

function announcementWhere(tenantId: string, filters: AnnouncementFilters) {
  return {
    ...alive(tenantId),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.categoryCode ? { categoryCode: filters.categoryCode } : {}),
    ...(filters.audienceCode ? { audienceCode: filters.audienceCode } : {}),
    ...(filters.isPinned !== undefined ? { isPinned: filters.isPinned } : {}),
    ...(filters.search
      ? {
          OR: [
            {
              title: { contains: filters.search, mode: 'insensitive' as const },
            },
            {
              announcementNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
}

export async function listAnnouncements(
  tenantId: string,
  filters: AnnouncementFilters = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = announcementWhere(tenantId, filters)
  const [rows, total] = await Promise.all([
    client.schoolAnnouncement.findMany({
      where,
      // Pinned notices float to the top of the board, then newest first.
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolAnnouncement.count({ where }),
  ])
  return { rows, total }
}

export function findAnnouncementById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAnnouncement.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createAnnouncement(
  tenantId: string,
  input: AnnouncementWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAnnouncement.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateAnnouncement(
  tenantId: string,
  id: string,
  input: Partial<AnnouncementWriteInput> & {
    statusCode?: string
    recipientCount?: number
    deliveredCount?: number
    readCount?: number
    publishedAt?: Date | null
    publishedByProfileId?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolAnnouncement.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findAnnouncementById(tenantId, id, client)
}

export async function softDeleteAnnouncement(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  // A published notice is history: it is archived, never silently removed.
  const result = await client.schoolAnnouncement.updateMany({
    where: { id, ...alive(tenantId), statusCode: 'draft' },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

export function countAnnouncementsByStatus(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolAnnouncement.groupBy({
    by: ['statusCode'],
    where: alive(tenantId),
    _count: { _all: true },
  })
}

// --- Parent messages --------------------------------------------------------

export interface ParentMessageWriteInput {
  campusId?: string | null
  guardianId?: string | null
  studentId?: string | null
  sectionId?: string | null
  templateId?: string | null
  announcementId?: string | null
  campaignLinkId?: string | null
  messageType?: string
  channelCode?: string
  directionCode?: string
  recipientName?: string | null
  recipientAddress?: string | null
  subject?: string | null
  body: string
  triggerCode?: string | null
  relatedEntityType?: string | null
  relatedEntityId?: string | null
  sentByProfileId?: string | null
}

export async function listParentMessages(
  tenantId: string,
  filters: {
    guardianId?: string
    studentId?: string
    sectionId?: string
    announcementId?: string
    channelCode?: string
    statusCode?: string
    messageType?: string
    from?: Date
    to?: Date
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.guardianId ? { guardianId: filters.guardianId } : {}),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
    ...(filters.announcementId
      ? { announcementId: filters.announcementId }
      : {}),
    ...(filters.channelCode ? { channelCode: filters.channelCode } : {}),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.messageType ? { messageType: filters.messageType } : {}),
    ...(filters.from || filters.to
      ? {
          createdAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
    ...(filters.search
      ? {
          OR: [
            {
              subject: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              recipientName: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              recipientAddress: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolParentMessage.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolParentMessage.count({ where }),
  ])
  return { rows, total }
}

export function createParentMessages(
  tenantId: string,
  rows: Array<ParentMessageWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  if (rows.length === 0) {
    return Promise.resolve({ count: 0 })
  }

  return client.schoolParentMessage.createMany({
    data: rows.map((row) => ({ tenantId, ...row, ...auditCreate(actorId) })),
  })
}

export function updateParentMessageDelivery(
  tenantId: string,
  ids: Array<string>,
  input: {
    statusCode: string
    sentAt?: Date | null
    deliveredAt?: Date | null
    failureReason?: string | null
    notificationId?: string | null
  },
  client: PrismaClientLike = prisma,
) {
  return client.schoolParentMessage.updateMany({
    where: { tenantId, id: { in: ids } },
    data: definedOnly(input),
  })
}

export function countMessagesByChannel(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolParentMessage.groupBy({
    by: ['channelCode', 'statusCode'],
    where: { ...alive(tenantId), createdAt: { gte: from, lte: to } },
    _count: { _all: true },
  })
}

// --- Campaign links ---------------------------------------------------------

export interface CampaignLinkWriteInput {
  crmCampaignId?: string | null
  code: string
  name: string
  campaignType?: string
  audienceCode?: string
  templateId?: string | null
  academicYearId?: string | null
  gradeLevelId?: string | null
  startsAt?: Date | null
  endsAt?: Date | null
}

export function listCampaignLinks(
  tenantId: string,
  filters: { statusCode?: string; campaignType?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolCampaignLink.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.campaignType ? { campaignType: filters.campaignType } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })
}

export function findCampaignLinkById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolCampaignLink.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createCampaignLink(
  tenantId: string,
  input: CampaignLinkWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolCampaignLink.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateCampaignLink(
  tenantId: string,
  id: string,
  input: Partial<CampaignLinkWriteInput> & {
    statusCode?: string
    targetCount?: number
    sentCount?: number
    deliveredCount?: number
    responseCount?: number
    conversionCount?: number
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolCampaignLink.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findCampaignLinkById(tenantId, id, client)
}

// --- Support tickets --------------------------------------------------------

export interface SupportTicketWriteInput {
  ticketNumber: string
  crmTicketId?: string | null
  campusId?: string | null
  subjectType?: string
  studentId?: string | null
  guardianId?: string | null
  staffProfileId?: string | null
  categoryCode?: string
  priorityCode?: string
  title: string
  description?: string | null
  assignedStaffId?: string | null
  dueAt?: Date | null
}

export async function listSupportTickets(
  tenantId: string,
  filters: {
    statusCode?: string
    priorityCode?: string
    categoryCode?: string
    studentId?: string
    guardianId?: string
    assignedStaffId?: string
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.priorityCode ? { priorityCode: filters.priorityCode } : {}),
    ...(filters.categoryCode ? { categoryCode: filters.categoryCode } : {}),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.guardianId ? { guardianId: filters.guardianId } : {}),
    ...(filters.assignedStaffId
      ? { assignedStaffId: filters.assignedStaffId }
      : {}),
    ...(filters.search
      ? {
          OR: [
            {
              title: { contains: filters.search, mode: 'insensitive' as const },
            },
            {
              ticketNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolSupportTicketLink.findMany({
      where,
      orderBy: [{ priorityCode: 'asc' }, { createdAt: 'desc' }],
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolSupportTicketLink.count({ where }),
  ])
  return { rows, total }
}

export function findSupportTicketById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolSupportTicketLink.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createSupportTicket(
  tenantId: string,
  input: SupportTicketWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolSupportTicketLink.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateSupportTicket(
  tenantId: string,
  id: string,
  input: Partial<SupportTicketWriteInput> & {
    statusCode?: string
    resolvedAt?: Date | null
    resolutionNote?: string | null
    satisfactionScore?: number | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolSupportTicketLink.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findSupportTicketById(tenantId, id, client)
}

export function countTicketsByStatus(
  tenantId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolSupportTicketLink.groupBy({
    by: ['statusCode'],
    where: alive(tenantId),
    _count: { _all: true },
  })
}

// --- Notification rules -----------------------------------------------------

export interface NotificationRuleWriteInput {
  code: string
  name: string
  triggerCode: string
  channelCodes?: JsonInput
  templateId?: string | null
  audienceCode?: string
  conditionJson?: JsonInput
  delayMinutes?: number
  quietHoursFrom?: string | null
  quietHoursTo?: string | null
  isActive?: boolean
}

export function listNotificationRules(
  tenantId: string,
  filters: { triggerCode?: string; isActive?: boolean } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolNotificationRule.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.triggerCode ? { triggerCode: filters.triggerCode } : {}),
      ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
    },
    orderBy: { name: 'asc' },
  })
}

export function findNotificationRuleById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolNotificationRule.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function findActiveRuleForTrigger(
  tenantId: string,
  triggerCode: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolNotificationRule.findFirst({
    where: { ...alive(tenantId), triggerCode, isActive: true },
  })
}

export function createNotificationRule(
  tenantId: string,
  input: NotificationRuleWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolNotificationRule.create({
    data: {
      tenantId,
      ...input,
      channelCodes: input.channelCodes ?? ['in_app'],
      conditionJson: input.conditionJson ?? {},
      ...auditCreate(actorId),
    },
  })
}

export async function updateNotificationRule(
  tenantId: string,
  id: string,
  input: Partial<NotificationRuleWriteInput> & { lastFiredAt?: Date | null },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolNotificationRule.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findNotificationRuleById(tenantId, id, client)
}

export async function softDeleteNotificationRule(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolNotificationRule.updateMany({
    where: { id, ...alive(tenantId) },
    data: { deletedAt: new Date(), deletedBy: actorId, isActive: false },
  })
  return result.count > 0
}
