// Plain-data bootstrap catalog for the Platform Administration tier
// (marketplace module registry, workspace limit definitions, global setting
// definitions, and notification templates). Intentionally free of React or
// Lucide imports so it is safe to import from the `tsx prisma/seed.ts` runner.
// Marketplace `code` values match the tenant `Module.code` registry where a
// module already exists so enable/disable can sync into `TenantModule` rows.

export type PlatModuleStatusCode =
  | 'active'
  | 'beta'
  | 'coming_soon'
  | 'deprecated'

export type PlatModuleTierCode = 'standard' | 'premium'

export type PlatformModuleDefinition = {
  code: string
  name: string
  nameAr: string | null
  description: string
  category: string
  icon: string
  status: PlatModuleStatusCode
  tier: PlatModuleTierCode
  isMandatory: boolean
  sortOrder: number
}

export const PLATFORM_MODULE_DEFINITIONS: ReadonlyArray<PlatformModuleDefinition> =
  [
    {
      code: 'overview',
      name: 'Overview & Dashboards',
      nameAr: 'لوحات المعلومات',
      description: 'Workspace dashboards and cross-module overview.',
      category: 'Core',
      icon: 'LayoutDashboard',
      status: 'active',
      tier: 'standard',
      isMandatory: true,
      sortOrder: 0,
    },
    {
      code: 'system_admin',
      name: 'System Administration',
      nameAr: 'إدارة النظام',
      description: 'Tenant settings, users, roles, and permissions.',
      category: 'Core',
      icon: 'ShieldCheck',
      status: 'active',
      tier: 'standard',
      isMandatory: true,
      sortOrder: 1,
    },
    {
      code: 'inventory',
      name: 'Inventory',
      nameAr: 'المخزون',
      description: 'Catalog, stock, warehouses, transfers, and counts.',
      category: 'Operations',
      icon: 'Boxes',
      status: 'active',
      tier: 'standard',
      isMandatory: false,
      sortOrder: 10,
    },
    {
      code: 'purchase',
      name: 'Purchasing',
      nameAr: 'المشتريات',
      description:
        'Suppliers, RFQs, purchase orders, invoices, and landed cost.',
      category: 'Operations',
      icon: 'ShoppingCart',
      status: 'active',
      tier: 'standard',
      isMandatory: false,
      sortOrder: 11,
    },
    {
      code: 'pos',
      name: 'Point of Sale',
      nameAr: 'نقاط البيع',
      description: 'POS terminals, sessions, and cashier workflows.',
      category: 'Sales',
      icon: 'Store',
      status: 'active',
      tier: 'standard',
      isMandatory: false,
      sortOrder: 12,
    },
    {
      code: 'restaurant',
      name: 'Restaurant',
      nameAr: 'المطاعم',
      description:
        'Floor, menu, kitchen, reservations, delivery, and promotions.',
      category: 'Verticals',
      icon: 'UtensilsCrossed',
      status: 'active',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 13,
    },
    {
      code: 'crm',
      name: 'CRM',
      nameAr: 'إدارة العملاء',
      description: 'Customer 360, loyalty, segments, and analytics.',
      category: 'Sales',
      icon: 'HeartHandshake',
      status: 'active',
      tier: 'standard',
      isMandatory: false,
      sortOrder: 14,
    },
    {
      code: 'finance',
      name: 'Financial Management',
      nameAr: 'الإدارة المالية',
      description: 'General ledger, journals, fiscal calendar, and reporting.',
      category: 'Finance',
      icon: 'Landmark',
      status: 'active',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 15,
    },
    {
      code: 'hr',
      name: 'Human Resources',
      nameAr: 'الموارد البشرية',
      description: 'Organization, employees, time, leave, and payroll.',
      category: 'People',
      icon: 'Users',
      status: 'active',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 16,
    },
    {
      code: 'manufacturing',
      name: 'Manufacturing',
      nameAr: 'التصنيع',
      description: 'Bills of materials and production orders.',
      category: 'Operations',
      icon: 'Factory',
      status: 'beta',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 20,
    },
    {
      code: 'projects',
      name: 'Projects',
      nameAr: 'المشاريع',
      description: 'Project planning, tasks, and billing.',
      category: 'Operations',
      icon: 'KanbanSquare',
      status: 'coming_soon',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 21,
    },
    {
      code: 'workflow',
      name: 'Workflow Automation',
      nameAr: 'سير العمل',
      description: 'Approval chains and business-process automation.',
      category: 'Platform',
      icon: 'Workflow',
      status: 'coming_soon',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 22,
    },
    {
      code: 'notifications',
      name: 'Notifications',
      nameAr: 'الإشعارات',
      description: 'In-app, email, and push notification center.',
      category: 'Platform',
      icon: 'Bell',
      status: 'coming_soon',
      tier: 'standard',
      isMandatory: false,
      sortOrder: 23,
    },
    {
      code: 'assets',
      name: 'Asset Management',
      nameAr: 'الأصول',
      description: 'Fixed assets, depreciation, and maintenance.',
      category: 'Finance',
      icon: 'Warehouse',
      status: 'coming_soon',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 24,
    },
    {
      code: 'fleet',
      name: 'Fleet',
      nameAr: 'الأسطول',
      description: 'Vehicles, drivers, and route management.',
      category: 'Verticals',
      icon: 'Truck',
      status: 'coming_soon',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 25,
    },
    {
      code: 'clinic',
      name: 'Clinic',
      nameAr: 'العيادات',
      description: 'Appointments, patients, and clinical billing.',
      category: 'Verticals',
      icon: 'Stethoscope',
      status: 'coming_soon',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 26,
    },
    {
      code: 'hotel',
      name: 'Hotel',
      nameAr: 'الفنادق',
      description: 'Rooms, rates, and front-desk operations.',
      category: 'Verticals',
      icon: 'Hotel',
      status: 'coming_soon',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 27,
    },
    {
      code: 'reservations',
      name: 'Reservations',
      nameAr: 'الحجوزات',
      description: 'Bookings and reservation calendars.',
      category: 'Verticals',
      icon: 'CalendarClock',
      status: 'coming_soon',
      tier: 'standard',
      isMandatory: false,
      sortOrder: 28,
    },
    {
      code: 'ai',
      name: 'AI Assistant',
      nameAr: 'الذكاء الاصطناعي',
      description: 'AI copilots, insights, and automation credits.',
      category: 'Platform',
      icon: 'Sparkles',
      status: 'coming_soon',
      tier: 'premium',
      isMandatory: false,
      sortOrder: 29,
    },
    {
      code: 'documents',
      name: 'Documents',
      nameAr: 'المستندات',
      description: 'Document storage, templates, and e-signatures.',
      category: 'Platform',
      icon: 'FileText',
      status: 'coming_soon',
      tier: 'standard',
      isMandatory: false,
      sortOrder: 30,
    },
  ]

