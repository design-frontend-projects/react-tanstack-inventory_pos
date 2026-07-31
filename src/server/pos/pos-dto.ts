// Network-boundary serializers for the POS module: Prisma Decimal -> string,
// Date passthrough (TanStack serializes Dates natively).
//
// IMPORTANT — field-level permissions are enforced HERE, not in React.
// `pos.view_cost` / `pos.view_margin` omit `costAtSale`, `costTotal`, `margin`
// and `marginPercent` from the payload entirely. Hiding a column in the UI while
// still shipping the number over the wire is not a permission.
import { dec } from '#/lib/money/decimal'
import type {
  PosCashMovement,
  PosDevice,
  PosDrawerCount,
  PosDrawerCountLine,
  PosLayawayPlan,
  PosPayment,
  PosPaymentMethod,
  PosReasonCode,
  PosReceiptTemplate,
  PosRegister,
  PosSale,
  PosSaleCharge,
  PosSaleDiscount,
  PosSaleLine,
  PosSession,
  PosSettings,
  PosShiftReport,
  PosStoreProfile,
  PosSyncLog,
} from '#/server/db/generated/prisma/client'
import type { CurrentUserContext } from '#/types/auth'

type DecimalLike = { toString: () => string }

function d(value: DecimalLike): string {
  return value.toString()
}

function dn(value: DecimalLike | null | undefined): string | null {
  return value === null || value === undefined ? null : value.toString()
}

export interface SerializeOptions {
  includeCost: boolean
  includeMargin: boolean
}

export function serializeOptionsFor(
  context: Pick<CurrentUserContext, 'permissions'>,
): SerializeOptions {
  const permissions = context.permissions ?? []
  return {
    includeCost: permissions.includes('pos.view_cost'),
    includeMargin: permissions.includes('pos.view_margin'),
  }
}

export const NO_COST: SerializeOptions = {
  includeCost: false,
  includeMargin: false,
}

// --- Configuration -----------------------------------------------------------

export function serializeRegister(
  row: PosRegister & { devices?: Array<PosDevice> },
) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    name: row.name,
    warehouseId: row.warehouseId,
    locationId: row.locationId,
    defaultPriceListId: row.defaultPriceListId,
    receiptTemplateId: row.receiptTemplateId,
    settingsOverrides: row.settingsOverridesJson,
    status: row.status,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    devices: row.devices?.map(serializeDevice),
  }
}

export function serializeDevice(row: PosDevice) {
  return {
    id: row.id,
    posRegisterId: row.posRegisterId,
    deviceId: row.deviceId,
    label: row.label,
    userAgent: row.userAgent,
    appVersion: row.appVersion,
    catalogVersion: row.catalogVersion,
    lastSeenAt: row.lastSeenAt,
    isBlocked: row.isBlocked,
    pairedByProfileId: row.pairedByProfileId,
    createdAt: row.createdAt,
  }
}

export function serializeStoreProfile(row: PosStoreProfile) {
  return {
    id: row.id,
    warehouseId: row.warehouseId,
    legalName: row.legalName,
    taxRegistrationNo: row.taxRegistrationNo,
    commercialRegNo: row.commercialRegNo,
    address: row.addressJson,
    phone: row.phone,
    email: row.email,
    timezone: row.timezone,
    currencyCode: row.currencyCode,
    defaultCustomerId: row.defaultCustomerId,
    receiptHeader: row.receiptHeader,
    receiptFooter: row.receiptFooter,
    logoUrl: row.logoUrl,
    updatedAt: row.updatedAt,
  }
}

