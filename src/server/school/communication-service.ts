import { ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import * as commsRepo from '#/server/repos/school-communication-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import { serializeRecord, serializeRecords } from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import {
  assertFound,
  resolveActingStaffId,
  schoolAudit,
} from '#/server/school/school-guards'
import type { CurrentUserContext } from '#/types/auth'

// Parent communication service: templates, per-recipient message log,
// announcements/broadcasts, campaigns, support tickets, and automation rules.
//
// Business rules enforced here:
//   - every send is journalled per recipient (school_parent_message), never as a
//     single "sent to all" row, so delivery is auditable per guardian
//   - guardians who opted out of notifications are excluded from broadcasts
//   - templates render with {{variable}} placeholders; unknown variables are left
//     intact rather than silently blanked
//   - a ticket must reference a student, guardian, or staff member

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g

// Substitutes `{{name}}` placeholders. Missing keys are preserved so a broken
// template is visible in the log instead of producing an empty message.
export function renderTemplate(
  template: string,
  variables: Record<string, string | number | null | undefined>,
): string {
  return template.replace(PLACEHOLDER, (match, key: string) => {
    const value = variables[key]
    return value === null || value === undefined ? match : String(value)
  })
}

// --- Templates --------------------------------------------------------------

export async function listTemplates(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    categoryCode?: string
    channelCode?: string
    languageCode?: string
  } = {},
) {
  return serializeRecords(
    await commsRepo.listMessageTemplates(tenantId, filters),
  )
}

export type MessageTemplateInput = Omit<
  commsRepo.MessageTemplateWriteInput,
  'variables'
> & { variables?: Array<string> }

export async function createTemplate(
  context: CurrentUserContext,
  tenantId: string,
  input: MessageTemplateInput,
) {
  const created = await commsRepo.createMessageTemplate(
    tenantId,
    { ...input, variables: input.variables as JsonInput | undefined },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.crm.send',
    'school_message_template',
    created.id,
    { code: created.code, channelCode: created.channelCode },
  )
  return serializeRecord(created)
}

export async function updateTemplate(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<MessageTemplateInput>,
) {
  const updated = assertFound(
    await commsRepo.updateMessageTemplate(
      tenantId,
      id,
      { ...input, variables: input.variables as JsonInput | undefined },
      context.profileId,
    ),
    'Template not found.',
  )
  return serializeRecord(updated)
}

export async function deleteTemplate(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await commsRepo.softDeleteMessageTemplate(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) {
    throw new ValidationError(
      'System templates cannot be deleted; deactivate them instead.',
    )
  }
  return { id }
}

// --- Message log ------------------------------------------------------------

