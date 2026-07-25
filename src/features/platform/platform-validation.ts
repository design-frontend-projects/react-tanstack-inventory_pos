import { z } from 'zod'

// Zod input schemas for the Platform Administration server functions. The
// platform tier has no tenantId in its base payload — cross-tenant access is
// granted by `requirePlatformPermission`, and functions that target a specific
// tenant take an explicit `tenantId` inside their input.

export const platformBaseSchema = z.object({
  accessToken: z.string().min(1),
})

export const tenantListSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'active', 'suspended', 'archived']).optional(),
  planId: z.string().uuid().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  sortBy: z.enum(['name', 'createdAt', 'status']).default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
})

export type TenantListInput = z.infer<typeof tenantListSchema>

export const tenantIdSchema = z.object({
  tenantId: z.string().uuid(),
})

export const tenantCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, digits, and dashes.'),
  ownerEmail: z.string().trim().email(),
  planId: z.string().uuid().nullish(),
  activityOptionId: z.string().uuid().nullish(),
  country: z.string().trim().max(80).nullish(),
  defaultCurrency: z.string().trim().length(3).nullish(),
  defaultLocale: z.enum(['en', 'ar']).nullish(),
  timezone: z.string().trim().max(60).nullish(),
  industry: z.string().trim().max(120).nullish(),
  contactEmail: z.string().trim().email().nullish(),
  contactPhone: z.string().trim().max(40).nullish(),
  website: z.string().trim().url().max(200).nullish(),
  taxNumber: z.string().trim().max(60).nullish(),
  registrationNumber: z.string().trim().max(60).nullish(),
  notes: z.string().trim().max(2000).nullish(),
})

export type TenantCreateInput = z.infer<typeof tenantCreateSchema>

export const tenantUpdateSchema = z.object({
  tenantId: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  country: z.string().trim().max(80).nullish(),
  defaultCurrency: z.string().trim().length(3).nullish(),
  defaultLocale: z.enum(['en', 'ar']).nullish(),
  timezone: z.string().trim().max(60).nullish(),
  industry: z.string().trim().max(120).nullish(),
  logoUrl: z.string().trim().url().max(400).nullish(),
  contactEmail: z.string().trim().email().nullish(),
  contactPhone: z.string().trim().max(40).nullish(),
  website: z.string().trim().url().max(200).nullish(),
  taxNumber: z.string().trim().max(60).nullish(),
  registrationNumber: z.string().trim().max(60).nullish(),
  notes: z.string().trim().max(2000).nullish(),
})

export type TenantUpdateInput = z.infer<typeof tenantUpdateSchema>

export const tenantLifecycleSchema = z.object({
  tenantId: z.string().uuid(),
  action: z.enum(['suspend', 'activate', 'archive', 'restore', 'delete']),
  reason: z.string().trim().max(500).nullish(),
})

export type TenantLifecycleInput = z.infer<typeof tenantLifecycleSchema>

export const tenantTransferSchema = z.object({
  tenantId: z.string().uuid(),
  newOwnerEmail: z.string().trim().email(),
})

export const tenantLimitOverrideSchema = z.object({
  tenantId: z.string().uuid(),
  limitCode: z.string().trim().min(1).max(80),
  limitValue: z.number().int().min(0).nullable(),
  note: z.string().trim().max(300).nullish(),
})

export const tenantDomainCreateSchema = z.object({
  tenantId: z.string().uuid(),
  domain: z
    .string()
    .trim()
    .min(3)
    .max(190)
    .regex(
      /^[a-z0-9]+(?:[.-][a-z0-9]+)*\.[a-z]{2,}$/i,
      'Enter a valid domain name.',
    ),
  isPrimary: z.boolean().default(false),
})

export const tenantDomainUpdateSchema = z.object({
  domainId: z.string().uuid(),
  action: z.enum(['verify', 'disable', 'make_primary', 'delete']),
})

// --- Phase 2: subscriptions / plans / marketplace -------------------------

const moneyInput = z.union([
  z.number().nonnegative(),
  z.string().regex(/^\d+(\.\d{1,4})?$/, 'Enter a valid amount.'),
])

export const subscriptionListSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z
    .enum(['all', 'trialing', 'active', 'past_due', 'canceled', 'expired'])
    .optional(),
  planId: z.string().uuid().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export type SubscriptionListInput = z.infer<typeof subscriptionListSchema>

export const subscriptionIdSchema = z.object({
  subscriptionId: z.string().uuid(),
})

