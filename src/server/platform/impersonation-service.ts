import type { PlatformUserContext } from '#/server/auth/platform-guard'
import { ConflictError, NotFoundError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import {
  createImpersonationSession,
  endImpersonationSessions,
} from '#/server/repos/plat-user-repo'

const DEFAULT_MAX_MINUTES = 60

async function impersonationMaxMinutes(): Promise<number> {
  const setting = await prisma.platSetting.findFirst({
    where: { groupKey: 'security', key: 'impersonation_max_minutes' },
    select: { value: true },
  })
  const parsed = Number(setting?.value)

  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_MINUTES
}

// Starts an audited impersonation session. The session bootstrap only grants
// tenant access while a live session row exists, so ending it (or expiry)
// revokes access immediately on the next bootstrap.
export async function startImpersonation(
  context: PlatformUserContext,
  input: { tenantId: string; reason?: string | null },
) {
  const tenant = await prisma.tenantAccount.findFirst({
    where: { id: input.tenantId, deletedAt: null },
    select: { id: true, name: true, status: true },
  })

  if (!tenant) {
    throw new NotFoundError('Tenant not found.')
  }

  if (tenant.status !== 'ACTIVE') {
    throw new ConflictError(
      'Only active tenants can be impersonated. Activate the tenant first.',
    )
  }

  const maxMinutes = await impersonationMaxMinutes()
  const expiresAt = new Date(Date.now() + maxMinutes * 60 * 1000)

  // One live impersonation at a time per platform user keeps the audit trail
  // unambiguous about who was acting inside which tenant.
  await endImpersonationSessions(context.platform.platUserId, null)
  const session = await createImpersonationSession({
    platUserId: context.platform.platUserId,
    tenantId: tenant.id,
    reason: input.reason ?? null,
    expiresAt,
  })

  await createAuditLog({
    tenantId: tenant.id,
    actorProfileId: context.profileId,
    actionKey: 'platform.tenant_impersonation_started',
    entityType: 'plat_impersonation_session',
    entityId: session.id,
    newValues: {
      tenantName: tenant.name,
      reason: input.reason ?? null,
      expiresAt: expiresAt.toISOString(),
    },
  })
  await prisma.platSecurityEvent.create({
    data: {
      severity: 'WARNING',
      category: 'ACCESS',
      title: `Impersonation started for tenant ${tenant.name}`,
      description: input.reason ?? null,
      profileId: context.profileId,
      tenantId: tenant.id,
    },
  })

  return {
    sessionId: session.id,
    tenantId: tenant.id,
    tenantName: tenant.name,
    expiresAt: expiresAt.toISOString(),
  }
}

export async function endImpersonation(
  context: PlatformUserContext,
  input: { tenantId?: string | null },
) {
  const { count } = await endImpersonationSessions(
    context.platform.platUserId,
    input.tenantId ?? null,
  )

  if (count > 0) {
    await createAuditLog({
      tenantId: input.tenantId ?? null,
      actorProfileId: context.profileId,
      actionKey: 'platform.tenant_impersonation_ended',
      entityType: 'plat_impersonation_session',
      newValues: { endedSessions: count },
    })
  }

  return { endedSessions: count }
}
