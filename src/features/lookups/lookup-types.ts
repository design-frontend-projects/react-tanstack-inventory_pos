// Shared shapes for the lookup / reference-data module.
//
// Deliberately free of React and Prisma imports: this file is read by the
// client bundle, by `src/server/lookups/**`, and by `tsx prisma/seed.ts`.

// Where a lookup type's values actually live. See the schema banner above
// `model LkpLookupType` in prisma/schema.prisma.
export type LookupSourceKind = 'generic' | 'enum' | 'table' | 'geo'

// Which reference row an `lkp_tenant_value_states` override targets.
export type LookupScope =
  | 'lookup_value'
  | 'country'
  | 'state'
  | 'city'
  | 'area'
  | 'currency'
  | 'timezone'
  | 'language'

export const LOOKUP_SCOPES: ReadonlyArray<LookupScope> = [
  'lookup_value',
  'country',
  'state',
  'city',
  'area',
  'currency',
  'timezone',
  'language',
]

export type LookupLocale = 'en' | 'ar'

// One resolved, ready-to-render option. Labels are already locale-resolved
// server-side, which is why `locale` is part of every lookup cache key.
export interface LookupOption {
  id: string
  code: string
  label: string
  labelAr: string | null
  description: string | null
  color: string | null
  icon: string | null
  sortOrder: number
  isDefault: boolean
  // false = tenant-owned row, editable inline
  isSystem: boolean
  // a tenant override changed the label, colour, or order of a system row
  isOverridden: boolean
  isHidden: boolean
  isActive: boolean
  isFavorite: boolean
  parentCode: string | null
  metadata: Record<string, unknown> | null
}

export interface LookupTypeSummary {
  id: string | null
  code: string
  name: string
  nameAr: string | null
  description: string | null
  moduleKey: string
  sourceKind: LookupSourceKind
  sourceRef: string | null
  isLocked: boolean
  isHierarchical: boolean
  allowTenantValues: boolean
  allowHide: boolean
  allowRename: boolean
  isSystem: boolean
  icon: string | null
  valueCount: number
}

export interface LookupBundle {
  typeCode: string
  options: Array<LookupOption>
}

// --- merge inputs ------------------------------------------------------------
// Structural, not Prisma row types: the resolver adapts enum members and
// aliased tables into this same shape so one merge implementation serves all
// four source kinds.

export interface RawLookupValue {
  id: string
  tenantId: string | null
  code: string
  label: string
  labelAr: string | null
  description?: string | null
  color?: string | null
  icon?: string | null
  parentId?: string | null
  isDefault?: boolean
  isActive?: boolean
  sortOrder?: number
  metadata?: Record<string, unknown> | null
  deletedAt?: Date | string | null
}

export interface RawTenantValueState {
  targetId: string
  isHidden?: boolean
  isFavorite?: boolean
  labelOverride?: string | null
  labelArOverride?: string | null
  colorOverride?: string | null
  sortOrderOverride?: number | null
  metadataOverride?: Record<string, unknown> | null
}

// --- geography ---------------------------------------------------------------

export interface GeoOption {
  id: string
  code: string
  label: string
  labelAr: string | null
  isSystem: boolean
  isHidden: boolean
  sortOrder: number
  // country only
  flagEmoji?: string | null
  callingCode?: string | null
  defaultCurrency?: string | null
  defaultTimezone?: string | null
  defaultLocale?: string | null
  // state / city
  parentId?: string | null
  type?: string | null
  // area (delivery zone)
  deliveryFee?: string | null
  minOrderAmount?: string | null
  etaMinutes?: number | null
  isDeliverable?: boolean
}

export interface GeoSelection {
  countryCode: string | null
  stateId: string | null
  cityId: string | null
  areaId: string | null
}

export const EMPTY_GEO_SELECTION: GeoSelection = {
  countryCode: null,
  stateId: null,
  cityId: null,
  areaId: null,
}

export type GeoLevel = 'country' | 'state' | 'city' | 'area'

// --- reference catalogs ------------------------------------------------------

export interface CurrencyOption {
  id: string
  code: string
  label: string
  labelAr: string | null
  symbol: string | null
  symbolNative: string | null
  decimalPlaces: number
  isHidden: boolean
  sortOrder: number
}

export interface TimezoneOption {
  id: string
  ianaName: string
  label: string
  labelAr: string | null
  abbreviation: string | null
  countryCode: string | null
  utcOffsetMinutes: number
  isHidden: boolean
  sortOrder: number
}

export interface LanguageOption {
  id: string
  code: string
  label: string
  labelAr: string | null
  nativeName: string | null
  direction: 'ltr' | 'rtl'
  isAppLocale: boolean
  isHidden: boolean
  sortOrder: number
}