export const subscriptionActionSchema = z.object({
  subscriptionId: z.string().uuid(),
  action: z.enum(['renew', 'cancel', 'pause', 'resume']),
  reason: z.string().trim().max(500).nullish(),
})

export type SubscriptionActionInput = z.infer<typeof subscriptionActionSchema>

export const subscriptionChangePlanSchema = z.object({
  subscriptionId: z.string().uuid(),
  planId: z.string().uuid(),
  billingCycle: z.enum(['monthly', 'yearly']).nullish(),
})

export const subscriptionExtendSchema = z.object({
  subscriptionId: z.string().uuid(),
  days: z.number().int().min(1).max(365),
  notes: z.string().trim().max(300).nullish(),
})

export const subscriptionRefundSchema = z.object({
  subscriptionId: z.string().uuid(),
  amount: moneyInput,
  reference: z.string().trim().max(120).nullish(),
  notes: z.string().trim().max(500).nullish(),
})

export const invoiceCreateSchema = z.object({
  subscriptionId: z.string().uuid(),
  dueInDays: z.number().int().min(0).max(120).default(14),
  taxRate: z.number().min(0).max(100).default(0),
  notes: z.string().trim().max(500).nullish(),
  lines: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(300),
        quantity: z.number().positive().default(1),
        unitPrice: moneyInput,
      }),
    )
    .min(1)
    .max(30),
})

export type InvoiceCreateInput = z.infer<typeof invoiceCreateSchema>

export const invoiceActionSchema = z.object({
  invoiceId: z.string().uuid(),
  action: z.enum(['issue', 'void']),
})

export const paymentRecordSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: moneyInput,
  method: z.enum(['manual', 'bank_transfer', 'card', 'cash', 'other']),
  reference: z.string().trim().max(120).nullish(),
  notes: z.string().trim().max(300).nullish(),
})

export const planUpsertSchema = z.object({
  planId: z.string().uuid().nullish(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/, 'Lowercase letters, digits, - or _.'),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).nullish(),
  priceMonthly: moneyInput,
  priceYearly: moneyInput.nullish(),
  currency: z.string().trim().length(3).default('USD'),
  trialDays: z.number().int().min(0).max(365).default(0),
  isDefault: z.boolean().default(false),
  isPublic: z.boolean().default(true),
  badge: z.string().trim().max(30).nullish(),
  displayOrder: z.number().int().min(0).max(999).default(0),
})

export type PlanUpsertInput = z.infer<typeof planUpsertSchema>

export const planFeaturesSetSchema = z.object({
  planId: z.string().uuid(),
  features: z
    .array(
      z.object({
        code: z.string().trim().min(1).max(80),
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(300).nullish(),
        isIncluded: z.boolean().default(true),
        limitValue: z.number().int().min(0).nullable(),
      }),
    )
    .max(60),
})

export const planModulesSetSchema = z.object({
  planId: z.string().uuid(),
  moduleCodes: z.array(z.string().trim().min(1).max(60)).max(60),
})

export const planCloneSchema = z.object({
  planId: z.string().uuid(),
  code: planUpsertSchema.shape.code,
  name: z.string().trim().min(2).max(80),
})

export const planArchiveSchema = z.object({
  planId: z.string().uuid(),
  archive: z.boolean(),
})

export const marketplaceModuleUpdateSchema = z.object({
  platModuleId: z.string().uuid(),
  status: z.enum(['active', 'beta', 'coming_soon', 'deprecated']).optional(),
  tier: z.enum(['standard', 'premium']).optional(),
  isMandatory: z.boolean().optional(),
  isGloballyEnabled: z.boolean().optional(),
  description: z.string().trim().max(400).nullish(),
  sortOrder: z.number().int().min(0).max(999).optional(),
})

export const tenantModuleSetSchema = z.object({
  tenantId: z.string().uuid(),
  platModuleId: z.string().uuid(),
  state: z.enum(['enabled', 'disabled', 'trial']),
  trialEndsAt: z.coerce.date().nullish(),
  scheduledEnableAt: z.coerce.date().nullish(),
  scheduledDisableAt: z.coerce.date().nullish(),
  note: z.string().trim().max(300).nullish(),
})

export const marketplaceTenantStatesSchema = z.object({
  platModuleId: z.string().uuid(),
  search: z.string().trim().max(120).optional(),
})

// --- Phase 3: platform users / settings / feature flags -------------------

