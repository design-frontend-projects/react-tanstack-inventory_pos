// Pure promotion/retention decision rules. Given a student's aggregate result
// and the applicable promotion rule, decide promoted / conditional / retained.
// No Prisma and no I/O.

export interface PromotionRuleConfig {
  minAveragePercent: number
  minAttendancePercent: number
  maxFailedSubjects: number
  allowConditional: boolean
  requiresApproval: boolean
}

export interface PromotionCandidate {
  studentId: string
  averagePercent: number | null
  attendancePercent: number | null
  subjectsFailed: number
}

export type PromotionDecision =
  | 'promoted'
  | 'promoted_conditional'
  | 'retained'
  | 'pending'

export interface PromotionOutcome {
  studentId: string
  decisionCode: PromotionDecision
  requiresApproval: boolean
  reasons: Array<string>
}

// Decision table:
//   all three criteria met                      → promoted
//   average met but attendance/failures short   → conditional (if allowed)
//   average below the floor, or conditional off → retained
//   no marks recorded yet                       → pending
export function decidePromotion(
  candidate: PromotionCandidate,
  rule: PromotionRuleConfig,
): PromotionOutcome {
  if (candidate.averagePercent === null) {
    return {
      studentId: candidate.studentId,
      decisionCode: 'pending',
      requiresApproval: false,
      reasons: ['No results recorded for the academic year.'],
    }
  }

  const reasons: Array<string> = []
  const averageMet = candidate.averagePercent >= rule.minAveragePercent
  const attendanceMet =
    candidate.attendancePercent === null ||
    candidate.attendancePercent >= rule.minAttendancePercent
  const failuresMet = candidate.subjectsFailed <= rule.maxFailedSubjects

  if (!averageMet) {
    reasons.push(
      `Average ${candidate.averagePercent}% is below the required ${rule.minAveragePercent}%.`,
    )
  }
  if (!attendanceMet) {
    reasons.push(
      `Attendance ${candidate.attendancePercent}% is below the required ${rule.minAttendancePercent}%.`,
    )
  }
  if (!failuresMet) {
    reasons.push(
      `${candidate.subjectsFailed} failed subjects exceeds the limit of ${rule.maxFailedSubjects}.`,
    )
  }

  if (averageMet && attendanceMet && failuresMet) {
    return {
      studentId: candidate.studentId,
      decisionCode: 'promoted',
      requiresApproval: rule.requiresApproval,
      reasons: ['Met the average, attendance, and subject-pass criteria.'],
    }
  }

  if (averageMet && rule.allowConditional) {
    return {
      studentId: candidate.studentId,
      decisionCode: 'promoted_conditional',
      // A conditional pass always needs a human sign-off.
      requiresApproval: true,
      reasons,
    }
  }

  return {
    studentId: candidate.studentId,
    decisionCode: 'retained',
    requiresApproval: rule.requiresApproval,
    reasons,
  }
}

export function decidePromotionBatch(
  candidates: ReadonlyArray<PromotionCandidate>,
  rule: PromotionRuleConfig,
): Array<PromotionOutcome> {
  return candidates.map((candidate) => decidePromotion(candidate, rule))
}

export function summarizeDecisions(
  outcomes: ReadonlyArray<PromotionOutcome>,
): Record<PromotionDecision, number> {
  const summary: Record<PromotionDecision, number> = {
    promoted: 0,
    promoted_conditional: 0,
    retained: 0,
    pending: 0,
  }

  for (const outcome of outcomes) {
    summary[outcome.decisionCode] += 1
  }

  return summary
}
