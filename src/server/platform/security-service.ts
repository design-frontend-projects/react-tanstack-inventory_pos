import { createHash, randomBytes } from 'node:crypto'
import type {
  AuditLogListInput,
} from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import { NotFoundError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import type { CurrentUserContext } from '#/types/auth'
import type { Prisma } from '#/server/db/generated/prisma/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'

// Security Center: login history, IP rules (recorded; enforcement is gated by
// the `security.enforce_ip_rules` setting once a proxy provides client IPs),
// API keys (hash-at-rest, shown once), security events, and the cross-tenant
// audit log browser.

export async function recordLoginEvent(
  context: CurrentUserContext,
  input: { eventType: 'sign_in' | 'sign_out'; userAgent?: string | null },
) {
  await prisma.platLoginEvent.create({
    data: {
      profileId: context.profileId,
      email: context.email,
      eventType: input.eventType === 'sign_in' ? 'SIGN_IN' : 'SIGN_OUT',
      userAgent: input.userAgent ?? null,
    },
  })

  return { recorded: true }
}

export async function listLoginEvents(input: {
  search?: string
  eventType?:
    | 'all'
    | 'sign_in'
    | 'sign_out'
    | 'failed'
    | 'password_reset'
    | 'forced_logout'
  page: number
  pageSize: number
}) {
  const eventTypeMap = {
    sign_in: 'SIGN_IN',
    sign_out: 'SIGN_OUT',
    failed: 'FAILED',
    password_reset: 'PASSWORD_RESET',
    forced_logout: 'FORCED_LOGOUT',
  } as const

  const where: Prisma.PlatLoginEventWhereInput = {
    ...(input.eventType && input.eventType !== 'all'
      ? { eventType: eventTypeMap[input.eventType] }
      : {}),
    ...(input.search
      ? { email: { contains: input.search, mode: 'insensitive' } }
      : {}),
  }

  const [rows, total] = await Promise.all([
    prisma.platLoginEvent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.platLoginEvent.count({ where }),
  ])

  return {
    rows: rows.map((event) => ({
      id: event.id,
      email: event.email,
      eventType: event.eventType.toLowerCase(),
      ipAddress: event.ipAddress,
      userAgent: event.userAgent,
      createdAt: event.createdAt.toISOString(),
    })),
    total,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function listIpRules() {
  const rules = await prisma.platIpRule.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' },
  })

  return rules.map((rule) => ({
    id: rule.id,
    type: rule.type.toLowerCase() as 'allow' | 'block',
    cidr: rule.cidr,
    reason: rule.reason,
    expiresAt: rule.expiresAt?.toISOString() ?? null,
    createdAt: rule.createdAt.toISOString(),
  }))
}

export async function createIpRule(
  context: PlatformUserContext,
  input: {
    type: 'allow' | 'block'
    cidr: string
    reason?: string | null
    expiresAt?: Date | null
  },
) {
  await prisma.$transaction(async (tx) => {
    const rule = await tx.platIpRule.create({
      data: {
        type: input.type === 'allow' ? 'ALLOW' : 'BLOCK',
        cidr: input.cidr,
        reason: input.reason ?? null,
        expiresAt: input.expiresAt ?? null,
        createdBy: context.profileId,
      },
    })
    await tx.platSecurityEvent.create({
      data: {
        severity: 'INFO',
        category: 'CONFIG',
        title: `IP rule added: ${input.type} ${input.cidr}`,
        description: input.reason ?? null,
        profileId: context.profileId,
      },
    })
    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.ip_rule_created',
        entityType: 'plat_ip_rule',
        entityId: rule.id,
        newValues: { type: input.type, cidr: input.cidr },
      },
      tx,
    )
  })

  return listIpRules()
}

export async function deleteIpRule(
  context: PlatformUserContext,
  input: { ruleId: string },
) {
  const rule = await prisma.platIpRule.findFirst({
    where: { id: input.ruleId, deletedAt: null },
  })
  if (!rule) {
    throw new NotFoundError('IP rule not found.')
  }

  await prisma.$transaction(async (tx) => {
    await tx.platIpRule.update({
      where: { id: rule.id },
      data: { deletedAt: new Date() },
    })
    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.ip_rule_deleted',
        entityType: 'plat_ip_rule',
        entityId: rule.id,
        newValues: { cidr: rule.cidr },
      },
      tx,
    )
  })

  return listIpRules()
}

export async function listApiKeys() {
  const keys = await prisma.platApiKey.findMany({
    orderBy: { createdAt: 'desc' },
  })

  return keys.map((key) => ({
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    scopes: key.scopes,
    lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
    expiresAt: key.expiresAt?.toISOString() ?? null,
    revokedAt: key.revokedAt?.toISOString() ?? null,
    createdAt: key.createdAt.toISOString(),
  }))
}