export const PLATFORM_ASSIGNABLE_ROLE_CODES = [
  'platform:owner',
  'platform:admin',
  'platform:security',
  'platform:operations',
  'platform:billing',
  'platform:sales',
  'platform:support',
  'platform:developer',
  'platform:read_only',
] as const

export const platUserCreateSchema = z.object({
  email: z.string().trim().email(),
  firstName: z.string().trim().max(60).nullish(),
  lastName: z.string().trim().max(60).nullish(),
  roleCode: z.enum(PLATFORM_ASSIGNABLE_ROLE_CODES),
  notes: z.string().trim().max(500).nullish(),
})

export type PlatUserCreateInput = z.infer<typeof platUserCreateSchema>

export const platUserUpdateSchema = z.object({
  platUserId: z.string().uuid(),
  roleCode: z.enum(PLATFORM_ASSIGNABLE_ROLE_CODES).optional(),
  status: z.enum(['active', 'suspended', 'disabled']).optional(),
  notes: z.string().trim().max(500).nullish(),
})

export const platUserActionSchema = z.object({
  platUserId: z.string().uuid(),
  action: z.enum(['reset_password', 'force_logout', 'delete']),
})

export const platUserOverrideSchema = z.object({
  platUserId: z.string().uuid(),
  permissionCode: z
    .string()
    .trim()
    .regex(/^platform\.[a-z_]+$/, 'Platform permission codes only.'),
  isAllowed: z.boolean().nullable(),
})

export const settingUpdateSchema = z.object({
  groupKey: z.string().trim().min(1).max(60),
  key: z.string().trim().min(1).max(80),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
})

export type SettingUpdateInput = z.infer<typeof settingUpdateSchema>

export const flagUpsertSchema = z.object({
  flagId: z.string().uuid().nullish(),
  key: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/, 'Lowercase key, e.g. billing.new-invoices'),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullish(),
  isEnabled: z.boolean().default(false),
  rolloutPercentage: z.number().int().min(0).max(100).default(100),
  environment: z
    .enum(['all', 'production', 'staging', 'development'])
    .default('all'),
  minVersion: z.string().trim().max(30).nullish(),
  scheduledEnableAt: z.coerce.date().nullish(),
  scheduledDisableAt: z.coerce.date().nullish(),
})

export type FlagUpsertInput = z.infer<typeof flagUpsertSchema>

export const flagAssignmentsSchema = z.object({
  flagId: z.string().uuid(),
  assignments: z
    .array(
      z.object({
        scopeType: z.enum(['tenant', 'plan', 'country']),
        scopeValue: z.string().trim().min(1).max(120),
        isEnabled: z.boolean(),
      }),
    )
    .max(200),
})

export const flagDeleteSchema = z.object({
  flagId: z.string().uuid(),
})

// --- Phase 4: support / inquiries / notifications -------------------------

export const ticketListSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z
    .enum([
      'all',
      'open',
      'in_progress',
      'pending_customer',
      'escalated',
      'resolved',
      'closed',
    ])
    .optional(),
  priority: z.enum(['all', 'low', 'medium', 'high', 'urgent']).optional(),
  assignedPlatUserId: z.string().uuid().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export type TicketListInput = z.infer<typeof ticketListSchema>

export const ticketCreateSchema = z.object({
  tenantId: z.string().uuid().nullish(),
  requesterEmail: z.string().trim().email().nullish(),
  requesterName: z.string().trim().max(120).nullish(),
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(3).max(5000),
  type: z
    .enum(['question', 'incident', 'problem', 'feature_request', 'billing'])
    .default('question'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
})

export type TicketCreateInput = z.infer<typeof ticketCreateSchema>

export const ticketIdSchema = z.object({
  ticketId: z.string().uuid(),
})

export const ticketReplySchema = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(1).max(10000),
  isInternal: z.boolean().default(false),
})

