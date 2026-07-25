import type {
  InvoiceCreateInput,
  SubscriptionActionInput,
  SubscriptionListInput,
} from '#/features/platform/platform-validation'
import type { PlatformUserContext } from '#/server/auth/platform-guard'
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import {
  appendSubscriptionEvent,
  findInvoiceById,
  findSubscriptionBase,
  findSubscriptionDetail,
  listSubscriptions,
  nextInvoiceNumber,
} from '#/server/repos/plat-subscription-repo'
import {
  serializeInvoice,
  serializeSubscriptionDetail,
  serializeSubscriptionListRow,
} from '#/server/platform/platform-dto'

// Subscription lifecycle management (record-keeping billing: no live payment
// gateway; every action is an auditable administrative record).

export async function listPlatformSubscriptions(input: SubscriptionListInput) {
  const { rows, total } = await listSubscriptions({
    search: input.search,
    status:
      input.status && input.status !== 'all'
        ? (input.status.toUpperCase() as
            | 'TRIALING'
            | 'ACTIVE'
            | 'PAST_DUE'
            | 'CANCELED'
            | 'EXPIRED')
        : undefined,
    planId: input.planId,
    skip: (input.page - 1) * input.pageSize,
    take: input.pageSize,
  })

  return {
    rows: rows.map(serializeSubscriptionListRow),
    total,
    page: input.page,
    pageSize: input.pageSize,
  }
}

export async function getPlatformSubscriptionDetail(subscriptionId: string) {
  const subscription = await findSubscriptionDetail(subscriptionId)

  if (!subscription) {
    throw new NotFoundError('Subscription not found.')
  }

  return serializeSubscriptionDetail(subscription)
}

function addCycle(from: Date, cycle: 'MONTHLY' | 'YEARLY'): Date {
  const next = new Date(from)
  if (cycle === 'YEARLY') {
    next.setFullYear(next.getFullYear() + 1)
  } else {
    next.setMonth(next.getMonth() + 1)
  }
  return next
}

export async function applySubscriptionAction(
  context: PlatformUserContext,
  input: SubscriptionActionInput,
) {
  const subscription = await findSubscriptionBase(input.subscriptionId)
  if (!subscription) {
    throw new NotFoundError('Subscription not found.')
  }

  const now = new Date()

  await prisma.$transaction(async (tx) => {
    if (input.action === 'renew') {
      const base =
        subscription.currentPeriodEnd && subscription.currentPeriodEnd > now
          ? subscription.currentPeriodEnd
          : now

      await tx.ownerTenantSubscription.update({
        where: { id: subscription.id },
        data: {
          status: 'ACTIVE',
          currentPeriodEnd: addCycle(base, subscription.billingCycle),
          canceledAt: null,
          cancelReason: null,
        },
      })
      await appendSubscriptionEvent(
        {
          subscriptionId: subscription.id,
          eventType: 'RENEWED',
          notes: input.reason ?? null,
          actorProfileId: context.profileId,
        },
        tx,
      )
    } else if (input.action === 'cancel') {
      if (subscription.status === 'CANCELED') {
        throw new ConflictError('Subscription is already canceled.')
      }

      await tx.ownerTenantSubscription.update({
        where: { id: subscription.id },
        data: {
          status: 'CANCELED',
          canceledAt: now,
          cancelReason: input.reason ?? null,
          autoRenew: false,
        },
      })
      await appendSubscriptionEvent(
        {
          subscriptionId: subscription.id,
          eventType: 'CANCELED',
          notes: input.reason ?? null,
          actorProfileId: context.profileId,
        },
        tx,
      )
    } else if (input.action === 'pause') {
      if (subscription.pausedAt) {
        throw new ConflictError('Subscription is already paused.')
      }

      await tx.ownerTenantSubscription.update({
        where: { id: subscription.id },
        data: { pausedAt: now },
      })
      await appendSubscriptionEvent(
        {
          subscriptionId: subscription.id,
          eventType: 'PAUSED',
          notes: input.reason ?? null,
          actorProfileId: context.profileId,
        },
        tx,
      )
    } else {
      if (!subscription.pausedAt) {
        throw new ConflictError('Subscription is not paused.')
      }

      await tx.ownerTenantSubscription.update({
        where: { id: subscription.id },
        data: { pausedAt: null },
      })
      await appendSubscriptionEvent(
        {
          subscriptionId: subscription.id,
          eventType: 'RESUMED',
          notes: input.reason ?? null,
          actorProfileId: context.profileId,
        },
        tx,
      )
    }

    await createAuditLog(
      {
        tenantId: subscription.tenantId,
        actorProfileId: context.profileId,
        actionKey: `platform.subscription_${input.action}`,
        entityType: 'owner_tenant_subscription',
        entityId: subscription.id,
        oldValues: { status: subscription.status.toLowerCase() },
        newValues: { action: input.action, reason: input.reason ?? null },
      },
      tx,
    )
  })

  return getPlatformSubscriptionDetail(subscription.id)
}

