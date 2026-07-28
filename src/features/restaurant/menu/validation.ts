import { z } from 'zod'

const decimalString = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === 'number' ? v.toString() : v.trim()))
  .refine(
    (v) => v.length > 0 && !Number.isNaN(Number(v)),
    'Must be a numeric value',
  )

const code = z.string().trim().min(1).max(64)
const name = z.string().trim().min(1).max(200)
// Availability windows store wall-clock strings, not timestamps.
const timeHHMM = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM')

export const menuTypeSchema = z.enum([
  'STANDARD',
  'BREAKFAST',
  'LUNCH',
  'DINNER',
  'SEASONAL',
  'LIMITED_TIME',
])
export const menuVisibilitySchema = z.enum(['VISIBLE', 'HIDDEN', 'STAFF_ONLY'])
export const menuItemStatusSchema = z.enum([
  'ACTIVE',
  'INACTIVE',
  'OUT_OF_STOCK',
  'ARCHIVED',
])
export const priceTypeSchema = z.enum([
  'BASE',
  'HAPPY_HOUR',
  'WEEKEND',
  'HOLIDAY',
  'DELIVERY',
  'TAKEAWAY',
  'CHANNEL',
])
export const modifierSelectionSchema = z.enum(['SINGLE', 'MULTI'])
export const comboPricingSchema = z.enum([
  'FIXED',
  'DISCOUNTED',
  'COMPONENT_SUM',
])
export const crossSellSchema = z.enum([
  'CROSS_SELL',
  'UPSELL',
  'RECOMMENDED',
  'RELATED',
])

export const priceScheduleSchema = z.object({
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  from: z
    .string()
    .regex(/^\d{1,2}:\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{1,2}:\d{2}$/)
    .optional(),
})

export const menuCreateSchema = z.object({
  branchId: z.string().uuid().nullish(),
  code,
  name,
  menuType: menuTypeSchema.optional(),
  startsAt: z.coerce.date().nullish(),
  endsAt: z.coerce.date().nullish(),
  displayOrder: z.number().int().min(0).optional(),
})
export const menuUpdateSchema = menuCreateSchema
  .partial()
  .omit({ branchId: true })
  .extend({ isActive: z.boolean().optional() })

export const categoryCreateSchema = z.object({
  menuId: z.string().uuid(),
  parentId: z.string().uuid().nullish(),
  code,
  name,
  description: z.string().trim().max(1000).nullish(),
  imageUrl: z.string().trim().url().max(500).nullish(),
  displayOrder: z.number().int().min(0).optional(),
})
export const categoryUpdateSchema = categoryCreateSchema
  .partial()
  .omit({ menuId: true })
  .extend({ isActive: z.boolean().optional() })

export const menuItemCreateSchema = z.object({
  categoryId: z.string().uuid(),
  kitchenStationId: z.string().uuid().nullish(),
  code,
  name,
  description: z.string().trim().max(2000).nullish(),
  basePrice: decimalString,
  prepTimeMinutes: z.number().int().min(0).nullish(),
  calorieCount: z.number().int().min(0).nullish(),
  nutritionJson: z
    .record(z.string(), z.union([z.string(), z.number()]))
    .nullish(),
  cookingInstructions: z.string().trim().max(2000).nullish(),
  imageUrl: z.string().trim().url().max(500).nullish(),
  isFeatured: z.boolean().optional(),
  isSeasonal: z.boolean().optional(),
  visibility: menuVisibilitySchema.optional(),
  status: menuItemStatusSchema.optional(),
  displayOrder: z.number().int().min(0).optional(),
})
// categoryId stays updatable so an item can be moved between categories.
export const menuItemUpdateSchema = menuItemCreateSchema.partial()

export const priceRuleCreateSchema = z.object({
  menuItemId: z.string().uuid(),
  variantId: z.string().uuid().nullish(),
  serviceTypeId: z.string().uuid().nullish(),
  priceType: priceTypeSchema.optional(),
  channel: z.string().trim().max(64).nullish(),
  amount: decimalString,
  scheduleJson: priceScheduleSchema.nullish(),
  priority: z.number().int().optional(),
  startsAt: z.coerce.date().nullish(),
  endsAt: z.coerce.date().nullish(),
})
export const priceRuleUpdateSchema = priceRuleCreateSchema
  .partial()
  .omit({ menuItemId: true })
  .extend({ isActive: z.boolean().optional() })

export const variantCreateSchema = z.object({
  menuItemId: z.string().uuid(),
  code,
  name,
  priceDelta: decimalString.optional(),
  productVariantId: z.string().uuid().nullish(),
  isDefault: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
})
export const variantUpdateSchema = variantCreateSchema
  .partial()
  .omit({ menuItemId: true })
  .extend({ isActive: z.boolean().optional() })

export const attachModifierGroupSchema = z.object({
  menuItemId: z.string().uuid(),
  modifierGroupId: z.string().uuid(),
  isRequiredOverride: z.boolean().nullish(),
  minSelectOverride: z.number().int().min(0).nullish(),
  maxSelectOverride: z.number().int().min(0).nullish(),
  displayOrder: z.number().int().min(0).optional(),
})

export const detachModifierGroupSchema = z.object({
  menuItemId: z.string().uuid(),
  modifierGroupId: z.string().uuid(),
})

export const modifierGroupCreateSchema = z.object({
  branchId: z.string().uuid().nullish(),
  code,
  name,
  selectionType: modifierSelectionSchema.optional(),
  minSelect: z.number().int().min(0).optional(),
  maxSelect: z.number().int().min(0).nullish(),
  isRequired: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
})
export const modifierGroupUpdateSchema = modifierGroupCreateSchema
  .partial()
  .omit({ branchId: true })
  .extend({ isActive: z.boolean().optional() })