export function serializeSettings(row: PosSettings) {
  return {
    id: row.id,
    defaultPriceListId: row.defaultPriceListId,
    defaultCustomerId: row.defaultCustomerId,
    defaultWarehouseId: row.defaultWarehouseId,
    defaultLocationId: row.defaultLocationId,
    defaultOrderType: row.defaultOrderType,
    currencyCode: row.currencyCode,
    pricesIncludeTax: row.pricesIncludeTax,
    taxRoundingLevel: row.taxRoundingLevel,
    roundingMode: row.roundingMode,
    roundingPrecision: row.roundingPrecision,
    cashRoundingIncrement: d(row.cashRoundingIncrement),
    allowNegativeSale: row.allowNegativeSale,
    maxLineDiscountPercent: d(row.maxLineDiscountPercent),
    maxSaleDiscountPercent: d(row.maxSaleDiscountPercent),
    discountApprovalAbovePercent: d(row.discountApprovalAbovePercent),
    discountApprovalAboveAmount: d(row.discountApprovalAboveAmount),
    allowDiscountBelowCost: row.allowDiscountBelowCost,
    discountReasonRequired: row.discountReasonRequired,
    allowPriceOverride: row.allowPriceOverride,
    priceOverrideRequiresApproval: row.priceOverrideRequiresApproval,
    requireCustomerForCredit: row.requireCustomerForCredit,
    enforceCreditLimit: row.enforceCreditLimit,
    reserveOnPark: row.reserveOnPark,
    parkedOrderTtlMinutes: row.parkedOrderTtlMinutes,
    quoteValidityDays: row.quoteValidityDays,
    refundWindowDays: row.refundWindowDays,
    allowRefundWithoutReceipt: row.allowRefundWithoutReceipt,
    loyaltyEnabled: row.loyaltyEnabled,
    giftCardEnabled: row.giftCardEnabled,
    storeCreditEnabled: row.storeCreditEnabled,
    tipEnabled: row.tipEnabled,
    offlineEnabled: row.offlineEnabled,
    offlineTenderCodes: row.offlineTenderCodes,
    offlineMaxQueueHours: row.offlineMaxQueueHours,
    offlinePriceToleranceAmount: d(row.offlinePriceToleranceAmount),
    offlinePinCacheEnabled: row.offlinePinCacheEnabled,
    denominations: row.denominationsJson,
    printerConfig: row.printerConfigJson,
    customerDisplay: row.customerDisplayJson,
    sessionTimeoutMinutes: row.sessionTimeoutMinutes,
    autoLockSeconds: row.autoLockSeconds,
    versionNumber: row.versionNumber,
    updatedAt: row.updatedAt,
  }
}

export function serializePaymentMethod(row: PosPaymentMethod) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    nameAr: row.nameAr,
    kind: row.kind,
    opensDrawer: row.opensDrawer,
    requiresReference: row.requiresReference,
    requiresApproval: row.requiresApproval,
    allowChange: row.allowChange,
    allowOverTender: row.allowOverTender,
    allowRefund: row.allowRefund,
    allowOffline: row.allowOffline,
    surchargePercent: dn(row.surchargePercent),
    minAmount: dn(row.minAmount),
    maxAmount: dn(row.maxAmount),
    currencyCode: row.currencyCode,
    icon: row.icon,
    displayOrder: row.displayOrder,
    isActive: row.isActive,
  }
}

export function serializeReasonCode(row: PosReasonCode) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    nameAr: row.nameAr,
    scope: row.scope,
    requiresNote: row.requiresNote,
    requiresApproval: row.requiresApproval,
    displayOrder: row.displayOrder,
    isActive: row.isActive,
  }
}

export function serializeReceiptTemplate(row: PosReceiptTemplate) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind,
    paperWidth: row.paperWidth,
    headerText: row.headerText,
    footerText: row.footerText,
    logoUrl: row.logoUrl,
    showLogo: row.showLogo,
    showTaxBreakdown: row.showTaxBreakdown,
    showCashier: row.showCashier,
    showCustomer: row.showCustomer,
    showBarcode: row.showBarcode,
    showQr: row.showQr,
    showLoyalty: row.showLoyalty,
    qrPayloadTemplate: row.qrPayloadTemplate,
    sections: row.sectionsJson,
    isDefault: row.isDefault,
    isActive: row.isActive,
  }
}

// --- Sale --------------------------------------------------------------------