export async function changeSubscriptionPlan(
  context: PlatformUserContext,
  input: {
    subscriptionId: string
    planId: string
    billingCycle?: 'monthly' | 'yearly' | null
  },
) {
  const subscription = await findSubscriptionBase(input.subscriptionId)
  if (!subscription) {
    throw new NotFoundError('Subscription not found.')
  }

  const newPlan = await prisma.ownerSubscriptionPlan.findFirst({
    where: { id: input.planId, deletedAt: null },
  })
  if (!newPlan) {
    throw new NotFoundError('Target plan not found.')
  }
  if (newPlan.id === subscription.planId) {
    throw new ConflictError('The subscription already uses this plan.')
  }

  const isUpgrade =
    Number(newPlan.priceMonthly.toString()) >=
    Number(subscription.plan.priceMonthly.toString())

  await prisma.$transaction(async (tx) => {
    await tx.ownerTenantSubscription.update({
      where: { id: subscription.id },
      data: {
        planId: newPlan.id,
        ...(input.billingCycle
          ? {
              billingCycle:
                input.billingCycle === 'yearly' ? 'YEARLY' : 'MONTHLY',
            }
          : {}),
      },
    })
    await appendSubscriptionEvent(
      {
        subscriptionId: subscription.id,
        eventType: isUpgrade ? 'UPGRADED' : 'DOWNGRADED',
        fromPlanId: subscription.planId,
        toPlanId: newPlan.id,
        actorProfileId: context.profileId,
      },
      tx,
    )
    await createAuditLog(
      {
        tenantId: subscription.tenantId,
        actorProfileId: context.profileId,
        actionKey: 'platform.subscription_plan_changed',
        entityType: 'owner_tenant_subscription',
        entityId: subscription.id,
        oldValues: { planCode: subscription.plan.code },
        newValues: { planCode: newPlan.code },
      },
      tx,
    )
  })

  return getPlatformSubscriptionDetail(subscription.id)
}

export async function extendSubscription(
  context: PlatformUserContext,
  input: { subscriptionId: string; days: number; notes?: string | null },
) {
  const subscription = await findSubscriptionBase(input.subscriptionId)
  if (!subscription) {
    throw new NotFoundError('Subscription not found.')
  }

  const now = new Date()
  const extendMs = input.days * 24 * 60 * 60 * 1000
  const isTrial = subscription.status === 'TRIALING'
  const base = isTrial
    ? (subscription.trialEndsAt && subscription.trialEndsAt > now
        ? subscription.trialEndsAt
        : now)
    : (subscription.currentPeriodEnd && subscription.currentPeriodEnd > now
        ? subscription.currentPeriodEnd
        : now)
  const next = new Date(base.getTime() + extendMs)

  await prisma.$transaction(async (tx) => {
    await tx.ownerTenantSubscription.update({
      where: { id: subscription.id },
      data: isTrial ? { trialEndsAt: next } : { currentPeriodEnd: next },
    })
    await appendSubscriptionEvent(
      {
        subscriptionId: subscription.id,
        eventType: 'EXTENDED',
        notes: input.notes ?? `Extended by ${input.days} days.`,
        actorProfileId: context.profileId,
      },
      tx,
    )
    await createAuditLog(
      {
        tenantId: subscription.tenantId,
        actorProfileId: context.profileId,
        actionKey: 'platform.subscription_extended',
        entityType: 'owner_tenant_subscription',
        entityId: subscription.id,
        newValues: { days: input.days, until: next.toISOString() },
      },
      tx,
    )
  })

  return getPlatformSubscriptionDetail(subscription.id)
}

export async function refundSubscription(
  context: PlatformUserContext,
  input: {
    subscriptionId: string
    amount: number | string
    reference?: string | null
    notes?: string | null
  },
) {
  const subscription = await findSubscriptionBase(input.subscriptionId)
  if (!subscription) {
    throw new NotFoundError('Subscription not found.')
  }

  const amount = Number(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ValidationError('Refund amount must be positive.')
  }

  await prisma.$transaction(async (tx) => {
    await tx.platPayment.create({
      data: {
        tenantId: subscription.tenantId,
        method: 'MANUAL',
        status: 'REFUNDED',
        amount,
        currency: subscription.plan.currency,
        reference: input.reference ?? null,
        refundedAt: new Date(),
        notes: input.notes ?? 'Subscription refund.',
        createdBy: context.profileId,
      },
    })
    await appendSubscriptionEvent(
      {
        subscriptionId: subscription.id,
        eventType: 'REFUNDED',
        amount,
        currency: subscription.plan.currency,
        notes: input.notes ?? null,
        actorProfileId: context.profileId,
      },
      tx,
    )
    await createAuditLog(
      {
        tenantId: subscription.tenantId,
        actorProfileId: context.profileId,
        actionKey: 'platform.subscription_refunded',
        entityType: 'owner_tenant_subscription',
        entityId: subscription.id,
        newValues: {
          amount,
          currency: subscription.plan.currency,
          reference: input.reference ?? null,
        },
      },
      tx,
    )
  })

  return getPlatformSubscriptionDetail(subscription.id)
}

