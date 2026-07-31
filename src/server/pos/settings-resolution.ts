// POS settings resolution — pure, no I/O, browser-safe.
//
// Tenant defaults live in one `pos_settings` row (mirroring `fin_settings`).
// Per-register overrides live in `pos_registers.settings_overrides_json` rather
// than a nullable-everything mirror table: overrides are sparse and are never
// queried by column, so a second table would double the migration surface for
// nothing. Resolution is therefore a pure function, and unit-testable.
import type { RoundingMode } from '#/server/pricing/rounding'

export type TaxRoundingLevel = 'LINE' | 'DOCUMENT'
export type PosOrderTypeCode = 'COUNTER' | 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'

export interface EffectivePosSettings {
  defaultPriceListId: string | null
  defaultCustomerId: string | null
  defaultWarehouseId: string | null
  defaultLocationId: string | null
  defaultOrderType: PosOrderTypeCode
  currencyCode: string

  pricesIncludeTax: boolean
  taxRoundingLevel: TaxRoundingLevel
  roundingMode: RoundingMode
  roundingPrecision: number
  cashRoundingIncrement: string

  allowNegativeSale: boolean
  maxLineDiscountPercent: string
  maxSaleDiscountPercent: string
  discountApprovalAbovePercent: string
  discountApprovalAboveAmount: string
  allowDiscountBelowCost: boolean
  discountReasonRequired: boolean
  allowPriceOverride: boolean
  priceOverrideRequiresApproval: boolean

  requireCustomerForCredit: boolean
  enforceCreditLimit: boolean

  reserveOnPark: boolean
  parkedOrderTtlMinutes: number
  quoteValidityDays: number
  refundWindowDays: number
  allowRefundWithoutReceipt: boolean

  loyaltyEnabled: boolean
  giftCardEnabled: boolean
  storeCreditEnabled: boolean
  tipEnabled: boolean

  offlineEnabled: boolean
  offlineTenderCodes: Array<string>
  offlineMaxQueueHours: number
  offlinePriceToleranceAmount: string
  offlinePinCacheEnabled: boolean

  denominations: Array<string>
  printerConfig: PosJsonObject
  customerDisplay: PosJsonObject
}

// These two settings are free-form tenant config stored in a Prisma `Json`
// column and handed straight to the client. Typing them as `Record<string,
// unknown>` makes the server-function boundary unable to prove they serialize,
// so they are modelled as JSON values — which is what they actually are.
export type PosJsonValue =
  | string
  | number
  | boolean
  | null
  | Array<PosJsonValue>
  | { [key: string]: PosJsonValue }

export type PosJsonObject = { [key: string]: PosJsonValue }

// Safe defaults for a tenant that has never opened POS settings. Deliberately
// conservative: no negative stock, no price override, offline restricted to
// cash, PIN caching off.
export const POS_SETTINGS_DEFAULTS: EffectivePosSettings = {
  defaultPriceListId: null,
  defaultCustomerId: null,
  defaultWarehouseId: null,
  defaultLocationId: null,
  defaultOrderType: 'COUNTER',
  currencyCode: 'EGP',

  pricesIncludeTax: false,
  taxRoundingLevel: 'LINE',
  roundingMode: 'HALF_UP',
  roundingPrecision: 2,
  cashRoundingIncrement: '0',

  allowNegativeSale: false,
  maxLineDiscountPercent: '100',
  maxSaleDiscountPercent: '100',
  discountApprovalAbovePercent: '20',
  discountApprovalAboveAmount: '0',
  allowDiscountBelowCost: false,
  discountReasonRequired: true,
  allowPriceOverride: false,
  priceOverrideRequiresApproval: true,

  requireCustomerForCredit: true,
  enforceCreditLimit: true,

  reserveOnPark: false,
  parkedOrderTtlMinutes: 720,
  quoteValidityDays: 30,
  refundWindowDays: 30,
  allowRefundWithoutReceipt: false,

  loyaltyEnabled: true,
  giftCardEnabled: true,
  storeCreditEnabled: true,
  tipEnabled: false,

  offlineEnabled: true,
  offlineTenderCodes: ['CASH'],
  offlineMaxQueueHours: 24,
  offlinePriceToleranceAmount: '1',
  offlinePinCacheEnabled: false,

  denominations: ['200', '100', '50', '20', '10', '5', '1', '0.5', '0.25'],
  printerConfig: {},
  customerDisplay: {},
}

// The subset a register may override. Anything outside this list is tenant-wide
// by design — e.g. a register cannot quietly grant itself price-override rights.
const OVERRIDABLE_KEYS = [
  'defaultPriceListId',
  'defaultCustomerId',
  'defaultWarehouseId',
  'defaultLocationId',
  'defaultOrderType',
  'currencyCode',
  'pricesIncludeTax',
  'cashRoundingIncrement',
  'tipEnabled',
  'offlineEnabled',
  'offlineTenderCodes',
  'denominations',
  'printerConfig',
  'customerDisplay',
] as const

type OverridableKey = (typeof OVERRIDABLE_KEYS)[number]

// The source is a parsed JSON column, so a plain object here is a JSON object.
function isPlainRecord(value: unknown): value is PosJsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function resolvePosSettings(
  tenantSettings: Partial<EffectivePosSettings> | null | undefined,
  registerOverrides: unknown,
): EffectivePosSettings {
  const base: EffectivePosSettings = {
    ...POS_SETTINGS_DEFAULTS,
    ...(tenantSettings ?? {}),
  }

  if (!isPlainRecord(registerOverrides)) {
    return base
  }

  const applied: EffectivePosSettings = { ...base }
  for (const key of OVERRIDABLE_KEYS) {
    const value = registerOverrides[key]
    if (value === undefined || value === null) {
      continue
    }
    // Narrow assignment: the override JSON is untrusted tenant config, so only
    // values whose runtime shape matches the default are accepted.
    const expected = POS_SETTINGS_DEFAULTS[key as OverridableKey]
    if (Array.isArray(expected)) {
      if (Array.isArray(value)) {
        Object.assign(applied, { [key]: value })
      }
      continue
    }
    if (isPlainRecord(expected)) {
      if (isPlainRecord(value)) {
        Object.assign(applied, { [key]: value })
      }
      continue
    }
    if (typeof value === typeof expected) {
      Object.assign(applied, { [key]: value })
    }
  }

  return applied
}

// Discount limits in the shape the discount engine expects.
export function discountLimitsFrom(settings: EffectivePosSettings) {
  return {
    maxLinePercent: settings.maxLineDiscountPercent,
    maxSalePercent: settings.maxSaleDiscountPercent,
    approvalAbovePercent: settings.discountApprovalAbovePercent,
    approvalAboveAmount: settings.discountApprovalAboveAmount,
    allowBelowCost: settings.allowDiscountBelowCost,
    reasonRequired: settings.discountReasonRequired,
  }
}
