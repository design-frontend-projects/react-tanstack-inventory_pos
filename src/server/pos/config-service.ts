import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { prisma } from '#/server/db/client'
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '#/server/auth/errors'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import * as configRepo from '#/server/repos/pos-config-repo'
import {
  POS_SETTINGS_DEFAULTS,
  resolvePosSettings,
} from '#/server/pos/settings-resolution'
import {
  serializePaymentMethod,
  serializeReasonCode,
  serializeReceiptTemplate,
  serializeRegister,
  serializeSettings,
  serializeStoreProfile,
} from '#/server/pos/pos-dto'
import type {
  EffectivePosSettings,
  PosJsonObject,
} from '#/server/pos/settings-resolution'
import type { PosReasonScope } from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'
import type { CurrentUserContext } from '#/types/auth'

// POS configuration: tenant settings, registers and devices, store profiles,
// tenders, reason codes, receipt templates, and supervisor PINs.

// --- Settings ----------------------------------------------------------------

export async function getPosSettings(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const row = await configRepo.findSettings(tenantId)
  // A tenant that has never opened POS settings gets the conservative defaults
  // rather than an error — the sell screen must work on day one.
  return row ? serializeSettings(row) : null
}

// Resolve tenant settings layered with a register's whitelisted overrides. This
// is what every pricing and checkout call runs against.
export async function getEffectiveSettings(
  tenantId: string,
  registerId?: string | null,
  client: PrismaClientLike = prisma,
): Promise<EffectivePosSettings> {
  const [settingsRow, register] = await Promise.all([
    configRepo.findSettings(tenantId, client),
    registerId
      ? configRepo.findRegisterById(tenantId, registerId, client)
      : null,
  ])

  const tenantSettings = settingsRow
    ? {
        defaultPriceListId: settingsRow.defaultPriceListId,
        defaultCustomerId: settingsRow.defaultCustomerId,
        defaultWarehouseId: settingsRow.defaultWarehouseId,
        defaultLocationId: settingsRow.defaultLocationId,
        defaultOrderType: settingsRow.defaultOrderType,
        currencyCode: settingsRow.currencyCode,
        pricesIncludeTax: settingsRow.pricesIncludeTax,
        taxRoundingLevel: settingsRow.taxRoundingLevel,
        roundingMode: settingsRow.roundingMode,
        roundingPrecision: settingsRow.roundingPrecision,
        cashRoundingIncrement: settingsRow.cashRoundingIncrement.toString(),
        allowNegativeSale: settingsRow.allowNegativeSale,
        maxLineDiscountPercent: settingsRow.maxLineDiscountPercent.toString(),
        maxSaleDiscountPercent: settingsRow.maxSaleDiscountPercent.toString(),
        discountApprovalAbovePercent:
          settingsRow.discountApprovalAbovePercent.toString(),
        discountApprovalAboveAmount:
          settingsRow.discountApprovalAboveAmount.toString(),
        allowDiscountBelowCost: settingsRow.allowDiscountBelowCost,
        discountReasonRequired: settingsRow.discountReasonRequired,
        allowPriceOverride: settingsRow.allowPriceOverride,
        priceOverrideRequiresApproval:
          settingsRow.priceOverrideRequiresApproval,
        requireCustomerForCredit: settingsRow.requireCustomerForCredit,
        enforceCreditLimit: settingsRow.enforceCreditLimit,
        reserveOnPark: settingsRow.reserveOnPark,
        parkedOrderTtlMinutes: settingsRow.parkedOrderTtlMinutes,
        quoteValidityDays: settingsRow.quoteValidityDays,
        refundWindowDays: settingsRow.refundWindowDays,
        allowRefundWithoutReceipt: settingsRow.allowRefundWithoutReceipt,
        loyaltyEnabled: settingsRow.loyaltyEnabled,
        giftCardEnabled: settingsRow.giftCardEnabled,
        storeCreditEnabled: settingsRow.storeCreditEnabled,
        tipEnabled: settingsRow.tipEnabled,
        offlineEnabled: settingsRow.offlineEnabled,
        offlineTenderCodes: settingsRow.offlineTenderCodes,
        offlineMaxQueueHours: settingsRow.offlineMaxQueueHours,
        offlinePriceToleranceAmount:
          settingsRow.offlinePriceToleranceAmount.toString(),
        offlinePinCacheEnabled: settingsRow.offlinePinCacheEnabled,
        denominations: Array.isArray(settingsRow.denominationsJson)
          ? (settingsRow.denominationsJson as Array<string>)
          : POS_SETTINGS_DEFAULTS.denominations,
        printerConfig: (settingsRow.printerConfigJson ?? {}) as PosJsonObject,
        customerDisplay: (settingsRow.customerDisplayJson ??
          {}) as PosJsonObject,
      }
    : null

  const resolved = resolvePosSettings(
    tenantSettings,
    register?.settingsOverridesJson ?? null,
  )

  // A register's own warehouse and price list win over the tenant default —
  // that is the entire point of binding a till to a store.
  if (register) {
    return {
      ...resolved,
      defaultWarehouseId: register.warehouseId,
      defaultLocationId: register.locationId ?? resolved.defaultLocationId,
      defaultPriceListId:
        register.defaultPriceListId ?? resolved.defaultPriceListId,
    }
  }
  return resolved
}

