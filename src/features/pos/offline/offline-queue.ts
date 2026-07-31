'use client'

// Offline sale queue.
//
// The failure this exists for is mundane and constant: the network drops mid-
// shift while the kiosk tab stays open, and the queue must keep moving. The
// server contract was designed for exactly this replay — every queued sale
// carries the idempotency key minted when its cart was created, so replaying the
// same sale twice produces one sale, not two.
//
// Storage is IndexedDB via the raw browser API rather than a wrapper library:
// the schema is two object stores, and a dependency here would be carried by
// every till for no benefit.

const DB_NAME = 'pos-offline'
const DB_VERSION = 1
const QUEUE_STORE = 'saleQueue'
const CATALOG_STORE = 'catalog'

export interface QueuedSale {
  idempotencyKey: string
  payload: unknown
  clientCreatedAt: string
  attemptCount: number
  lastError: string | null
}

export interface CatalogSnapshotRecord {
  id: 'current'
  version: string
  warehouseId: string | null
  snapshot: unknown
  storedAt: string
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser cannot store offline sales.'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'idempotencyKey' })
      }
      if (!db.objectStoreNames.contains(CATALOG_STORE)) {
        db.createObjectStore(CATALOG_STORE, { keyPath: 'id' })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB failed'))
  })
}

async function withStore<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const request = run(tx.objectStore(store))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB failed'))
    tx.oncomplete = () => db.close()
  })
}

export async function enqueueSale(entry: {
  idempotencyKey: string
  payload: unknown
  clientCreatedAt: string
}): Promise<void> {
  await withStore<IDBValidKey>(QUEUE_STORE, 'readwrite', (store) =>
    store.put({
      ...entry,
      attemptCount: 0,
      lastError: null,
    } satisfies QueuedSale),
  )
}

export async function listQueuedSales(): Promise<Array<QueuedSale>> {
  const all = await withStore<Array<QueuedSale>>(
    QUEUE_STORE,
    'readonly',
    (store) => store.getAll() as IDBRequest<Array<QueuedSale>>,
  )
  // Oldest first: replaying out of order would let a later sale consume stock a
  // earlier one already sold, and would scramble the shift's sequence.
  return all.sort((left, right) =>
    left.clientCreatedAt.localeCompare(right.clientCreatedAt),
  )
}

export async function removeQueuedSale(idempotencyKey: string): Promise<void> {
  await withStore<undefined>(
    QUEUE_STORE,
    'readwrite',
    (store) => store.delete(idempotencyKey) as IDBRequest<undefined>,
  )
}

export async function markAttemptFailed(
  idempotencyKey: string,
  error: string,
): Promise<void> {
  const existing = await withStore<QueuedSale | undefined>(
    QUEUE_STORE,
    'readonly',
    (store) => store.get(idempotencyKey) as IDBRequest<QueuedSale | undefined>,
  )
  if (!existing) {
    return
  }
  await withStore<IDBValidKey>(QUEUE_STORE, 'readwrite', (store) =>
    store.put({
      ...existing,
      attemptCount: existing.attemptCount + 1,
      lastError: error,
    }),
  )
}

// A sale queued longer than the tenant's window is no longer safe to replay
// blindly — prices and stock have moved on — so it is surfaced for a supervisor
// instead of being pushed through silently.
export function isExpired(
  entry: Pick<QueuedSale, 'clientCreatedAt'>,
  maxQueueHours: number,
  now: number = Date.now(),
): boolean {
  if (!Number.isFinite(maxQueueHours) || maxQueueHours <= 0) {
    return false
  }
  const age = now - new Date(entry.clientCreatedAt).getTime()
  return age > maxQueueHours * 3_600_000
}

export function partitionQueue(
  entries: ReadonlyArray<QueuedSale>,
  maxQueueHours: number,
  now: number = Date.now(),
): { replayable: Array<QueuedSale>; expired: Array<QueuedSale> } {
  const replayable: Array<QueuedSale> = []
  const expired: Array<QueuedSale> = []

  for (const entry of entries) {
    if (isExpired(entry, maxQueueHours, now)) {
      expired.push(entry)
    } else {
      replayable.push(entry)
    }
  }

  return { replayable, expired }
}

// --- Catalog cache -----------------------------------------------------------

export async function saveCatalogSnapshot(
  snapshot: unknown,
  version: string,
  warehouseId: string | null,
): Promise<void> {
  await withStore<IDBValidKey>(CATALOG_STORE, 'readwrite', (store) =>
    store.put({
      id: 'current',
      version,
      warehouseId,
      snapshot,
      storedAt: new Date().toISOString(),
    } satisfies CatalogSnapshotRecord),
  )
}

export async function readCatalogSnapshot(): Promise<CatalogSnapshotRecord | null> {
  const record = await withStore<CatalogSnapshotRecord | undefined>(
    CATALOG_STORE,
    'readonly',
    (store) =>
      store.get('current') as IDBRequest<CatalogSnapshotRecord | undefined>,
  )
  return record ?? null
}

export async function clearOfflineData(): Promise<void> {
  await withStore<undefined>(
    QUEUE_STORE,
    'readwrite',
    (store) => store.clear() as IDBRequest<undefined>,
  )
  await withStore<undefined>(
    CATALOG_STORE,
    'readwrite',
    (store) => store.clear() as IDBRequest<undefined>,
  )
}
