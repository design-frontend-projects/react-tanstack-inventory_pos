'use client'

import * as React from 'react'
import { getAccessToken } from '#/features/auth/browser-auth'
import { syncOfflinePosSalesServerFn } from '#/features/pos/offline-server-functions'
import { usePosTenantId } from '#/features/pos/shared/use-pos-query'
import {
  enqueueSale,
  listQueuedSales,
  markAttemptFailed,
  partitionQueue,
  removeQueuedSale,
} from '#/features/pos/offline/offline-queue'

// Connectivity and replay for the till.
//
// `navigator.onLine` only reports whether the machine has *a* network, not
// whether this server is reachable — a shop wifi that is up but not routing is
// the classic case. So the flag here is driven by whether requests actually
// succeed, with the browser event used as a hint to retry sooner.
//
// Replay is deliberately serial. Firing the whole queue at once would let a
// later sale consume stock an earlier one already sold, and would scramble the
// order the shift's transactions appear in.

// The batch endpoint caps a submission at 25 items so one device cannot
// monopolise ingestion.
const BATCH_SIZE = 25

export interface OfflineSyncState {
  isOnline: boolean
  queuedCount: number
  expiredCount: number
  isSyncing: boolean
  lastError: string | null
  // Call when a checkout fails for a network reason rather than a business one.
  queueSale: (input: {
    idempotencyKey: string
    payload: unknown
  }) => Promise<void>
  syncNow: () => Promise<void>
  markOffline: () => void
}

export function useOfflineSync(options: {
  deviceId: string
  registerId: string | null
  maxQueueHours: number
  enabled: boolean
}): OfflineSyncState {
  const tenantId = usePosTenantId()
  const [isOnline, setIsOnline] = React.useState(true)
  const [queuedCount, setQueuedCount] = React.useState(0)
  const [expiredCount, setExpiredCount] = React.useState(0)
  const [isSyncing, setIsSyncing] = React.useState(false)
  const [lastError, setLastError] = React.useState<string | null>(null)

  const syncing = React.useRef(false)

  const refreshCounts = React.useCallback(async () => {
    if (!options.enabled) {
      return
    }
    try {
      const queue = await listQueuedSales()
      const { replayable, expired } = partitionQueue(
        queue,
        options.maxQueueHours,
      )
      setQueuedCount(replayable.length)
      setExpiredCount(expired.length)
    } catch {
      // A browser with IndexedDB blocked simply cannot queue; that is reported
      // when a sale actually fails, not as a background error.
    }
  }, [options.enabled, options.maxQueueHours])

  const syncNow = React.useCallback(async () => {
    if (!tenantId || !options.enabled || syncing.current) {
      return
    }

    const queue = await listQueuedSales()
    const { replayable } = partitionQueue(queue, options.maxQueueHours)
    if (replayable.length === 0) {
      await refreshCounts()
      return
    }

    syncing.current = true
    setIsSyncing(true)
    setLastError(null)

    try {
      const accessToken = await getAccessToken()
      if (!accessToken) {
        throw new Error('Sign in again to sync offline sales.')
      }

      for (let index = 0; index < replayable.length; index += BATCH_SIZE) {
        const batch = replayable.slice(index, index + BATCH_SIZE)

        const result = await syncOfflinePosSalesServerFn({
          data: {
            accessToken,
            tenantId,
            input: {
              registerId: options.registerId,
              deviceId: options.deviceId,
              items: batch.map((entry) => ({
                idempotencyKey: entry.idempotencyKey,
                kind: 'SALE' as const,
                clientCreatedAt: entry.clientCreatedAt,
                payload: entry.payload as Record<string, unknown>,
              })),
            },
          },
        })

        for (const outcome of result.outcomes) {
          // APPLIED, DUPLICATE and VARIANCE all mean the server now owns this
          // sale — only a hard failure stays queued for another attempt.
          if (outcome.status === 'FAILED') {
            await markAttemptFailed(
              outcome.idempotencyKey,
              outcome.error ?? 'Replay failed',
            )
          } else {
            await removeQueuedSale(outcome.idempotencyKey)
          }
        }
      }

      setIsOnline(true)
    } catch (cause) {
      setLastError(
        cause instanceof Error
          ? cause.message
          : 'Could not sync offline sales.',
      )
      setIsOnline(false)
    } finally {
      syncing.current = false
      setIsSyncing(false)
      await refreshCounts()
    }
  }, [
    tenantId,
    options.enabled,
    options.registerId,
    options.deviceId,
    options.maxQueueHours,
    refreshCounts,
  ])

  const queueSale = React.useCallback(
    async (input: { idempotencyKey: string; payload: unknown }) => {
      await enqueueSale({
        idempotencyKey: input.idempotencyKey,
        payload: input.payload,
        clientCreatedAt: new Date().toISOString(),
      })
      setIsOnline(false)
      await refreshCounts()
    },
    [refreshCounts],
  )

  const markOffline = React.useCallback(() => setIsOnline(false), [])

  React.useEffect(() => {
    void refreshCounts()
  }, [refreshCounts])

  // The browser's own events are a hint to retry, not the source of truth.
  React.useEffect(() => {
    if (!options.enabled) {
      return
    }

    function onOnline() {
      void syncNow()
    }
    function onOffline() {
      setIsOnline(false)
    }

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [options.enabled, syncNow])

  // Retry on a slow cadence while anything is queued, so a till left alone
  // drains itself once the network comes back without a cashier noticing.
  React.useEffect(() => {
    if (!options.enabled || queuedCount === 0) {
      return
    }
    const handle = window.setInterval(() => void syncNow(), 60_000)
    return () => window.clearInterval(handle)
  }, [options.enabled, queuedCount, syncNow])

  return {
    isOnline,
    queuedCount,
    expiredCount,
    isSyncing,
    lastError,
    queueSale,
    syncNow,
    markOffline,
  }
}

// A stable per-browser id so a queued sale can be traced back to the device that
// took it. Not a security control — it identifies hardware, not a person.
export function usePosDeviceId(): string {
  const [deviceId] = React.useState(() => {
    if (typeof localStorage === 'undefined') {
      return 'unknown-device'
    }
    const existing = localStorage.getItem('pos.deviceId')
    if (existing) {
      return existing
    }
    const minted =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `dev-${Date.now()}`
    localStorage.setItem('pos.deviceId', minted)
    return minted
  })

  return deviceId
}