export async function updatePosSettings(
  context: CurrentUserContext,
  tenantId: string,
  input: Record<string, unknown>,
) {
  const row = await configRepo.upsertSettings(
    tenantId,
    input as never,
    context.profileId,
  )
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.settings_update',
    entityType: 'pos_settings',
    entityId: row.id,
    newValues: input as never,
  })
  return serializeSettings(row)
}

// --- Registers ---------------------------------------------------------------

export async function listRegisters(
  _context: CurrentUserContext,
  tenantId: string,
  options: { includeInactive?: boolean } = {},
) {
  const rows = await configRepo.listRegisters(tenantId, options)
  return rows.map(serializeRegister)
}

export async function getRegister(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const row = await configRepo.findRegisterById(tenantId, id)
  if (!row) {
    throw new NotFoundError('Register not found')
  }
  return serializeRegister(row)
}

export async function createRegister(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    code: string
    name: string
    warehouseId: string
    locationId?: string | null
    defaultPriceListId?: string | null
    receiptTemplateId?: string | null
  },
) {
  const existing = await configRepo.findRegisterByCode(tenantId, input.code)
  if (existing) {
    throw new ConflictError('A register with this code already exists')
  }
  const row = await configRepo.createRegister(tenantId, input)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.register_create',
    entityType: 'pos_register',
    entityId: row.id,
    newValues: { code: row.code, name: row.name, warehouseId: row.warehouseId },
  })
  return serializeRegister(row)
}

export async function updateRegister(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Record<string, unknown>,
) {
  const existing = await configRepo.findRegisterById(tenantId, id)
  if (!existing) {
    throw new NotFoundError('Register not found')
  }
  await configRepo.updateRegister(tenantId, id, input as never)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.register_update',
    entityType: 'pos_register',
    entityId: id,
    newValues: input as never,
  })
  return getRegister(context, tenantId, id)
}

export async function retireRegister(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  // Refuse while a shift is live — retiring a register mid-shift would strand an
  // open drawer with no way to reconcile it.
  const openSession = await prisma.posSession.findFirst({
    where: { tenantId, posRegisterId: id, status: 'OPEN' },
  })
  if (openSession) {
    throw new ValidationError(
      'Close the open session on this register before retiring it',
    )
  }
  await configRepo.softDeleteRegister(tenantId, id)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.register_retire',
    entityType: 'pos_register',
    entityId: id,
  })
  return { success: true }
}

// --- Devices -----------------------------------------------------------------

export async function pairDevice(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    posRegisterId: string
    deviceId: string
    label?: string | null
    userAgent?: string | null
    appVersion?: string | null
  },
) {
  const register = await configRepo.findRegisterById(
    tenantId,
    input.posRegisterId,
  )
  if (!register) {
    throw new NotFoundError('Register not found')
  }
  if (!register.isActive) {
    throw new ValidationError('This register is not active')
  }
  const device = await configRepo.upsertDevice(tenantId, {
    ...input,
    pairedByProfileId: context.profileId,
  })
  if (device.isBlocked) {
    throw new ValidationError(
      'This device has been blocked by an administrator',
    )
  }
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.device_pair',
    entityType: 'pos_device',
    entityId: device.id,
    newValues: { deviceId: device.deviceId, registerId: input.posRegisterId },
  })
  return {
    deviceId: device.deviceId,
    registerId: register.id,
    registerCode: register.code,
    registerName: register.name,
  }
}

