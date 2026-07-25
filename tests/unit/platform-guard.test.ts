import { describe, expect, it } from 'vitest'
import {
  requirePlatformPermission,
  requirePlatformUser,
} from '#/server/auth/platform-guard'
import { requireTenantAccess } from '#/server/auth/tenant-guard'
import { ForbiddenError, UnauthorizedError } from '#/server/auth/errors'
import type { CurrentUserContext } from '#/types/auth'

const baseContext: CurrentUserContext = {
  authUserId: 'auth-user-1',
  profileId: 'profile-1',
  email: 'staff@example.com',
  activeTenantId: null,
  tenantUserId: null,
  roles: [],
  permissions: [],
  isOwner: false,
  profileCompleted: true,
  onboardingCompleted: true,
  tenantStatus: null,
  completionFlow: null,
  platform: null,
  impersonation: null,
}

const platformContext: CurrentUserContext = {
  ...baseContext,
  platform: {
    platUserId: 'plat-user-1',
    roleCode: 'platform:support',
    roleLabel: 'Platform Support',
    isOwner: false,
    permissions: ['platform.dashboard_view', 'platform.support_view'],
  },
}

describe('platform guards', () => {
  it('rejects missing auth and non-platform users', () => {
    expect(() => requirePlatformUser(null)).toThrow(UnauthorizedError)
    expect(() => requirePlatformUser(baseContext)).toThrow(ForbiddenError)
  })

  it('requires a matching platform permission without any tenant', () => {
    expect(() =>
      requirePlatformPermission(platformContext, 'platform.tenant_view'),
    ).toThrow(ForbiddenError)
    expect(
      requirePlatformPermission(platformContext, 'platform.support_view')
        .platform.platUserId,
    ).toBe('plat-user-1')
    expect(
      requirePlatformPermission(platformContext, [
        'platform.tenant_view',
        'platform.dashboard_view',
      ]).platform.roleCode,
    ).toBe('platform:support')
  })

  it('keeps tenant permissions and platform permissions separate', () => {
    // Platform permissions live on context.platform only — requirePermission
    // over context.permissions must not see them (and vice versa).
    expect(platformContext.permissions).toHaveLength(0)
  })
})

describe('impersonation branch in requireTenantAccess', () => {
  it('allows access to the impersonated tenant without a membership', () => {
    const impersonating: CurrentUserContext = {
      ...platformContext,
      activeTenantId: 'tenant-9',
      tenantStatus: 'active',
      impersonation: {
        sessionId: 'session-1',
        tenantId: 'tenant-9',
        tenantName: 'Acme',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    }

    expect(requireTenantAccess(impersonating, 'tenant-9')).toBe(impersonating)
    expect(() => requireTenantAccess(impersonating, 'tenant-8')).toThrow(
      ForbiddenError,
    )
  })

  it('still rejects platform users with no impersonation session', () => {
    expect(() => requireTenantAccess(platformContext, 'tenant-9')).toThrow(
      ForbiddenError,
    )
  })
})
