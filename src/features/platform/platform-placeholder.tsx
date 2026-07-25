'use client'

import { Link } from '@tanstack/react-router'

import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'

// Routed placeholder for platform administration screens whose services are
// scheduled for later delivery phases. Same pattern as FinancePlaceholder so
// the sidebar reads as complete while phases land incrementally.

export interface PlatformPlaceholderContent {
  eyebrow: string
  title: string
  description: string
  plannedFeatures: Array<string>
}

export function PlatformPlaceholder({
  eyebrow,
  title,
  description,
  plannedFeatures,
}: PlatformPlaceholderContent) {
  return (
    <WorkspacePage
      variant="compact"
      eyebrow={eyebrow}
      title={title}
      description={description}
      metrics={[
        {
          label: 'Status',
          value: 'Planned',
          hint: 'Scheduled for a later delivery phase',
          tone: 'accent',
        },
        {
          label: 'Foundation',
          value: 'Live',
          hint: 'Tenants, RBAC, and data model are active',
          tone: 'red',
        },
        {
          label: 'Data model',
          value: 'Ready',
          hint: 'plat_ tables already provisioned',
          tone: 'neutral',
        },
      ]}
      actions={
        <Button asChild variant="outline">
          <Link to="/platform/dashboard">Back to platform dashboard</Link>
        </Button>
      }
    >
      <WorkspacePanel
        eyebrow="Coming soon"
        title="This workspace is being activated"
        description="The platform foundation — tenant management, RBAC, subscriptions data model, and audit trail — is live now. This surface unlocks once its services are switched on."
      >
        <WorkspaceEmptyState
          title="Planned capabilities"
          description="When activated, this screen will provide the tooling below — wired to the same guards, audit logging, and design system as the rest of Platform Administration."
        >
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {plannedFeatures.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm"
              >
                <span
                  aria-hidden
                  className="mt-1 size-1.5 shrink-0 rounded-full bg-primary"
                />
                <span className="text-muted-foreground">{feature}</span>
              </li>
            ))}
          </ul>
        </WorkspaceEmptyState>
      </WorkspacePanel>
    </WorkspacePage>
  )
}

export const PLATFORM_PLACEHOLDERS: Record<string, PlatformPlaceholderContent> =
  {
    subscriptions: {
      eyebrow: 'Billing',
      title: 'Subscriptions',
      description:
        'Full subscription lifecycle for every tenant workspace.',
      plannedFeatures: [
        'Renew, upgrade, downgrade, and extend subscriptions',
        'Pause, resume, and cancel with reasons',
        'Invoice and payment history with refunds',
        'Subscription timeline and status transitions',
      ],
    },
    plans: {
      eyebrow: 'Billing',
      title: 'Subscription Plans',
      description: 'Plan builder with pricing, limits, and module bundles.',
      plannedFeatures: [
        'Plan builder: pricing, trial, features, and limits',
        'Module bundles per plan',
        'Plan comparison, clone, and archive',
        'AI credits, storage, API, and support tiers',
      ],
    },
    marketplace: {
      eyebrow: 'Modules',
      title: 'Module Marketplace',
      description: 'Control every ERP module globally and per tenant.',
      plannedFeatures: [
        'Enable or disable modules globally',
        'Per-tenant enablement with trials',
        'Beta, coming-soon, and deprecated statuses',
        'Scheduled activation and deactivation',
      ],
    },
    users: {
      eyebrow: 'Administration',
      title: 'Platform Users',
      description: 'Manage SaaS operator staff, roles, and sessions.',
      plannedFeatures: [
        'Staff CRUD with platform roles',
        'Permission overrides per user',
        'Password reset and forced logout',
        'Session and activity visibility',
      ],
    },
    settings: {
      eyebrow: 'Administration',
      title: 'Global Settings',
      description: 'Platform-wide configuration grouped into tabs.',
      plannedFeatures: [
        'General, localization, and branding',
        'Email, SMS, WhatsApp, and push providers',
        'Payments, maps, storage, and AI providers',
        'Backups, maintenance mode, and integrations',
      ],
    },
    'feature-flags': {
      eyebrow: 'Administration',
      title: 'Feature Flags',
      description: 'Enterprise feature rollout management.',
      plannedFeatures: [
        'Enable/disable with percentage rollout',
        'Tenant, plan, and country assignments',
        'Environment and version targeting',
        'Scheduling and audit history',
      ],
    },
    support: {
      eyebrow: 'Engagement',
      title: 'Support Center',
      description: 'Tickets, assignments, replies, and knowledge base.',
      plannedFeatures: [
        'Ticket queue with priority and status filters',
        'Replies, internal notes, and attachments',
        'Assignment and escalation flows',
        'Knowledge base articles',
      ],
    },
    inquiries: {
      eyebrow: 'Engagement',
      title: 'Inquiry Center',
      description: 'Sales, demo, and partnership inquiries.',
      plannedFeatures: [
        'Inquiry intake across all types',
        'Qualification and assignment',
        'Convert to tenant, CRM lead, or ticket',
        'Source tracking and notes',
      ],
    },
    notifications: {
      eyebrow: 'Engagement',
      title: 'Notification Center',
      description: 'Templates, campaigns, and delivery history.',
      plannedFeatures: [
        'Template management per channel',
        'Campaign builder with audiences',
        'Scheduling and delivery tracking',
        'In-app platform inbox',
      ],
    },
    monitoring: {
      eyebrow: 'Insight',
      title: 'Monitoring',
      description: 'Platform health, database, and background work.',
      plannedFeatures: [
        'Database health and latency',
        'Event outbox and queue depth',
        'Error and security event feed',
        'Traffic and usage metrics',
      ],
    },
    reports: {
      eyebrow: 'Insight',
      title: 'Reports',
      description: 'Revenue, growth, retention, and usage reporting.',
      plannedFeatures: [
        'Revenue and subscription reports',
        'Tenant growth, retention, and churn',
        'Module and storage usage',
        'CSV exports',
      ],
    },
    security: {
      eyebrow: 'Insight',
      title: 'Security',
      description: 'Login history, IP rules, API keys, and threats.',
      plannedFeatures: [
        'Login history and sessions',
        'IP restrictions and blocked IPs',
        'API keys and secrets',
        'Security events and threat detection',
      ],
    },
    'audit-logs': {
      eyebrow: 'Insight',
      title: 'Audit Logs',
      description: 'Cross-tenant and platform-level audit trail.',
      plannedFeatures: [
        'Every platform action recorded',
        'Old/new value diffs',
        'Actor, IP, and device context',
        'Filters by module, action, and entity',
      ],
    },
  }
