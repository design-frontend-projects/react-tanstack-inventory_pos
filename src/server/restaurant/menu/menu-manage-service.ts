import { ConflictError, NotFoundError } from '#/server/auth/errors'
import {
  serializeMenuItem,
  serializeModifier,
  serializePriceRule,
  serializeVariant,
} from '#/server/restaurant/menu/menu-dto'
import * as menuRepo from '#/server/repos/res-menu-repo'
import * as itemRepo from '#/server/repos/res-menu-item-repo'
import * as attributeRepo from '#/server/repos/res-menu-attribute-repo'
import * as modifierRepo from '#/server/repos/res-modifier-repo'
import type { CurrentUserContext } from '#/types/auth'
import type {
  AllergenSetInput,
  AvailabilitySetInput,
  CategoryUpdateInput,
  MenuItemUpdateInput,
  MenuUpdateInput,
  ModifierGroupUpdateInput,
  ModifierUpdateInput,
  PriceRuleUpdateInput,
  TagSetInput,
  VariantUpdateInput,
} from '#/features/restaurant/menu/validation'

// Menu-catalog editing: updates, soft deletes, per-item attribute sets, and the
// aggregated admin read behind the item editor. Reads/creates stay in
// menu-service.ts. Deletes refuse to orphan children the way the floor services
// do, so a menu keeps its categories and a category keeps its items until the
// operator moves them.

// --- Menus ------------------------------------------------------------------

export async function updateMenu(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: MenuUpdateInput,
) {
  const updated = await menuRepo.updateMenu(tenantId, id, input)
  if (!updated) {
    throw new NotFoundError('Menu not found')
  }
  return updated
}

export async function deleteMenu(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const menu = await menuRepo.findMenuById(tenantId, id)
  if (!menu) {
    throw new NotFoundError('Menu not found')
  }

  const categoryCount = await menuRepo.countActiveCategories(tenantId, id)
  if (categoryCount > 0) {
    throw new ConflictError('Remove or move the categories in this menu first')
  }

  await menuRepo.softDeleteMenu(tenantId, id)
  return { deleted: true as const }
}

// --- Categories --------------------------------------------------------------

export async function updateCategory(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: CategoryUpdateInput,
) {
  if (input.parentId === id) {
    throw new ConflictError('A category cannot be its own parent')
  }

  const updated = await menuRepo.updateCategory(tenantId, id, input)
  if (!updated) {
    throw new NotFoundError('Category not found')
  }
  return updated
}

export async function deleteCategory(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const category = await menuRepo.findCategoryById(tenantId, id)
  if (!category) {
    throw new NotFoundError('Category not found')
  }

  const [childCount, itemCount] = await Promise.all([
    menuRepo.countChildCategories(tenantId, id),
    itemRepo.countMenuItemsByCategory(tenantId, id),
  ])
  if (childCount > 0) {
    throw new ConflictError('Remove or move the sub-categories first')
  }
  if (itemCount > 0) {
    throw new ConflictError('Remove or move the items in this category first')
  }

  await menuRepo.softDeleteCategory(tenantId, id)
  return { deleted: true as const }
}

// --- Menu items --------------------------------------------------------------

export async function updateMenuItem(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: MenuItemUpdateInput,
) {
  if (input.categoryId) {
    const category = await menuRepo.findCategoryById(tenantId, input.categoryId)
    if (!category) {
      throw new NotFoundError('Target category not found')
    }
  }

  // `null` must survive to the repo (it clears the column); only an absent key
  // means "leave the stored nutrition alone".
  const updated = await itemRepo.updateMenuItem(tenantId, id, {
    ...input,
    ...(input.nutritionJson !== undefined
      ? { nutritionJson: input.nutritionJson as never }
      : {}),
  })
  if (!updated) {
    throw new NotFoundError('Menu item not found')
  }
  return serializeMenuItem(updated)
}

export async function deleteMenuItem(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const deleted = await itemRepo.softDeleteMenuItem(tenantId, id)
  if (!deleted) {
    throw new NotFoundError('Menu item not found')
  }
  return { deleted: true as const }
}

// --- Variants ----------------------------------------------------------------

export async function updateVariant(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: VariantUpdateInput,
) {
  const updated = await itemRepo.updateVariant(tenantId, id, input)
  if (!updated) {
    throw new NotFoundError('Variant not found')
  }
  return serializeVariant(updated)
}

export async function deleteVariant(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const deleted = await itemRepo.softDeleteVariant(tenantId, id)
  if (!deleted) {
    throw new NotFoundError('Variant not found')
  }
  return { deleted: true as const }
}

// --- Price rules -------------------------------------------------------------

export async function updatePriceRule(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: PriceRuleUpdateInput,
) {
  const updated = await itemRepo.updatePriceRule(tenantId, id, {
    ...input,
    ...(input.scheduleJson !== undefined
      ? { scheduleJson: input.scheduleJson as never }
      : {}),
  })
  if (!updated) {
    throw new NotFoundError('Price rule not found')
  }
  return serializePriceRule(updated)
}

