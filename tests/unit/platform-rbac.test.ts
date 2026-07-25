import { describe, expect, it } from 'vitest'
import {
  PERMISSION_DEFINITIONS,
  PLATFORM_PERMISSION_CODES,
  PLATFORM_ROLE_CODES,
  ROLE_DEFINITIONS,
  ROLE_PERMISSION_MAP,
  TENANT_ASSIGNABLE_ROLE_CODES,
  TENANT_PERMISSION_CODES,
  getRoleRank,
} from '#/features/auth/rbac-catalog'
import { PERMISSION_LINKS } from '#/features/auth/module-catalog'

describe('platform RBAC catalog integrity', () => {
  it('defines the nine platform roles above every tenant role rank', () => {
    expect(PLATFORM_ROLE_CODES).toContain('platform:owner')
    expect(PLATFORM_ROLE_CODES).toHaveLength(9)

    const highestTenantRank = Math.max(
      ...ROLE_DEFINITIONS.filter(
        (definition) => !definition.code.startsWith('platform:'),
      ).map((definition) => definition.rank),
    )

    for (const roleCode of PLATFORM_ROLE_CODES) {
      expect(getRoleRank(roleCode)).toBeGreaterThan(highestTenantRank)
    }
  })

  it('never exposes platform roles to tenant assignment', () => {
    for (const roleCode of TENANT_ASSIGNABLE_ROLE_CODES) {
      expect(roleCode.startsWith('platform:')).toBe(false)
    }
  })

  it('never grants platform permissions to tenant roles', () => {
    for (const [roleCode, permissions] of Object.entries(
      ROLE_PERMISSION_MAP,
    )) {
      if (roleCode.startsWith('platform:')) {
        continue
      }

      for (const permission of permissions) {
        expect(
          permission.startsWith('platform.'),
          `${roleCode} must not receive ${permission}`,
        ).toBe(false)
      }
    }
  })

  it('grants platform roles exclusively platform permissions', () => {
    for (const roleCode of PLATFORM_ROLE_CODES) {
      const permissions = ROLE_PERMISSION_MAP[roleCode]
      expect(permissions.length).toBeGreaterThan(0)

      for (const permission of permissions) {
        expect(permission.startsWith('platform.')).toBe(true)
      }
    }
  })

  it('gives the platform owner every platform permission', () => {
    expect(new Set(ROLE_PERMISSION_MAP['platform:owner'])).toEqual(
      new Set(PLATFORM_PERMISSION_CODES),
    )
  })

  it('keeps read-only staff to view permissions', () => {
    for (const permission of ROLE_PERMISSION_MAP['platform:read_only']) {
      expect(permission.endsWith('_view')).toBe(true)
    }
  })

  it('splits tenant and platform permission code sets cleanly', () => {
    expect(
      TENANT_PERMISSION_CODES.length + PLATFORM_PERMISSION_CODES.length,
    ).toBe(PERMISSION_DEFINITIONS.length)
    expect(ROLE_PERMISSION_MAP.super_admin).toEqual(TENANT_PERMISSION_CODES)
  })

  it('links every platform permission for the seed', () => {
    for (const code of PLATFORM_PERMISSION_CODES) {
      const link = PERMISSION_LINKS[code]
      expect(link, `PERMISSION_LINKS missing for ${code}`).toBeDefined()
      expect(link.moduleCode).toBe('platform')
    }
  })
})
