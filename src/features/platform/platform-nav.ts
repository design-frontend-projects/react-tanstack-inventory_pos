import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  Bell,
  Building2,
  CreditCard,
  FileBarChart,
  Flag,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  MapPinned,
  Package,
  ScrollText,
  Settings,
  ShieldAlert,
  Tags,
  Users,
} from 'lucide-react'

// Static navigation catalog for the Platform Administration shell. Unlike the
// tenant sidebar (DB-driven per tenant), platform nav is code-defined and
// filtered client-side against `context.platform.permissions` — platform
// screens never appear in tenant navigation tables.

export type PlatformNavItem = {
  id: string
  to: string
  icon: LucideIcon
  titleKey: string
  fallbackTitle: string
  permissions: Array<string>
}

export type PlatformNavSection = {
  id: string
  titleKey: string
  fallbackTitle: string
  items: Array<PlatformNavItem>
}

export const platformDashboardNavItem: PlatformNavItem = {
  id: 'platform-dashboard',
  to: '/platform/dashboard',
  icon: LayoutDashboard,
  titleKey: 'nav.platformDashboard',
  fallbackTitle: 'Platform Dashboard',
  permissions: ['platform.dashboard_view'],
}

export const platformNavSections: Array<PlatformNavSection> = [
  {
    id: 'platform-customers',
    titleKey: 'nav.platformCustomers',
    fallbackTitle: 'Customers',
    items: [
      {
        id: 'platform-tenants',
        to: '/platform/tenants',
        icon: Building2,
        titleKey: 'nav.platformTenants',
        fallbackTitle: 'Tenant Management',
        permissions: ['platform.tenant_view'],
      },
      {
        id: 'platform-subscriptions',
        to: '/platform/subscriptions',
        icon: CreditCard,
        titleKey: 'nav.platformSubscriptions',
        fallbackTitle: 'Subscriptions',
        permissions: ['platform.subscription_view'],
      },
      {
        id: 'platform-plans',
        to: '/platform/plans',
        icon: Tags,
        titleKey: 'nav.platformPlans',
        fallbackTitle: 'Subscription Plans',
        permissions: ['platform.plan_view'],
      },
      {
        id: 'platform-marketplace',
        to: '/platform/marketplace',
        icon: Package,
        titleKey: 'nav.platformMarketplace',
        fallbackTitle: 'Module Marketplace',
        permissions: ['platform.module_view'],
      },
    ],
  },
  {
    id: 'platform-engagement',
    titleKey: 'nav.platformEngagement',
    fallbackTitle: 'Engagement',
    items: [
      {
        id: 'platform-support',
        to: '/platform/support',
        icon: LifeBuoy,
        titleKey: 'nav.platformSupport',
        fallbackTitle: 'Support Center',
        permissions: ['platform.support_view'],
      },
      {
        id: 'platform-inquiries',
        to: '/platform/inquiries',
        icon: Inbox,
        titleKey: 'nav.platformInquiries',
        fallbackTitle: 'Inquiry Center',
        permissions: ['platform.inquiry_view'],
      },
      {
        id: 'platform-notifications',
        to: '/platform/notifications',
        icon: Bell,
        titleKey: 'nav.platformNotifications',
        fallbackTitle: 'Notifications',
        permissions: ['platform.notification_view'],
      },
    ],
  },
  {
    id: 'platform-administration',
    titleKey: 'nav.platformAdministration',
    fallbackTitle: 'Administration',
    items: [
      {
        id: 'platform-users',
        to: '/platform/users',
        icon: Users,
        titleKey: 'nav.platformUsers',
        fallbackTitle: 'Platform Users',
        permissions: ['platform.user_view'],
      },
      {
        id: 'platform-settings',
        to: '/platform/settings',
        icon: Settings,
        titleKey: 'nav.platformSettings',
        fallbackTitle: 'Global Settings',
        permissions: ['platform.settings_view'],
      },
      {
        id: 'platform-feature-flags',
        to: '/platform/feature-flags',
        icon: Flag,
        titleKey: 'nav.platformFeatureFlags',
        fallbackTitle: 'Feature Flags',
        permissions: ['platform.flag_view'],
      },
    ],
  },
  {
    id: 'platform-reference',
    titleKey: 'nav.platformReference',
    fallbackTitle: 'Reference Data',
    items: [
      {
        id: 'platform-lookups',
        to: '/platform/lookups',
        icon: Tags,
        titleKey: 'nav.platformLookups',
        fallbackTitle: 'Lookup Catalog',
        permissions: ['platform.lookup_view'],
      },
      {
        id: 'platform-geography',
        to: '/platform/geography',
        icon: MapPinned,
        titleKey: 'nav.platformGeography',
        fallbackTitle: 'Geography & Currency',
        permissions: ['platform.geo_view'],
      },
    ],
  },
  {
    id: 'platform-insight',
    titleKey: 'nav.platformInsight',
    fallbackTitle: 'Insight & Security',
    items: [
      {
        id: 'platform-monitoring',
        to: '/platform/monitoring',
        icon: Activity,
        titleKey: 'nav.platformMonitoring',
        fallbackTitle: 'Monitoring',
        permissions: ['platform.monitoring_view'],
      },
      {
        id: 'platform-reports',
        to: '/platform/reports',
        icon: FileBarChart,
        titleKey: 'nav.platformReports',
        fallbackTitle: 'Reports',
        permissions: ['platform.report_view'],
      },
      {
        id: 'platform-security',
        to: '/platform/security',
        icon: ShieldAlert,
        titleKey: 'nav.platformSecurity',
        fallbackTitle: 'Security',
        permissions: ['platform.security_view'],
      },
      {
        id: 'platform-audit-logs',
        to: '/platform/audit-logs',
        icon: ScrollText,
        titleKey: 'nav.platformAuditLogs',
        fallbackTitle: 'Audit Logs',
        permissions: ['platform.audit_view'],
      },
    ],
  },
]

export function isPlatformPathActive(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`)
}

export function findActivePlatformNavItem(pathname: string) {
  if (isPlatformPathActive(pathname, platformDashboardNavItem.to)) {
    return { section: null, item: platformDashboardNavItem }
  }

  for (const section of platformNavSections) {
    for (const item of section.items) {
      if (isPlatformPathActive(pathname, item.to)) {
        return { section, item }
      }
    }
  }

  return { section: null, item: null }
}
