import type {
  PlatTenantDetailRow,
  PlatTenantListRow,
} from '#/server/repos/plat-tenant-repo'
import type {
  PlatInvoiceRow,
  PlatSubscriptionDetailRow,
  PlatSubscriptionListRow,
} from '#/server/repos/plat-subscription-repo'

// Network-boundary serializers for the platform tier: Prisma Decimal → string,
// Date → ISO string, enum codes lower-cased to match the app's client-side
// status conventions.

function toIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null
}

function ownerName(profile: {
  email: string
  firstName: string | null
  lastName: string | null
}): string {
  const name = [profile.firstName, profile.lastName]
    .filter(Boolean)
    .join(' ')
    .trim()

  return name.length > 0 ? name : profile.email
}

export function serializeTenantSubscription(
  subscription: PlatTenantListRow['subscription'],
) {
  if (!subscription) {
    return null
  }

  return {
    id: subscription.id,
    status: subscription.status.toLowerCase(),
    billingCycle: subscription.billingCycle.toLowerCase(),
    planId: subscription.planId,
    planCode: subscription.plan.code,
    planName: subscription.plan.name,
    startedAt: toIso(subscription.startedAt),
    trialEndsAt: toIso(subscription.trialEndsAt),
    currentPeriodEnd: toIso(subscription.currentPeriodEnd),
    canceledAt: toIso(subscription.canceledAt),
  }
}

export function serializeTenantListRow(row: PlatTenantListRow) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status.toLowerCase() as 'active' | 'suspended' | 'archived',
    country: row.country,
    industry: row.industry,
    createdAt: row.createdAt.toISOString(),
    suspendedAt: toIso(row.suspendedAt),
    suspendReason: row.suspendReason,
    archivedAt: toIso(row.archivedAt),
    owner: row.ownerProfile
      ? {
          profileId: row.ownerProfile.id,
          email: row.ownerProfile.email,
          name: ownerName(row.ownerProfile),
        }
      : null,
    subscription: serializeTenantSubscription(row.subscription),
    membersCount: row._count.memberships,
  }
}

export type PlatTenantListItem = ReturnType<typeof serializeTenantListRow>

export function serializeTenantDetail(row: PlatTenantDetailRow) {
  const latestUsage = row.platUsageSnapshots.at(0) ?? null

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status.toLowerCase() as 'active' | 'suspended' | 'archived',
    activity: row.activity,
    activityOption: row.activityOption
      ? {
          id: row.activityOption.id,
          code: row.activityOption.code,
          name: row.activityOption.name,
        }
      : null,
    timezone: row.timezone,
    country: row.country,
    defaultCurrency: row.defaultCurrency,
    defaultLocale: row.defaultLocale,
    industry: row.industry,
    taxNumber: row.taxNumber,
    registrationNumber: row.registrationNumber,
    logoUrl: row.logoUrl,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    website: row.website,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    suspendedAt: toIso(row.suspendedAt),
    suspendReason: row.suspendReason,
    archivedAt: toIso(row.archivedAt),
    owner: row.ownerProfile
      ? {
          profileId: row.ownerProfile.id,
          email: row.ownerProfile.email,
          name: ownerName(row.ownerProfile),
          phone: row.ownerProfile.phone,
        }
      : null,
    subscription: row.subscription
      ? {
          id: row.subscription.id,
          status: row.subscription.status.toLowerCase(),
          billingCycle: row.subscription.billingCycle.toLowerCase(),
          planId: row.subscription.planId,
          planCode: row.subscription.plan.code,
          planName: row.subscription.plan.name,
          priceMonthly: row.subscription.plan.priceMonthly.toString(),
          priceYearly: row.subscription.plan.priceYearly?.toString() ?? null,
          currency: row.subscription.plan.currency,
          startedAt: toIso(row.subscription.startedAt),
          trialEndsAt: toIso(row.subscription.trialEndsAt),
          currentPeriodEnd: toIso(row.subscription.currentPeriodEnd),
          canceledAt: toIso(row.subscription.canceledAt),
          pausedAt: toIso(row.subscription.pausedAt),
          autoRenew: row.subscription.autoRenew,
        }
      : null,
    domains: row.platDomains.map((domain) => ({
      id: domain.id,
      domain: domain.domain,
      isPrimary: domain.isPrimary,
      status: domain.status.toLowerCase(),
      verifiedAt: toIso(domain.verifiedAt),
    })),
    limitOverrides: row.platLimitOverrides.map((override) => ({
      id: override.id,
      limitCode: override.limitCode,
      limitValue: override.limitValue,
      note: override.note,
    })),
    usage: latestUsage
      ? {
          snapshotDate: latestUsage.snapshotDate.toISOString().slice(0, 10),
          usersCount: latestUsage.usersCount,
          productsCount: latestUsage.productsCount,
          ordersCount: latestUsage.ordersCount,
          employeesCount: latestUsage.employeesCount,
          storageBytes: latestUsage.storageBytes.toString(),
          apiCalls: latestUsage.apiCalls,
        }
      : null,
    counts: {
      members: row._count.memberships,
      products: row._count.products,
      warehouses: row._count.warehouses,
      salesOrders: row._count.salesOrders,
      restaurantOrders: row._count.resOrders,
      employees: row._count.hrEmployees,
      customers: row._count.customers,
      suppliers: row._count.suppliers,
    },
  }
}