export type PlatformLimitDefinition = {
  code: string
  name: string
  description: string
  unit: string
}

// Workspace limit registry. Plan-level values live as
// `OwnerSubscriptionPlanFeature` rows using these codes; per-tenant values live
// in `plat_tenant_limit_overrides`. `null` / missing means unlimited.
export const PLATFORM_LIMIT_DEFINITIONS: ReadonlyArray<PlatformLimitDefinition> =
  [
    {
      code: 'limit.max_users',
      name: 'Max Users',
      description: 'Maximum active members in the workspace.',
      unit: 'users',
    },
    {
      code: 'limit.max_branches',
      name: 'Max Branches',
      description: 'Maximum branches / outlets.',
      unit: 'branches',
    },
    {
      code: 'limit.max_warehouses',
      name: 'Max Warehouses',
      description: 'Maximum warehouses.',
      unit: 'warehouses',
    },
    {
      code: 'limit.max_products',
      name: 'Max Products',
      description: 'Maximum products in the catalog.',
      unit: 'products',
    },
    {
      code: 'limit.max_employees',
      name: 'Max Employees',
      description: 'Maximum HR employee records.',
      unit: 'employees',
    },
    {
      code: 'limit.max_orders_per_month',
      name: 'Max Orders / Month',
      description: 'Maximum sales + restaurant orders per month.',
      unit: 'orders',
    },
    {
      code: 'limit.storage_quota_mb',
      name: 'Storage Quota',
      description: 'File and document storage quota.',
      unit: 'MB',
    },
    {
      code: 'limit.api_calls_per_day',
      name: 'API Calls / Day',
      description: 'Public API request quota per day.',
      unit: 'calls',
    },
    {
      code: 'limit.ai_credits_per_month',
      name: 'AI Credits / Month',
      description: 'AI assistant credits per month.',
      unit: 'credits',
    },
  ]

export type PlatSettingValueTypeCode =
  | 'string'
  | 'number'
  | 'boolean'
  | 'json'
  | 'secret'

export type PlatformSettingDefinition = {
  groupKey: string
  key: string
  description: string
  valueType: PlatSettingValueTypeCode
  defaultValue: string | number | boolean | null | Record<string, unknown>
  isSecret: boolean
}

