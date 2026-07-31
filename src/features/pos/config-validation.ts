import { z } from 'zod'

// Zod schemas for the Spec 009 POS surface. Everything crossing the network is
// validated here — the server trusts nothing from a till, least of all prices.

const money = z
  .string()
  .regex(/^-?\d+(\.\d{1,6})?$/, 'Must be a decimal amount')
const positiveMoney = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Must be a positive decimal amount')
const quantity = z
  .string()
  .regex(/^\d+(\.\d{1,4})?$/, 'Must be a positive quantity')

export const posTenderKindSchema = z.enum([
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'WALLET',
  'CREDIT',
  'CHEQUE',
  'GIFT_CARD',
  'STORE_CREDIT',
  'LOYALTY_POINTS',
  'VOUCHER',
  'EXTERNAL',
])

export const posReasonScopeSchema = z.enum([
  'DISCOUNT',
  'PRICE_OVERRIDE',
  'VOID_LINE',
  'VOID_SALE',
  'REFUND',
  'EXCHANGE',
  'CASH_IN',
  'CASH_OUT',
  'NO_SALE',
  'TAX_EXEMPT',
  'WASTE',
])

export const posChargeKindSchema = z.enum([
  'SERVICE_CHARGE',
  'DELIVERY_FEE',
  'PACKAGING',
  'TIP',
  'ROUNDING',
  'OTHER',
])

export const posOrderTypeSchema = z.enum([
  'COUNTER',
  'DINE_IN',
  'TAKEAWAY',
  'DELIVERY',
])

export const posSaleKindSchema = z.enum([
  'SALE',
  'RETURN',
  'EXCHANGE',
  'LAYAWAY',
  'QUOTE',
])

export const posCashMovementKindSchema = z.enum([
  'CASH_IN',
  'CASH_OUT',
  'SAFE_DROP',
  'PICKUP',
  'PAID_OUT',
  'PETTY_CASH',
  'BANK_DEPOSIT',
])

// --- Configuration -----------------------------------------------------------

export const posSettingsUpdateSchema = z.object({
  defaultPriceListId: z.string().uuid().nullish(),
  defaultCustomerId: z.string().uuid().nullish(),
  defaultWarehouseId: z.string().uuid().nullish(),
  defaultLocationId: z.string().uuid().nullish(),
  defaultOrderType: posOrderTypeSchema.optional(),
  currencyCode: z.string().min(3).max(3).optional(),
  pricesIncludeTax: z.boolean().optional(),
  taxRoundingLevel: z.enum(['LINE', 'DOCUMENT']).optional(),
  roundingMode: z
    .enum(['HALF_UP', 'HALF_EVEN', 'UP', 'DOWN', 'NONE'])
    .optional(),
  roundingPrecision: z.number().int().min(0).max(6).optional(),
  cashRoundingIncrement: positiveMoney.optional(),
  allowNegativeSale: z.boolean().optional(),
  maxLineDiscountPercent: positiveMoney.optional(),
  maxSaleDiscountPercent: positiveMoney.optional(),
  discountApprovalAbovePercent: positiveMoney.optional(),
  discountApprovalAboveAmount: positiveMoney.optional(),
  allowDiscountBelowCost: z.boolean().optional(),
  discountReasonRequired: z.boolean().optional(),
  allowPriceOverride: z.boolean().optional(),
  priceOverrideRequiresApproval: z.boolean().optional(),
  requireCustomerForCredit: z.boolean().optional(),
  enforceCreditLimit: z.boolean().optional(),
  reserveOnPark: z.boolean().optional(),
  parkedOrderTtlMinutes: z.number().int().min(5).max(10_080).optional(),
  quoteValidityDays: z.number().int().min(1).max(365).optional(),
  refundWindowDays: z.number().int().min(0).max(3650).optional(),
  allowRefundWithoutReceipt: z.boolean().optional(),
  loyaltyEnabled: z.boolean().optional(),
  giftCardEnabled: z.boolean().optional(),
  storeCreditEnabled: z.boolean().optional(),
  tipEnabled: z.boolean().optional(),
  offlineEnabled: z.boolean().optional(),
  offlineTenderCodes: z.array(z.string().min(1)).optional(),
  offlineMaxQueueHours: z.number().int().min(1).max(168).optional(),
  offlinePriceToleranceAmount: positiveMoney.optional(),
  offlinePinCacheEnabled: z.boolean().optional(),
  denominationsJson: z.array(positiveMoney).optional(),
  printerConfigJson: z.record(z.string(), z.unknown()).optional(),
  customerDisplayJson: z.record(z.string(), z.unknown()).optional(),
  sessionTimeoutMinutes: z.number().int().min(1).max(480).optional(),
  autoLockSeconds: z.number().int().min(0).max(3600).optional(),
})

