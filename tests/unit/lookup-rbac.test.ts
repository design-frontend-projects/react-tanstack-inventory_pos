import { describe, expect, it } from 'vitest'
import {
  PERMISSION_DEFINITIONS,
  PLATFORM_PERMISSION_CODES,
  ROLE_DEFINITIONS,
  ROLE_PERMISSION_MAP,
  TENANT_PERMISSION_CODES,
  isPermissionCode,
} from '#/features/auth/rbac-catalog'
import { PERMISSION_LINKS } from '#/features/auth/module-catalog'

// Mirrors tests/unit/catalog-rbac.test.ts for the lookup module. The load-bearing
// assertion is the last one: a tenant role must never receive a platform code.

const TENANT_CODES = [
  'lookup.view',
  'lookup.manage',
  'lookup.override',
  'lookup.type_manage',
  'lookup.geo_manage',
  'lookup.import',
] as const

const PLATFORM_CODES = [
  'platform.lookup_view',
  'platform.lookup_manage',
  'platform.geo_view',
  'platform.geo_manage',
  'platform.lookup_import',
] as const

describe('lookup permissions', () => {
  it('registers every tenant code in the catalog', () => {
    for (const code of TENANT_CODES) {
      expect(isPermissionCode(code), code).toBe(true)
    }
  })

  it('registers every platform code in the catalog', () => {
    for (const code of PLATFORM_CODES) {
      expect(isPermissionCode(code), code).toBe(true)
    }
  })

  it('uses the module.action convention consistently', () => {
    const lookupDefinitions = PERMISSION_DEFINITIONS.filter((definition) =>
      (TENANT_CODES as ReadonlyArray<string>).includes(definition.code),
    )

    expect(lookupDefinitions).toHaveLength(TENANT_CODES.length)
    for (const definition of lookupDefinitions) {
      expect(definition.moduleKey).toBe('lookup')
      expect(definition.code).toBe(`${definition.moduleKey}.${definition.actionKey}`)
      expect(definition.description.length).toBeGreaterThan(10)
    }
  })

  it('links every new code to a module and screen', () => {
    // PERMISSION_LINKS is an exhaustive Record, so a missing entry is a compile
    // error — this asserts the entries point somewhere sensible.
    for (const code of TENANT_CODES) {
      const link = PERMISSION_LINKS[code]
      expect(link, code).toBeDefined()
      expect(link.moduleCode, code).toBe('system_admin')
    }

    for (const code of PLATFORM_CODES) {
      expect(PERMISSION_LINKS[code], code).toBeDefined()
    }
  })
})

describe('role assignment', () => {
  it('grants every tenant lookup code to super_admin', () => {
    for (const code of TENANT_CODES) {
      expect(TENANT_PERMISSION_CODES, code).toContain(code)
      expect(ROLE_PERMISSION_MAP.super_admin, code).toContain(code)
    }
  })

  it('grants the full set to admin', () => {
    for (const code of TENANT_CODES) {
      expect(ROLE_PERMISSION_MAP.admin, code).toContain(code)
    }
  })

  it('gives operational roles read access without write access', () => {
    for (const role of ['inventory_manager', 'purchasing_officer', 'sales_manager']) {
      const granted = ROLE_PERMISSION_MAP[role as keyof typeof ROLE_PERMISSION_MAP]
      expect(granted, role).toContain('lookup.view')
      expect(granted, role).not.toContain('lookup.type_manage')
    }
  })

  it('grants the platform codes to platform:owner only via the platform set', () => {
    for (const code of PLATFORM_CODES) {
      expect(PLATFORM_PERMISSION_CODES, code).toContain(code)
      expect(ROLE_PERMISSION_MAP['platform:owner'], code).toContain(code)
    }
  })

  it('keeps platform lookup codes out of every tenant role', () => {
    // A tenant super admin holding platform.geo_manage would be able to edit
    // the ISO catalog for every other tenant on the platform.
    const tenantRoles = ROLE_DEFINITIONS.filter(
      (definition) => !definition.code.startsWith('platform:'),
    )

    for (const role of tenantRoles) {
      const granted = ROLE_PERMISSION_MAP[role.code]
      for (const code of PLATFORM_CODES) {
        expect(granted, `${role.code} must not hold ${code}`).not.toContain(code)
      }
    }
  })
})
