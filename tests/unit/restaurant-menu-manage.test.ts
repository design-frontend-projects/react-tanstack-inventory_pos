import { describe, expect, it } from 'vitest'
import {
  allergenSetSchema,
  availabilitySetSchema,
  categoryUpdateSchema,
  menuItemUpdateSchema,
  menuUpdateSchema,
  priceRuleUpdateSchema,
  tagSetSchema,
} from '#/features/restaurant/menu/validation'

const uuid = (suffix: string) => `00000000-0000-4000-8000-00000000000${suffix}`

const itemId = uuid('1')

describe('menu update schemas', () => {
  it('accepts a partial menu edit and rejects an empty name', () => {
    expect(menuUpdateSchema.safeParse({ name: 'Winter menu' }).success).toBe(
      true,
    )
    expect(menuUpdateSchema.safeParse({ isActive: false }).success).toBe(true)
    expect(menuUpdateSchema.safeParse({ name: '   ' }).success).toBe(false)
  })

  it('drops branchId from menu edits so a menu cannot change branch', () => {
    const result = menuUpdateSchema.safeParse({
      name: 'Brunch',
      branchId: uuid('2'),
    })
    expect(result.success).toBe(true)
    expect(result.success && 'branchId' in result.data).toBe(false)
  })

  it('drops menuId from category edits', () => {
    const result = categoryUpdateSchema.safeParse({
      name: 'Starters',
      menuId: uuid('2'),
    })
    expect(result.success).toBe(true)
    expect(result.success && 'menuId' in result.data).toBe(false)
  })
})

describe('menu item update schema', () => {
  it('keeps categoryId so an item can be moved between categories', () => {
    const result = menuItemUpdateSchema.safeParse({ categoryId: uuid('3') })
    expect(result.success).toBe(true)
    expect(result.success && result.data.categoryId).toBe(uuid('3'))
  })

  it('accepts nutrition values as strings or numbers', () => {
    const result = menuItemUpdateSchema.safeParse({
      nutritionJson: { protein_g: 24, serving: '250ml' },
    })
    expect(result.success).toBe(true)
  })

  it('rejects a negative prep time', () => {
    expect(
      menuItemUpdateSchema.safeParse({ prepTimeMinutes: -1 }).success,
    ).toBe(false)
  })

  it('drops menuItemId from price-rule edits', () => {
    const result = priceRuleUpdateSchema.safeParse({
      amount: '12.50',
      menuItemId: itemId,
    })
    expect(result.success).toBe(true)
    expect(result.success && 'menuItemId' in result.data).toBe(false)
  })
})

describe('allergen and tag sets', () => {
  it('accepts an empty list (clearing every allergen)', () => {
    expect(
      allergenSetSchema.safeParse({ menuItemId: itemId, allergens: [] })
        .success,
    ).toBe(true)
  })

  it('rejects duplicate allergen codes regardless of case', () => {
    const result = allergenSetSchema.safeParse({
      menuItemId: itemId,
      allergens: [{ allergenCode: 'gluten' }, { allergenCode: 'Gluten' }],
    })
    expect(result.success).toBe(false)
  })

  it('rejects duplicate tags only within the same tag type', () => {
    expect(
      tagSetSchema.safeParse({
        menuItemId: itemId,
        tags: [
          { tagCode: 'spicy', tagType: 'diet' },
          { tagCode: 'spicy', tagType: 'tag' },
        ],
      }).success,
    ).toBe(true)

    expect(
      tagSetSchema.safeParse({
        menuItemId: itemId,
        tags: [{ tagCode: 'spicy' }, { tagCode: 'spicy', tagType: 'tag' }],
      }).success,
    ).toBe(false)
  })
})

describe('availability windows', () => {
  it('accepts 24-hour HH:MM times and a null day for every day', () => {
    const result = availabilitySetSchema.safeParse({
      menuItemId: itemId,
      windows: [
        { dayOfWeek: null, startsAt: '09:30', endsAt: '23:59' },
        {
          dayOfWeek: 6,
          startsAt: '00:00',
          endsAt: '11:00',
          isAvailable: false,
        },
      ],
    })
    expect(result.success).toBe(true)
  })

  it('rejects malformed or out-of-range times', () => {
    for (const startsAt of ['24:00', '9:5', '09:60', 'noon']) {
      expect(
        availabilitySetSchema.safeParse({
          menuItemId: itemId,
          windows: [{ startsAt, endsAt: '12:00' }],
        }).success,
      ).toBe(false)
    }
  })

  it('rejects a window that ends before it starts', () => {
    expect(
      availabilitySetSchema.safeParse({
        menuItemId: itemId,
        windows: [{ startsAt: '18:00', endsAt: '09:00' }],
      }).success,
    ).toBe(false)
  })

  it('rejects a day outside 0–6', () => {
    expect(
      availabilitySetSchema.safeParse({
        menuItemId: itemId,
        windows: [{ dayOfWeek: 7 }],
      }).success,
    ).toBe(false)
  })
})
