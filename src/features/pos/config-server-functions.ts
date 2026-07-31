import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { ForbiddenError } from '#/server/auth/errors'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import * as checkoutService from '#/server/pos/checkout-service'
import * as configService from '#/server/pos/config-service'
import * as priceService from '#/server/pos/price-cart-service'
import * as storeCreditService from '#/server/pos/store-credit-service'
import * as opsRepo from '#/server/repos/pos-ops-repo'
import { findTenantUserByTenantAndProfile } from '#/server/repos/membership-repo'
import { mergePermissions } from '#/features/auth/permissions'
import {
  cashMovementSchema,
  checkoutSchema,
  devicePairSchema,
  operatorPinSchema,
  parkSaleSchema,
  paymentMethodCreateSchema,
  paymentMethodUpdateSchema,
  posReasonScopeSchema,
  posSettingsUpdateSchema,
  priceCartSchema,
  reasonCodeCreateSchema,
  reasonCodeUpdateSchema,
  receiptTemplateCreateSchema,
  receiptTemplateUpdateSchema,
  registerCreateSchema,
  registerUpdateSchema,
  storeCreditIssueSchema,
  storeProfileSchema,
  verifyPinSchema,
} from '#/features/pos/config-validation'
import type { CurrentUserContext } from '#/types/auth'

// Spec 009 POS surface. Every handler chains
// requireAuth -> requireTenantAccess -> requirePermission; there is no other
// tenant-isolation layer, so a missing guard here leaks cross-tenant data.

const base = z.object({
  accessToken: z.string().min(1),
  tenantId: z.string().uuid(),
})
const withId = base.extend({ id: z.string().uuid() })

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

// --- Settings ----------------------------------------------------------------

export const getPosSettingsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.settings_view',
      'pos.access',
    ])
    return configService.getPosSettings(context, data.tenantId)
  })

export const getEffectivePosSettingsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ registerId: z.string().uuid().nullish() }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.access')
    return configService.getEffectiveSettings(data.tenantId, data.registerId)
  })

export const updatePosSettingsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: posSettingsUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.settings_manage')
    return configService.updatePosSettings(context, data.tenantId, data.input)
  })

// --- Registers & devices -----------------------------------------------------

export const listPosRegistersServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ includeInactive: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.registers_view',
      'pos.access',
    ])
    return configService.listRegisters(context, data.tenantId, {
      includeInactive: data.includeInactive,
    })
  })

export const getPosRegisterServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.registers_view',
      'pos.access',
    ])
    return configService.getRegister(context, data.tenantId, data.id)
  })

export const createPosRegisterServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: registerCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.register_manage')
    return configService.createRegister(context, data.tenantId, data.input)
  })

export const updatePosRegisterServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: registerUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.register_manage')
    return configService.updateRegister(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const retirePosRegisterServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.register_manage')
    return configService.retireRegister(context, data.tenantId, data.id)
  })

// Pairing is done by the cashier at the till, so it needs only pos.access — the
// register itself must already exist, which requires pos.register_manage.
export const pairPosDeviceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: devicePairSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.access')
    return configService.pairDevice(context, data.tenantId, data.input)
  })

export const setPosDeviceBlockedServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ isBlocked: z.boolean() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.register_manage')
    return configService.setDeviceBlocked(
      context,
      data.tenantId,
      data.id,
      data.isBlocked,
    )
  })

// --- Store profiles ----------------------------------------------------------

export const listPosStoreProfilesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.settings_view',
      'pos.access',
    ])
    return configService.listStoreProfiles(context, data.tenantId)
  })

export const upsertPosStoreProfileServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: storeProfileSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.settings_manage')
    return configService.upsertStoreProfile(context, data.tenantId, data.input)
  })

// --- Payment methods ---------------------------------------------------------

export const listPosPaymentMethodsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ includeInactive: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.access')
    return configService.listPaymentMethods(context, data.tenantId, {
      includeInactive: data.includeInactive,
    })
  })

export const createPosPaymentMethodServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: paymentMethodCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.payment_method_manage')
    return configService.createPaymentMethod(context, data.tenantId, data.input)
  })

export const updatePosPaymentMethodServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: paymentMethodUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.payment_method_manage')
    return configService.updatePaymentMethod(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deletePosPaymentMethodServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.payment_method_manage')
    return configService.deletePaymentMethod(context, data.tenantId, data.id)
  })

