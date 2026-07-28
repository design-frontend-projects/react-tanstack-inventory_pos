'use client'

import { useQuery } from '@tanstack/react-query'
import { usePreferencesStore } from '#/features/preferences/preferences-store'
import { requireAccessToken } from '#/features/restaurant/shared/access'
import {
  getMenuItemOrderingDetailServerFn,
  listCategoriesServerFn,
  listMenuItemsServerFn,
  listMenusServerFn,
  listModifierGroupsServerFn,
  listModifiersServerFn,
} from '#/features/restaurant/menu/server-functions'
import { getMenuItemAdminDetailServerFn } from '#/features/restaurant/menu/manage-server-functions'
import { listKitchenStationsServerFn } from '#/features/restaurant/master-data/server-functions'

// Management screens pass `includeInactive` so retired rows stay visible (and
// revivable); the ordering screens keep the default active-only reads.

export function useMenus(branchId: string | null, includeInactive = false) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-menus', tenantId, branchId, includeInactive],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()

      return listMenusServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          branchId,
          includeInactive,
        },
      })
    },
  })
}

export function useMenuCategories(
  menuId: string | null,
  includeInactive = false,
) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-menu-categories', tenantId, menuId, includeInactive],
    enabled: Boolean(tenantId) && Boolean(menuId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()

      return listCategoriesServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          menuId: menuId as string,
          includeInactive,
        },
      })
    },
  })
}

export function useMenuItems(categoryId: string | null) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-menu-items', tenantId, categoryId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()

      return listMenuItemsServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          categoryId: categoryId ?? undefined,
        },
      })
    },
  })
}

export function useMenuItemOrderingDetail(menuItemId: string | null) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-menu-item-detail', tenantId, menuItemId],
    enabled: Boolean(tenantId) && Boolean(menuItemId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()

      return getMenuItemOrderingDetailServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          id: menuItemId as string,
        },
      })
    },
  })
}

// Everything the item editor renders: scalars, variants, price rules, attached
// modifier groups, allergens, tags, and availability windows in one request.
export function useMenuItemAdminDetail(menuItemId: string | null) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-menu-item-admin', tenantId, menuItemId],
    enabled: Boolean(tenantId) && Boolean(menuItemId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()

      return getMenuItemAdminDetailServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          id: menuItemId as string,
        },
      })
    },
  })
}

export function useModifierGroups(
  branchId: string | null,
  includeInactive = false,
) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-modifier-groups', tenantId, branchId, includeInactive],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()

      return listModifierGroupsServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          branchId,
          includeInactive,
        },
      })
    },
  })
}

export function useModifiers(groupId: string | null, includeInactive = false) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-modifiers', tenantId, groupId, includeInactive],
    enabled: Boolean(tenantId) && Boolean(groupId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()

      return listModifiersServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          groupId: groupId as string,
          includeInactive,
        },
      })
    },
  })
}

export function useKitchenStations(branchId: string | null) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-kitchen-stations', tenantId, branchId],
    enabled: Boolean(tenantId) && Boolean(branchId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()

      return listKitchenStationsServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          branchId: branchId as string,
        },
      })
    },
  })
}