export async function setDeviceBlocked(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  isBlocked: boolean,
) {
  await configRepo.setDeviceBlocked(tenantId, id, isBlocked)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: isBlocked ? 'pos.device_block' : 'pos.device_unblock',
    entityType: 'pos_device',
    entityId: id,
  })
  return { success: true }
}

// --- Store profiles ----------------------------------------------------------

export async function listStoreProfiles(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const rows = await configRepo.listStoreProfiles(tenantId)
  return rows.map(serializeStoreProfile)
}

export async function upsertStoreProfile(
  context: CurrentUserContext,
  tenantId: string,
  input: { warehouseId: string } & Record<string, unknown>,
) {
  const { warehouseId, ...rest } = input
  const row = await configRepo.upsertStoreProfile(
    tenantId,
    warehouseId,
    rest as never,
  )
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.store_profile_upsert',
    entityType: 'pos_store_profile',
    entityId: row.id,
  })
  return serializeStoreProfile(row)
}

// --- Payment methods ---------------------------------------------------------

export async function listPaymentMethods(
  _context: CurrentUserContext,
  tenantId: string,
  options: { includeInactive?: boolean } = {},
) {
  const rows = await configRepo.listPaymentMethods(tenantId, options)
  return rows.map(serializePaymentMethod)
}

export async function createPaymentMethod(
  context: CurrentUserContext,
  tenantId: string,
  input: Record<string, unknown> & { code: string },
) {
  const existing = await configRepo.findPaymentMethodByCode(
    tenantId,
    input.code,
  )
  if (existing) {
    throw new ConflictError('A payment method with this code already exists')
  }
  const row = await configRepo.createPaymentMethod(tenantId, input as never)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.payment_method_create',
    entityType: 'pos_payment_method',
    entityId: row.id,
    newValues: { code: row.code, kind: row.kind },
  })
  return serializePaymentMethod(row)
}

export async function updatePaymentMethod(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Record<string, unknown>,
) {
  await configRepo.updatePaymentMethod(tenantId, id, input as never)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.payment_method_update',
    entityType: 'pos_payment_method',
    entityId: id,
    newValues: input as never,
  })
  return { success: true }
}

export async function deletePaymentMethod(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await configRepo.softDeletePaymentMethod(tenantId, id)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.payment_method_delete',
    entityType: 'pos_payment_method',
    entityId: id,
  })
  return { success: true }
}

// --- Reason codes ------------------------------------------------------------

export async function listReasonCodes(
  _context: CurrentUserContext,
  tenantId: string,
  options: { scope?: PosReasonScope; includeInactive?: boolean } = {},
) {
  const rows = await configRepo.listReasonCodes(tenantId, options)
  return rows.map(serializeReasonCode)
}

export async function createReasonCode(
  context: CurrentUserContext,
  tenantId: string,
  input: Record<string, unknown> & { code: string; scope: PosReasonScope },
) {
  const row = await configRepo.createReasonCode(tenantId, input as never)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.reason_code_create',
    entityType: 'pos_reason_code',
    entityId: row.id,
    newValues: { code: row.code, scope: row.scope },
  })
  return serializeReasonCode(row)
}

export async function updateReasonCode(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Record<string, unknown>,
) {
  await configRepo.updateReasonCode(tenantId, id, input as never)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.reason_code_update',
    entityType: 'pos_reason_code',
    entityId: id,
    newValues: input,
  })
  return { success: true }
}

export async function deleteReasonCode(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await configRepo.softDeleteReasonCode(tenantId, id)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.reason_code_delete',
    entityType: 'pos_reason_code',
    entityId: id,
  })
  return { success: true }
}

// --- Receipt templates -------------------------------------------------------

export async function listReceiptTemplates(
  _context: CurrentUserContext,
  tenantId: string,
) {
  const rows = await configRepo.listReceiptTemplates(tenantId)
  return rows.map(serializeReceiptTemplate)
}

export async function createReceiptTemplate(
  context: CurrentUserContext,
  tenantId: string,
  input: Record<string, unknown> & { code: string },
) {
  const row = await configRepo.createReceiptTemplate(tenantId, input as never)
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.receipt_template_create',
    entityType: 'pos_receipt_template',
    entityId: row.id,
  })
  return serializeReceiptTemplate(row)
}

export async function updateReceiptTemplate(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Record<string, unknown>,
) {
  const existing = await configRepo.findReceiptTemplateById(tenantId, id)
  if (!existing) {
    throw new NotFoundError('Receipt template not found')
  }
  await configRepo.updateReceiptTemplate(tenantId, id, input as never)
  if (input.isDefault === true) {
    await configRepo.setDefaultReceiptTemplate(tenantId, id, existing.kind)
  }
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.receipt_template_update',
    entityType: 'pos_receipt_template',
    entityId: id,
    newValues: input,
  })
  return { success: true }
}

