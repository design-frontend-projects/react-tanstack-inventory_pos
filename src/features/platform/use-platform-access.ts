'use client'

import { hasAnyPermission } from '#/features/auth/permissions'
import { useSessionBootstrap } from '#/features/auth/use-session-bootstrap'

// Client-side platform access: mirrors `usePermissions()` for the platform
// tier, reading `context.platform` computed by the session bootstrap.
export function usePlatformAccess() {
  const session = useSessionBootstrap()
  const platform = session.context?.platform ?? null
  const permissions = platform?.permissions ?? []

  const canPlatform = (codes: Array<string> | string) =>
    hasAnyPermission(permissions, Array.isArray(codes) ? codes : [codes])

  return {
    isPending: session.isPending,
    isAuthenticated: session.isAuthenticated,
    isPlatformUser: platform !== null,
    platform,
    permissions,
    canPlatform,
    impersonation: session.context?.impersonation ?? null,
    memberships: session.memberships,
    user: session.user,
  }
}
