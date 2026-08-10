import { describe, expect, it } from 'vitest'
import {
  PERMISSION_LINKS,
  SCREEN_DEFINITIONS,
} from '#/features/auth/module-catalog'
import {
  isPermissionCode,
  ROLE_PERMISSION_MAP,
} from '#/features/auth/rbac-catalog'
import { appNavSections } from '#/lib/navigation/app-nav'
import enCommon from '#/lib/i18n/resources/en/common.json'
import arCommon from '#/lib/i18n/resources/ar/common.json'

const terminalScreen = SCREEN_DEFINITIONS.find(
  (screen) => screen.code === 'restaurant-terminal',
)
const terminalNavItem = appNavSections
  .flatMap((section) => section.items)
  .find((item) => item.id === 'restaurant-terminal')

describe('captain terminal registration', () => {
  it('registers the screen in the module catalog with a real permission', () => {
    expect(terminalScreen).toBeDefined()
    expect(terminalScreen?.path).toBe('/restaurant/terminal')
    expect(isPermissionCode(terminalScreen?.defaultPermissionCode ?? '')).toBe(
      true,
    )
  })

  it('registers the nav item and the paths agree', () => {
    expect(terminalNavItem).toBeDefined()
    expect(terminalNavItem?.to).toBe(terminalScreen?.path)
    expect(terminalNavItem?.titleKey).toBe(terminalScreen?.titleKey)
  })

  it('resolves the nav title in English and Arabic', () => {
    expect(enCommon.nav.restaurantTerminal).toBeTruthy()
    expect(arCommon.nav.restaurantTerminal).toBeTruthy()
  })

  it('keeps restaurant screen displayOrders unique', () => {
    const orders = SCREEN_DEFINITIONS.filter(
      (screen) => screen.moduleCode === 'restaurant',
    ).map((screen) => screen.displayOrder)
    expect(new Set(orders).size).toBe(orders.length)
  })
})

describe('res.orders.refund', () => {
  it('exists as a permission code with a catalog link', () => {
    expect(isPermissionCode('res.orders.refund')).toBe(true)
    expect(PERMISSION_LINKS['res.orders.refund']).toBeDefined()
    expect(PERMISSION_LINKS['res.orders.refund'].moduleCode).toBe('restaurant')
  })

  it('is granted to managers and admins but never to cashiers', () => {
    expect(ROLE_PERMISSION_MAP['res:super_admin']).toContain(
      'res.orders.refund',
    )
    expect(ROLE_PERMISSION_MAP['res:admin']).toContain('res.orders.refund')
    expect(ROLE_PERMISSION_MAP['res:floor_manager']).toContain(
      'res.orders.refund',
    )
    // Refunds are the classic till-fraud vector — cashiers deliberately excluded.
    expect(ROLE_PERMISSION_MAP['res:cashier']).not.toContain(
      'res.orders.refund',
    )
    expect(ROLE_PERMISSION_MAP['res:kitchen']).not.toContain(
      'res.orders.refund',
    )
  })
})