export const modifierCreateSchema = z.object({
  groupId: z.string().uuid(),
  productId: z.string().uuid().nullish(),
  code,
  name,
  priceDelta: decimalString.optional(),
  isDefault: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
})
export const modifierUpdateSchema = modifierCreateSchema
  .partial()
  .omit({ groupId: true })
  .extend({ isActive: z.boolean().optional() })

// --- Per-item attribute sets -------------------------------------------------
// Allergens, tags, and availability windows are submitted as whole lists; the
// server replaces the stored set, so duplicates must be rejected here or the
// unique constraints would reject the whole write with a Prisma error.

export const allergenSetSchema = z.object({
  menuItemId: z.string().uuid(),
  allergens: z
    .array(
      z.object({
        allergenCode: code,
        label: z.string().trim().max(120).nullish(),
      }),
    )
    .max(50)
    .superRefine((entries, ctx) => {
      const seen = new Set<string>()
      entries.forEach((entry, index) => {
        const key = entry.allergenCode.toLowerCase()
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'allergenCode'],
            message: 'Duplicate allergen code',
          })
        }
        seen.add(key)
      })
    }),
})

export const tagSetSchema = z.object({
  menuItemId: z.string().uuid(),
  tags: z
    .array(
      z.object({
        tagCode: code,
        tagType: z.string().trim().min(1).max(40).optional(),
        label: z.string().trim().max(120).nullish(),
      }),
    )
    .max(50)
    .superRefine((entries, ctx) => {
      const seen = new Set<string>()
      entries.forEach((entry, index) => {
        const key = `${(entry.tagType ?? 'tag').toLowerCase()}:${entry.tagCode.toLowerCase()}`
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'tagCode'],
            message: 'Duplicate tag for this type',
          })
        }
        seen.add(key)
      })
    }),
})

export const availabilitySetSchema = z.object({
  menuItemId: z.string().uuid(),
  windows: z
    .array(
      z
        .object({
          dayOfWeek: z.number().int().min(0).max(6).nullish(),
          startsAt: timeHHMM.nullish(),
          endsAt: timeHHMM.nullish(),
          isAvailable: z.boolean().optional(),
          reason: z.string().trim().max(200).nullish(),
        })
        .refine(
          (window) =>
            !window.startsAt ||
            !window.endsAt ||
            window.startsAt < window.endsAt,
          { message: 'End time must be after start time', path: ['endsAt'] },
        ),
    )
    .max(50),
})

export const comboCreateSchema = z.object({
  branchId: z.string().uuid().nullish(),
  code,
  name,
  description: z.string().trim().max(2000).nullish(),
  pricingType: comboPricingSchema.optional(),
  price: decimalString.nullish(),
})

export const comboComponentCreateSchema = z.object({
  comboId: z.string().uuid(),
  menuItemId: z.string().uuid(),
  quantity: z.number().int().min(1).optional(),
  priceDelta: decimalString.nullish(),
  isSwappable: z.boolean().optional(),
  groupLabel: z.string().trim().max(120).nullish(),
  displayOrder: z.number().int().min(0).optional(),
})

export const crossSellCreateSchema = z.object({
  sourceItemId: z.string().uuid(),
  targetItemId: z.string().uuid(),
  relationType: crossSellSchema.optional(),
  displayOrder: z.number().int().min(0).optional(),
})

export const resolvePriceSchema = z.object({
  menuItemId: z.string().uuid(),
  serviceTypeId: z.string().uuid().nullish(),
  channel: z.string().trim().max(64).nullish(),
  at: z.string().datetime().optional(),
})

export type MenuCreateInput = z.infer<typeof menuCreateSchema>
export type MenuUpdateInput = z.infer<typeof menuUpdateSchema>
export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>
export type MenuItemCreateInput = z.infer<typeof menuItemCreateSchema>
export type MenuItemUpdateInput = z.infer<typeof menuItemUpdateSchema>
export type VariantCreateInput = z.infer<typeof variantCreateSchema>
export type VariantUpdateInput = z.infer<typeof variantUpdateSchema>
export type PriceRuleCreateInput = z.infer<typeof priceRuleCreateSchema>
export type PriceRuleUpdateInput = z.infer<typeof priceRuleUpdateSchema>
export type AttachModifierGroupInput = z.infer<typeof attachModifierGroupSchema>
export type DetachModifierGroupInput = z.infer<typeof detachModifierGroupSchema>
export type ModifierGroupCreateInput = z.infer<typeof modifierGroupCreateSchema>
export type ModifierGroupUpdateInput = z.infer<typeof modifierGroupUpdateSchema>
export type ModifierCreateInput = z.infer<typeof modifierCreateSchema>
export type ModifierUpdateInput = z.infer<typeof modifierUpdateSchema>
export type AllergenSetInput = z.infer<typeof allergenSetSchema>
export type TagSetInput = z.infer<typeof tagSetSchema>
export type AvailabilitySetInput = z.infer<typeof availabilitySetSchema>
export type MenuItemStatusValue = z.infer<typeof menuItemStatusSchema>
export type MenuVisibilityValue = z.infer<typeof menuVisibilitySchema>
export type MenuTypeValue = z.infer<typeof menuTypeSchema>
export type PriceTypeValue = z.infer<typeof priceTypeSchema>
export type ModifierSelectionValue = z.infer<typeof modifierSelectionSchema>