export type PlatformSettingGroupDefinition = {
  key: string
  name: string
  description: string
  icon: string
}

export const PLATFORM_SETTING_GROUPS: ReadonlyArray<PlatformSettingGroupDefinition> =
  [
    {
      key: 'general',
      name: 'General',
      description: 'Platform identity and defaults.',
      icon: 'Settings',
    },
    {
      key: 'localization',
      name: 'Localization',
      description: 'Languages, time zones, and formats.',
      icon: 'Globe',
    },
    {
      key: 'appearance',
      name: 'Appearance',
      description: 'Theme and layout defaults.',
      icon: 'Palette',
    },
    {
      key: 'branding',
      name: 'Branding',
      description: 'Logos, colors, and white-label options.',
      icon: 'Brush',
    },
    {
      key: 'authentication',
      name: 'Authentication',
      description: 'Sign-in, MFA, and session policies.',
      icon: 'KeyRound',
    },
    {
      key: 'security',
      name: 'Security',
      description: 'IP policies, rate limits, and hardening.',
      icon: 'ShieldAlert',
    },
    {
      key: 'email',
      name: 'Email',
      description: 'SMTP / transactional email provider.',
      icon: 'Mail',
    },
    {
      key: 'sms',
      name: 'SMS',
      description: 'SMS gateway configuration.',
      icon: 'MessageSquare',
    },
    {
      key: 'whatsapp',
      name: 'WhatsApp',
      description: 'WhatsApp Business API configuration.',
      icon: 'MessageCircle',
    },
    {
      key: 'push',
      name: 'Push Notifications',
      description: 'Mobile / web push provider.',
      icon: 'BellRing',
    },
    {
      key: 'payments',
      name: 'Payments',
      description: 'Payment gateway configuration.',
      icon: 'CreditCard',
    },
    {
      key: 'maps',
      name: 'Maps',
      description: 'Maps and geocoding provider.',
      icon: 'Map',
    },
    {
      key: 'storage',
      name: 'Storage',
      description: 'Object storage and upload policies.',
      icon: 'HardDrive',
    },
    {
      key: 'ai',
      name: 'AI Providers',
      description: 'AI model providers and credit policy.',
      icon: 'Sparkles',
    },
    {
      key: 'logging',
      name: 'Logging',
      description: 'Log levels and retention.',
      icon: 'ScrollText',
    },
    {
      key: 'monitoring',
      name: 'Monitoring',
      description: 'Health checks and alert thresholds.',
      icon: 'Activity',
    },
    {
      key: 'api',
      name: 'API',
      description: 'Public API policies and rate limits.',
      icon: 'Braces',
    },
    {
      key: 'backups',
      name: 'Backups',
      description: 'Backup schedule and retention.',
      icon: 'DatabaseBackup',
    },
    {
      key: 'maintenance',
      name: 'Maintenance',
      description: 'Maintenance mode and announcements.',
      icon: 'Wrench',
    },
    {
      key: 'integrations',
      name: 'Integrations',
      description: 'Third-party integrations and webhooks.',
      icon: 'Plug',
    },
  ]

