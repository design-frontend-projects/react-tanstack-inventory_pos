'use client'

import * as React from 'react'
import {
  readCatalogSnapshot,
  saveCatalogSnapshot,
} from '#/features/pos/offline/offline-queue'

// Keeps a copy of the catalogue on the device.
//
// Queueing a sale is useless if the cashier cannot ring one up in the first
// place, and the product grid is a server read. So every successful catalogue
// fetch is mirrored to IndexedDB, and a failed one falls back to that mirror.
//
// The cached copy is explicitly a fallback, never preferred: prices change, and
// a till that quietly served stale prices while perfectly online would be worse
// than one that simply failed.

export interface CatalogCacheState<T> {
  data: T | null
  isStale: boolean
  cachedAt: string | null
}

export function useCatalogCache<T>(input: {
  live: T | null | undefined
  isError: boolean
  version: string | null | undefined
  warehouseId: string | null
  enabled: boolean
}): CatalogCacheState<T> {
  const [fallback, setFallback] = React.useState<T | null>(null)
  const [cachedAt, setCachedAt] = React.useState<string | null>(null)

  // Mirror whatever the server last gave us.
  React.useEffect(() => {
    if (!input.enabled || !input.live) {
      return
    }
    void saveCatalogSnapshot(
      input.live,
      input.version ?? new Date().toISOString(),
      input.warehouseId,
    ).catch(() => {
      // Storage being unavailable degrades offline selling, but must never
      // interfere with a till that is working normally.
    })
  }, [input.enabled, input.live, input.version, input.warehouseId])

  // Only reach for the mirror once the live read has actually failed.
  React.useEffect(() => {
    if (!input.enabled || !input.isError || input.live) {
      return
    }
    let cancelled = false
    void readCatalogSnapshot()
      .then((record) => {
        if (cancelled || !record) {
          return
        }
        setFallback(record.snapshot as T)
        setCachedAt(record.storedAt)
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [input.enabled, input.isError, input.live])

  if (input.live) {
    return { data: input.live, isStale: false, cachedAt: null }
  }

  return { data: fallback, isStale: fallback !== null, cachedAt }
}
