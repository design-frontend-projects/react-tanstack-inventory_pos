import { randomBytes } from 'node:crypto'
import type { PlatUserCreateInput } from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '#/server/auth/errors'
import {
  banAuthUser,
  createAuthUser,
  findAuthUserByEmail,
  setAuthUserPassword,
} from '#/server/auth/supabase-admin-users'
import { prisma } from '#/server/db/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import {
  findPlatUserById,
  listPlatUsers,
  updatePlatUser,
} from '#/server/repos/plat-user-repo'
import type { PlatUserWithProfile } from '#/server/repos/plat-user-repo'

// Platform staff management. Staff accounts are Supabase auth users bridged by
// Profile rows; platform access itself is the plat_users row.

function serializePlatUser(user: PlatUserWithProfile) {
  const name = [user.profile.firstName, user.profile.lastName]
    .filter(Boolean)
    .join(' ')
    .trim()

  return {
    id: user.id,
    profileId: user.profileId,
    email: user.profile.email,
    name: name.length > 0 ? name : user.profile.email,
    avatarUrl: user.profile.avatarUrl,
    roleId: user.roleId,
    roleCode: user.role.code,
    roleLabel: user.role.name,
    status: user.status.toLowerCase() as 'active' | 'suspended' | 'disabled',
    isOwner: user.isOwner,
    notes: user.notes,
    lastSeenAt: user.lastSeenAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  }
}

export type PlatUserItem = ReturnType<typeof serializePlatUser>

export async function listPlatformUsers(input: {
  search?: string
  status?: 'active' | 'suspended' | 'disabled'
}) {
  const users = await listPlatUsers({
    search: input.search,
    status: input.status
      ? (input.status.toUpperCase() as 'ACTIVE' | 'SUSPENDED' | 'DISABLED')
      : undefined,
  })

  return users.map(serializePlatUser)
}

export async function listPlatformUserOverrides(platUserId: string) {
  const overrides = await prisma.platUserPermission.findMany({
    where: { platUserId },
    include: { permission: { select: { code: true, name: true } } },
    orderBy: { permission: { code: 'asc' } },
  })

  return overrides.map((override) => ({
    permissionCode: override.permission.code,
    permissionName: override.permission.name,
    isAllowed: override.isAllowed,
  }))
}

async function findPlatformRole(roleCode: string) {
  const role = await prisma.role.findFirst({
    where: { tenantId: null, code: roleCode },
    select: { id: true, code: true, name: true },
  })

  if (!role) {
    throw new ValidationError(`Platform role "${roleCode}" is missing.`)
  }

  return role
}

function temporaryPassword(): string {
  // 18 hex chars + suffix satisfies typical complexity policies.
  return `${randomBytes(9).toString('hex')}Aa1!`
}

export async function createPlatformUser(
  context: PlatformUserContext,
  input: PlatUserCreateInput,
): Promise<{ user: PlatUserItem; temporaryPassword: string | null }> {
  if (input.roleCode === 'platform:owner' && !context.platform.isOwner) {
    throw new ForbiddenError('Only the platform owner can grant the owner role.')
  }

  const role = await findPlatformRole(input.roleCode)
  const email = input.email.toLowerCase()

  let profile = await prisma.profile.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  })
  let generatedPassword: string | null = null

  if (!profile) {
    // No profile yet: provision (or reuse) the auth user, then create the
    // Profile bridge row ourselves with the known auth user id.
    const existingAuthUser = await findAuthUserByEmail(email)
    let authUserId = existingAuthUser?.id ?? null

    if (!authUserId) {
      generatedPassword = temporaryPassword()
      const authUser = await createAuthUser(email, generatedPassword)
      authUserId = authUser.id
    }

    profile = await prisma.profile.create({
      data: {
        authUserId: authUserId!,
        email,
        firstName: input.firstName ?? null,
        lastName: input.lastName ?? null,
        profileCompleted: false,
        onboardingCompleted: true,
      },
      select: { id: true },
    })
  }

  const existingPlatUser = await prisma.platUser.findFirst({
    where: { profileId: profile.id },
    select: { id: true, deletedAt: true },
  })
  if (existingPlatUser && !existingPlatUser.deletedAt) {
    throw new ConflictError('This person is already a platform user.')
  }

  const platUser = await prisma.$transaction(async (tx) => {
    const created = existingPlatUser
      ? await tx.platUser.update({
          where: { id: existingPlatUser.id },
          data: {
            roleId: role.id,
            status: 'ACTIVE',
            notes: input.notes ?? null,
            deletedAt: null,
            updatedBy: context.profileId,
          },
        })
      : await tx.platUser.create({
          data: {
            profileId: profile.id,
            roleId: role.id,
            notes: input.notes ?? null,
            createdBy: context.profileId,
          },
        })

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.user_created',
        entityType: 'plat_user',
        entityId: created.id,
        newValues: { email, roleCode: role.code },
      },
      tx,
    )

    return created
  })

  const withProfile = await findPlatUserById(platUser.id)

  return {
    user: serializePlatUser(withProfile!),
    temporaryPassword: generatedPassword,
  }
}

