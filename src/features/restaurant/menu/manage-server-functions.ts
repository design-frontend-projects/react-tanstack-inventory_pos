import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import * as manage from '#/server/restaurant/menu/menu-manage-service'
import { broadcastRestaurantEvent } from '#/server/realtime/broadcast'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import type { CurrentUserContext } from '#/types/auth'
import {
  allergenSetSchema,
  availabilitySetSchema,
  categoryUpdateSchema,
  detachModifierGroupSchema,
  menuItemUpdateSchema,
  menuUpdateSchema,
  modifierGroupUpdateSchema,
  modifierUpdateSchema,
  priceRuleUpdateSchema,
  tagSetSchema,
  variantUpdateSchema,
} from '#/features/restaurant/menu/validation'

// Editing half of the menu catalog (updates, deletes, attribute sets). Reads and
// creates live in server-functions.ts; the split keeps both files small and
// mirrors how the floor module separates setup creates from lifecycle edits.

const accessTokenSchema = z.string().min(1)
const tenantIdSchema = z.string().uuid()
const idSchema = z.string().uuid()

async function resolveContext(
  data: { accessToken: string; tenantId: string },
  permission: Array<string> | string,
): Promise<CurrentUserContext> {
  return requirePermission(
    requireTenantAccess(
      await getCurrentUserContext({
        accessToken: data.accessToken,
        tenantId: data.tenantId,
      }),
      data.tenantId,
    ),
    permission,
  )
}

const base = z.object({
  accessToken: accessTokenSchema,
  tenantId: tenantIdSchema,
})
const withId = base.extend({ id: idSchema })

const VIEW = ['res.menu.view', 'res.menu.manage']
const MANAGE = 'res.menu.manage'

// --- Menus & categories -------------------------------------------------------

export const updateMenuServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: menuUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.updateMenu(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const deleteMenuServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.deleteMenu(context, data.tenantId, data.id)
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const updateCategoryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: categoryUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.updateCategory(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const deleteCategoryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.deleteCategory(context, data.tenantId, data.id)
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

// --- Menu items ----------------------------------------------------------------

export const updateMenuItemServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: menuItemUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.updateMenuItem(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const deleteMenuItemServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.deleteMenuItem(context, data.tenantId, data.id)
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const getMenuItemAdminDetailServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, VIEW)
    return manage.getMenuItemAdminDetail(context, data.tenantId, data.id)
  })

// --- Variants & price rules -----------------------------------------------------

export const updateVariantServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: variantUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.updateVariant(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const deleteVariantServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.deleteVariant(context, data.tenantId, data.id)
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const updatePriceRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: priceRuleUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.updatePriceRule(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const deletePriceRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.deletePriceRule(context, data.tenantId, data.id)
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

// --- Modifier groups & modifiers --------------------------------------------------

export const detachModifierGroupServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: detachModifierGroupSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.detachModifierGroup(
      context,
      data.tenantId,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const updateModifierGroupServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: modifierGroupUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.updateModifierGroup(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const deleteModifierGroupServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.deleteModifierGroup(
      context,
      data.tenantId,
      data.id,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const updateModifierServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: modifierUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.updateModifier(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const deleteModifierServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.deleteModifier(context, data.tenantId, data.id)
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

// --- Per-item attribute sets --------------------------------------------------------

export const setMenuItemAllergensServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: allergenSetSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.setItemAllergens(
      context,
      data.tenantId,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const setMenuItemTagsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: tagSetSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.setItemTags(context, data.tenantId, data.input)
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })

export const setMenuItemAvailabilityServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ input: availabilitySetSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, MANAGE)
    const result = await manage.setItemAvailability(
      context,
      data.tenantId,
      data.input,
    )
    broadcastRestaurantEvent(data.tenantId, ['menu'])
    return result
  })