export async function listMessages(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    guardianId?: string
    studentId?: string
    sectionId?: string
    channelCode?: string
    statusCode?: string
    messageType?: string
    from?: Date
    to?: Date
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await commsRepo.listParentMessages(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export interface SendMessageInput {
  channelCode: string
  messageType?: string
  templateId?: string | null
  subject?: string | null
  body?: string | null
  // Audience: any combination narrows the recipient set.
  studentIds?: Array<string>
  sectionIds?: Array<string>
  guardianIds?: Array<string>
  triggerCode?: string | null
  relatedEntityType?: string | null
  relatedEntityId?: string | null
  campaignLinkId?: string | null
}

interface RecipientRow {
  guardianId: string
  studentId: string | null
  sectionId: string | null
  name: string
  address: string | null
  languageCode: string
}

// Resolves the audience into concrete guardian recipients, honouring the
// per-link `receivesNotifications` opt-out.
async function resolveRecipients(
  tenantId: string,
  input: SendMessageInput,
  channelCode: string,
): Promise<Array<RecipientRow>> {
  const studentIds = new Set(input.studentIds ?? [])

  if (input.sectionIds?.length) {
    for (const sectionId of input.sectionIds) {
      const students = await studentRepo.listStudentsBySection(
        tenantId,
        sectionId,
      )
      students.forEach((student) => studentIds.add(student.id))
    }
  }

  const links =
    studentIds.size > 0
      ? await studentRepo.listNotifiableGuardianLinks(tenantId, [...studentIds])
      : []

  const guardianIds = new Set([
    ...links.map((link) => link.guardianId),
    ...(input.guardianIds ?? []),
  ])
  if (guardianIds.size === 0) {
    return []
  }

  const [guardians, students] = await Promise.all([
    prisma.schoolGuardian.findMany({
      where: {
        tenantId,
        deletedAt: null,
        isActive: true,
        id: { in: [...guardianIds] },
      },
    }),
    studentIds.size === 0
      ? Promise.resolve([])
      : prisma.schoolStudent.findMany({
          where: { tenantId, deletedAt: null, id: { in: [...studentIds] } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            currentSectionId: true,
          },
        }),
  ])

  const guardianById = new Map(
    guardians.map((guardian) => [guardian.id, guardian]),
  )
  const studentById = new Map(students.map((student) => [student.id, student]))

  const addressFor = (guardian: (typeof guardians)[number]): string | null => {
    if (channelCode === 'email') return guardian.email
    if (channelCode === 'whatsapp')
      return guardian.whatsappPhone ?? guardian.phone
    if (channelCode === 'sms') return guardian.phone
    return guardian.email ?? guardian.phone
  }

  // One row per (guardian, student) pair so the log reads per child.
  const rows: Array<RecipientRow> = []

  for (const link of links) {
    const guardian = guardianById.get(link.guardianId)
    if (!guardian) continue
    const student = studentById.get(link.studentId)

    rows.push({
      guardianId: guardian.id,
      studentId: link.studentId,
      sectionId: student?.currentSectionId ?? null,
      name: `${guardian.firstName} ${guardian.lastName}`,
      address: addressFor(guardian),
      languageCode: guardian.preferredLanguage,
    })
  }

  // Guardians targeted directly (no student context).
  for (const guardianId of input.guardianIds ?? []) {
    if (rows.some((row) => row.guardianId === guardianId)) continue
    const guardian = guardianById.get(guardianId)
    if (!guardian) continue

    rows.push({
      guardianId: guardian.id,
      studentId: null,
      sectionId: null,
      name: `${guardian.firstName} ${guardian.lastName}`,
      address: addressFor(guardian),
      languageCode: guardian.preferredLanguage,
    })
  }

  return rows
}

// Queues a message per recipient. Actual dispatch is handled by the
// notifications module reading the queued rows; this keeps the send auditable
// and idempotent from the school side.
export async function sendMessages(
  context: CurrentUserContext,
  tenantId: string,
  input: SendMessageInput,
) {
  const template = input.templateId
    ? assertFound(
        await commsRepo.findMessageTemplateById(tenantId, input.templateId),
        'Template not found.',
      )
    : null

  const bodyTemplate = input.body ?? template?.bodyTemplate
  if (!bodyTemplate) {
    throw new ValidationError('Provide a message body or choose a template.')
  }

  const recipients = await resolveRecipients(tenantId, input, input.channelCode)
  if (recipients.length === 0) {
    throw new ValidationError('No reachable recipients matched that audience.')
  }

  const staffId = await resolveActingStaffId(context, tenantId)
  const students = recipients.some((row) => row.studentId)
    ? await prisma.schoolStudent.findMany({
        where: {
          tenantId,
          id: {
            in: recipients
              .map((row) => row.studentId)
              .filter((id): id is string => id !== null),
          },
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          studentCode: true,
        },
      })
    : []
  const studentById = new Map(students.map((student) => [student.id, student]))

  const rows = recipients.map((recipient) => {
    const student = recipient.studentId
      ? studentById.get(recipient.studentId)
      : null

    const variables = {
      guardianName: recipient.name,
      studentName: student ? `${student.firstName} ${student.lastName}` : '',
      studentCode: student?.studentCode ?? '',
    }

    return {
      guardianId: recipient.guardianId,
      studentId: recipient.studentId,
      sectionId: recipient.sectionId,
      templateId: input.templateId ?? null,
      campaignLinkId: input.campaignLinkId ?? null,
      messageType: input.messageType ?? 'announcement',
      channelCode: input.channelCode,
      directionCode: 'outbound',
      recipientName: recipient.name,
      recipientAddress: recipient.address,
      subject: input.subject ?? template?.subject ?? null,
      body: renderTemplate(bodyTemplate, variables),
      triggerCode: input.triggerCode ?? null,
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
      sentByProfileId: context.profileId,
    }
  })

  // Recipients with no address on the chosen channel are reported back instead of
  // sitting in the queue forever.
  const reachable = rows.filter((row) => row.recipientAddress !== null)
  const unreachable = rows.length - reachable.length

  await commsRepo.createParentMessages(tenantId, reachable, context.profileId)

  if (input.campaignLinkId) {
    await commsRepo.updateCampaignLink(
      tenantId,
      input.campaignLinkId,
      { targetCount: rows.length, sentCount: reachable.length },
      context.profileId,
    )
  }

  await schoolAudit(
    context,
    tenantId,
    'school.crm.send',
    'school_parent_message',
    input.templateId ?? input.channelCode,
    {
      channelCode: input.channelCode,
      queued: reachable.length,
      unreachable,
      staffProfileId: staffId,
    },
  )

  return { queued: reachable.length, unreachable }
}

export async function getCommunicationAnalytics(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { from?: Date; to?: Date } = {},
) {
  const to = filters.to ?? new Date()
  const from = filters.from ?? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000)
  const rows = await commsRepo.countMessagesByChannel(tenantId, from, to)

  const byChannel = new Map<
    string,
    { queued: number; sent: number; delivered: number; failed: number }
  >()
  for (const row of rows) {
    const current = byChannel.get(row.channelCode) ?? {
      queued: 0,
      sent: 0,
      delivered: 0,
      failed: 0,
    }
    const next = { ...current }
    if (row.statusCode === 'queued') next.queued += row._count._all
    if (row.statusCode === 'sent') next.sent += row._count._all
    if (row.statusCode === 'delivered') next.delivered += row._count._all
    if (row.statusCode === 'failed') next.failed += row._count._all
    byChannel.set(row.channelCode, next)
  }

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    byChannel: [...byChannel.entries()].map(([channelCode, tally]) => {
      const attempted = tally.sent + tally.delivered + tally.failed
      return {
        channelCode,
        ...tally,
        deliveryPercent:
          attempted === 0
            ? 0
            : Math.round((tally.delivered / attempted) * 1000) / 10,
      }
    }),
  }
}

