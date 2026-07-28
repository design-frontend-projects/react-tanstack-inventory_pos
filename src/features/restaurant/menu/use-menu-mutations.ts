'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { usePreferencesStore } from '#/features/preferences/preferences-store'
import { requireAccessToken } from '#/features/restaurant/shared/access'
import {
  addPriceRuleServerFn,
  addVariantServerFn,
  attachModifierGroupServerFn,
  createCategoryServerFn,
  createMenuItemServerFn,
  createMenuServerFn,
  createModifierGroupServerFn,
  createModifierServerFn,
} from '#/features/restaurant/menu/server-functions'
import {
  deleteCategoryServerFn,
  deleteMenuItemServerFn,
  deleteMenuServerFn,
  deleteModifierGroupServerFn,
  deleteModifierServerFn,
  deletePriceRuleServerFn,
  deleteVariantServerFn,
  detachModifierGroupServerFn,
  setMenuItemAllergensServerFn,
  setMenuItemAvailabilityServerFn,
  setMenuItemTagsServerFn,
  updateCategoryServerFn,
  updateMenuItemServerFn,
  updateMenuServerFn,
  updateModifierGroupServerFn,
  updateModifierServerFn,
  updatePriceRuleServerFn,
  updateVariantServerFn,
} from '#/features/restaurant/menu/manage-server-functions'
import type {
  AllergenSetInput,
  AttachModifierGroupInput,
  AvailabilitySetInput,
  CategoryCreateInput,
  CategoryUpdateInput,
  DetachModifierGroupInput,
  MenuCreateInput,
  MenuItemCreateInput,
  MenuItemUpdateInput,
  MenuUpdateInput,
  ModifierCreateInput,
  ModifierGroupCreateInput,
  ModifierGroupUpdateInput,
  ModifierUpdateInput,
  PriceRuleCreateInput,
  PriceRuleUpdateInput,
  TagSetInput,
  VariantCreateInput,
  VariantUpdateInput,
} from '#/features/restaurant/menu/validation'

// Every write the menu-management screens make. Mirrors `useFloorMutations`:
// one mutation per server function, all invalidating the same menu query
// prefixes so panels and the item editor stay in sync after any edit.

const MENU_QUERY_PREFIXES = [
  'res-menus',
  'res-menu-categories',
  'res-menu-items',
  'res-menu-item-detail',
  'res-menu-item-admin',
  'res-modifier-groups',
  'res-modifiers',
] as const

