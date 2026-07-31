import { describe, expect, it } from 'vitest'
import {
  MODULE_DEFINITIONS,
  PERMISSION_LINKS,
  SCREEN_DEFINITIONS,
} from '#/features/auth/module-catalog'
import {
  PERMISSION_DEFINITIONS,
  ROLE_DEFINITIONS,
  ROLE_PERMISSION_MAP,
  isPermissionCode,
} from '#/features/auth/rbac-catalog'
import type { PermissionCode } from '#/features/auth/rbac-catalog'
import { appNavSections } from '#/lib/navigation/app-nav'
import enCommon from '#/lib/i18n/resources/en/common.json'
import arCommon from '#/lib/i18n/resources/ar/common.json'

const posPermissions = PERMISSION_DEFINITIONS.filter(
  (definition) => definition.moduleKey === 'pos',
).map((definition) => definition.code)

const posScreens = SCREEN_DEFINITIONS.filter(
  (screen) => screen.moduleCode === 'pos',
)

describe('pos module registration', () => {
  it('registers the pos module rooted at the dashboard', () => {
    const module = MODULE_DEFINITIONS.find((entry) => entry.code === 'pos')
    expect(module).toBeDefined()
    expect(module?.rootPath).toBe('/pos')
    expect(module?.titleKey).toBe('nav.pos')
  })

  it('registers the full POS screen set', () => {
    expect(posScreens.length).toBe(11)
  })

  it('gates every POS screen with a real permission code', () => {
    for (const screen of posScreens) {
      expect(
        isPermissionCode(screen.defaultPermissionCode ?? ''),
        screen.code,
      ).toBe(true)
    }
  })

  it('no longer gates POS screens on restaurant permissions', () => {
    // Regression guard: pos-orders and pos-returns previously required
    // res.orders.view / res.orders.cancel, so a pos_cashier could not see them.
    for (const screen of posScreens) {
      expect(screen.defaultPermissionCode ?? '', screen.code).not.toMatch(
        /^res\./,
      )
      expect(screen.defaultPermissionCode ?? '', screen.code).not.toBe(
        'dashboard.view',
      )
    }
  })

  it('keeps screen paths unique', () => {
    const paths = posScreens.map((screen) => screen.path)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('routes the kiosk to /sell and the dashboard to /pos', () => {
    const checkout = posScreens.find((screen) => screen.code === 'pos-checkout')
    const dashboard = posScreens.find(
      (screen) => screen.code === 'pos-dashboard',
    )
    expect(checkout?.path).toBe('/sell')
    expect(dashboard?.path).toBe('/pos')
  })

  it('links every pos permission to a pos screen', () => {
    for (const code of posPermissions) {
      const link = PERMISSION_LINKS[code as PermissionCode]
      expect(link, code).toBeDefined()
      expect(link.moduleCode, code).toBe('pos')
      expect(
        posScreens.some((screen) => screen.code === link.screenCode),
        code,
      ).toBe(true)
    }
  })

  it('marks field-level permissions as data so they read as server-enforced', () => {
    for (const code of [
      'pos.view_cost',
      'pos.view_margin',
      'pos.export_data',
    ]) {
      expect(PERMISSION_LINKS[code as PermissionCode].kind, code).toBe('data')
    }
  })

  it('uses the two-segment pos.<action> convention throughout', () => {
    for (const code of posPermissions) {
      expect(code.split('.').length, code).toBe(2)
    }
  })
})

describe('pos static navigation', () => {
  const section = appNavSections.find((entry) => entry.id === 'pos')

  it('exposes the pos section in the sidebar fallback', () => {
    expect(section).toBeDefined()
    expect(section?.rootTo).toBe('/pos')
  })

  it('mirrors every catalog screen as a nav item', () => {
    const navPaths = new Set(section?.items.map((item) => item.to) ?? [])
    for (const screen of posScreens) {
      expect(navPaths.has(screen.path as never), screen.path).toBe(true)
    }
  })

  it('gates every nav item with existing permission codes', () => {
    for (const item of section?.items ?? []) {
      expect(item.permissions?.length, item.id).toBeGreaterThan(0)
      for (const code of item.permissions ?? []) {
        expect(isPermissionCode(code), code).toBe(true)
      }
    }
  })

  it('gates the section itself on pos permissions, not dashboard.view', () => {
    expect(section?.permissions).toEqual(['pos.access', 'pos.dashboard_view'])
  })

  it('has a translation for every nav title key in en and ar', () => {
    const navKeys = [
      section?.titleKey,
      ...(section?.items.map((item) => item.titleKey) ?? []),
    ].filter((key): key is string => Boolean(key))
    for (const key of navKeys) {
      const short = key.replace(/^nav\./, '')
      expect(enCommon.nav, key).toHaveProperty(short)
      expect(arCommon.nav, key).toHaveProperty(short)
    }
  })
})

describe('pos role wiring', () => {
  it('registers the supervisor and manager roles with sane ranks', () => {
    const byCode = new Map(ROLE_DEFINITIONS.map((role) => [role.code, role]))
    expect(byCode.get('pos_cashier')?.rank).toBe(48)
    expect(byCode.get('pos_supervisor')?.rank).toBe(55)
    expect(byCode.get('pos_manager')?.rank).toBe(65)
  })

  it('grants pos_manager every pos permission', () => {
    for (const code of posPermissions) {
      expect(ROLE_PERMISSION_MAP.pos_manager, code).toContain(code)
    }
  })

  it('grants admin every pos permission', () => {
    for (const code of posPermissions) {
      expect(ROLE_PERMISSION_MAP.admin, code).toContain(code)
    }
  })

  it('lets a cashier reach the sell screen and take payment', () => {
    const grants = ROLE_PERMISSION_MAP.pos_cashier
    expect(grants).toContain('pos.access')
    expect(grants).toContain('pos.sell')
    expect(grants).toContain('pos.session_manage')
    expect(grants).toContain('pos.orders_view')
  })

  it('withholds manager-only powers from a cashier', () => {
    const grants = ROLE_PERMISSION_MAP.pos_cashier
    // These are the escalations a supervisor PIN exists to authorize.
    for (const code of [
      'pos.void',
      'pos.price_override',
      'pos.discount_sale',
      'pos.refund_without_receipt',
      'pos.view_cost',
      'pos.view_margin',
      'pos.approve_override',
      'pos.approve_discount',
      'pos.settings_manage',
    ]) {
      expect(grants, code).not.toContain(code)
    }
  })

  it('gives a supervisor approval rights but not configuration rights', () => {
    const grants = ROLE_PERMISSION_MAP.pos_supervisor
    expect(grants).toContain('pos.approve_override')
    expect(grants).toContain('pos.approve_discount')
    expect(grants).toContain('pos.void')
    expect(grants).not.toContain('pos.settings_manage')
    expect(grants).not.toContain('pos.approve_refund')
  })
})