// --- Supervisor PINs ---------------------------------------------------------
//
// In-flight overrides (discount, price, void, negative stock) go through a PIN,
// NOT the purchasing approval engine. `openApprovalRequest` is asynchronous by
// design — correct for a purchase order, completely wrong for a cashier holding
// a queue of customers. Asynchronous back-office approvals still reuse it.

// Who the cashier can hand the till to for an approval: tenant members with an
// active operator PIN. Names only — no permission detail — because this list is
// shown to whoever is standing at the counter.
export async function listApprovers(tenantId: string) {
  const { prisma } = await import('#/server/db/client')

  const pins = await prisma.posOperatorPin.findMany({
    where: { tenantId, isActive: true },
    select: { profileId: true },
  })
  if (pins.length === 0) {
    return []
  }

  const profiles = await prisma.profile.findMany({
    where: { id: { in: pins.map((pin) => pin.profileId) } },
    select: { id: true, firstName: true, lastName: true, email: true },
    orderBy: { firstName: 'asc' },
  })

  return profiles.map((profile) => ({
    profileId: profile.id,
    displayName:
      [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
      profile.email,
  }))
}

const PIN_KEYLEN = 64
const MAX_PIN_ATTEMPTS = 5
const LOCKOUT_MINUTES = 15

function hashPin(pin: string, salt: string): string {
  return scryptSync(pin, salt, PIN_KEYLEN).toString('hex')
}

export function encodePin(pin: string): string {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${hashPin(pin, salt)}`
}

export function verifyPinHash(pin: string, stored: string): boolean {
  const [salt, digest] = stored.split(':')
  if (!salt || !digest) {
    return false
  }
  const candidate = Buffer.from(hashPin(pin, salt), 'hex')
  const expected = Buffer.from(digest, 'hex')
  if (candidate.length !== expected.length) {
    return false
  }
  return timingSafeEqual(candidate, expected)
}

export async function setOperatorPin(
  context: CurrentUserContext,
  tenantId: string,
  input: { profileId: string; pin: string },
) {
  if (!/^\d{4,8}$/.test(input.pin)) {
    throw new ValidationError('PIN must be 4 to 8 digits')
  }
  const row = await configRepo.upsertOperatorPin(
    tenantId,
    input.profileId,
    encodePin(input.pin),
  )
  await createAuditLog({
    tenantId,
    actorProfileId: context.profileId,
    actorEmail: context.email,
    actionKey: 'pos.pin_set',
    entityType: 'pos_operator_pin',
    entityId: row.id,
    // Never log the PIN itself, not even hashed.
    newValues: { profileId: input.profileId },
  })
  return { success: true }
}

export interface PinVerification {
  approved: boolean
  approverProfileId: string | null
  error?: 'NOT_CONFIGURED' | 'LOCKED' | 'INVALID' | 'NOT_AUTHORIZED'
  lockedUntil?: Date | null
}

// Verify a supervisor PIN and return the approver. The caller is responsible for
// checking that the approver actually holds the relevant `pos.approve_*`
// permission before acting on the result.
export async function verifyOperatorPin(
  tenantId: string,
  profileId: string,
  pin: string,
  client: PrismaClientLike = prisma,
): Promise<PinVerification> {
  const row = await configRepo.findOperatorPin(tenantId, profileId, client)
  if (!row || !row.isActive) {
    return { approved: false, approverProfileId: null, error: 'NOT_CONFIGURED' }
  }
  if (row.lockedUntil && row.lockedUntil > new Date()) {
    return {
      approved: false,
      approverProfileId: null,
      error: 'LOCKED',
      lockedUntil: row.lockedUntil,
    }
  }
  if (!verifyPinHash(pin, row.pinHash)) {
    const attempts = row.failedAttempts + 1
    const lockedUntil =
      attempts >= MAX_PIN_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000)
        : null
    await configRepo.recordPinFailure(tenantId, row.id, lockedUntil, client)
    return {
      approved: false,
      approverProfileId: null,
      error: 'INVALID',
      lockedUntil,
    }
  }
  await configRepo.resetPinFailures(tenantId, row.id, client)
  return { approved: true, approverProfileId: profileId }
}