export function serializeSaleLine(
  row: PosSaleLine,
  options: SerializeOptions = NO_COST,
) {
  const net = dec(row.lineTotal).minus(dec(row.taxAmount))
  return {
    id: row.id,
    posSaleId: row.posSaleId,
    lineNo: row.lineNo,
    productId: row.productId,
    variantId: row.variantId,
    uomId: row.uomId,
    quantity: d(row.quantity),
    unitPrice: d(row.unitPrice),
    originalUnitPrice: dn(row.originalUnitPrice),
    discount: d(row.discount),
    manualDiscount: d(row.manualDiscount),
    promoDiscount: d(row.promoDiscount),
    lineDiscountPercent: dn(row.lineDiscountPercent),
    taxAmount: d(row.taxAmount),
    taxRateId: row.taxRateId,
    taxCodeId: row.taxCodeId,
    taxRatePercent: dn(row.taxRatePercent),
    taxIncluded: row.taxIncluded,
    taxComponents: row.taxComponentsJson,
    lineTotal: d(row.lineTotal),
    refundedQty: d(row.refundedQty),
    lotId: row.lotId,
    serialId: row.serialId,
    priceListId: row.priceListId,
    promotionId: row.promotionId,
    discountReasonCodeId: row.discountReasonCodeId,
    priceOverrideReasonCodeId: row.priceOverrideReasonCodeId,
    parentLineId: row.parentLineId,
    isBundleComponent: row.isBundleComponent,
    bundleProductId: row.bundleProductId,
    issuesStock: row.issuesStock,
    returnedFromLineId: row.returnedFromLineId,
    isWeighed: row.isWeighed,
    weight: dn(row.weight),
    packQty: dn(row.packQty),
    scannedBarcode: row.scannedBarcode,
    itemNameSnapshot: row.itemNameSnapshot,
    skuSnapshot: row.skuSnapshot,
    notes: row.notes,
    createdAt: row.createdAt,
    // Field permissions: cost and margin are dropped from the payload entirely.
    ...(options.includeCost ? { costAtSale: dn(row.costAtSale) } : {}),
    ...(options.includeMargin && row.costAtSale
      ? {
          marginAmount: net
            .minus(dec(row.costAtSale).times(dec(row.quantity)))
            .toString(),
          marginPercent: net.isZero()
            ? '0'
            : net
                .minus(dec(row.costAtSale).times(dec(row.quantity)))
                .times(100)
                .dividedBy(net)
                .toFixed(2),
        }
      : {}),
  }
}

export function serializePayment(row: PosPayment) {
  return {
    id: row.id,
    posSaleId: row.posSaleId,
    method: row.method,
    posPaymentMethodId: row.posPaymentMethodId,
    amount: d(row.amount),
    reference: row.reference,
    cardLast4: row.cardLast4,
    currencyCode: row.currencyCode,
    exchangeRate: d(row.exchangeRate),
    baseAmount: dn(row.baseAmount),
    tenderedAmount: dn(row.tenderedAmount),
    changeAmount: d(row.changeAmount),
    surchargeAmount: d(row.surchargeAmount),
    status: row.status,
    authCode: row.authCode,
    terminalId: row.terminalId,
    cardBrand: row.cardBrand,
    giftCardId: row.giftCardId,
    crmWalletTransactionId: row.crmWalletTransactionId,
    loyaltyLedgerEntryId: row.loyaltyLedgerEntryId,
    loyaltyPoints: row.loyaltyPoints,
    splitLabel: row.splitLabel,
    refundedAmount: d(row.refundedAmount),
    capturedAt: row.capturedAt,
    voidedAt: row.voidedAt,
    createdAt: row.createdAt,
  }
}

export function serializeSaleDiscount(row: PosSaleDiscount) {
  return {
    id: row.id,
    posSaleId: row.posSaleId,
    posSaleLineId: row.posSaleLineId,
    label: row.label,
    kind: row.kind,
    amount: d(row.amount),
    percent: dn(row.percent),
    promotionId: row.promotionId,
    couponId: row.couponId,
    reasonCodeId: row.reasonCodeId,
    approvedByProfileId: row.approvedByProfileId,
  }
}

export function serializeSaleCharge(row: PosSaleCharge) {
  return {
    id: row.id,
    posSaleId: row.posSaleId,
    kind: row.kind,
    label: row.label,
    amount: d(row.amount),
    isTaxable: row.isTaxable,
    taxAmount: d(row.taxAmount),
    taxCodeId: row.taxCodeId,
    glMappingCode: row.glMappingCode,
  }
}

