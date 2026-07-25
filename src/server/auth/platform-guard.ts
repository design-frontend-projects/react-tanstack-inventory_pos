import { hasAnyPermission } from '#/features/auth/permissions'
import type { CurrentUserContext, PlatformAccess } from '#/types/auth'
import { ForbiddenError, ValidationError } from '#/server/auth/errors'
import { requireAuth } from '#/server/auth/tenant-guard'

// Guards for the platform administration tier. Platform users belong to no
// tenant, so these intentionally do NOT require an active tenant — they check
// the separate `context.platform` access computed by the session bootstrap.
// Every platform server function must chain one of these; this is the security
// boundary for cross-tenant operations.

export type PlatformUserContext = CurrentUserContext & {
  platform: PlatformAccess
}

export function requirePlatformUser(
  context: CurrentUserContext | null | undefined,
): PlatformUserContext {
  const resolvedContext = requireAuth(context)

  if (!resolvedContext.platform) {
    throw new ForbiddenError('Platform administration access is required.')
  }

  return resolvedContext as PlatformUserContext
}

export function requirePlatformPermission(
  context: CurrentUserContext | null | undefined,
  permissionCodes: Array<string> | string,
): PlatformUserContext {
  const resolvedContext = requirePlatformUser(context)
  const requiredPermissions = Array.isArray(permissionCodes)
    ? permissionCodes
    : [permissionCodes]

  if (!requiredPermissions.length) {
    throw new ValidationError('At least one platform permission is required.')
  }

  if (
    !hasAnyPermission(resolvedContext.platform.permissions, requiredPermissions)
  ) {
    throw new ForbiddenError('The required platform permission is missing.')
  }

  return resolvedContext
}