export const PLATFORM_SETTING_DEFINITIONS: ReadonlyArray<PlatformSettingDefinition> =
  [
    {
      groupKey: 'general',
      key: 'platform_name',
      description: 'Display name of the SaaS platform.',
      valueType: 'string',
      defaultValue: 'Tanstack ERP Cloud',
      isSecret: false,
    },
    {
      groupKey: 'general',
      key: 'support_email',
      description: 'Public support contact email.',
      valueType: 'string',
      defaultValue: 'support@example.com',
      isSecret: false,
    },
    {
      groupKey: 'general',
      key: 'default_trial_days',
      description: 'Trial length for new tenants when the plan has no trial.',
      valueType: 'number',
      defaultValue: 14,
      isSecret: false,
    },
    {
      groupKey: 'general',
      key: 'allow_self_signup',
      description: 'Allow public tenant self-registration.',
      valueType: 'boolean',
      defaultValue: true,
      isSecret: false,
    },
    {
      groupKey: 'localization',
      key: 'default_locale',
      description: 'Default locale for new tenants.',
      valueType: 'string',
      defaultValue: 'en',
      isSecret: false,
    },
    {
      groupKey: 'localization',
      key: 'default_timezone',
      description: 'Default timezone for new tenants.',
      valueType: 'string',
      defaultValue: 'UTC',
      isSecret: false,
    },
    {
      groupKey: 'localization',
      key: 'default_currency',
      description: 'Default currency for new tenants.',
      valueType: 'string',
      defaultValue: 'USD',
      isSecret: false,
    },
    {
      groupKey: 'appearance',
      key: 'default_theme',
      description: 'Default theme mode (light / dark / system).',
      valueType: 'string',
      defaultValue: 'system',
      isSecret: false,
    },
    {
      groupKey: 'branding',
      key: 'logo_url',
      description: 'Platform logo URL.',
      valueType: 'string',
      defaultValue: null,
      isSecret: false,
    },
    {
      groupKey: 'branding',
      key: 'primary_color',
      description: 'Primary brand color (hex).',
      valueType: 'string',
      defaultValue: '#e60023',
      isSecret: false,
    },
    {
      groupKey: 'authentication',
      key: 'session_max_hours',
      description: 'Maximum session lifetime in hours.',
      valueType: 'number',
      defaultValue: 24,
      isSecret: false,
    },
    {
      groupKey: 'authentication',
      key: 'require_mfa_for_platform_staff',
      description: 'Require MFA for platform staff accounts.',
      valueType: 'boolean',
      defaultValue: false,
      isSecret: false,
    },
    {
      groupKey: 'authentication',
      key: 'password_min_length',
      description: 'Minimum password length for invited users.',
      valueType: 'number',
      defaultValue: 8,
      isSecret: false,
    },
    {
      groupKey: 'security',
      key: 'enforce_ip_rules',
      description: 'Enforce the IP allow/block rules on platform sign-in.',
      valueType: 'boolean',
      defaultValue: false,
      isSecret: false,
    },
    {
      groupKey: 'security',
      key: 'impersonation_max_minutes',
      description: 'Maximum duration of a tenant impersonation session.',
      valueType: 'number',
      defaultValue: 60,
      isSecret: false,
    },
    {
      groupKey: 'security',
      key: 'audit_retention_days',
      description: 'Days to retain audit log entries.',
      valueType: 'number',
      defaultValue: 365,
      isSecret: false,
    },
    {
      groupKey: 'email',
      key: 'provider',
      description: 'Email provider (none / smtp / resend / ses).',
      valueType: 'string',
      defaultValue: 'none',
      isSecret: false,
    },
    {
      groupKey: 'email',
      key: 'from_address',
      description: 'Default From address for outbound email.',
      valueType: 'string',
      defaultValue: 'no-reply@example.com',
      isSecret: false,
    },
    {
      groupKey: 'email',
      key: 'api_key',
      description: 'Email provider API key.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
    {
      groupKey: 'sms',
      key: 'provider',
      description: 'SMS provider (none / twilio / vonage).',
      valueType: 'string',
      defaultValue: 'none',
      isSecret: false,
    },
    {
      groupKey: 'sms',
      key: 'api_key',
      description: 'SMS provider API key.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
    {
      groupKey: 'whatsapp',
      key: 'provider',
      description: 'WhatsApp provider (none / meta_cloud / twilio).',
      valueType: 'string',
      defaultValue: 'none',
      isSecret: false,
    },
    {
      groupKey: 'whatsapp',
      key: 'api_key',
      description: 'WhatsApp provider API key.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
    {
      groupKey: 'push',
      key: 'provider',
      description: 'Push provider (none / onesignal / fcm).',
      valueType: 'string',
      defaultValue: 'none',
      isSecret: false,
    },
    {
      groupKey: 'push',
      key: 'api_key',
      description: 'Push provider API key.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
    {
      groupKey: 'payments',
      key: 'provider',
      description: 'Payment gateway (none / stripe / paymob / tap).',
      valueType: 'string',
      defaultValue: 'none',
      isSecret: false,
    },
    {
      groupKey: 'payments',
      key: 'secret_key',
      description: 'Payment gateway secret key.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
    {
      groupKey: 'maps',
      key: 'provider',
      description: 'Maps provider (none / google / mapbox).',
      valueType: 'string',
      defaultValue: 'none',
      isSecret: false,
    },
    {
      groupKey: 'maps',
      key: 'api_key',
      description: 'Maps provider API key.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
    {
      groupKey: 'storage',
      key: 'max_upload_mb',
      description: 'Maximum single upload size in MB.',
      valueType: 'number',
      defaultValue: 25,
      isSecret: false,
    },
    {
      groupKey: 'storage',
      key: 'default_tenant_quota_mb',
      description: 'Default tenant storage quota in MB.',
      valueType: 'number',
      defaultValue: 1024,
      isSecret: false,
    },
    {
      groupKey: 'ai',
      key: 'provider',
      description: 'AI provider (none / anthropic / openai).',
      valueType: 'string',
      defaultValue: 'none',
      isSecret: false,
    },
    {
      groupKey: 'ai',
      key: 'api_key',
      description: 'AI provider API key.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
    {
      groupKey: 'ai',
      key: 'default_monthly_credits',
      description: 'Default AI credits per tenant per month.',
      valueType: 'number',
      defaultValue: 100,
      isSecret: false,
    },
    {
      groupKey: 'logging',
      key: 'level',
      description: 'Minimum log level (debug / info / warn / error).',
      valueType: 'string',
      defaultValue: 'info',
      isSecret: false,
    },
    {
      groupKey: 'logging',
      key: 'retention_days',
      description: 'Days to retain application logs.',
      valueType: 'number',
      defaultValue: 30,
      isSecret: false,
    },
    {
      groupKey: 'monitoring',
      key: 'alert_email',
      description: 'Email address for monitoring alerts.',
      valueType: 'string',
      defaultValue: null,
      isSecret: false,
    },
    {
      groupKey: 'monitoring',
      key: 'error_rate_alert_threshold',
      description: 'Errors per minute that trigger an alert.',
      valueType: 'number',
      defaultValue: 25,
      isSecret: false,
    },
    {
      groupKey: 'api',
      key: 'public_api_enabled',
      description: 'Enable the public REST API.',
      valueType: 'boolean',
      defaultValue: false,
      isSecret: false,
    },
    {
      groupKey: 'api',
      key: 'default_rate_limit_per_minute',
      description: 'Default API rate limit per key per minute.',
      valueType: 'number',
      defaultValue: 120,
      isSecret: false,
    },
    {
      groupKey: 'backups',
      key: 'enabled',
      description: 'Enable scheduled database backups.',
      valueType: 'boolean',
      defaultValue: true,
      isSecret: false,
    },
    {
      groupKey: 'backups',
      key: 'retention_days',
      description: 'Days to retain backups.',
      valueType: 'number',
      defaultValue: 30,
      isSecret: false,
    },
    {
      groupKey: 'maintenance',
      key: 'maintenance_mode',
      description: 'Put all tenant workspaces into maintenance mode.',
      valueType: 'boolean',
      defaultValue: false,
      isSecret: false,
    },
    {
      groupKey: 'maintenance',
      key: 'maintenance_message',
      description: 'Message shown to tenants during maintenance.',
      valueType: 'string',
      defaultValue: null,
      isSecret: false,
    },
    {
      groupKey: 'integrations',
      key: 'webhook_signing_secret',
      description: 'Secret used to sign outbound webhooks.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
    {
      groupKey: 'integrations',
      key: 'slack_webhook_url',
      description: 'Slack incoming-webhook for platform alerts.',
      valueType: 'secret',
      defaultValue: null,
      isSecret: true,
    },
  ]

export type PlatformNotificationTemplateDefinition = {
  key: string
  name: string
  channel: 'email' | 'sms' | 'push' | 'whatsapp' | 'in_app' | 'webhook'
  subject: string | null
  body: string
  variables: ReadonlyArray<string>
}

export const PLATFORM_NOTIFICATION_TEMPLATE_DEFINITIONS: ReadonlyArray<PlatformNotificationTemplateDefinition> =
  [
    {
      key: 'tenant.welcome',
      name: 'Tenant Welcome',
      channel: 'email',
      subject: 'Welcome to {{platform_name}}',
      body: 'Hi {{owner_name}}, your workspace {{tenant_name}} is ready.',
      variables: ['platform_name', 'owner_name', 'tenant_name'],
    },
    {
      key: 'subscription.expiring',
      name: 'Subscription Expiring',
      channel: 'email',
      subject: 'Your subscription expires on {{expires_at}}',
      body: 'The subscription for {{tenant_name}} expires on {{expires_at}}. Renew to avoid interruption.',
      variables: ['tenant_name', 'expires_at'],
    },
    {
      key: 'subscription.suspended',
      name: 'Subscription Suspended',
      channel: 'in_app',
      subject: null,
      body: 'The workspace {{tenant_name}} has been suspended: {{reason}}.',
      variables: ['tenant_name', 'reason'],
    },
    {
      key: 'support.ticket_reply',
      name: 'Support Ticket Reply',
      channel: 'in_app',
      subject: null,
      body: 'Ticket {{ticket_number}} has a new reply from {{author_name}}.',
      variables: ['ticket_number', 'author_name'],
    },
    {
      key: 'platform.announcement',
      name: 'Platform Announcement',
      channel: 'in_app',
      subject: null,
      body: '{{message}}',
      variables: ['message'],
    },
  ]
