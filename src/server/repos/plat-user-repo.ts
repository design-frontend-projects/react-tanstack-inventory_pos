import { prisma } from '#/server/db/client'
import type { Prisma } from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'

// Platform staff accounts (plat_users) + the access payload the session
// bootstrap needs to compute platform roles/permissions for a profile.

const platUserAccessInclude = {
  role: {
    include: {
      permissions: {
        include: {
          permission: {
            select: {
              code: true,
            },
          },
        },
      },
    },
  },
  permissionOverrides: {
    include: {
      permission: {
        select: {
          code: true,
        },
      },
    },
  },
} satisfies Prisma.PlatUserInclude

export type PlatUserWithAccess = Prisma.PlatUserGetPayload<{
  include: typeof platUserAccessInclude
}>

const platUserListInclude = {
  role: true,
  profile: {
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
      authUserId: true,
    },
  },
} satisfies Prisma.PlatUserInclude

export type PlatUserWithProfile = Prisma.PlatUserGetPayload<{
  include: typeof platUserListInclude
}>

export function findPlatUserAccessByProfileId(
  profileId: string,
  client: PrismaClientLike = prisma,
): Promise<PlatUserWithAccess | null> {
  return client.platUser.findFirst({
    where: { profileId, deletedAt: null },
    include: platUserAccessInclude,
  })
}

export function findPlatUserById(
  id: string,
  client: PrismaClientLike = prisma,
): Promise<PlatUserWithProfile | null> {
  return client.platUser.findFirst({
    where: { id, deletedAt: null },
    include: platUserListInclude,
  })
}

export function listPlatUsers(
  options: {
    status?: 'ACTIVE' | 'SUSPENDED' | 'DISABLED'
    roleId?: string
    search?: string
    take?: number
  } = {},
  client: PrismaClientLike = prisma,
): Promise<Array<PlatUserWithProfile>> {
  return client.platUser.findMany({
    where: {
      deletedAt: null,
      ...(options.status ? { status: options.status } : {}),
      ...(options.roleId ? { roleId: options.roleId } : {}),
      ...(options.search
        ? {
            profile: {
              OR: [
                { email: { contains: options.search, mode: 'insensitive' } },
                {
                  firstName: { contains: options.search, mode: 'insensitive' },
                },
                { lastName: { contains: options.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    },
    include: platUserListInclude,
    orderBy: { createdAt: 'asc' },
    take: options.take ?? 200,
  })
}

export function createPlatUser(
  input: {
    profileId: string
    roleId: string
    isOwner?: boolean
    notes?: string | null
    createdBy?: string | null
  },
  client: PrismaClientLike = prisma,
): Promise<PlatUserWithProfile> {
  return client.platUser.create({
    data: {
      profileId: input.profileId,
      roleId: input.roleId,
      isOwner: input.isOwner ?? false,
      notes: input.notes ?? null,
      createdBy: input.createdBy ?? null,
    },
    include: platUserListInclude,
  })
}

export function updatePlatUser(
  id: string,
  data: Prisma.PlatUserUpdateInput,
  client: PrismaClientLike = prisma,
): Promise<PlatUserWithProfile> {
  return client.platUser.update({
    where: { id },
    data,
    include: platUserListInclude,
  })
}

export function touchPlatUserLastSeen(
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.platUser.update({
    where: { id },
    data: { lastSeenAt: new Date() },
    select: { id: true },
  })
}

const impersonationInclude = {
  tenant: {
    select: {
      id: true,
      name: true,
    },
  },
} satisfies Prisma.PlatImpersonationSessionInclude

export type PlatImpersonationWithTenant =
  Prisma.PlatImpersonationSessionGetPayload<{
    include: typeof impersonationInclude
  }>

export function findActiveImpersonationSession(
  platUserId: string,
  tenantId: string,
  client: PrismaClientLike = prisma,
): Promise<PlatImpersonationWithTenant | null> {
  return client.platImpersonationSession.findFirst({
    where: {
      platUserId,
      tenantId,
      endedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { startedAt: 'desc' },
    include: impersonationInclude,
  })
}

export function createImpersonationSession(
  input: {
    platUserId: string
    tenantId: string
    reason?: string | null
    expiresAt: Date
  },
  client: PrismaClientLike = prisma,
): Promise<PlatImpersonationWithTenant> {
  return client.platImpersonationSession.create({
    data: {
      platUserId: input.platUserId,
      tenantId: input.tenantId,
      reason: input.reason ?? null,
      expiresAt: input.expiresAt,
    },
    include: impersonationInclude,
  })
}

export function endImpersonationSessions(
  platUserId: string,
  tenantId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.platImpersonationSession.updateMany({
    where: {
      platUserId,
      ...(tenantId ? { tenantId } : {}),
      endedAt: null,
    },
    data: { endedAt: new Date() },
  })
}
