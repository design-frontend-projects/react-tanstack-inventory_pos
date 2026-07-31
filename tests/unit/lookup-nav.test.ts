import { describe, expect, it } from 'vitest'
import { SCREEN_DEFINITIONS } from '#/features/auth/module-catalog'
import { isPermissionCode } from '#/features/auth/rbac-catalog'
import { appNavSections } from '#/lib/navigation/app-nav'
import { platformNavSections } from '#/features/platform/platform-nav'
import arCommon from '#/lib/i18n/resources/ar/common.json'
import enCommon from '#/lib/i18n/resources/en/common.json'

// Mirrors tests/unit/finance-nav.test.ts. The i18n parity check is the one that
// catches the usual mistake: adding a nav key to en/ and forgetting ar/.

const SCREEN_CODES = [
  'settings-organization',
  'settings-lookups',
  'settings-geography',
] as const

const ROUTES = [
  '/settings/organization',
  '/settings/lookups',
  '/settings/geography',
] as const

describe('lookup screen registration', () => {
  const screens = SCREEN_DEFINITIONS.filter((screen) =>
    (SCREEN_CODES as ReadonlyArray<string>).includes(screen.code),
  )

  it('registers all three screens under system_admin', () => {
    expect(screens).toHaveLength(SCREEN_CODES.length)
    for (const screen of screens) {
      expect(screen.moduleCode, screen.code).toBe('system_admin')
    }
  })

  it('gates every screen with a real permission', () => {
    for (const screen of screens) {
      expect(isPermissionCode(screen.defaultPermissionCode ?? ''), screen.code).toBe(true)
    }
  })

  it('points each screen at its route', () => {
    expect(screens.map((screen) => screen.path).sort()).toEqual([...ROUTES].sort())
  })
})

describe('tenant navigation', () => {
  const systemAdmin = appNavSections.find((section) => section.id === 'systemAdmin')

  it('adds the three items to the settings section', () => {
    expect(systemAdmin).toBeDefined()
    const paths = (systemAdmin?.items ?? []).map((item) => item.to)

    for (const route of ROUTES) {
      expect(paths, route).toContain(route)
    }
  })

  it('gates each nav item with a known permission', () => {
    const items = (systemAdmin?.items ?? []).filter((item) =>
      (ROUTES as ReadonlyArray<string>).includes(item.to),
    )

    expect(items).toHaveLength(ROUTES.length)
    for (const item of items) {
      expect(item.permissions?.length, item.id).toBeGreaterThan(0)
      for (const code of item.permissions) {
        expect(isPermissionCode(code), code).toBe(true)
      }
    }
  })
})

describe('platform navigation', () => {
  it('adds a reference-data section gated on platform view permissions', () => {
    const section = platformNavSections.find(
      (entry) => entry.id === 'platform-reference',
    )

    expect(section).toBeDefined()
    expect(section?.items.map((item) => item.to).sort()).toEqual([
      '/platform/geography',
      '/platform/lookups',
    ])

    for (const item of section?.items ?? []) {
      for (const code of item.permissions ?? []) {
        expect(code, item.id).toMatch(/_view$/)
        expect(isPermissionCode(code), code).toBe(true)
      }
    }
  })
})

describe('i18n parity', () => {
  const navKeys = [
    ...(appNavSections
      .find((section) => section.id === 'systemAdmin')
      ?.items.filter((item) => (ROUTES as ReadonlyArray<string>).includes(item.to))
      .map((item) => item.titleKey) ?? []),
    ...(platformNavSections
      .find((entry) => entry.id === 'platform-reference')
      ?.items.map((item) => item.titleKey) ?? []),
    platformNavSections.find((entry) => entry.id === 'platform-reference')?.titleKey ?? '',
  ].filter((key) => key !== '')

  it('defines every nav key in both en and ar', () => {
    expect(navKeys.length).toBeGreaterThan(0)

    for (const key of navKeys) {
      const short = key.replace(/^nav\./, '')
      expect(enCommon.nav, key).toHaveProperty(short)
      expect(arCommon.nav, key).toHaveProperty(short)
    }
  })
})