export function useMenuMutations() {
  const queryClient = useQueryClient()
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  const invalidate = () => {
    for (const prefix of MENU_QUERY_PREFIXES) {
      void queryClient.invalidateQueries({ queryKey: [prefix, tenantId] })
    }
  }

  async function payload() {
    if (!tenantId) {
      throw new Error('Select a workspace before managing the menu.')
    }

    return { accessToken: await requireAccessToken(), tenantId }
  }

  // --- Menus ------------------------------------------------------------------

  const createMenu = useMutation({
    mutationFn: async (input: MenuCreateInput) =>
      createMenuServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updateMenu = useMutation({
    mutationFn: async (args: { id: string; input: MenuUpdateInput }) =>
      updateMenuServerFn({
        data: { ...(await payload()), id: args.id, input: args.input },
      }),
    onSuccess: invalidate,
  })

  const deleteMenu = useMutation({
    mutationFn: async (id: string) =>
      deleteMenuServerFn({ data: { ...(await payload()), id } }),
    onSuccess: invalidate,
  })

  // --- Categories --------------------------------------------------------------

  const createCategory = useMutation({
    mutationFn: async (input: CategoryCreateInput) =>
      createCategoryServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updateCategory = useMutation({
    mutationFn: async (args: { id: string; input: CategoryUpdateInput }) =>
      updateCategoryServerFn({
        data: { ...(await payload()), id: args.id, input: args.input },
      }),
    onSuccess: invalidate,
  })

  const deleteCategory = useMutation({
    mutationFn: async (id: string) =>
      deleteCategoryServerFn({ data: { ...(await payload()), id } }),
    onSuccess: invalidate,
  })

  // --- Items -------------------------------------------------------------------

  const createItem = useMutation({
    mutationFn: async (input: MenuItemCreateInput) =>
      createMenuItemServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updateItem = useMutation({
    mutationFn: async (args: { id: string; input: MenuItemUpdateInput }) =>
      updateMenuItemServerFn({
        data: { ...(await payload()), id: args.id, input: args.input },
      }),
    onSuccess: invalidate,
  })

  const deleteItem = useMutation({
    mutationFn: async (id: string) =>
      deleteMenuItemServerFn({ data: { ...(await payload()), id } }),
    onSuccess: invalidate,
  })

  // --- Variants -----------------------------------------------------------------

  const createVariant = useMutation({
    mutationFn: async (input: VariantCreateInput) =>
      addVariantServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updateVariant = useMutation({
    mutationFn: async (args: { id: string; input: VariantUpdateInput }) =>
      updateVariantServerFn({
        data: { ...(await payload()), id: args.id, input: args.input },
      }),
    onSuccess: invalidate,
  })

  const deleteVariant = useMutation({
    mutationFn: async (id: string) =>
      deleteVariantServerFn({ data: { ...(await payload()), id } }),
    onSuccess: invalidate,
  })

  // --- Price rules ---------------------------------------------------------------

  const createPriceRule = useMutation({
    mutationFn: async (input: PriceRuleCreateInput) =>
      addPriceRuleServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updatePriceRule = useMutation({
    mutationFn: async (args: { id: string; input: PriceRuleUpdateInput }) =>
      updatePriceRuleServerFn({
        data: { ...(await payload()), id: args.id, input: args.input },
      }),
    onSuccess: invalidate,
  })

  const deletePriceRule = useMutation({
    mutationFn: async (id: string) =>
      deletePriceRuleServerFn({ data: { ...(await payload()), id } }),
    onSuccess: invalidate,
  })

  // --- Modifier groups & modifiers ------------------------------------------------

  const attachModifierGroup = useMutation({
    mutationFn: async (input: AttachModifierGroupInput) =>
      attachModifierGroupServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const detachModifierGroup = useMutation({
    mutationFn: async (input: DetachModifierGroupInput) =>
      detachModifierGroupServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const createModifierGroup = useMutation({
    mutationFn: async (input: ModifierGroupCreateInput) =>
      createModifierGroupServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updateModifierGroup = useMutation({
    mutationFn: async (args: { id: string; input: ModifierGroupUpdateInput }) =>
      updateModifierGroupServerFn({
        data: { ...(await payload()), id: args.id, input: args.input },
      }),
    onSuccess: invalidate,
  })

  const deleteModifierGroup = useMutation({
    mutationFn: async (id: string) =>
      deleteModifierGroupServerFn({ data: { ...(await payload()), id } }),
    onSuccess: invalidate,
  })

  const createModifier = useMutation({
    mutationFn: async (input: ModifierCreateInput) =>
      createModifierServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updateModifier = useMutation({
    mutationFn: async (args: { id: string; input: ModifierUpdateInput }) =>
      updateModifierServerFn({
        data: { ...(await payload()), id: args.id, input: args.input },
      }),
    onSuccess: invalidate,
  })

  const deleteModifier = useMutation({
    mutationFn: async (id: string) =>
      deleteModifierServerFn({ data: { ...(await payload()), id } }),
    onSuccess: invalidate,
  })

  // --- Per-item attribute sets -------------------------------------------------------

  const setAllergens = useMutation({
    mutationFn: async (input: AllergenSetInput) =>
      setMenuItemAllergensServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const setTags = useMutation({
    mutationFn: async (input: TagSetInput) =>
      setMenuItemTagsServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const setAvailability = useMutation({
    mutationFn: async (input: AvailabilitySetInput) =>
      setMenuItemAvailabilityServerFn({
        data: { ...(await payload()), input },
      }),
    onSuccess: invalidate,
  })

  return {
    createMenu,
    updateMenu,
    deleteMenu,
    createCategory,
    updateCategory,
    deleteCategory,
    createItem,
    updateItem,
    deleteItem,
    createVariant,
    updateVariant,
    deleteVariant,
    createPriceRule,
    updatePriceRule,
    deletePriceRule,
    attachModifierGroup,
    detachModifierGroup,
    createModifierGroup,
    updateModifierGroup,
    deleteModifierGroup,
    createModifier,
    updateModifier,
    deleteModifier,
    setAllergens,
    setTags,
    setAvailability,
  }
}