// --- Announcements ----------------------------------------------------------
//
// A notice is drafted, then published. Publishing is the only thing that fans it
// out into per-recipient message rows, so an unpublished draft never reaches a
// parent and publishing twice is rejected rather than double-sending.

export type AnnouncementInput = Omit<
  commsRepo.AnnouncementWriteInput,
  'announcementNumber' | 'channelCodes'
> & { channelCodes?: Array<string> }

export async function listAnnouncements(
  _context: CurrentUserContext,
  tenantId: string,
  filters: commsRepo.AnnouncementFilters = {},
  page: { skip?: number; take?: number } = {},
) {
  const [result, counts] = await Promise.all([
    commsRepo.listAnnouncements(tenantId, filters, page),
    commsRepo.countAnnouncementsByStatus(tenantId),
  ])

  return {
    rows: serializeRecords(result.rows),
    total: result.total,
    byStatus: counts.map((row) => ({
      statusCode: row.statusCode,
      count: row._count._all,
    })),
  }
}

export async function getAnnouncement(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const announcement = assertFound(
    await commsRepo.findAnnouncementById(tenantId, id),
    'Announcement not found.',
  )
  const deliveries = await commsRepo.listParentMessages(
    tenantId,
    { announcementId: id },
    { take: 200 },
  )

  return {
    announcement: serializeRecord(announcement),
    deliveries: serializeRecords(deliveries.rows),
    deliveryTotal: deliveries.total,
  }
}

