'use client'

import * as React from 'react'
import {
  WorkspaceEmptyState,
  WorkspacePage,
} from '#/components/layout/workspace-page'
import { FilterBar, FilterTabs } from '#/components/data/filter-bar'
import { AccessGuard } from '#/features/auth/access-guard'
import { hasPermission } from '#/features/auth/permissions'
import { useSessionBootstrap } from '#/features/auth/use-session-bootstrap'
import { MenuStructurePanel } from '#/features/restaurant/menu/menu-structure-panel'
import { MenuItemsPanel } from '#/features/restaurant/menu/menu-items-panel'
import { ModifierGroupsPanel } from '#/features/restaurant/menu/modifier-groups-panel'
import {
  useMenuCategories,
  useMenuItems,
  useMenus,
} from '#/features/restaurant/menu/use-menu'
import { BranchPicker } from '#/features/restaurant/shared/branch-picker'
import { useBranchSelection } from '#/features/restaurant/shared/use-branches'
import { useRestaurantRealtime } from '#/features/restaurant/shared/use-restaurant-realtime'

type MenuView = 'items' | 'structure' | 'modifiers'

// Menu engineering workspace: the catalog the ordering screens sell from, and
// the place it is built. The three views share one branch + menu selection so
// switching between them keeps context.

export function MenuWorkspace() {
  const session = useSessionBootstrap()
  const permissions = session.context?.permissions ?? []
  const roles = session.context?.roles ?? []
  const canManage = hasPermission(permissions, 'res.menu.manage')

  const { branches, branchId, setBranchId } = useBranchSelection()
  const [view, setView] = React.useState<MenuView>('items')
  const [menuId, setMenuId] = React.useState<string | null>(null)

  const menusQuery = useMenus(branchId, true)
  const menus = menusQuery.data ?? []
  const activeMenu =
    menus.find((menu) => menu.id === menuId) ?? menus.at(0) ?? null
  const categoriesQuery = useMenuCategories(activeMenu?.id ?? null, true)
  const categories = categoriesQuery.data ?? []
  // Unfiltered tenant-wide read; the items panel narrows it client-side so the
  // category filter can switch without a refetch.
  const itemsQuery = useMenuItems(null)
  const items = itemsQuery.data ?? []
  useRestaurantRealtime()

  const categoryIds = new Set(categories.map((category) => category.id))
  const menuItems = items.filter((item) => categoryIds.has(item.categoryId))
  const activeCount = menuItems.filter(
    (item) => item.status === 'ACTIVE',
  ).length
  const featuredCount = menuItems.filter((item) => item.isFeatured).length

  return (
    <AccessGuard
      permissions={['res.menu.view', 'res.menu.manage']}
      userRoles={roles}
      userPermissions={permissions}
      fallback={
        <WorkspaceEmptyState
          title="Access denied"
          description="You need menu-view access to browse the menu."
        />
      }
    >
      <WorkspacePage
        variant="compact"
        eyebrow="Menu"
        title="Menu engineering."
        description="Build the menus, categories, and items the ordering screens sell from — with pricing, modifiers, allergens, and availability."
        actions={
          <FilterBar>
            <BranchPicker
              branches={branches}
              branchId={branchId}
              onChange={setBranchId}
            />
            <FilterTabs
              tabs={[
                { value: 'items', label: 'Items' },
                { value: 'structure', label: 'Menus & categories' },
                { value: 'modifiers', label: 'Modifier groups' },
              ]}
              value={view}
              onChange={(value) => setView(value as MenuView)}
            />
          </FilterBar>
        }
        metrics={[
          {
            label: 'Items',
            value: itemsQuery.data ? String(menuItems.length) : '—',
            hint: activeMenu ? `In ${activeMenu.name}` : 'Across this menu',
            tone: 'red',
          },
          {
            label: 'Active',
            value: itemsQuery.data ? String(activeCount) : '—',
            hint: 'Sellable right now',
            tone: 'neutral',
          },
          {
            label: 'Featured',
            value: itemsQuery.data ? String(featuredCount) : '—',
            hint: 'Highlighted to guests',
            tone: 'accent',
          },
        ]}
      >
        {view === 'items' ? (
          <MenuItemsPanel
            branchId={branchId}
            canManage={canManage}
            menus={menus}
            activeMenuId={activeMenu?.id ?? null}
            onMenuChange={setMenuId}
            categories={categories}
            items={menuItems}
            isLoading={itemsQuery.isLoading || categoriesQuery.isLoading}
            isError={itemsQuery.isError}
          />
        ) : null}

        {view === 'structure' ? (
          <MenuStructurePanel
            branchId={branchId}
            canManage={canManage}
            menus={menus}
            activeMenuId={activeMenu?.id ?? null}
            onMenuChange={setMenuId}
            categories={categories}
            isLoading={menusQuery.isLoading}
          />
        ) : null}

        {view === 'modifiers' ? (
          <ModifierGroupsPanel branchId={branchId} canManage={canManage} />
        ) : null}
      </WorkspacePage>
    </AccessGuard>
  )
}
