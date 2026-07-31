import { describe, expect, it } from 'vitest'
import {
  buildInstallmentSchedule,
  cancellationRefund,
  isOverdue,
  layawayBalance,
} from '#/server/pos/engine/layaway-math'

describe('layawayBalance', () => {
  it('reports what is still owed', () => {
    expect(layawayBalance({ total: '1000.00', paid: '250.00' })).toBe('750.00')
  })

  it('never reports a negative balance on an overpayment', () => {
    expect(layawayBalance({ total: '1000.00', paid: '1200.00' })).toBe('0.00')
  })
})

describe('buildInstallmentSchedule', () => {
  it('splits the post-deposit balance into equal instalments', () => {
    const schedule = buildInstallmentSchedule({
      total: '1000.00',
      deposit: '400.00',
      installmentCount: 3,
      firstDueDate: '2026-08-01T00:00:00.000Z',
      dueEveryDays: 30,
    })

    expect(schedule).toHaveLength(3)
    expect(schedule.map((i) => i.amount)).toEqual([
      '200.00',
      '200.00',
      '200.00',
    ])
  })

  it('distributes the stray cent so the plan can reach zero', () => {
    const schedule = buildInstallmentSchedule({
      total: '100.00',
      deposit: '0.00',
      installmentCount: 3,
    })

    const total = schedule.reduce((sum, i) => sum + Number(i.amount), 0)
    expect(total).toBeCloseTo(100, 10)
    // 33.34 / 33.33 / 33.33 — never 3 x 33.33 leaving a cent owed forever.
    expect(new Set(schedule.map((i) => i.amount)).size).toBe(2)
  })

  it('spaces due dates by the configured interval', () => {
    const schedule = buildInstallmentSchedule({
      total: '300.00',
      deposit: '0.00',
      installmentCount: 3,
      firstDueDate: '2026-08-01T00:00:00.000Z',
      dueEveryDays: 14,
    })

    expect(schedule[0].dueDate?.toISOString()).toBe('2026-08-01T00:00:00.000Z')
    expect(schedule[1].dueDate?.toISOString()).toBe('2026-08-15T00:00:00.000Z')
    expect(schedule[2].dueDate?.toISOString()).toBe('2026-08-29T00:00:00.000Z')
  })

  it('returns no instalments when the deposit covers the whole amount', () => {
    expect(
      buildInstallmentSchedule({
        total: '500.00',
        deposit: '500.00',
        installmentCount: 4,
      }),
    ).toEqual([])
  })

  it('falls back to a single instalment on a nonsensical count', () => {
    const schedule = buildInstallmentSchedule({
      total: '200.00',
      deposit: '0.00',
      installmentCount: 0,
    })
    expect(schedule).toHaveLength(1)
    expect(schedule[0].amount).toBe('200.00')
  })
})

describe('cancellationRefund', () => {
  it('returns what was paid less the fee', () => {
    expect(
      cancellationRefund({ paid: '400.00', cancellationFee: '50.00' }),
    ).toBe('350.00')
  })

  it('refunds everything when no fee is configured', () => {
    expect(cancellationRefund({ paid: '400.00' })).toBe('400.00')
  })

  it('never returns a negative refund', () => {
    expect(
      cancellationRefund({ paid: '20.00', cancellationFee: '50.00' }),
    ).toBe('0.00')
  })
})

describe('isOverdue', () => {
  const now = new Date('2026-09-01T00:00:00.000Z')

  it('flags a lapsed due date', () => {
    expect(isOverdue(new Date('2026-08-15T00:00:00.000Z'), now)).toBe(true)
  })

  it('does not flag a future due date or a plan with no schedule', () => {
    expect(isOverdue(new Date('2026-09-15T00:00:00.000Z'), now)).toBe(false)
    expect(isOverdue(null, now)).toBe(false)
  })
})