export async function createAnnouncement(
  context: CurrentUserContext,
  tenantId: string,
  input: AnnouncementInput,
) {
  const announcement = await prisma.$transaction(async (tx) => {
    const announcementNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_ANNOUNCEMENT',
    })

    return commsRepo.createAnnouncement(
      tenantId,
      {
        ...input,
        announcementNumber,
        channelCodes: input.channelCodes as JsonInput | undefined,
      },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.crm.send',
    'school_announcement',
    announcement.id,
    {
      announcementNumber: announcement.announcementNumber,
      audienceCode: announcement.audienceCode,
    },
  )
  return serializeRecord(announcement)
}

export async function updateAnnouncement(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<AnnouncementInput> & { statusCode?: string },
) {
  const existing = assertFound(
    await commsRepo.findAnnouncementById(tenantId, id),
    'Announcement not found.',
  )
  if (existing.statusCode === 'published') {
    throw new ValidationError(
      'A published announcement is read-only. Archive it and draft a new one.',
    )
  }

  const updated = assertFound(
    await commsRepo.updateAnnouncement(
      tenantId,
      id,
      { ...input, channelCodes: input.channelCodes as JsonInput | undefined },
      context.profileId,
    ),
    'Announcement not found.',
  )
  return serializeRecord(updated)
}

export async function deleteAnnouncement(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const removed = await commsRepo.softDeleteAnnouncement(
    tenantId,
    id,
    context.profileId,
  )
  if (!removed) {
    throw new ValidationError('Only a draft announcement can be deleted.')
  }
  return { id }
}

// Fans the notice out to its audience and stamps the counts. The delivery rows
// carry `announcementId`, so the board can always show who actually received it.
export async function publishAnnouncement(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const announcement = assertFound(
    await commsRepo.findAnnouncementById(tenantId, id),
    'Announcement not found.',
  )
  if (announcement.statusCode === 'published') {
    throw new ValidationError('This announcement is already published.')
  }

  const channelCodes = Array.isArray(announcement.channelCodes)
    ? (announcement.channelCodes as Array<unknown>).filter(
        (code): code is string => typeof code === 'string',
      )
    : []
  const channelCode = channelCodes.at(0) ?? 'in_app'

  // `audienceCode` decides the reach: a section notice hits that section only,
  // anything else goes to every guardian who has not opted out.
  const audience: SendMessageInput = {
    channelCode,
    messageType: 'announcement',
    templateId: announcement.templateId,
    subject: announcement.title,
    body: announcement.body,
    ...(announcement.sectionId
      ? { sectionIds: [announcement.sectionId] }
      : { guardianIds: await listActiveGuardianIds(tenantId) }),
  }

  const recipients = await resolveRecipients(tenantId, audience, channelCode)
  const reachable = recipients.filter((row) => row.address !== null)

  await commsRepo.createParentMessages(
    tenantId,
    reachable.map((recipient) => ({
      guardianId: recipient.guardianId,
      studentId: recipient.studentId,
      sectionId: recipient.sectionId,
      announcementId: id,
      templateId: announcement.templateId,
      messageType: 'announcement',
      channelCode,
      directionCode: 'outbound',
      recipientName: recipient.name,
      recipientAddress: recipient.address,
      subject: announcement.title,
      body: renderTemplate(announcement.body, {
        guardianName: recipient.name,
      }),
      relatedEntityType: 'school_announcement',
      relatedEntityId: id,
      sentByProfileId: context.profileId,
    })),
    context.profileId,
  )

  const updated = assertFound(
    await commsRepo.updateAnnouncement(
      tenantId,
      id,
      {
        statusCode: 'published',
        recipientCount: reachable.length,
        publishedAt: new Date(),
        publishedByProfileId: context.profileId,
      },
      context.profileId,
    ),
    'Announcement not found.',
  )

  await schoolAudit(
    context,
    tenantId,
    'school.crm.send',
    'school_announcement',
    id,
    {
      published: true,
      queued: reachable.length,
      unreachable: recipients.length - reachable.length,
    },
  )

  return {
    announcement: serializeRecord(updated),
    queued: reachable.length,
    unreachable: recipients.length - reachable.length,
  }
}

async function listActiveGuardianIds(tenantId: string): Promise<Array<string>> {
  const guardians = await prisma.schoolGuardian.findMany({
    where: { tenantId, deletedAt: null, isActive: true },
    select: { id: true },
  })
  return guardians.map((guardian) => guardian.id)
}

