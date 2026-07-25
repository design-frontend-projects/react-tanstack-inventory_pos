// Pure feature-flag evaluation, shared by the server service and unit tests.
// Deterministic: the same flag/subject pair always evaluates the same way, so
// percentage rollouts are stable per tenant (no flapping between requests).

export type FlagEvaluationSubject = {
  tenantId?: string | null
  planCode?: string | null
  country?: string | null
  environment?: 'production' | 'staging' | 'development'
  version?: string | null
}

export type FlagForEvaluation = {
  key: string
  isEnabled: boolean
  rolloutPercentage: number
  environment: 'all' | 'production' | 'staging' | 'development'
  minVersion?: string | null
  scheduledEnableAt?: Date | string | null
  scheduledDisableAt?: Date | string | null
  assignments: Array<{
    scopeType: 'tenant' | 'plan' | 'country'
    scopeValue: string
    isEnabled: boolean
  }>
}

// FNV-1a over the flag key + subject id → stable bucket in [0, 100).
export function rolloutBucket(flagKey: string, subjectId: string): number {
  const input = `${flagKey}:${subjectId}`
  let hash = 0x811c9dc5

  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }

  return (hash >>> 0) % 100
}

function compareVersions(left: string, right: string): number {
  const leftParts = left.split('.').map((part) => Number.parseInt(part, 10) || 0)
  const rightParts = right
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0)
  const length = Math.max(leftParts.length, rightParts.length)

  for (let index = 0; index < length; index += 1) {
    const delta = (leftParts[index] ?? 0) - (rightParts[index] ?? 0)
    if (delta !== 0) {
      return delta
    }
  }

  return 0
}

export function evaluateFlag(
  flag: FlagForEvaluation,
  subject: FlagEvaluationSubject,
  now: Date = new Date(),
): boolean {
  // Schedules override the manual switch in both directions.
  const enableAt = flag.scheduledEnableAt ? new Date(flag.scheduledEnableAt) : null
  const disableAt = flag.scheduledDisableAt
    ? new Date(flag.scheduledDisableAt)
    : null
  let enabled = flag.isEnabled

  if (enableAt && now >= enableAt) {
    enabled = true
  }
  if (disableAt && now >= disableAt) {
    enabled = false
  }
  if (!enabled) {
    return false
  }

  if (
    flag.environment !== 'all' &&
    subject.environment &&
    subject.environment !== flag.environment
  ) {
    return false
  }

  if (
    flag.minVersion &&
    subject.version &&
    compareVersions(subject.version, flag.minVersion) < 0
  ) {
    return false
  }

  // Explicit scope assignments win over the percentage rollout. The most
  // specific scope is checked first: tenant → plan → country.
  const scopes: Array<['tenant' | 'plan' | 'country', string | null | undefined]> =
    [
      ['tenant', subject.tenantId],
      ['plan', subject.planCode],
      ['country', subject.country],
    ]

  for (const [scopeType, scopeValue] of scopes) {
    if (!scopeValue) {
      continue
    }

    const assignment = flag.assignments.find(
      (entry) =>
        entry.scopeType === scopeType &&
        entry.scopeValue.toLowerCase() === scopeValue.toLowerCase(),
    )

    if (assignment) {
      return assignment.isEnabled
    }
  }

  if (flag.rolloutPercentage >= 100) {
    return true
  }
  if (flag.rolloutPercentage <= 0) {
    return false
  }

  const subjectId = subject.tenantId ?? subject.planCode ?? subject.country
  if (!subjectId) {
    // No subject to bucket — fall back to the switch alone.
    return true
  }

  return rolloutBucket(flag.key, subjectId) < flag.rolloutPercentage
}
