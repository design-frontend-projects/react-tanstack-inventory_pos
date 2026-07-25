import { prisma } from '#/server/db/client'

// Platform monitoring assembled from what this stack actually runs: Postgres
// (Supabase) and the transactional-outbox/queue tables. Infrastructure that is
// not part of the deployment (Redis, external workers) is reported as
// `configured: false` — the UI labels it instead of faking metrics.

async function measureDbLatency(): Promise<number> {
  const startedAt = performance.now()
  await prisma.$queryRaw`SELECT 1`
  return Math.round((performance.now() - startedAt) * 100) / 100
}

export async function getPlatformMonitoring() {
  const [latencyMs, dbStats, outboxDepth, postingQueue, counts, recentIssues] =
    await Promise.all([
      measureDbLatency(),
      prisma.$queryRaw<
        Array<{
          db_size: bigint
          connections: bigint
          max_connections: string
        }>
      >`SELECT pg_database_size(current_database()) AS db_size,
               (SELECT count(*) FROM pg_stat_activity) AS connections,
               current_setting('max_connections') AS max_connections`,
      // Outbox lag: events newer than every consumer cursor.
      prisma.$queryRaw<Array<{ pending: bigint }>>`
        SELECT count(*)::bigint AS pending
        FROM domain_events
        WHERE id > COALESCE((SELECT min(last_sequence) FROM crm_projection_cursors), 0)`.catch(
        () => [{ pending: 0n }],
      ),
      prisma.finPostingQueue
        .count({ where: { statusCode: 'pending' } })
        .catch(() => 0),
      Promise.all([
        prisma.tenantAccount.count({ where: { deletedAt: null } }),
        prisma.profile.count(),
        prisma.auditLog.count({
          where: {
            createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          },
        }),
        prisma.platNotificationDelivery.count({ where: { status: 'PENDING' } }),
      ]),
      prisma.platSecurityEvent.findMany({
        where: {
          resolvedAt: null,
          severity: { in: ['WARNING', 'CRITICAL'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { tenant: { select: { name: true } } },
      }),
    ])

  const stats = dbStats.at(0)
  const [tenantCount, profileCount, auditLast24h, pendingDeliveries] = counts

  return {
    database: {
      configured: true,
      healthy: true,
      latencyMs,
      sizeBytes: stats ? stats.db_size.toString() : null,
      connections: stats ? Number(stats.connections) : null,
      maxConnections: stats ? Number(stats.max_connections) : null,
    },
    queues: {
      outboxPending: Number(outboxDepth.at(0)?.pending ?? 0),
      postingQueuePending: postingQueue,
      notificationDeliveriesPending: pendingDeliveries,
    },
    infrastructure: {
      redis: { configured: false },
      workers: { configured: false },
      apiGateway: { configured: false },
    },
    activity: {
      tenants: tenantCount,
      profiles: profileCount,
      auditEventsLast24h: auditLast24h,
    },
    openSecurityIssues: recentIssues.map((issue) => ({
      id: issue.id,
      severity: issue.severity.toLowerCase(),
      category: issue.category.toLowerCase(),
      title: issue.title,
      tenantName: issue.tenant?.name ?? null,
      createdAt: issue.createdAt.toISOString(),
    })),
    generatedAt: new Date().toISOString(),
  }
}

export type PlatformMonitoringPayload = Awaited<
  ReturnType<typeof getPlatformMonitoring>
>