export const registerCreateSchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().min(1).max(120),
  warehouseId: z.string().uuid(),
  locationId: z.string().uuid().nullish(),
  defaultPriceListId: z.string().uuid().nullish(),
  receiptTemplateId: z.string().uuid().nullish(),
})

export const registerUpdateSchema = registerCreateSchema.partial().extend({
  settingsOverridesJson: z.record(z.string(), z.unknown()).nullish(),
  isActive: z.boolean().optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'RETIRED']).optional(),
})

export const devicePairSchema = z.object({
  posRegisterId: z.string().uuid(),
  deviceId: z.string().min(8).max(64),
  label: z.string().max(120).nullish(),
  userAgent: z.string().max(400).nullish(),
  appVersion: z.string().max(40).nullish(),
})

export const storeProfileSchema = z.object({
  warehouseId: z.string().uuid(),
  legalName: z.string().min(1).max(200),
  taxRegistrationNo: z.string().max(60).nullish(),
  commercialRegNo: z.string().max(60).nullish(),
  addressJson: z.record(z.string(), z.unknown()).nullish(),
  phone: z.string().max(40).nullish(),
  email: z.string().email().nullish(),
  timezone: z.string().max(60).optional(),
  currencyCode: z.string().min(3).max(3).optional(),
  defaultCustomerId: z.string().uuid().nullish(),
  receiptHeader: z.string().max(600).nullish(),
  receiptFooter: z.string().max(600).nullish(),
  logoUrl: z.string().max(500).nullish(),
})

export const paymentMethodCreateSchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().min(1).max(120),
  nameAr: z.string().max(120).nullish(),
  kind: posTenderKindSchema,
  opensDrawer: z.boolean().optional(),
  requiresReference: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  allowChange: z.boolean().optional(),
  allowOverTender: z.boolean().optional(),
  allowRefund: z.boolean().optional(),
  allowOffline: z.boolean().optional(),
  surchargePercent: positiveMoney.nullish(),
  minAmount: positiveMoney.nullish(),
  maxAmount: positiveMoney.nullish(),
  currencyCode: z.string().min(3).max(3).nullish(),
  icon: z.string().max(60).nullish(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
})

export const paymentMethodUpdateSchema = paymentMethodCreateSchema.partial()

export const reasonCodeCreateSchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().min(1).max(120),
  nameAr: z.string().max(120).nullish(),
  scope: posReasonScopeSchema,
  requiresNote: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
})

export const reasonCodeUpdateSchema = reasonCodeCreateSchema.partial()

