import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as menuRepo from '#/server/repos/res-menu-repo'
import * as itemRepo from '#/server/repos/res-menu-item-repo'
import * as modifierRepo from '#/server/repos/res-modifier-repo'
import * as attributeRepo from '#/server/repos/res-menu-attribute-repo'
import {
  deleteCategory,
  deleteMenu,
  deleteModifierGroup,
  setItemAllergens,
  updateCategory,
  updateMenu,
} from '#/server/restaurant/menu/menu-manage-service'
import { ConflictError, NotFoundError } from '#/server/auth/errors'
import type { CurrentUserContext } from '#/types/auth'

// The menu-management service is the only place that refuses to orphan catalog
// rows. Repos are mocked (vi.mock hoists above the imports) so these tests pin
// the guard behaviour rather than Prisma.

vi.mock('#/server/repos/res-menu-repo', () => ({
  findMenuById: vi.fn(),
  findCategoryById: vi.fn(),
  updateMenu: vi.fn(),
  updateCategory: vi.fn(),
  softDeleteMenu: vi.fn(),
  softDeleteCategory: vi.fn(),
  countActiveCategories: vi.fn(),
  countChildCategories: vi.fn(),
}))
vi.mock('#/server/repos/res-menu-item-repo', () => ({
  findMenuItemById: vi.fn(),
  countMenuItemsByCategory: vi.fn(),
  updateMenuItem: vi.fn(),
  softDeleteMenuItem: vi.fn(),
  updateVariant: vi.fn(),
  softDeleteVariant: vi.fn(),
  updatePriceRule: vi.fn(),
  deactivatePriceRule: vi.fn(),
  detachModifierGroup: vi.fn(),
  listVariants: vi.fn(),
  listPriceRules: vi.fn(),
  listItemModifierGroups: vi.fn(),
}))
vi.mock('#/server/repos/res-modifier-repo', () => ({
  findModifierGroupById: vi.fn(),
  updateModifierGroup: vi.fn(),
  softDeleteModifierGroup: vi.fn(),
  countItemAttachments: vi.fn(),
  updateModifier: vi.fn(),
  softDeleteModifier: vi.fn(),
  listModifierGroupsByIds: vi.fn(),
}))
vi.mock('#/server/repos/res-menu-attribute-repo', () => ({
  replaceAllergens: vi.fn(),
  replaceTags: vi.fn(),
  replaceAvailability: vi.fn(),
  listAllergens: vi.fn(),
  listTags: vi.fn(),
  listAvailability: vi.fn(),
}))

const context = {} as CurrentUserContext
const tenantId = '00000000-0000-4000-8000-000000000001'
const id = '00000000-0000-4000-8000-000000000002'

beforeEach(() => {
  vi.resetAllMocks()
})

describe('menu deletion guards', () => {
  it('refuses to delete a menu that still has categories', async () => {
    vi.mocked(menuRepo.findMenuById).mockResolvedValue({ id } as never)
    vi.mocked(menuRepo.countActiveCategories).mockResolvedValue(3)

    await expect(deleteMenu(context, tenantId, id)).rejects.toBeInstanceOf(
      ConflictError,
    )
    expect(menuRepo.softDeleteMenu).not.toHaveBeenCalled()
  })

  it('soft-deletes an empty menu', async () => {
    vi.mocked(menuRepo.findMenuById).mockResolvedValue({ id } as never)
    vi.mocked(menuRepo.countActiveCategories).mockResolvedValue(0)
    vi.mocked(menuRepo.softDeleteMenu).mockResolvedValue(true)

    await expect(deleteMenu(context, tenantId, id)).resolves.toEqual({
      deleted: true,
    })
    expect(menuRepo.softDeleteMenu).toHaveBeenCalledWith(tenantId, id)
  })

  it('reports a missing menu as not found', async () => {
    vi.mocked(menuRepo.findMenuById).mockResolvedValue(null)

    await expect(deleteMenu(context, tenantId, id)).rejects.toBeInstanceOf(
      NotFoundError,
    )
  })
})

describe('category deletion guards', () => {
  it('refuses while sub-categories remain', async () => {
    vi.mocked(menuRepo.findCategoryById).mockResolvedValue({ id } as never)
    vi.mocked(menuRepo.countChildCategories).mockResolvedValue(1)
    vi.mocked(itemRepo.countMenuItemsByCategory).mockResolvedValue(0)

    await expect(deleteCategory(context, tenantId, id)).rejects.toBeInstanceOf(
      ConflictError,
    )
  })

  it('refuses while items remain', async () => {
    vi.mocked(menuRepo.findCategoryById).mockResolvedValue({ id } as never)
    vi.mocked(menuRepo.countChildCategories).mockResolvedValue(0)
    vi.mocked(itemRepo.countMenuItemsByCategory).mockResolvedValue(4)

    await expect(deleteCategory(context, tenantId, id)).rejects.toBeInstanceOf(
      ConflictError,
    )
    expect(menuRepo.softDeleteCategory).not.toHaveBeenCalled()
  })
})

describe('modifier group deletion guard', () => {
  it('refuses while the group is attached to menu items', async () => {
    vi.mocked(modifierRepo.findModifierGroupById).mockResolvedValue({
      id,
    } as never)
    vi.mocked(modifierRepo.countItemAttachments).mockResolvedValue(2)

    await expect(
      deleteModifierGroup(context, tenantId, id),
    ).rejects.toBeInstanceOf(ConflictError)
    expect(modifierRepo.softDeleteModifierGroup).not.toHaveBeenCalled()
  })
})

describe('update guards', () => {
  it('maps a missing row to NotFoundError', async () => {
    vi.mocked(menuRepo.updateMenu).mockResolvedValue(null)

    await expect(
      updateMenu(context, tenantId, id, { name: 'Brunch' }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('refuses to make a category its own parent', async () => {
    await expect(
      updateCategory(context, tenantId, id, { parentId: id }),
    ).rejects.toBeInstanceOf(ConflictError)
    expect(menuRepo.updateCategory).not.toHaveBeenCalled()
  })
})

describe('attribute sets', () => {
  it('rejects a set for an item that does not exist', async () => {
    vi.mocked(itemRepo.findMenuItemById).mockResolvedValue(null)

    await expect(
      setItemAllergens(context, tenantId, { menuItemId: id, allergens: [] }),
    ).rejects.toBeInstanceOf(NotFoundError)
    expect(attributeRepo.replaceAllergens).not.toHaveBeenCalled()
  })

  it('replaces the whole allergen set for an existing item', async () => {
    vi.mocked(itemRepo.findMenuItemById).mockResolvedValue({ id } as never)
    vi.mocked(attributeRepo.replaceAllergens).mockResolvedValue([] as never)

    await setItemAllergens(context, tenantId, {
      menuItemId: id,
      allergens: [{ allergenCode: 'gluten', label: 'Contains gluten' }],
    })

    expect(attributeRepo.replaceAllergens).toHaveBeenCalledWith(tenantId, id, [
      { allergenCode: 'gluten', label: 'Contains gluten' },
    ])
  })
})
