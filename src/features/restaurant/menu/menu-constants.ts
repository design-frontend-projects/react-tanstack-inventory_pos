import type { StatusTone } from '#/components/board/status-chip'

// Option lists and tone maps shared by the menu-management panels. The values
// mirror the Prisma enums; the labels are what operators see.

export const MENU_TYPE_OPTIONS = [
  { value: 'STANDARD', label: 'Standard' },
  { value: 'BREAKFAST', label: 'Breakfast' },
  { value: 'LUNCH', label: 'Lunch' },
  { value: 'DINNER', label: 'Dinner' },
  { value: 'SEASONAL', label: 'Seasonal' },
  { value: 'LIMITED_TIME', label: 'Limited time' },
] as const

export const ITEM_STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'OUT_OF_STOCK', label: 'Out of stock' },
  { value: 'ARCHIVED', label: 'Archived' },
] as const

export const VISIBILITY_OPTIONS = [
  { value: 'VISIBLE', label: 'Visible' },
  { value: 'HIDDEN', label: 'Hidden' },
  { value: 'STAFF_ONLY', label: 'Staff only' },
] as const

export const PRICE_TYPE_OPTIONS = [
  { value: 'BASE', label: 'Base' },
  { value: 'HAPPY_HOUR', label: 'Happy hour' },
  { value: 'WEEKEND', label: 'Weekend' },
  { value: 'HOLIDAY', label: 'Holiday' },
  { value: 'DELIVERY', label: 'Delivery' },
  { value: 'TAKEAWAY', label: 'Takeaway' },
  { value: 'CHANNEL', label: 'Channel' },
] as const

export const SELECTION_TYPE_OPTIONS = [
  { value: 'SINGLE', label: 'Single choice' },
  { value: 'MULTI', label: 'Multiple choice' },
] as const

export const ITEM_STATUS_TONE: Record<string, StatusTone> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  OUT_OF_STOCK: 'warning',
  ARCHIVED: 'neutral',
}

// Suggestions only — operators may type any code their region requires.
export const COMMON_ALLERGEN_CODES = [
  'gluten',
  'dairy',
  'eggs',
  'peanuts',
  'tree_nuts',
  'soy',
  'fish',
  'shellfish',
  'sesame',
  'celery',
  'mustard',
  'sulphites',
] as const

export const COMMON_TAG_TYPES = ['tag', 'diet', 'cuisine', 'spice'] as const

export const WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

export function weekdayLabel(dayOfWeek: number | null | undefined): string {
  if (dayOfWeek === null || dayOfWeek === undefined) {
    return 'Every day'
  }
  return WEEKDAY_LABELS[dayOfWeek] ?? `Day ${dayOfWeek}`
}