export type PosSaleWithRelations = PosSale & {
  lines?: Array<PosSaleLine>
  payments?: Array<PosPayment>
  saleDiscounts?: Array<PosSaleDiscount>
  saleCharges?: Array<PosSaleCharge>
}

export function serializePosSaleFull(
  row: PosSaleWithRelations,
  options: SerializeOptions = NO_COST,
) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    documentNumber: row.documentNumber,
    receiptNumber: row.receiptNumber,
    posSessionId: row.posSessionId,
    posRegisterId: row.posRegisterId,
    customerId: row.customerId,
    customerNameSnapshot: row.customerNameSnapshot,
    customerPhoneSnapshot: row.customerPhoneSnapshot,
    warehouseId: row.warehouseId,
    locationId: row.locationId,
    cashierProfileId: row.cashierProfileId,
    salesPersonProfileId: row.salesPersonProfileId,
    orderType: row.orderType,
    saleKind: row.saleKind,
    originChannel: row.originChannel,
    status: row.status,
    saleDate: row.saleDate,
    currencyCode: row.currencyCode,
    exchangeRate: d(row.exchangeRate),
    baseCurrencyCode: row.baseCurrencyCode,
    baseGrandTotal: dn(row.baseGrandTotal),
    subtotal: d(row.subtotal),
    discountTotal: d(row.discountTotal),
    taxTotal: d(row.taxTotal),
    serviceChargeTotal: d(row.serviceChargeTotal),
    deliveryFee: d(row.deliveryFee),
    tipTotal: d(row.tipTotal),
    roundingTotal: d(row.roundingTotal),
    grandTotal: d(row.grandTotal),
    amountPaid: d(row.amountPaid),
    changeDue: d(row.changeDue),
    priceListId: row.priceListId,
    idempotencyKey: row.idempotencyKey,
    deviceId: row.deviceId,
    clientCreatedAt: row.clientCreatedAt,
    offlineCapturedAt: row.offlineCapturedAt,
    syncedAt: row.syncedAt,
    referenceSaleId: row.referenceSaleId,
    convertedToSaleId: row.convertedToSaleId,
    quoteExpiresAt: row.quoteExpiresAt,
    parkedName: row.parkedName,
    parkedAt: row.parkedAt,
    parkedByProfileId: row.parkedByProfileId,
    holdExpiresAt: row.holdExpiresAt,
    printCount: row.printCount,
    lastPrintedAt: row.lastPrintedAt,
    voidReasonCodeId: row.voidReasonCodeId,
    voidedByProfileId: row.voidedByProfileId,
    voidedAt: row.voidedAt,
    approvalRequestId: row.approvalRequestId,
    notes: row.notes,
    completedAt: row.completedAt,
    correlationId: row.correlationId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lines: row.lines?.map((line) => serializeSaleLine(line, options)),
    payments: row.payments?.map(serializePayment),
    discounts: row.saleDiscounts?.map(serializeSaleDiscount),
    charges: row.saleCharges?.map(serializeSaleCharge),
    ...(options.includeCost ? { costTotal: d(row.costTotal) } : {}),
    ...(options.includeMargin
      ? {
          marginTotal: dec(row.subtotal)
            .minus(dec(row.discountTotal))
            .minus(dec(row.costTotal))
            .toString(),
        }
      : {}),
  }
}

// --- Session & cash ----------------------------------------------------------

export function serializeSession(
  row: PosSession & { register?: PosRegister | null },
) {
  return {
    id: row.id,
    registerId: row.registerId,
    posRegisterId: row.posRegisterId,
    registerName: row.register?.name ?? row.registerId,
    cashierProfileId: row.cashierProfileId,
    warehouseId: row.warehouseId,
    openingFloat: d(row.openingFloat),
    closingCash: dn(row.closingCash),
    expectedCash: dn(row.expectedCash),
    variance: dn(row.variance),
    expectedByTender: row.expectedByTenderJson,
    status: row.status,
    hasLateSales: row.hasLateSales,
    closedByProfileId: row.closedByProfileId,
    reconciledByProfileId: row.reconciledByProfileId,
    reconciledAt: row.reconciledAt,
    notes: row.notes,
    openedAt: row.openedAt,
    closedAt: row.closedAt,
  }
}