// --- Reason codes ------------------------------------------------------------

export const listPosReasonCodesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      scope: posReasonScopeSchema.nullish(),
      includeInactive: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.access')
    return configService.listReasonCodes(context, data.tenantId, {
      scope: data.scope ?? undefined,
      includeInactive: data.includeInactive,
    })
  })

export const createPosReasonCodeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: reasonCodeCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.reason_code_manage')
    return configService.createReasonCode(context, data.tenantId, data.input)
  })

export const updatePosReasonCodeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId.extend({ input: reasonCodeUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.reason_code_manage')
    return configService.updateReasonCode(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deletePosReasonCodeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.reason_code_manage')
    return configService.deleteReasonCode(context, data.tenantId, data.id)
  })

// --- Receipt templates -------------------------------------------------------

export const listPosReceiptTemplatesServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.access')
    return configService.listReceiptTemplates(context, data.tenantId)
  })

export const createPosReceiptTemplateServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ input: receiptTemplateCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.receipt_template_manage')
    return configService.createReceiptTemplate(
      context,
      data.tenantId,
      data.input,
    )
  })

export const updatePosReceiptTemplateServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(withId.extend({ input: receiptTemplateUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.receipt_template_manage')
    return configService.updateReceiptTemplate(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

// --- Supervisor PINs ---------------------------------------------------------

export const setPosOperatorPinServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: operatorPinSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.pin_manage')
    return configService.setOperatorPin(context, data.tenantId, data.input)
  })

// Verify a supervisor PIN and record the override in one call. The requester
// only needs pos.access — the whole point is that a cashier who lacks the
// permission can have a supervisor authorize the action at their till.
export const verifyPosOverrideServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: verifyPinSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.access')

    const verification = await configService.verifyOperatorPin(
      data.tenantId,
      data.input.approverProfileId,
      data.input.pin,
    )
    if (!verification.approved) {
      return {
        approved: false,
        error: verification.error ?? 'INVALID',
        lockedUntil: verification.lockedUntil ?? null,
      }
    }

    // A valid PIN is not enough: the approver must actually hold the approval
    // permission. Otherwise any staff member with a PIN could authorize a void.
    const approverContext = await getCurrentUserContext({
      accessToken: data.accessToken,
      tenantId: data.tenantId,
    })
    void approverContext
    const approverPermissions = await resolveApproverPermissions(
      data.tenantId,
      data.input.approverProfileId,
    )
    if (!approverPermissions.includes('pos.approve_override')) {
      return { approved: false, error: 'NOT_AUTHORIZED', lockedUntil: null }
    }

    const override = await opsRepo.recordOverride(data.tenantId, {
      posSaleId: data.input.posSaleId ?? null,
      posSaleLineId: data.input.posSaleLineId ?? null,
      posSessionId: data.input.posSessionId ?? null,
      kind: data.input.kind,
      method: 'PIN',
      requestedByProfileId: context.profileId,
      approvedByProfileId: data.input.approverProfileId,
      reasonCodeId: data.input.reasonCodeId ?? null,
      oldValue: data.input.oldValue ?? null,
      newValue: data.input.newValue ?? null,
      note: data.input.note ?? null,
    })

    return {
      approved: true,
      overrideId: override.id,
      approverProfileId: data.input.approverProfileId,
      error: null,
      lockedUntil: null,
    }
  })

// Effective permissions for an arbitrary profile in this tenant, used to confirm
// a PIN approver is genuinely allowed to approve. Role permissions merged with
// per-user overrides — the same rule the session bootstrap applies, reused here
// so an approver can never out-rank what the sidebar would show them.
async function resolveApproverPermissions(
  tenantId: string,
  profileId: string,
): Promise<Array<string>> {
  const tenantUser = await findTenantUserByTenantAndProfile(tenantId, profileId)
  if (!tenantUser || tenantUser.status !== 'ACTIVE') {
    throw new ForbiddenError('The approver does not belong to this workspace')
  }

  return mergePermissions(
    tenantUser.roles.flatMap((tenantUserRole) =>
      tenantUserRole.role.permissions.map(
        (rolePermission) => rolePermission.permission.code,
      ),
    ),
    tenantUser.permissionOverrides.map((override) => ({
      code: override.permission.code,
      isAllowed: override.isAllowed,
    })),
  )
}