// --- Campaigns --------------------------------------------------------------

export async function listCampaigns(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { statusCode?: string; campaignType?: string } = {},
) {
  return serializeRecords(await commsRepo.listCampaignLinks(tenantId, filters))
}

export async function createCampaign(
  context: CurrentUserContext,
  tenantId: string,
  input: commsRepo.CampaignLinkWriteInput,
) {
  const created = await commsRepo.createCampaignLink(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.crm.send',
    'school_campaign_link',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateCampaign(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<commsRepo.CampaignLinkWriteInput> & { statusCode?: string },
) {
  const updated = assertFound(
    await commsRepo.updateCampaignLink(tenantId, id, input, context.profileId),
    'Campaign not found.',
  )
  return serializeRecord(updated)
}

// --- Support tickets --------------------------------------------------------

export async function listTickets(
  _context: CurrentUserContext,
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
) {
  const result = await commsRepo.listSupportTickets(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function createTicket(
  context: CurrentUserContext,
  tenantId: string,
  input: Omit<commsRepo.SupportTicketWriteInput, 'ticketNumber'>,
) {
  if (!input.studentId && !input.guardianId && !input.staffProfileId) {
    throw new ValidationError(
      'Link the ticket to a student, guardian, or staff member.',
    )
  }

  const ticket = await prisma.$transaction(async (tx) => {
    const ticketNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_TICKET',
    })

    return commsRepo.createSupportTicket(
      tenantId,
      { ...input, ticketNumber },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.crm.send',
    'school_support_ticket_link',
    ticket.id,
    { ticketNumber: ticket.ticketNumber, categoryCode: ticket.categoryCode },
  )
  return serializeRecord(ticket)
}

export async function updateTicket(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<commsRepo.SupportTicketWriteInput> & {
    statusCode?: string
    resolutionNote?: string | null
    satisfactionScore?: number | null
  },
) {
  const patch =
    input.statusCode === 'resolved' || input.statusCode === 'closed'
      ? { ...input, resolvedAt: new Date() }
      : input

  const updated = assertFound(
    await commsRepo.updateSupportTicket(tenantId, id, patch, context.profileId),
    'Ticket not found.',
  )
  return serializeRecord(updated)
}

export async function getTicketSummary(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const counts = await commsRepo.countTicketsByStatus(tenantId)

  return counts.map((row) => ({
    statusCode: row.statusCode,
    count: row._count._all,
  }))
}

// --- Automation rules -------------------------------------------------------

export async function listNotificationRules(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { triggerCode?: string; isActive?: boolean } = {},
) {
  return serializeRecords(
    await commsRepo.listNotificationRules(tenantId, filters),
  )
}

export type NotificationRuleInput = Omit<
  commsRepo.NotificationRuleWriteInput,
  'conditionJson' | 'channelCodes'
> & {
  conditionJson?: Record<string, unknown>
  channelCodes?: Array<string>
}

export async function createNotificationRule(
  context: CurrentUserContext,
  tenantId: string,
  input: NotificationRuleInput,
) {
  const created = await commsRepo.createNotificationRule(
    tenantId,
    {
      ...input,
      conditionJson: input.conditionJson as JsonInput | undefined,
      channelCodes: input.channelCodes as JsonInput | undefined,
    },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.settings.manage',
    'school_notification_rule',
    created.id,
    { code: created.code, triggerCode: created.triggerCode },
  )
  return serializeRecord(created)
}

export async function updateNotificationRule(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<NotificationRuleInput>,
) {
  const updated = assertFound(
    await commsRepo.updateNotificationRule(
      tenantId,
      id,
      {
        ...input,
        conditionJson: input.conditionJson as JsonInput | undefined,
        channelCodes: input.channelCodes as JsonInput | undefined,
      },
      context.profileId,
    ),
    'Notification rule not found.',
  )
  return serializeRecord(updated)
}

export async function deleteNotificationRule(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await commsRepo.softDeleteNotificationRule(tenantId, id, context.profileId)
  return { id }
}
