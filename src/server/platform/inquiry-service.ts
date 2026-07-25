import type { InquiryListInput } from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import { ConflictError, NotFoundError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import type { Prisma } from '#/server/db/generated/prisma/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import { createSupportTicket } from '#/server/platform/support-service'

// Inquiry Center: sales/demo/partnership intake with conversion into a tenant
// workspace or a support ticket. (CRM leads are tenant-scoped, so a platform
// inquiry cannot become one — conversions target platform-level entities.)

const inquiryInclude = {
  assignedPlatUser: {
    include: {
      profile: { select: { email: true, firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.PlatInquiryInclude

type InquiryRow = Prisma.PlatInquiryGetPayload<{
  include: typeof inquiryInclude
}>

function serializeInquiry(inquiry: InquiryRow) {
  const profile = inquiry.assignedPlatUser?.profile
  const assigneeName = profile
    ? [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
      profile.email
    : null

  return {
    id: inquiry.id,
    type: inquiry.type.toLowerCase(),
    name: inquiry.name,
    email: inquiry.email,
    phone: inquiry.phone,
    company: inquiry.company,
    country: inquiry.country,
    subject: inquiry.subject,
    message: inquiry.message,
    status: inquiry.status.toLowerCase(),
    source: inquiry.source,
    assignedPlatUserId: inquiry.assignedPlatUserId,
    assigneeName,
    convertedEntityType: inquiry.convertedEntityType,
    convertedEntityId: inquiry.convertedEntityId,
    convertedAt: inquiry.convertedAt?.toISOString() ?? null,
    notes: inquiry.notes,
    createdAt: inquiry.createdAt.toISOString(),
  }
}

export type PlatInquiryItem = ReturnType<typeof serializeInquiry>

export async function listInquiries(input: InquiryListInput) {
  const typeMap: Record<string, Prisma.PlatInquiryWhereInput['type']> = {
    sales: 'SALES',
    demo: 'DEMO',
    support: 'SUPPORT',
    feature_request: 'FEATURE_REQUEST',
    partnership: 'PARTNERSHIP',
    contact: 'CONTACT',
    reseller: 'RESELLER',
    consultation: 'CONSULTATION',
  }
  const statusMap: Record<string, Prisma.PlatInquiryWhereInput['status']> = {
    new: 'NEW',
    in_review: 'IN_REVIEW',
    qualified: 'QUALIFIED',
    converted: 'CONVERTED',
    closed: 'CLOSED',
    spam: 'SPAM',
  }

  const where: Prisma.PlatInquiryWhereInput = {
    deletedAt: null,
    ...(input.type && input.type !== 'all' ? { type: typeMap[input.type] } : {}),
    ...(input.status && input.status !== 'all'
      ? { status: statusMap[input.status] }
      : {}),
    ...(input.search
      ? {
          OR: [
            { name: { contains: input.search, mode: 'insensitive' } },
            { email: { contains: input.search, mode: 'insensitive' } },
            { company: { contains: input.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  const [rows, total] = await Promise.all([
    prisma.platInquiry.findMany({
      where,
      include: inquiryInclude,
      orderBy: { createdAt: 'desc' },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.platInquiry.count({ where }),
  ])

  return {
    rows: rows.map(serializeInquiry),
    total,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function createInquiry(
  context: PlatformUserContext,
  input: {
    type:
      | 'sales'
      | 'demo'
      | 'support'
      | 'feature_request'
      | 'partnership'
      | 'contact'
      | 'reseller'
      | 'consultation'
    name: string
    email: string
    phone?: string | null
    company?: string | null
    country?: string | null
    subject?: string | null
    message: string
    source?: string | null
  },
) {
  const typeMap = {
    sales: 'SALES',
    demo: 'DEMO',
    support: 'SUPPORT',
    feature_request: 'FEATURE_REQUEST',
    partnership: 'PARTNERSHIP',
    contact: 'CONTACT',
    reseller: 'RESELLER',
    consultation: 'CONSULTATION',
  } as const

  const inquiry = await prisma.platInquiry.create({
    data: {
      type: typeMap[input.type],
      name: input.name,
      email: input.email.toLowerCase(),
      phone: input.phone ?? null,
      company: input.company ?? null,
      country: input.country ?? null,
      subject: input.subject ?? null,
      message: input.message,
      source: input.source ?? 'manual',
    },
    include: inquiryInclude,
  })

  await createAuditLog({
    tenantId: null,
    actorProfileId: context.profileId,
    actionKey: 'platform.inquiry_created',
    entityType: 'plat_inquiry',
    entityId: inquiry.id,
    newValues: { type: input.type, email: input.email },
  })

  return serializeInquiry(inquiry)
}

export async function updateInquiry(
  context: PlatformUserContext,
  input: {
    inquiryId: string
    status?: 'new' | 'in_review' | 'qualified' | 'converted' | 'closed' | 'spam'
    assignedPlatUserId?: string | null
    notes?: string | null
  },
) {
  const inquiry = await prisma.platInquiry.findFirst({
    where: { id: input.inquiryId, deletedAt: null },
  })
  if (!inquiry) {
    throw new NotFoundError('Inquiry not found.')
  }

  const statusMap = {
    new: 'NEW',
    in_review: 'IN_REVIEW',
    qualified: 'QUALIFIED',
    converted: 'CONVERTED',
    closed: 'CLOSED',
    spam: 'SPAM',
  } as const

  const updated = await prisma.platInquiry.update({
    where: { id: inquiry.id },
    data: {
      ...(input.status ? { status: statusMap[input.status] } : {}),
      ...(input.assignedPlatUserId !== undefined
        ? { assignedPlatUserId: input.assignedPlatUserId }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
    include: inquiryInclude,
  })

  await createAuditLog({
    tenantId: null,
    actorProfileId: context.profileId,
    actionKey: 'platform.inquiry_updated',
    entityType: 'plat_inquiry',
    entityId: inquiry.id,
    oldValues: { status: inquiry.status.toLowerCase() },
    newValues: { status: input.status },
  })

  return serializeInquiry(updated)
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
}

// Converts an inquiry into a tenant workspace or support ticket, recording the
// created entity on the inquiry so the funnel is traceable end to end.
export async function convertInquiry(
  context: PlatformUserContext,
  input: { inquiryId: string; target: 'tenant' | 'support_ticket' },
) {
  const inquiry = await prisma.platInquiry.findFirst({
    where: { id: input.inquiryId, deletedAt: null },
  })
  if (!inquiry) {
    throw new NotFoundError('Inquiry not found.')
  }
  if (inquiry.status === 'CONVERTED') {
    throw new ConflictError('This inquiry has already been converted.')
  }

  let convertedEntityId: string
  let convertedEntityType: string

  if (input.target === 'tenant') {
    const baseName = inquiry.company ?? inquiry.name
    let slug = slugify(baseName) || `tenant-${Date.now()}`
    const existing = await prisma.tenantAccount.findFirst({
      where: { slug },
      select: { id: true },
    })
    if (existing) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`
    }

    const ownerProfile = await prisma.profile.findFirst({
      where: { email: { equals: inquiry.email, mode: 'insensitive' } },
      select: { id: true },
    })

    const tenant = await prisma.tenantAccount.create({
      data: {
        name: baseName,
        slug,
        country: inquiry.country,
        contactEmail: inquiry.email,
        contactPhone: inquiry.phone,
        ownerProfileId: ownerProfile?.id ?? null,
        notes: `Created from ${inquiry.type.toLowerCase()} inquiry ${inquiry.id}.`,
      },
      select: { id: true },
    })
    convertedEntityId = tenant.id
    convertedEntityType = 'tenant'
  } else {
    const ticket = await createSupportTicket(context, {
      tenantId: null,
      requesterEmail: inquiry.email,
      requesterName: inquiry.name,
      subject: inquiry.subject ?? `${inquiry.type.toLowerCase()} inquiry from ${inquiry.name}`,
      description: inquiry.message,
      type: 'question',
      priority: 'medium',
      tags: ['inquiry'],
    })
    convertedEntityId = ticket.id
    convertedEntityType = 'support_ticket'
  }

  const updated = await prisma.platInquiry.update({
    where: { id: inquiry.id },
    data: {
      status: 'CONVERTED',
      convertedEntityType,
      convertedEntityId,
      convertedAt: new Date(),
    },
    include: inquiryInclude,
  })

  await createAuditLog({
    tenantId: convertedEntityType === 'tenant' ? convertedEntityId : null,
    actorProfileId: context.profileId,
    actionKey: 'platform.inquiry_converted',
    entityType: 'plat_inquiry',
    entityId: inquiry.id,
    newValues: { target: input.target, convertedEntityId },
  })

  return serializeInquiry(updated)
}
