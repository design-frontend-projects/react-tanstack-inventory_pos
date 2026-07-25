import { describe, expect, it } from 'vitest'
import {
  evaluateFlag,
  rolloutBucket,
} from '#/features/platform/flag-evaluation'
import type { FlagForEvaluation } from '#/features/platform/flag-evaluation'

const baseFlag: FlagForEvaluation = {
  key: 'billing.new-invoices',
  isEnabled: true,
  rolloutPercentage: 100,
  environment: 'all',
  assignments: [],
}

describe('feature flag evaluation', () => {
  it('is off when disabled and on for full rollout', () => {
    expect(evaluateFlag({ ...baseFlag, isEnabled: false }, {})).toBe(false)
    expect(evaluateFlag(baseFlag, { tenantId: 'tenant-1' })).toBe(true)
  })

  it('buckets deterministically for percentage rollouts', () => {
    const bucketA = rolloutBucket('flag-x', 'tenant-1')
    expect(rolloutBucket('flag-x', 'tenant-1')).toBe(bucketA)
    expect(bucketA).toBeGreaterThanOrEqual(0)
    expect(bucketA).toBeLessThan(100)

    const flag = { ...baseFlag, rolloutPercentage: 50 }
    const enabled = evaluateFlag(flag, { tenantId: 'tenant-1' })
    // Deterministic: same subject always evaluates the same way.
    expect(evaluateFlag(flag, { tenantId: 'tenant-1' })).toBe(enabled)
    expect(evaluateFlag({ ...baseFlag, rolloutPercentage: 0 }, {
      tenantId: 'tenant-1',
    })).toBe(false)
  })

  it('lets explicit assignments override the rollout', () => {
    const flag: FlagForEvaluation = {
      ...baseFlag,
      rolloutPercentage: 0,
      assignments: [
        { scopeType: 'tenant', scopeValue: 'tenant-9', isEnabled: true },
        { scopeType: 'country', scopeValue: 'EG', isEnabled: false },
      ],
    }

    expect(evaluateFlag(flag, { tenantId: 'tenant-9' })).toBe(true)
    expect(evaluateFlag(flag, { tenantId: 'tenant-1' })).toBe(false)
    expect(
      evaluateFlag({ ...flag, rolloutPercentage: 100 }, { country: 'eg' }),
    ).toBe(false)
  })

  it('applies environment and version targeting', () => {
    const flag: FlagForEvaluation = {
      ...baseFlag,
      environment: 'production',
      minVersion: '2.1.0',
    }

    expect(
      evaluateFlag(flag, {
        tenantId: 'tenant-1',
        environment: 'staging',
      }),
    ).toBe(false)
    expect(
      evaluateFlag(flag, {
        tenantId: 'tenant-1',
        environment: 'production',
        version: '2.0.9',
      }),
    ).toBe(false)
    expect(
      evaluateFlag(flag, {
        tenantId: 'tenant-1',
        environment: 'production',
        version: '2.1.0',
      }),
    ).toBe(true)
  })

  it('honors schedules over the manual switch', () => {
    const now = new Date('2026-07-24T12:00:00Z')

    expect(
      evaluateFlag(
        {
          ...baseFlag,
          isEnabled: false,
          scheduledEnableAt: '2026-07-24T10:00:00Z',
        },
        { tenantId: 'tenant-1' },
        now,
      ),
    ).toBe(true)
    expect(
      evaluateFlag(
        {
          ...baseFlag,
          isEnabled: true,
          scheduledDisableAt: '2026-07-24T10:00:00Z',
        },
        { tenantId: 'tenant-1' },
        now,
      ),
    ).toBe(false)
  })
})