export const ticketUpdateSchema = z.object({
  ticketId: z.string().uuid(),
  status: z
    .enum([
      'open',
      'in_progress',
      'pending_customer',
      'escalated',
      'resolved',
      'closed',
    ])
    .optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assignedPlatUserId: z.string().uuid().nullish(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
})

export const kbArticleUpsertSchema = z.object({
  articleId: z.string().uuid().nullish(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, digits, dashes.'),
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(3).max(50000),
  category: z.string().trim().max(80).nullish(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
})

export const inquiryListSchema = z.object({
  search: z.string().trim().max(120).optional(),
  type: z
    .enum([
      'all',
      'sales',
      'demo',
      'support',
      'feature_request',
      'partnership',
      'contact',
      'reseller',
      'consultation',
    ])
    .optional(),
  status: z
    .enum(['all', 'new', 'in_review', 'qualified', 'converted', 'closed', 'spam'])
    .optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export type InquiryListInput = z.infer<typeof inquiryListSchema>

export const inquiryCreateSchema = z.object({
  type: z.enum([
    'sales',
    'demo',
    'support',
    'feature_request',
    'partnership',
    'contact',
    'reseller',
    'consultation',
  ]),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().max(40).nullish(),
  company: z.string().trim().max(120).nullish(),
  country: z.string().trim().max(80).nullish(),
  subject: z.string().trim().max(200).nullish(),
  message: z.string().trim().min(3).max(5000),
  source: z.string().trim().max(80).nullish(),
})

export const inquiryUpdateSchema = z.object({
  inquiryId: z.string().uuid(),
  status: z
    .enum(['new', 'in_review', 'qualified', 'converted', 'closed', 'spam'])
    .optional(),
  assignedPlatUserId: z.string().uuid().nullish(),
  notes: z.string().trim().max(2000).nullish(),
})

export const inquiryConvertSchema = z.object({
  inquiryId: z.string().uuid(),
  target: z.enum(['tenant', 'support_ticket']),
})

export const campaignUpsertSchema = z.object({
  campaignId: z.string().uuid().nullish(),
  name: z.string().trim().min(2).max(120),
  channel: z
    .enum(['email', 'sms', 'push', 'whatsapp', 'in_app', 'webhook'])
    .default('in_app'),
  subject: z.string().trim().max(200).nullish(),
  body: z.string().trim().min(1).max(10000),
  audienceType: z
    .enum(['all_tenants', 'plan', 'tenant_list', 'platform_users'])
    .default('all_tenants'),
  audiencePlanCode: z.string().trim().max(60).nullish(),
  audienceTenantIds: z.array(z.string().uuid()).max(200).nullish(),
  scheduledAt: z.coerce.date().nullish(),
})

export type CampaignUpsertInput = z.infer<typeof campaignUpsertSchema>

export const campaignActionSchema = z.object({
  campaignId: z.string().uuid(),
  action: z.enum(['send', 'cancel']),
})

// --- Phase 5: monitoring / reports / security -----------------------------

export const loginEventListSchema = z.object({
  search: z.string().trim().max(120).optional(),
  eventType: z
    .enum(['all', 'sign_in', 'sign_out', 'failed', 'password_reset', 'forced_logout'])
    .optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export const recordLoginEventSchema = z.object({
  eventType: z.enum(['sign_in', 'sign_out']),
  userAgent: z.string().trim().max(400).nullish(),
})

export const ipRuleCreateSchema = z.object({
  type: z.enum(['allow', 'block']),
  cidr: z
    .string()
    .trim()
    .regex(
      /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/,
      'Enter an IPv4 address or CIDR range (e.g. 203.0.113.0/24).',
    ),
  reason: z.string().trim().max(300).nullish(),
  expiresAt: z.coerce.date().nullish(),
})

export const ipRuleDeleteSchema = z.object({
  ruleId: z.string().uuid(),
})

export const apiKeyCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  scopes: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  expiresInDays: z.number().int().min(1).max(3650).nullish(),
})

export const apiKeyRevokeSchema = z.object({
  apiKeyId: z.string().uuid(),
})

export const securityEventListSchema = z.object({
  severity: z.enum(['all', 'info', 'warning', 'critical']).optional(),
  includeResolved: z.boolean().default(false),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export const securityEventResolveSchema = z.object({
  eventId: z.string().uuid(),
})

export const auditLogListSchema = z.object({
  search: z.string().trim().max(120).optional(),
  actionPrefix: z.string().trim().max(60).optional(),
  entityType: z.string().trim().max(60).optional(),
  tenantId: z.string().uuid().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(50),
})

export type AuditLogListInput = z.infer<typeof auditLogListSchema>

export const reportRangeSchema = z.object({
  months: z.number().int().min(3).max(24).default(12),
})

export const impersonationStartSchema = z.object({
  tenantId: z.string().uuid(),
  reason: z.string().trim().max(300).nullish(),
})

export const impersonationEndSchema = z.object({
  tenantId: z.string().uuid().nullish(),
})
