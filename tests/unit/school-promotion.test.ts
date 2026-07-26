import { describe, expect, it } from 'vitest'
import {
  decidePromotion,
  decidePromotionBatch,
  summarizeDecisions,
} from '#/server/school/promotion-engine'
import type { PromotionRuleConfig } from '#/server/school/promotion-engine'

// Promotion engine: promoted / conditional / retained / pending decisions.

const rule: PromotionRuleConfig = {
  minAveragePercent: 50,
  minAttendancePercent: 75,
  maxFailedSubjects: 2,
  allowConditional: true,
  requiresApproval: false,
}

describe('decidePromotion', () => {
  it('promotes a student meeting every criterion', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: 72,
        attendancePercent: 88,
        subjectsFailed: 0,
      },
      rule,
    )

    expect(outcome.decisionCode).toBe('promoted')
    expect(outcome.requiresApproval).toBe(false)
  })

  it('marks a student with no marks as pending rather than retained', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: null,
        attendancePercent: 90,
        subjectsFailed: 0,
      },
      rule,
    )

    expect(outcome.decisionCode).toBe('pending')
    expect(outcome.reasons[0]).toContain('No results')
  })

  it('conditionally promotes when the average is met but attendance is short', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: 65,
        attendancePercent: 60,
        subjectsFailed: 0,
      },
      rule,
    )

    expect(outcome.decisionCode).toBe('promoted_conditional')
    // A conditional pass always needs a human sign-off.
    expect(outcome.requiresApproval).toBe(true)
    expect(outcome.reasons.join(' ')).toContain('Attendance')
  })

  it('conditionally promotes when too many subjects failed but the average holds', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: 55,
        attendancePercent: 90,
        subjectsFailed: 4,
      },
      rule,
    )

    expect(outcome.decisionCode).toBe('promoted_conditional')
    expect(outcome.reasons.join(' ')).toContain('failed subjects')
  })

  it('retains when the average is below the floor', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: 41,
        attendancePercent: 95,
        subjectsFailed: 0,
      },
      rule,
    )

    expect(outcome.decisionCode).toBe('retained')
    expect(outcome.reasons.join(' ')).toContain('Average 41%')
  })

  it('retains instead of conditionally promoting when conditional passes are off', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: 65,
        attendancePercent: 40,
        subjectsFailed: 0,
      },
      { ...rule, allowConditional: false },
    )

    expect(outcome.decisionCode).toBe('retained')
  })

  it('treats unknown attendance as satisfying the attendance rule', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: 80,
        attendancePercent: null,
        subjectsFailed: 0,
      },
      rule,
    )

    expect(outcome.decisionCode).toBe('promoted')
  })

  it('propagates the rule approval flag onto a straight promotion', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: 80,
        attendancePercent: 90,
        subjectsFailed: 0,
      },
      { ...rule, requiresApproval: true },
    )

    expect(outcome.requiresApproval).toBe(true)
  })

  it('accepts boundary values as meeting the criteria', () => {
    const outcome = decidePromotion(
      {
        studentId: 's1',
        averagePercent: 50,
        attendancePercent: 75,
        subjectsFailed: 2,
      },
      rule,
    )

    expect(outcome.decisionCode).toBe('promoted')
  })
})

describe('decidePromotionBatch + summarizeDecisions', () => {
  it('evaluates a cohort and tallies the outcomes', () => {
    const outcomes = decidePromotionBatch(
      [
        {
          studentId: 'a',
          averagePercent: 80,
          attendancePercent: 90,
          subjectsFailed: 0,
        },
        {
          studentId: 'b',
          averagePercent: 60,
          attendancePercent: 50,
          subjectsFailed: 0,
        },
        {
          studentId: 'c',
          averagePercent: 30,
          attendancePercent: 90,
          subjectsFailed: 5,
        },
        {
          studentId: 'd',
          averagePercent: null,
          attendancePercent: null,
          subjectsFailed: 0,
        },
      ],
      rule,
    )

    expect(summarizeDecisions(outcomes)).toEqual({
      promoted: 1,
      promoted_conditional: 1,
      retained: 1,
      pending: 1,
    })
  })
})