export async function updatePlatformUser(
  context: PlatformUserContext,
  input: {
    platUserId: string
    roleCode?: string
    status?: 'active' | 'suspended' | 'disabled'
    notes?: string | null
  },
) {
  const platUser = await findPlatUserById(input.platUserId)
  if (!platUser) {
    throw new NotFoundError('Platform user not found.')
  }
  if (platUser.isOwner && !context.platform.isOwner) {
    throw new ForbiddenError('Only the platform owner can modify the owner.')
  }
  if (
    platUser.id === context.platform.platUserId &&
    input.status &&
    input.status !== 'active'
  ) {
    throw new ConflictError('You cannot suspend your own account.')
  }
  if (input.roleCode === 'platform:owner' && !context.platform.isOwner) {
    throw new ForbiddenError('Only the platform owner can grant the owner role.')
  }

  const role = input.roleCode ? await findPlatformRole(input.roleCode) : null

  const updated = await prisma.$transaction(async (tx) => {
    const result = await updatePlatUser(
      platUser.id,
      {
        ...(role ? { role: { connect: { id: role.id } } } : {}),
        ...(input.status
          ? {
              status: input.status.toUpperCase() as
                | 'ACTIVE'
                | 'SUSPENDED'
                | 'DISABLED',
            }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedBy: context.profileId,
      },
      tx,
    )

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.user_updated',
        entityType: 'plat_user',
        entityId: platUser.id,
        oldValues: {
          roleCode: platUser.role.code,
          status: platUser.status.toLowerCase(),
        },
        newValues: {
          roleCode: input.roleCode ?? platUser.role.code,
          status: input.status ?? platUser.status.toLowerCase(),
        },
      },
      tx,
    )

    return result
  })

  return serializePlatUser(updated)
}

export async function applyPlatformUserAction(
  context: PlatformUserContext,
  input: {
    platUserId: string
    action: 'reset_password' | 'force_logout' | 'delete'
  },
): Promise<{ temporaryPassword: string | null }> {
  const platUser = await findPlatUserById(input.platUserId)
  if (!platUser) {
    throw new NotFoundError('Platform user not found.')
  }
  if (platUser.isOwner && !context.platform.isOwner) {
    throw new ForbiddenError('Only the platform owner can act on the owner.')
  }
  if (
    platUser.id === context.platform.platUserId &&
    input.action !== 'reset_password'
  ) {
    throw new ConflictError('You cannot apply this action to your own account.')
  }

  let generatedPassword: string | null = null

  if (input.action === 'reset_password') {
    generatedPassword = temporaryPassword()
    await setAuthUserPassword(platUser.profile.authUserId, generatedPassword)
  } else if (input.action === 'force_logout') {
    // A 1-hour ban revokes the refresh-token chain; access re-opens afterwards.
    await banAuthUser(platUser.profile.authUserId, '1h')
  } else {
    await prisma.platUser.update({
      where: { id: platUser.id },
      data: { deletedAt: new Date(), updatedBy: context.profileId },
    })
  }

  await createAuditLog({
    tenantId: null,
    actorProfileId: context.profileId,
    actionKey: `platform.user_${input.action}`,
    entityType: 'plat_user',
    entityId: platUser.id,
    newValues: { email: platUser.profile.email },
  })
  await prisma.platSecurityEvent.create({
    data: {
      severity: input.action === 'delete' ? 'WARNING' : 'INFO',
      category: 'AUTH',
      title: `Platform user ${input.action.replaceAll('_', ' ')}: ${platUser.profile.email}`,
      profileId: context.profileId,
    },
  })

  return { temporaryPassword: generatedPassword }
}

export async function setPlatformUserOverride(
  context: PlatformUserContext,
  input: {
    platUserId: string
    permissionCode: string
    isAllowed: boolean | null
  },
) {
  const platUser = await findPlatUserById(input.platUserId)
  if (!platUser) {
    throw new NotFoundError('Platform user not found.')
  }

  const permission = await prisma.permission.findUnique({
    where: { code: input.permissionCode },
    select: { id: true, code: true },
  })
  if (!permission) {
    throw new NotFoundError('Permission not found.')
  }

  await prisma.$transaction(async (tx) => {
    if (input.isAllowed === null) {
      await tx.platUserPermission.deleteMany({
        where: { platUserId: platUser.id, permissionId: permission.id },
      })
    } else {
      await tx.platUserPermission.upsert({
        where: {
          platUserId_permissionId: {
            platUserId: platUser.id,
            permissionId: permission.id,
          },
        },
        update: { isAllowed: input.isAllowed, assignedBy: context.profileId },
        create: {
          platUserId: platUser.id,
          permissionId: permission.id,
          isAllowed: input.isAllowed,
          assignedBy: context.profileId,
        },
      })
    }

    await createAuditLog(
      {
        tenantId: null,
        actorProfileId: context.profileId,
        actionKey: 'platform.user_permission_override',
        entityType: 'plat_user',
        entityId: platUser.id,
        newValues: {
          permissionCode: permission.code,
          isAllowed: input.isAllowed,
        },
      },
      tx,
    )
  })

  return listPlatformUserOverrides(platUser.id)
}