export const receiptTemplateCreateSchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().min(1).max(120),
  kind: z
    .enum([
      'SALE',
      'REFUND',
      'QUOTE',
      'LAYAWAY',
      'SHIFT_REPORT',
      'GIFT_RECEIPT',
    ])
    .optional(),
  paperWidth: z.enum(['MM58', 'MM80', 'A4']).optional(),
  headerText: z.string().max(600).nullish(),
  footerText: z.string().max(600).nullish(),
  logoUrl: z.string().max(500).nullish(),
  showLogo: z.boolean().optional(),
  showTaxBreakdown: z.boolean().optional(),
  showCashier: z.boolean().optional(),
  showCustomer: z.boolean().optional(),
  showBarcode: z.boolean().optional(),
  showQr: z.boolean().optional(),
  showLoyalty: z.boolean().optional(),
  qrPayloadTemplate: z.string().max(500).nullish(),
  sectionsJson: z.array(z.record(z.string(), z.unknown())).nullish(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

export const receiptTemplateUpdateSchema = receiptTemplateCreateSchema.partial()

export const operatorPinSchema = z.object({
  profileId: z.string().uuid(),
  // Digits only. Length is bounded so the scrypt cost stays predictable.
  pin: z.string().regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits'),
})

export const verifyPinSchema = z.object({
  approverProfileId: z.string().uuid(),
  pin: z.string().regex(/^\d{4,8}$/),
  kind: z.enum([
    'PRICE',
    'DISCOUNT',
    'VOID_LINE',
    'VOID_SALE',
    'REFUND_NO_RECEIPT',
    'NEGATIVE_STOCK',
    'TAX_EXEMPT',
    'NO_SALE',
    'MANUAL_ITEM',
  ]),
  posSaleId: z.string().uuid().nullish(),
  posSaleLineId: z.string().uuid().nullish(),
  posSessionId: z.string().uuid().nullish(),
  reasonCodeId: z.string().uuid().nullish(),
  oldValue: z.string().max(120).nullish(),
  newValue: z.string().max(120).nullish(),
  note: z.string().max(400).nullish(),
})

// --- Cart pricing & checkout -------------------------------------------------

export const priceCartLineSchema = z.object({
  lineId: z.string().min(1).max(64),
  productId: z.string().uuid(),
  variantId: z.string().uuid().nullish(),
  uomId: z.string().uuid().nullish(),
  quantity,
  unitPriceOverride: positiveMoney.nullish(),
  manualDiscount: positiveMoney.nullish(),
  isTaxExempt: z.boolean().optional(),
  notes: z.string().max(400).nullish(),
  scannedBarcode: z.string().max(64).nullish(),
})

export const priceCartSchema = z.object({
  registerId: z.string().uuid().nullish(),
  warehouseId: z.string().uuid().nullish(),
  customerId: z.string().uuid().nullish(),
  orderType: posOrderTypeSchema.optional(),
  channel: z.string().max(32).optional(),
  couponCode: z.string().max(64).nullish(),
  lines: z.array(priceCartLineSchema).max(500),
  charges: z
    .array(
      z.object({
        kind: posChargeKindSchema,
        label: z.string().min(1).max(120),
        amount: money,
        isTaxable: z.boolean().optional(),
      }),
    )
    .max(20)
    .optional(),
  saleDiscounts: z
    .array(
      z.object({
        label: z.string().min(1).max(120),
        amount: positiveMoney,
        promotionId: z.string().uuid().nullish(),
        couponId: z.string().uuid().nullish(),
        reasonCodeId: z.string().uuid().nullish(),
      }),
    )
    .max(10)
    .optional(),
  at: z.string().datetime().nullish(),
})

export const checkoutTenderSchema = z.object({
  methodCode: z.string().min(1).max(32),
  amount: positiveMoney,
  tendered: positiveMoney.nullish(),
  currencyCode: z.string().min(3).max(3).optional(),
  exchangeRate: positiveMoney.optional(),
  reference: z.string().max(120).nullish(),
  cardLast4: z.string().max(4).nullish(),
  authCode: z.string().max(60).nullish(),
  splitLabel: z.string().max(60).nullish(),
  loyaltyPoints: z.number().int().min(0).nullish(),
})

export const checkoutSchema = priceCartSchema.extend({
  idempotencyKey: z.string().uuid().nullish(),
  posSessionId: z.string().uuid().nullish(),
  deviceId: z.string().max(64).nullish(),
  saleKind: posSaleKindSchema.optional(),
  clientCreatedAt: z.string().datetime().nullish(),
  tenders: z.array(checkoutTenderSchema).min(1).max(10),
  clientGrandTotal: money.nullish(),
  notes: z.string().max(1000).nullish(),
  salesPersonProfileId: z.string().uuid().nullish(),
  lineTracking: z
    .array(
      z.object({
        lineId: z.string().min(1).max(64),
        lotId: z.string().uuid().nullish(),
        serialId: z.string().uuid().nullish(),
      }),
    )
    .max(500)
    .optional(),
})

export const parkSaleSchema = priceCartSchema.extend({
  idempotencyKey: z.string().uuid().nullish(),
  posSessionId: z.string().uuid().nullish(),
  saleKind: posSaleKindSchema.optional(),
  parkedName: z.string().max(120).nullish(),
})

// --- Cash & drawer -----------------------------------------------------------

export const cashMovementSchema = z.object({
  posSessionId: z.string().uuid(),
  kind: posCashMovementKindSchema,
  // Magnitude only; direction comes from `kind`, so a cashier cannot turn a
  // safe drop into a cash-in by typing a minus sign.
  amount: positiveMoney,
  reasonCodeId: z.string().uuid().nullish(),
  reference: z.string().max(120).nullish(),
  notes: z.string().max(400).nullish(),
  idempotencyKey: z.string().uuid().nullish(),
})

export const drawerCountSchema = z.object({
  posSessionId: z.string().uuid(),
  countType: z.enum(['OPENING', 'MID_SHIFT', 'CLOSING', 'BLIND']),
  isBlind: z.boolean().optional(),
  notes: z.string().max(400).nullish(),
  lines: z
    .array(
      z.object({
        denomination: positiveMoney,
        denominationKind: z.enum(['NOTE', 'COIN']).optional(),
        quantity: z.number().int().min(0).max(100_000),
      }),
    )
    .min(1)
    .max(40),
})

export const shiftReportSchema = z.object({
  posSessionId: z.string().uuid(),
  kind: z.enum(['X_REPORT', 'Z_REPORT']),
})

// --- Offline sync ------------------------------------------------------------

export const offlineBatchSchema = z.object({
  registerId: z.string().uuid().nullish(),
  deviceId: z.string().max(64),
  // Bounded so one device cannot monopolise the ingestion path.
  items: z
    .array(
      z.object({
        idempotencyKey: z.string().uuid(),
        kind: z.enum(['SALE', 'CASH_MOVEMENT', 'SESSION_CLOSE']),
        clientCreatedAt: z.string().datetime(),
        payload: z.record(z.string(), z.unknown()),
        clientTotals: z
          .object({
            subtotal: money,
            discountTotal: money,
            taxTotal: money,
            grandTotal: money,
          })
          .nullish(),
      }),
    )
    .min(1)
    .max(25),
})

export const catalogSyncSchema = z.object({
  warehouseId: z.string().uuid().nullish(),
  registerId: z.string().uuid().nullish(),
  since: z.string().datetime().nullish(),
})

// --- Store credit ------------------------------------------------------------

export const storeCreditIssueSchema = z.object({
  customerId: z.string().uuid(),
  amount: positiveMoney,
  reference: z.string().max(120).nullish(),
  note: z.string().max(400).nullish(),
})

// --- Reports -----------------------------------------------------------------

export const posReportFilterSchema = z.object({
  from: z.string().datetime().nullish(),
  to: z.string().datetime().nullish(),
  registerId: z.string().uuid().nullish(),
  warehouseId: z.string().uuid().nullish(),
  cashierProfileId: z.string().uuid().nullish(),
})

export type PriceCartValues = z.infer<typeof priceCartSchema>
export type CheckoutValues = z.infer<typeof checkoutSchema>
export type PosSettingsUpdateValues = z.infer<typeof posSettingsUpdateSchema>
export type RegisterCreateValues = z.infer<typeof registerCreateSchema>
export type PaymentMethodCreateValues = z.infer<
  typeof paymentMethodCreateSchema
>
export type ReasonCodeCreateValues = z.infer<typeof reasonCodeCreateSchema>
export type DrawerCountValues = z.infer<typeof drawerCountSchema>
export type CashMovementValues = z.infer<typeof cashMovementSchema>