// Retiring a rule keeps the pricing history; the model has no soft-delete column.
export async function deletePriceRule(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const deactivated = await itemRepo.deactivatePriceRule(tenantId, id)
  if (!deactivated) {
    throw new NotFoundError('Price rule not found')
  }
  return { deleted: true as const }
}

// --- Modifier attachment ------------------------------------------------------

export async function detachModifierGroup(
  _context: CurrentUserContext,
  tenantId: string,
  input: { menuItemId: string; modifierGroupId: string },
) {
  const detached = await itemRepo.detachModifierGroup(tenantId, input)
  if (!detached) {
    throw new NotFoundError('Modifier group is not attached to this item')
  }
  return { detached: true as const }
}

// --- Modifier groups & modifiers ---------------------------------------------

export async function updateModifierGroup(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: ModifierGroupUpdateInput,
) {
  const updated = await modifierRepo.updateModifierGroup(tenantId, id, input)
  if (!updated) {
    throw new NotFoundError('Modifier group not found')
  }
  return updated
}

export async function deleteModifierGroup(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const group = await modifierRepo.findModifierGroupById(tenantId, id)
  if (!group) {
    throw new NotFoundError('Modifier group not found')
  }

  const attachments = await modifierRepo.countItemAttachments(tenantId, id)
  if (attachments > 0) {
    throw new ConflictError('Detach this group from its menu items first')
  }

  await modifierRepo.softDeleteModifierGroup(tenantId, id)
  return { deleted: true as const }
}

export async function updateModifier(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: ModifierUpdateInput,
) {
  const updated = await modifierRepo.updateModifier(tenantId, id, input)
  if (!updated) {
    throw new NotFoundError('Modifier not found')
  }
  return serializeModifier(updated)
}

export async function deleteModifier(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const deleted = await modifierRepo.softDeleteModifier(tenantId, id)
  if (!deleted) {
    throw new NotFoundError('Modifier not found')
  }
  return { deleted: true as const }
}

// --- Per-item attribute sets ---------------------------------------------------

async function requireItem(tenantId: string, menuItemId: string) {
  const item = await itemRepo.findMenuItemById(tenantId, menuItemId)
  if (!item) {
    throw new NotFoundError('Menu item not found')
  }
  return item
}

export async function setItemAllergens(
  _context: CurrentUserContext,
  tenantId: string,
  input: AllergenSetInput,
) {
  await requireItem(tenantId, input.menuItemId)
  return attributeRepo.replaceAllergens(
    tenantId,
    input.menuItemId,
    input.allergens,
  )
}

export async function setItemTags(
  _context: CurrentUserContext,
  tenantId: string,
  input: TagSetInput,
) {
  await requireItem(tenantId, input.menuItemId)
  return attributeRepo.replaceTags(tenantId, input.menuItemId, input.tags)
}

export async function setItemAvailability(
  _context: CurrentUserContext,
  tenantId: string,
  input: AvailabilitySetInput,
) {
  await requireItem(tenantId, input.menuItemId)
  return attributeRepo.replaceAvailability(
    tenantId,
    input.menuItemId,
    input.windows,
  )
}

// --- Aggregated admin read -----------------------------------------------------

// Everything the item editor needs in one round trip. Unlike the ordering
// detail, inactive rows are included so operators can see and revive them.
export async function getMenuItemAdminDetail(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const item = await requireItem(tenantId, id)

  const [variants, priceRules, links, allergens, tags, availability] =
    await Promise.all([
      itemRepo.listVariants(tenantId, id, { includeInactive: true }),
      itemRepo.listPriceRules(tenantId, id, { includeInactive: true }),
      itemRepo.listItemModifierGroups(tenantId, id),
      attributeRepo.listAllergens(tenantId, id),
      attributeRepo.listTags(tenantId, id),
      attributeRepo.listAvailability(tenantId, id),
    ])

  const groups = await modifierRepo.listModifierGroupsByIds(
    tenantId,
    links.map((link) => link.modifierGroupId),
  )
  const groupsById = new Map(groups.map((group) => [group.id, group]))

  const modifierGroups = links.flatMap((link) => {
    const group = groupsById.get(link.modifierGroupId)
    if (!group) {
      return []
    }

    return [
      {
        modifierGroupId: group.id,
        code: group.code,
        name: group.name,
        selectionType: group.selectionType,
        groupIsRequired: group.isRequired,
        groupMinSelect: group.minSelect,
        groupMaxSelect: group.maxSelect,
        isRequiredOverride: link.isRequiredOverride,
        minSelectOverride: link.minSelectOverride,
        maxSelectOverride: link.maxSelectOverride,
        displayOrder: link.displayOrder,
      },
    ]
  })

  return {
    item: serializeMenuItem(item),
    variants: variants.map(serializeVariant),
    priceRules: priceRules.map(serializePriceRule),
    modifierGroups,
    allergens,
    tags,
    availability,
  }
}