export async function createSubscriptionInvoice(
  context: PlatformUserContext,
  input: InvoiceCreateInput,
) {
  const subscription = await findSubscriptionBase(input.subscriptionId)
  if (!subscription) {
    throw new NotFoundError('Subscription not found.')
  }

  const lines = input.lines.map((line, index) => {
    const unitPrice = Number(line.unitPrice)
    const amount = unitPrice * line.quantity
    return {
      description: line.description,
      quantity: line.quantity,
      unitPrice,
      amount,
      sortOrder: index,
    }
  })
  const subtotal = lines.reduce((total, line) => total + line.amount, 0)
  const taxAmount = subtotal * (input.taxRate / 100)
  const totalAmount = subtotal + taxAmount

  const invoiceId = await prisma.$transaction(async (tx) => {
    const number = await nextInvoiceNumber(tx)
    const invoice = await tx.platInvoice.create({
      data: {
        number,
        tenantId: subscription.tenantId,
        subscriptionId: subscription.id,
        status: 'DRAFT',
        currency: subscription.plan.currency,
        subtotal,
        taxAmount,
        totalAmount,
        dueDate: new Date(Date.now() + input.dueInDays * 24 * 60 * 60 * 1000),
        periodStart: subscription.startedAt,
        periodEnd: subscription.currentPeriodEnd,
        notes: input.notes ?? null,
        createdBy: context.profileId,
        lines: { create: lines },
      },
    })

    await createAuditLog(
      {
        tenantId: subscription.tenantId,
        actorProfileId: context.profileId,
        actionKey: 'platform.invoice_created',
        entityType: 'plat_invoice',
        entityId: invoice.id,
        newValues: { number, totalAmount, currency: invoice.currency },
      },
      tx,
    )

    return invoice.id
  })

  void invoiceId

  return getPlatformSubscriptionDetail(subscription.id)
}

export async function applyInvoiceAction(
  context: PlatformUserContext,
  input: { invoiceId: string; action: 'issue' | 'void' },
) {
  const invoice = await findInvoiceById(input.invoiceId)
  if (!invoice) {
    throw new NotFoundError('Invoice not found.')
  }

  if (input.action === 'issue' && invoice.status !== 'DRAFT') {
    throw new ConflictError('Only draft invoices can be issued.')
  }
  if (input.action === 'void' && ['PAID', 'REFUNDED'].includes(invoice.status)) {
    throw new ConflictError('Paid or refunded invoices cannot be voided.')
  }

  await prisma.$transaction(async (tx) => {
    await tx.platInvoice.update({
      where: { id: invoice.id },
      data:
        input.action === 'issue'
          ? { status: 'ISSUED', issueDate: new Date() }
          : { status: 'VOID' },
    })
    await createAuditLog(
      {
        tenantId: invoice.tenantId,
        actorProfileId: context.profileId,
        actionKey: `platform.invoice_${input.action}`,
        entityType: 'plat_invoice',
        entityId: invoice.id,
        oldValues: { status: invoice.status.toLowerCase() },
        newValues: { action: input.action },
      },
      tx,
    )
  })

  const refreshed = await findInvoiceById(invoice.id)
  return serializeInvoice(refreshed!)
}

export async function recordInvoicePayment(
  context: PlatformUserContext,
  input: {
    invoiceId: string
    amount: number | string
    method: 'manual' | 'bank_transfer' | 'card' | 'cash' | 'other'
    reference?: string | null
    notes?: string | null
  },
) {
  const invoice = await findInvoiceById(input.invoiceId)
  if (!invoice) {
    throw new NotFoundError('Invoice not found.')
  }
  if (['VOID', 'REFUNDED'].includes(invoice.status)) {
    throw new ConflictError('This invoice can no longer receive payments.')
  }

  const amount = Number(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ValidationError('Payment amount must be positive.')
  }

  const total = Number(invoice.totalAmount.toString())
  const paid = Number(invoice.amountPaid.toString()) + amount
  const isFullyPaid = paid >= total

  await prisma.$transaction(async (tx) => {
    await tx.platPayment.create({
      data: {
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        method: input.method.toUpperCase() as
          | 'MANUAL'
          | 'BANK_TRANSFER'
          | 'CARD'
          | 'CASH'
          | 'OTHER',
        status: 'COMPLETED',
        amount,
        currency: invoice.currency,
        reference: input.reference ?? null,
        notes: input.notes ?? null,
        createdBy: context.profileId,
      },
    })
    await tx.platInvoice.update({
      where: { id: invoice.id },
      data: {
        amountPaid: paid,
        ...(isFullyPaid ? { status: 'PAID', paidAt: new Date() } : {}),
      },
    })
    await createAuditLog(
      {
        tenantId: invoice.tenantId,
        actorProfileId: context.profileId,
        actionKey: 'platform.invoice_payment_recorded',
        entityType: 'plat_invoice',
        entityId: invoice.id,
        newValues: {
          amount,
          method: input.method,
          fullyPaid: isFullyPaid,
        },
      },
      tx,
    )
  })

  const refreshed = await findInvoiceById(invoice.id)
  return serializeInvoice(refreshed!)
}