// Creates an API key. The plaintext key is returned exactly once; only a
// SHA-256 hash is stored.
export async function createApiKey(
  context: PlatformUserContext,
  input: { name: string; scopes: Array<string>; expiresInDays?: number | null },
) {
  const prefix = `pak_${randomBytes(4).toString('hex')}`
  const secret = randomBytes(24).toString('hex')
  const plaintextKey = `${prefix}.${secret}`
  const hashedKey = createHash('sha256').update(plaintextKey).digest('hex')

  await prisma.$transaction(async (tx) => {
    const key = await tx.platApiKey.create({
      data: {
        name: input.name,
        prefix,
        hashedKey,
        scopes: input.scopes,
        expiresAt: input.expiresInDays
          ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
          : null,
        createdBy: context.profileId,
      },
    })
    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.api_key_created',
        entityType: 'plat_api_key',
        entityId: key.id,
        newValues: { name: input.name, prefix },
      },
      tx,
    )
  })

  return { plaintextKey, keys: await listApiKeys() }
}

export async function revokeApiKey(
  context: PlatformUserContext,
  input: { apiKeyId: string },
) {
  const key = await prisma.platApiKey.findFirst({
    where: { id: input.apiKeyId, revokedAt: null },
  })
  if (!key) {
    throw new NotFoundError('API key not found or already revoked.')
  }

  await prisma.$transaction(async (tx) => {
    await tx.platApiKey.update({
      where: { id: key.id },
      data: { revokedAt: new Date() },
    })
    await tx.platSecurityEvent.create({
      data: {
        severity: 'WARNING',
        category: 'CONFIG',
        title: `API key revoked: ${key.name} (${key.prefix})`,
        profileId: context.profileId,
      },
    })
    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.api_key_revoked',
        entityType: 'plat_api_key',
        entityId: key.id,
        newValues: { prefix: key.prefix },
      },
      tx,
    )
  })

  return listApiKeys()
}

export async function listSecurityEvents(input: {
  severity?: 'all' | 'info' | 'warning' | 'critical'
  includeResolved: boolean
  page: number
  pageSize: number
}) {
  const severityMap = {
    info: 'INFO',
    warning: 'WARNING',
    critical: 'CRITICAL',
  } as const

  const where: Prisma.PlatSecurityEventWhereInput = {
    ...(input.severity && input.severity !== 'all'
      ? { severity: severityMap[input.severity] }
      : {}),
    ...(input.includeResolved ? {} : { resolvedAt: null }),
  }

  const [rows, total] = await Promise.all([
    prisma.platSecurityEvent.findMany({
      where,
      include: { tenant: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.platSecurityEvent.count({ where }),
  ])

  return {
    rows: rows.map((event) => ({
      id: event.id,
      severity: event.severity.toLowerCase(),
      category: event.category.toLowerCase(),
      title: event.title,
      description: event.description,
      tenantName: event.tenant?.name ?? null,
      resolvedAt: event.resolvedAt?.toISOString() ?? null,
      createdAt: event.createdAt.toISOString(),
    })),
    total,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function resolveSecurityEvent(
  context: PlatformUserContext,
  input: { eventId: string },
) {
  const event = await prisma.platSecurityEvent.findFirst({
    where: { id: input.eventId, resolvedAt: null },
  })
  if (!event) {
    throw new NotFoundError('Security event not found or already resolved.')
  }

  await prisma.platSecurityEvent.update({
    where: { id: event.id },
    data: { resolvedAt: new Date(), resolvedBy: context.profileId },
  })

  return { resolved: true }
}

export async function listPlatformAuditLog(input: AuditLogListInput) {
  const where: Prisma.AuditLogWhereInput = {
    ...(input.actionPrefix
      ? { actionKey: { startsWith: input.actionPrefix } }
      : {}),
    ...(input.entityType ? { entityType: input.entityType } : {}),
    ...(input.tenantId ? { tenantId: input.tenantId } : {}),
    ...(input.search
      ? {
          OR: [
            { actionKey: { contains: input.search, mode: 'insensitive' } },
            { actorEmail: { contains: input.search, mode: 'insensitive' } },
            { entityType: { contains: input.search, mode: 'insensitive' } },
            {
              actorProfile: {
                email: { contains: input.search, mode: 'insensitive' },
              },
            },
          ],
        }
      : {}),
  }

  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        actorProfile: { select: { email: true } },
        tenant: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.auditLog.count({ where }),
  ])

  return {
    rows: rows.map((entry) => ({
      id: entry.id,
      actionKey: entry.actionKey,
      entityType: entry.entityType,
      entityId: entry.entityId,
      tenantName: entry.tenant?.name ?? null,
      actorEmail: entry.actorProfile?.email ?? entry.actorEmail ?? 'system',
      ipAddress: entry.ipAddress,
      oldValues: entry.oldValues,
      newValues: entry.newValues,
      createdAt: entry.createdAt.toISOString(),
    })),
    total,
    page: input.page,
    pageSize: input.pageSize,
  }
}
