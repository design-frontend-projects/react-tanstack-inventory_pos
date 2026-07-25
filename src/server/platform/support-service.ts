import type {
  TicketCreateInput,
  TicketListInput,
} from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import { ConflictError, NotFoundError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import type { Prisma } from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'
import { createAuditLog } from '#/server/repos/audit-log-repo'

// Support Center: tickets, threaded replies (internal notes included), and the
// knowledge base. Ticket numbers are sequential (PT-000001).

const ticketInclude = {
  tenant: { select: { id: true, name: true } },
  assignedPlatUser: {
    include: {
      profile: { select: { email: true, firstName: true, lastName: true } },
    },
  },
  _count: { select: { messages: true } },
} satisfies Prisma.PlatSupportTicketInclude

type TicketRow = Prisma.PlatSupportTicketGetPayload<{
  include: typeof ticketInclude
}>

function assigneeName(ticket: TicketRow): string | null {
  const profile = ticket.assignedPlatUser?.profile
  if (!profile) {
    return null
  }
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ')
  return name.length > 0 ? name : profile.email
}

function serializeTicket(ticket: TicketRow) {
  return {
    id: ticket.id,
    number: ticket.number,
    tenantId: ticket.tenantId,
    tenantName: ticket.tenant?.name ?? null,
    requesterEmail: ticket.requesterEmail,
    requesterName: ticket.requesterName,
    subject: ticket.subject,
    description: ticket.description,
    type: ticket.type.toLowerCase(),
    priority: ticket.priority.toLowerCase(),
    status: ticket.status.toLowerCase(),
    assignedPlatUserId: ticket.assignedPlatUserId,
    assigneeName: assigneeName(ticket),
    tags: ticket.tags,
    messageCount: ticket._count.messages,
    firstResponseAt: ticket.firstResponseAt?.toISOString() ?? null,
    escalatedAt: ticket.escalatedAt?.toISOString() ?? null,
    resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
    closedAt: ticket.closedAt?.toISOString() ?? null,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
  }
}

export type PlatTicketItem = ReturnType<typeof serializeTicket>

async function nextTicketNumber(
  client: PrismaClientLike = prisma,
): Promise<string> {
  const latest = await client.platSupportTicket.findFirst({
    orderBy: { number: 'desc' },
    select: { number: true },
  })
  const lastSequence = latest
    ? Number.parseInt(latest.number.replace(/^PT-/, ''), 10)
    : 0

  return `PT-${String((Number.isFinite(lastSequence) ? lastSequence : 0) + 1).padStart(6, '0')}`
}

export async function listSupportTickets(input: TicketListInput) {
  const where: Prisma.PlatSupportTicketWhereInput = {
    deletedAt: null,
    ...(input.status && input.status !== 'all'
      ? {
          status: input.status.toUpperCase() as
            | 'OPEN'
            | 'IN_PROGRESS'
            | 'PENDING_CUSTOMER'
            | 'ESCALATED'
            | 'RESOLVED'
            | 'CLOSED',
        }
      : {}),
    ...(input.priority && input.priority !== 'all'
      ? {
          priority: input.priority.toUpperCase() as
            | 'LOW'
            | 'MEDIUM'
            | 'HIGH'
            | 'URGENT',
        }
      : {}),
    ...(input.assignedPlatUserId
      ? { assignedPlatUserId: input.assignedPlatUserId }
      : {}),
    ...(input.search
      ? {
          OR: [
            { number: { contains: input.search, mode: 'insensitive' } },
            { subject: { contains: input.search, mode: 'insensitive' } },
            {
              requesterEmail: { contains: input.search, mode: 'insensitive' },
            },
            { tenant: { name: { contains: input.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  }

  const [rows, total] = await Promise.all([
    prisma.platSupportTicket.findMany({
      where,
      include: ticketInclude,
      orderBy: [{ status: 'asc' }, { priority: 'desc' }, { createdAt: 'desc' }],
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.platSupportTicket.count({ where }),
  ])

  return {
    rows: rows.map(serializeTicket),
    total,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function getSupportTicketDetail(ticketId: string) {
  const ticket = await prisma.platSupportTicket.findFirst({
    where: { id: ticketId, deletedAt: null },
    include: ticketInclude,
  })
  if (!ticket) {
    throw new NotFoundError('Ticket not found.')
  }

  const messages = await prisma.platSupportMessage.findMany({
    where: { ticketId },
    orderBy: { createdAt: 'asc' },
  })

  return {
    ...serializeTicket(ticket),
    messages: messages.map((message) => ({
      id: message.id,
      authorType: message.authorType.toLowerCase(),
      authorName: message.authorName,
      body: message.body,
      isInternal: message.isInternal,
      createdAt: message.createdAt.toISOString(),
    })),
  }
}

export async function createSupportTicket(
  context: PlatformUserContext,
  input: TicketCreateInput,
) {
  const typeMap = {
    question: 'QUESTION',
    incident: 'INCIDENT',
    problem: 'PROBLEM',
    feature_request: 'FEATURE_REQUEST',
    billing: 'BILLING',
  } as const
  const priorityMap = {
    low: 'LOW',
    medium: 'MEDIUM',
    high: 'HIGH',
    urgent: 'URGENT',
  } as const

  const ticketId = await prisma.$transaction(async (tx) => {
    const number = await nextTicketNumber(tx)
    const ticket = await tx.platSupportTicket.create({
      data: {
        number,
        tenantId: input.tenantId ?? null,
        requesterEmail: input.requesterEmail ?? null,
        requesterName: input.requesterName ?? null,
        subject: input.subject,
        description: input.description,
        type: typeMap[input.type],
        priority: priorityMap[input.priority],
        tags: input.tags,
        createdBy: context.profileId,
      },
    })

    await createAuditLog(
      {
        tenantId: input.tenantId ?? null,
        actorProfileId: context.profileId,
        actionKey: 'platform.support_ticket_created',
        entityType: 'plat_support_ticket',
        entityId: ticket.id,
        newValues: { number, subject: input.subject },
      },
      tx,
    )

    return ticket.id
  })

  return getSupportTicketDetail(ticketId)
}

export async function replyToSupportTicket(
  context: PlatformUserContext,
  input: { ticketId: string; body: string; isInternal: boolean },
) {
  const ticket = await prisma.platSupportTicket.findFirst({
    where: { id: input.ticketId, deletedAt: null },
    select: { id: true, tenantId: true, status: true, firstResponseAt: true },
  })
  if (!ticket) {
    throw new NotFoundError('Ticket not found.')
  }
  if (ticket.status === 'CLOSED') {
    throw new ConflictError('This ticket is closed. Reopen it to reply.')
  }

  await prisma.$transaction(async (tx) => {
    await tx.platSupportMessage.create({
      data: {
        ticketId: ticket.id,
        authorType: 'PLATFORM',
        authorProfileId: context.profileId,
        authorName: context.email,
        body: input.body,
        isInternal: input.isInternal,
      },
    })
    await tx.platSupportTicket.update({
      where: { id: ticket.id },
      data: {
        ...(ticket.firstResponseAt || input.isInternal
          ? {}
          : { firstResponseAt: new Date() }),
        ...(ticket.status === 'OPEN' && !input.isInternal
          ? { status: 'IN_PROGRESS' }
          : {}),
        updatedBy: context.profileId,
      },
    })
    await createAuditLog(
      {
        tenantId: ticket.tenantId,
        actorProfileId: context.profileId,
        actionKey: input.isInternal
          ? 'platform.support_internal_note'
          : 'platform.support_reply',
        entityType: 'plat_support_ticket',
        entityId: ticket.id,
      },
      tx,
    )
  })

  return getSupportTicketDetail(ticket.id)
}

export async function updateSupportTicket(
  context: PlatformUserContext,
  input: {
    ticketId: string
    status?:
      | 'open'
      | 'in_progress'
      | 'pending_customer'
      | 'escalated'
      | 'resolved'
      | 'closed'
    priority?: 'low' | 'medium' | 'high' | 'urgent'
    assignedPlatUserId?: string | null
    tags?: Array<string>
  },
) {
  const ticket = await prisma.platSupportTicket.findFirst({
    where: { id: input.ticketId, deletedAt: null },
    select: { id: true, tenantId: true, status: true },
  })
  if (!ticket) {
    throw new NotFoundError('Ticket not found.')
  }

  const now = new Date()

  await prisma.$transaction(async (tx) => {
    await tx.platSupportTicket.update({
      where: { id: ticket.id },
      data: {
        ...(input.status
          ? {
              status: input.status.toUpperCase() as
                | 'OPEN'
                | 'IN_PROGRESS'
                | 'PENDING_CUSTOMER'
                | 'ESCALATED'
                | 'RESOLVED'
                | 'CLOSED',
              ...(input.status === 'escalated' ? { escalatedAt: now } : {}),
              ...(input.status === 'resolved' ? { resolvedAt: now } : {}),
              ...(input.status === 'closed' ? { closedAt: now } : {}),
            }
          : {}),
        ...(input.priority
          ? {
              priority: input.priority.toUpperCase() as
                | 'LOW'
                | 'MEDIUM'
                | 'HIGH'
                | 'URGENT',
            }
          : {}),
        ...(input.assignedPlatUserId !== undefined
          ? { assignedPlatUserId: input.assignedPlatUserId }
          : {}),
        ...(input.tags ? { tags: input.tags } : {}),
        updatedBy: context.profileId,
      },
    })
    await createAuditLog(
      {
        tenantId: ticket.tenantId,
        actorProfileId: context.profileId,
        actionKey: 'platform.support_ticket_updated',
        entityType: 'plat_support_ticket',
        entityId: ticket.id,
        oldValues: { status: ticket.status.toLowerCase() },
        newValues: {
          status: input.status,
          priority: input.priority,
          assignedPlatUserId: input.assignedPlatUserId,
        },
      },
      tx,
    )
  })

  return getSupportTicketDetail(ticket.id)
}

export async function listKbArticles() {
  const articles = await prisma.platKbArticle.findMany({
    where: { deletedAt: null },
    orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
  })

  return articles.map((article) => ({
    id: article.id,
    slug: article.slug,
    title: article.title,
    body: article.body,
    category: article.category,
    tags: article.tags,
    status: article.status.toLowerCase() as 'draft' | 'published' | 'archived',
    publishedAt: article.publishedAt?.toISOString() ?? null,
    updatedAt: article.updatedAt.toISOString(),
  }))
}

export async function upsertKbArticle(
  context: PlatformUserContext,
  input: {
    articleId?: string | null
    slug: string
    title: string
    body: string
    category?: string | null
    tags: Array<string>
    status: 'draft' | 'published' | 'archived'
  },
) {
  const duplicate = await prisma.platKbArticle.findFirst({
    where: {
      slug: input.slug,
      deletedAt: null,
      ...(input.articleId ? { id: { not: input.articleId } } : {}),
    },
    select: { id: true },
  })
  if (duplicate) {
    throw new ConflictError('An article with this slug already exists.')
  }

  const statusMap = {
    draft: 'DRAFT',
    published: 'PUBLISHED',
    archived: 'ARCHIVED',
  } as const

  const data = {
    slug: input.slug,
    title: input.title,
    body: input.body,
    category: input.category ?? null,
    tags: input.tags,
    status: statusMap[input.status],
    ...(input.status === 'published' ? { publishedAt: new Date() } : {}),
    authorProfileId: context.profileId,
  }

  await prisma.$transaction(async (tx) => {
    const article = input.articleId
      ? await tx.platKbArticle.update({
          where: { id: input.articleId },
          data,
        })
      : await tx.platKbArticle.create({ data })

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: input.articleId
          ? 'platform.kb_article_updated'
          : 'platform.kb_article_created',
        entityType: 'plat_kb_article',
        entityId: article.id,
        newValues: { slug: input.slug, status: input.status },
      },
      tx,
    )
  })

  return listKbArticles()
}