// Supervisors the cashier can call over for an approval.
export const listPosApproversServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base)
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.access')
    return configService.listApprovers(data.tenantId)
  })

// --- Pricing & checkout ------------------------------------------------------

// Read-only re-price. The sell screen calls this on every cart mutation; it
// performs no writes, so it is safe to call as often as the UI needs.
export const pricePosCartServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: priceCartSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.access')
    return priceService.priceCart(context, data.tenantId, data.input)
  })

export const completePosCheckoutServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: checkoutSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.sell')
    return checkoutService.completeCheckout(context, data.tenantId, {
      ...data.input,
      originChannel: 'ONLINE',
    })
  })

export const parkPosSaleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: parkSaleSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.park_sale')
    return checkoutService.parkSale(context, data.tenantId, {
      ...data.input,
      tenders: [],
    })
  })

export const listParkedPosSalesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ registerId: z.string().uuid().nullish() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, [
      'pos.resume_sale',
      'pos.access',
    ])
    return checkoutService.listParkedSales(
      context,
      data.tenantId,
      data.registerId,
    )
  })

export const discardParkedPosSaleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(withId)
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.park_sale')
    return checkoutService.discardParkedSale(context, data.tenantId, data.id)
  })

// --- Cash movements ----------------------------------------------------------

export const recordPosCashMovementServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: cashMovementSchema }))
  .handler(async ({ data }) => {
    const permission =
      data.input.kind === 'SAFE_DROP'
        ? 'pos.safe_drop'
        : data.input.kind === 'PAID_OUT'
          ? 'pos.paid_out'
          : 'pos.cash_in_out'
    const context = await resolveContext(data, permission)

    // Direction is derived from the kind, never from the sign the client sent.
    const outbound = [
      'CASH_OUT',
      'SAFE_DROP',
      'PICKUP',
      'PAID_OUT',
      'BANK_DEPOSIT',
    ]
    const signed = outbound.includes(data.input.kind)
      ? `-${data.input.amount}`
      : data.input.amount

    const movement = await opsRepo.createCashMovement(data.tenantId, {
      posSessionId: data.input.posSessionId,
      kind: data.input.kind,
      amount: signed,
      reasonCodeId: data.input.reasonCodeId ?? null,
      reference: data.input.reference ?? null,
      notes: data.input.notes ?? null,
      performedByProfileId: context.profileId,
      idempotencyKey: data.input.idempotencyKey ?? null,
    })
    return { id: movement.id, amount: movement.amount.toString() }
  })

export const listPosCashMovementsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ posSessionId: z.string().uuid() }))
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.sessions_view', 'pos.access'])
    const rows = await opsRepo.listCashMovements(
      data.tenantId,
      data.posSessionId,
    )
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      amount: row.amount.toString(),
      reference: row.reference,
      notes: row.notes,
      performedByProfileId: row.performedByProfileId,
      occurredAt: row.occurredAt,
    }))
  })

// --- Store credit ------------------------------------------------------------

export const getPosStoreCreditServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ customerId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.access')
    return storeCreditService.getStoreCreditBalance(
      context,
      data.tenantId,
      data.customerId,
    )
  })

export const listPosStoreCreditHistoryServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(base.extend({ customerId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.access')
    return storeCreditService.listStoreCreditHistory(
      context,
      data.tenantId,
      data.customerId,
    )
  })

export const issuePosStoreCreditServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ input: storeCreditIssueSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.refund_to_store_credit')
    return storeCreditService.issueStoreCredit(
      context,
      data.tenantId,
      data.input,
    )
  })

// --- Overrides audit ---------------------------------------------------------

export const listPosOverridesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      from: z.string().datetime().nullish(),
      to: z.string().datetime().nullish(),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.reports_view', 'pos.approve_override'])
    const rows = await opsRepo.listOverrides(data.tenantId, {
      from: data.from ? new Date(data.from) : undefined,
      to: data.to ? new Date(data.to) : undefined,
    })
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      method: row.method,
      posSaleId: row.posSaleId,
      requestedByProfileId: row.requestedByProfileId,
      approvedByProfileId: row.approvedByProfileId,
      reasonCodeId: row.reasonCodeId,
      oldValue: row.oldValue,
      newValue: row.newValue,
      note: row.note,
      occurredAt: row.occurredAt,
    }))
  })