export type PlatTenantDetail = ReturnType<typeof serializeTenantDetail>

export function serializeSubscriptionListRow(row: PlatSubscriptionListRow) {
  const isPaused = row.pausedAt !== null

  return {
    id: row.id,
    tenantId: row.tenantId,
    tenantName: row.tenant.name,
    tenantSlug: row.tenant.slug,
    tenantStatus: row.tenant.status.toLowerCase(),
    planId: row.planId,
    planCode: row.plan.code,
    planName: row.plan.name,
    priceMonthly: row.plan.priceMonthly.toString(),
    priceYearly: row.plan.priceYearly?.toString() ?? null,
    currency: row.plan.currency,
    status: row.status.toLowerCase(),
    isPaused,
    billingCycle: row.billingCycle.toLowerCase(),
    autoRenew: row.autoRenew,
    startedAt: row.startedAt.toISOString(),
    trialEndsAt: toIso(row.trialEndsAt),
    currentPeriodEnd: toIso(row.currentPeriodEnd),
    canceledAt: toIso(row.canceledAt),
    pausedAt: toIso(row.pausedAt),
    cancelReason: row.cancelReason,
  }
}

export type PlatSubscriptionListItem = ReturnType<
  typeof serializeSubscriptionListRow
>

export function serializeInvoice(invoice: PlatInvoiceRow) {
  return {
    id: invoice.id,
    number: invoice.number,
    tenantId: invoice.tenantId,
    tenantName: invoice.tenant.name,
    subscriptionId: invoice.subscriptionId,
    status: invoice.status.toLowerCase(),
    currency: invoice.currency,
    subtotal: invoice.subtotal.toString(),
    taxAmount: invoice.taxAmount.toString(),
    totalAmount: invoice.totalAmount.toString(),
    amountPaid: invoice.amountPaid.toString(),
    issueDate: toIso(invoice.issueDate),
    dueDate: toIso(invoice.dueDate),
    paidAt: toIso(invoice.paidAt),
    notes: invoice.notes,
    createdAt: invoice.createdAt.toISOString(),
    lines: invoice.lines.map((line) => ({
      id: line.id,
      description: line.description,
      quantity: line.quantity.toString(),
      unitPrice: line.unitPrice.toString(),
      amount: line.amount.toString(),
    })),
    payments: invoice.payments.map((payment) => ({
      id: payment.id,
      method: payment.method.toLowerCase(),
      status: payment.status.toLowerCase(),
      amount: payment.amount.toString(),
      currency: payment.currency,
      reference: payment.reference,
      paidAt: payment.paidAt.toISOString(),
      refundedAt: toIso(payment.refundedAt),
      notes: payment.notes,
    })),
  }
}

export function serializeSubscriptionDetail(row: PlatSubscriptionDetailRow) {
  return {
    ...serializeSubscriptionListRow({
      ...row,
      plan: row.plan,
    }),
    notes: row.notes,
    plan: {
      id: row.plan.id,
      code: row.plan.code,
      name: row.plan.name,
      description: row.plan.description,
      priceMonthly: row.plan.priceMonthly.toString(),
      priceYearly: row.plan.priceYearly?.toString() ?? null,
      currency: row.plan.currency,
      trialDays: row.plan.trialDays,
    },
    events: row.events.map((event) => ({
      id: event.id,
      eventType: event.eventType.toLowerCase(),
      fromPlanId: event.fromPlanId,
      toPlanId: event.toPlanId,
      effectiveAt: event.effectiveAt.toISOString(),
      amount: event.amount?.toString() ?? null,
      currency: event.currency,
      notes: event.notes,
      createdAt: event.createdAt.toISOString(),
    })),
    invoices: row.invoices.map((invoice) =>
      serializeInvoice({
        ...invoice,
        tenant: { id: row.tenantId, name: row.tenant.name },
      }),
    ),
  }
}

export type PlatSubscriptionDetail = ReturnType<
  typeof serializeSubscriptionDetail
>
