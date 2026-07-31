import { describe, expect, it } from 'vitest'
import { isExpired, partitionQueue } from '#/features/pos/offline/offline-queue'
import type { QueuedSale } from '#/features/pos/offline/offline-queue'

const NOW = new Date('2026-07-28T12:00:00.000Z').getTime()

function queued(overrides: Partial<QueuedSale> = {}): QueuedSale {
  return {
    idempotencyKey: 'key-1',
    payload: {},
    clientCreatedAt: '2026-07-28T11:00:00.000Z',
    attemptCount: 0,
    lastError: null,
    ...overrides,
  }
}

describe('isExpired', () => {
  it('keeps a sale queued while it is inside the window', () => {
    // One hour old against a 24 hour window.
    expect(isExpired(queued(), 24, NOW)).toBe(false)
  })

  it('expires a sale older than the window', () => {
    expect(
      isExpired(
        queued({ clientCreatedAt: '2026-07-26T11:00:00.000Z' }),
        24,
        NOW,
      ),
    ).toBe(true)
  })

  it('treats a zero or negative window as no limit', () => {
    const ancient = queued({ clientCreatedAt: '2020-01-01T00:00:00.000Z' })
    expect(isExpired(ancient, 0, NOW)).toBe(false)
    expect(isExpired(ancient, -1, NOW)).toBe(false)
  })

  it('does not expire a sale exactly at the boundary', () => {
    expect(
      isExpired(
        queued({ clientCreatedAt: '2026-07-27T12:00:00.000Z' }),
        24,
        NOW,
      ),
    ).toBe(false)
  })
})

describe('partitionQueue', () => {
  it('separates replayable sales from ones too old to push through blindly', () => {
    const entries = [
      queued({
        idempotencyKey: 'fresh',
        clientCreatedAt: '2026-07-28T11:30:00.000Z',
      }),
      queued({
        idempotencyKey: 'stale',
        clientCreatedAt: '2026-07-25T09:00:00.000Z',
      }),
      queued({
        idempotencyKey: 'edge',
        clientCreatedAt: '2026-07-28T00:00:00.000Z',
      }),
    ]

    const { replayable, expired } = partitionQueue(entries, 24, NOW)

    expect(replayable.map((entry) => entry.idempotencyKey)).toEqual([
      'fresh',
      'edge',
    ])
    expect(expired.map((entry) => entry.idempotencyKey)).toEqual(['stale'])
  })

  it('never drops an entry — every sale lands in exactly one bucket', () => {
    const entries = Array.from({ length: 10 }, (_, index) =>
      queued({
        idempotencyKey: `k${index}`,
        clientCreatedAt: new Date(NOW - index * 6 * 3_600_000).toISOString(),
      }),
    )

    const { replayable, expired } = partitionQueue(entries, 24, NOW)
    expect(replayable.length + expired.length).toBe(entries.length)

    const keys = new Set([
      ...replayable.map((entry) => entry.idempotencyKey),
      ...expired.map((entry) => entry.idempotencyKey),
    ])
    expect(keys.size).toBe(entries.length)
  })

  it('keeps everything when no window is configured', () => {
    const entries = [queued({ clientCreatedAt: '2019-01-01T00:00:00.000Z' })]
    const { replayable, expired } = partitionQueue(entries, 0, NOW)
    expect(replayable).toHaveLength(1)
    expect(expired).toHaveLength(0)
  })

  it('handles an empty queue without special-casing at the call site', () => {
    const { replayable, expired } = partitionQueue([], 24, NOW)
    expect(replayable).toEqual([])
    expect(expired).toEqual([])
  })
})
