'use client'

import { Activity, Database, RefreshCcw, ServerOff } from 'lucide-react'
import { KpiGrid, StatCard } from '#/components/data/stat-card'
import { StatusChip } from '#/components/board/status-chip'
import {
  WorkspaceEmptyState,
  WorkspacePage,
  WorkspacePanel,
} from '#/components/layout/workspace-page'
import { Button } from '#/components/ui/button'
import { usePlatformAccess } from '#/features/platform/use-platform-access'
import { usePlatMonitoring } from '#/features/platform/use-plat-insight'

function formatBytes(value: string | null): string {
  if (!value) {
    return '—'
  }
  const bytes = Number(value)
  if (bytes > 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
  }
  return `${(bytes / 1024 / 1024).toFixed(0)} MB`
}

export function PlatformMonitoringWorkspace() {
  const { canPlatform } = usePlatformAccess()
  const monitoringQuery = usePlatMonitoring(
    canPlatform('platform.monitoring_view'),
  )
  const monitoring = monitoringQuery.data

  if (!canPlatform('platform.monitoring_view')) {
    return (
      <WorkspaceEmptyState
        title="Permission required"
        description="You do not have permission to view monitoring."
      />
    )
  }

  return (
    <WorkspacePage
      eyebrow="Insight"
      title="Monitoring"
      description="Live platform health from the systems this deployment actually runs. Unconfigured infrastructure is labeled, never simulated."
      metrics={[
        {
          label: 'Database',
          value: monitoring?.database.healthy ? 'Healthy' : 'Checking…',
          hint: `${monitoring?.database.latencyMs ?? '—'} ms latency`,
          tone: 'red',
        },
        {
          label: 'Queue backlog',
          value: String(
            (monitoring?.queues.outboxPending ?? 0) +
              (monitoring?.queues.postingQueuePending ?? 0),
          ),
          hint: 'Outbox + posting queue',
          tone: 'accent',
        },
        {
          label: 'Audit (24h)',
          value: String(monitoring?.activity.auditEventsLast24h ?? '—'),
          hint: 'Actions recorded',
          tone: 'neutral',
        },
      ]}
      actions={
        <Button
          variant="outline"
          onClick={() => monitoringQuery.refetch()}
          disabled={monitoringQuery.isFetching}
        >
          <RefreshCcw className="size-4" /> Refresh
        </Button>
      }
    >
      <WorkspacePanel
        eyebrow="Database"
        title="PostgreSQL (Supabase)"
        description="Connection health and storage measured live."
      >
        <KpiGrid columns={4}>
          <StatCard
            label="Latency"
            value={`${monitoring?.database.latencyMs ?? '—'} ms`}
            tone={
              (monitoring?.database.latencyMs ?? 0) < 150 ? 'success' : 'warning'
            }
            icon={<Database />}
            isLoading={monitoringQuery.isPending}
          />
          <StatCard
            label="Database size"
            value={formatBytes(monitoring?.database.sizeBytes ?? null)}
            isLoading={monitoringQuery.isPending}
          />
          <StatCard
            label="Connections"
            value={
              monitoring
                ? `${monitoring.database.connections ?? '—'} / ${monitoring.database.maxConnections ?? '—'}`
                : '—'
            }
            isLoading={monitoringQuery.isPending}
          />
          <StatCard
            label="Tenants / profiles"
            value={
              monitoring
                ? `${monitoring.activity.tenants} / ${monitoring.activity.profiles}`
                : '—'
            }
            isLoading={monitoringQuery.isPending}
          />
        </KpiGrid>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Background work"
        title="Queues & outbox"
        description="Pull-based event outbox and work queues drained on demand."
      >
        <KpiGrid columns={3}>
          <StatCard
            label="Event outbox pending"
            value={monitoring?.queues.outboxPending ?? '—'}
            tone={
              (monitoring?.queues.outboxPending ?? 0) > 100
                ? 'warning'
                : 'neutral'
            }
            icon={<Activity />}
            isLoading={monitoringQuery.isPending}
          />
          <StatCard
            label="Posting queue pending"
            value={monitoring?.queues.postingQueuePending ?? '—'}
            isLoading={monitoringQuery.isPending}
          />
          <StatCard
            label="Notification deliveries pending"
            value={monitoring?.queues.notificationDeliveriesPending ?? '—'}
            hint="Awaiting a delivery provider"
            isLoading={monitoringQuery.isPending}
          />
        </KpiGrid>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Infrastructure"
        title="External infrastructure"
        description="Components not present in this deployment."
      >
        <KpiGrid columns={3}>
          <StatCard
            label="Redis"
            value="Not configured"
            icon={<ServerOff />}
            hint="No cache layer deployed"
          />
          <StatCard
            label="Workers"
            value="Not configured"
            icon={<ServerOff />}
            hint="No background worker process"
          />
          <StatCard
            label="API gateway"
            value="Not configured"
            icon={<ServerOff />}
            hint="Public API disabled"
          />
        </KpiGrid>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Security"
        title="Open security issues"
        description="Unresolved warning/critical events from the security center."
      >
        {monitoring && monitoring.openSecurityIssues.length > 0 ? (
          <div className="flex flex-col gap-2">
            {monitoring.openSecurityIssues.map((issue) => (
              <div
                key={issue.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{issue.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {issue.category}
                    {issue.tenantName ? ` · ${issue.tenantName}` : ''} ·{' '}
                    {new Date(issue.createdAt).toLocaleString()}
                  </p>
                </div>
                <StatusChip
                  tone={issue.severity === 'critical' ? 'danger' : 'warning'}
                  dot
                >
                  {issue.severity}
                </StatusChip>
              </div>
            ))}
          </div>
        ) : (
          <WorkspaceEmptyState
            title="No open issues"
            description="All security events are resolved."
          />
        )}
      </WorkspacePanel>
    </WorkspacePage>
  )
}