export function serializeCashMovement(row: PosCashMovement) {
  return {
    id: row.id,
    posSessionId: row.posSessionId,
    posRegisterId: row.posRegisterId,
    documentNumber: row.documentNumber,
    kind: row.kind,
    amount: d(row.amount),
    currencyCode: row.currencyCode,
    reasonCodeId: row.reasonCodeId,
    reference: row.reference,
    notes: row.notes,
    performedByProfileId: row.performedByProfileId,
    approvedByProfileId: row.approvedByProfileId,
    occurredAt: row.occurredAt,
  }
}

export function serializeDrawerCount(
  row: PosDrawerCount & { lines?: Array<PosDrawerCountLine> },
) {
  return {
    id: row.id,
    posSessionId: row.posSessionId,
    countType: row.countType,
    countedByProfileId: row.countedByProfileId,
    totalCounted: d(row.totalCounted),
    expectedAmount: dn(row.expectedAmount),
    variance: dn(row.variance),
    isBlind: row.isBlind,
    notes: row.notes,
    countedAt: row.countedAt,
    lines: row.lines?.map((line) => ({
      id: line.id,
      denomination: d(line.denomination),
      denominationKind: line.denominationKind,
      quantity: line.quantity,
      subtotal: d(line.subtotal),
    })),
  }
}

export function serializeShiftReport(row: PosShiftReport) {
  return {
    id: row.id,
    posSessionId: row.posSessionId,
    posRegisterId: row.posRegisterId,
    kind: row.kind,
    reportNumber: row.reportNumber,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    grossSales: d(row.grossSales),
    netSales: d(row.netSales),
    discountTotal: d(row.discountTotal),
    taxTotal: d(row.taxTotal),
    refundTotal: d(row.refundTotal),
    voidTotal: d(row.voidTotal),
    cashExpected: d(row.cashExpected),
    cashCounted: d(row.cashCounted),
    variance: d(row.variance),
    txnCount: row.txnCount,
    snapshot: row.snapshotJson,
    generatedByProfileId: row.generatedByProfileId,
    generatedAt: row.generatedAt,
  }
}

export function serializeLayawayPlan(row: PosLayawayPlan) {
  return {
    id: row.id,
    posSaleId: row.posSaleId,
    documentNumber: row.documentNumber,
    totalAmount: d(row.totalAmount),
    depositAmount: d(row.depositAmount),
    paidAmount: d(row.paidAmount),
    balanceDue: d(row.balanceDue),
    installmentCount: row.installmentCount,
    nextDueDate: row.nextDueDate,
    expiresAt: row.expiresAt,
    status: row.status,
    cancellationFee: d(row.cancellationFee),
    reservationId: row.reservationId,
    notes: row.notes,
    createdAt: row.createdAt,
  }
}

export function serializeSyncLog(row: PosSyncLog) {
  return {
    id: row.id,
    posRegisterId: row.posRegisterId,
    deviceId: row.deviceId,
    idempotencyKey: row.idempotencyKey,
    kind: row.kind,
    status: row.status,
    resultSaleId: row.resultSaleId,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    variance: row.varianceJson,
    attemptCount: row.attemptCount,
    clientCreatedAt: row.clientCreatedAt,
    receivedAt: row.receivedAt,
    appliedAt: row.appliedAt,
  }
}

export type PosRegisterDto = ReturnType<typeof serializeRegister>
export type PosSettingsDto = ReturnType<typeof serializeSettings>
export type PosPaymentMethodDto = ReturnType<typeof serializePaymentMethod>
export type PosReasonCodeDto = ReturnType<typeof serializeReasonCode>
export type PosReceiptTemplateDto = ReturnType<typeof serializeReceiptTemplate>
export type PosSaleDto = ReturnType<typeof serializePosSaleFull>
export type PosSessionDto = ReturnType<typeof serializeSession>
export type PosShiftReportDto = ReturnType<typeof serializeShiftReport>
