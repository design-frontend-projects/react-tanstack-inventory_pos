// Pure fee math: expand a fee structure into invoice lines, apply discount
// rules and scholarships in a deterministic order, compute tax and totals, build
// an installment schedule, and price a late-payment penalty. No Prisma, no I/O.

export type ValueType = 'percentage' | 'fixed'

export interface FeeLineSpec {
  feeCategoryId: string
  feeStructureLineId?: string | null
  description: string
  amount: number
  quantity?: number
  isTaxable?: boolean
  taxRatePercent?: number
  taxRateId?: string | null
  revenueAccountId?: string | null
  displayOrder?: number
}

export interface DiscountSpec {
  id: string
  code: string
  name: string
  valueType: ValueType
  valueAmount: number
  maxAmount: number | null
  appliesToCategoryId: string | null
  priority: number
  isStackable: boolean
}

export interface ScholarshipSpec {
  id: string
  code: string
  valueType: ValueType
  valueAmount: number
  maxAmount: number | null
  appliesToCategoryId: string | null
}

export interface InvoiceLineResult {
  feeCategoryId: string
  feeStructureLineId: string | null
  description: string
  quantity: number
  unitAmount: number
  discountAmount: number
  taxRateId: string | null
  taxAmount: number
  lineTotal: number
  revenueAccountId: string | null
  displayOrder: number
}

export interface InvoiceTotals {
  lines: Array<InvoiceLineResult>
  subtotalAmount: number
  discountAmount: number
  scholarshipAmount: number
  taxAmount: number
  totalAmount: number
  appliedDiscountCodes: Array<string>
  appliedScholarshipCodes: Array<string>
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

// A percentage rule is capped by `maxAmount` when configured; a fixed rule can
// never exceed the amount it is reducing.
export function reductionFor(
  base: number,
  valueType: ValueType,
  valueAmount: number,
  maxAmount: number | null,
): number {
  const raw =
    valueType === 'percentage' ? (base * valueAmount) / 100 : valueAmount
  const capped = maxAmount === null ? raw : Math.min(raw, maxAmount)

  return round2(Math.max(0, Math.min(capped, base)))
}

function appliesTo(
  ruleCategoryId: string | null,
  lineCategoryId: string,
): boolean {
  return ruleCategoryId === null || ruleCategoryId === lineCategoryId
}

// Discounts are applied highest-priority first. The first non-stackable rule
// that matches a line closes that line to further discounting, so tenant
// configuration cannot accidentally compound to more than the line value.
export function applyDiscounts(
  lines: ReadonlyArray<FeeLineSpec>,
  discounts: ReadonlyArray<DiscountSpec>,
): { perLine: Array<number>; appliedCodes: Array<string> } {
  const ordered = [...discounts].sort(
    (left, right) => right.priority - left.priority,
  )
  const perLine = lines.map(() => 0)
  const appliedCodes: Array<string> = []
  const closedLines = new Set<number>()

  for (const discount of ordered) {
    let used = false

    for (const [index, line] of lines.entries()) {
      if (closedLines.has(index)) continue
      if (!appliesTo(discount.appliesToCategoryId, line.feeCategoryId)) continue

      const gross = round2(line.amount * (line.quantity ?? 1))
      const remaining = round2(gross - perLine[index])
      if (remaining <= 0) continue

      const reduction = reductionFor(
        remaining,
        discount.valueType,
        discount.valueAmount,
        discount.maxAmount,
      )
      if (reduction <= 0) continue

      perLine[index] = round2(perLine[index] + reduction)
      used = true

      if (!discount.isStackable) {
        closedLines.add(index)
      }
    }

    if (used) {
      appliedCodes.push(discount.code)
    }
  }

  return { perLine, appliedCodes }
}

// Scholarships reduce what remains after discounts and are reported separately
// so finance can see aid distinct from commercial discounting.
export function applyScholarships(
  lines: ReadonlyArray<FeeLineSpec>,
  discountPerLine: ReadonlyArray<number>,
  scholarships: ReadonlyArray<ScholarshipSpec>,
): { perLine: Array<number>; appliedCodes: Array<string> } {
  const perLine = lines.map(() => 0)
  const appliedCodes: Array<string> = []

  for (const scholarship of scholarships) {
    let used = false

    for (const [index, line] of lines.entries()) {
      if (!appliesTo(scholarship.appliesToCategoryId, line.feeCategoryId))
        continue

      const gross = round2(line.amount * (line.quantity ?? 1))
      const remaining = round2(gross - discountPerLine[index] - perLine[index])
      if (remaining <= 0) continue

      const reduction = reductionFor(
        remaining,
        scholarship.valueType,
        scholarship.valueAmount,
        scholarship.maxAmount,
      )
      if (reduction <= 0) continue

      perLine[index] = round2(perLine[index] + reduction)
      used = true
    }

    if (used) {
      appliedCodes.push(scholarship.code)
    }
  }

  return { perLine, appliedCodes }
}

// Tax is charged on the net (post-discount, post-scholarship) line value.
export function buildInvoice(
  lines: ReadonlyArray<FeeLineSpec>,
  discounts: ReadonlyArray<DiscountSpec> = [],
  scholarships: ReadonlyArray<ScholarshipSpec> = [],
): InvoiceTotals {
  const discountResult = applyDiscounts(lines, discounts)
  const scholarshipResult = applyScholarships(
    lines,
    discountResult.perLine,
    scholarships,
  )

  const resultLines = lines.map((line, index) => {
    const quantity = line.quantity ?? 1
    const gross = round2(line.amount * quantity)
    const discountAmount = discountResult.perLine[index]
    const scholarshipAmount = scholarshipResult.perLine[index]
    const net = round2(gross - discountAmount - scholarshipAmount)
    const taxAmount =
      line.isTaxable && line.taxRatePercent
        ? round2((net * line.taxRatePercent) / 100)
        : 0

    return {
      feeCategoryId: line.feeCategoryId,
      feeStructureLineId: line.feeStructureLineId ?? null,
      description: line.description,
      quantity,
      unitAmount: round2(line.amount),
      // The invoice item carries the combined reduction; the header keeps the
      // discount/scholarship split for reporting.
      discountAmount: round2(discountAmount + scholarshipAmount),
      taxRateId: line.taxRateId ?? null,
      taxAmount,
      lineTotal: round2(net + taxAmount),
      revenueAccountId: line.revenueAccountId ?? null,
      displayOrder: line.displayOrder ?? index,
    }
  })

  const subtotalAmount = round2(
    lines.reduce(
      (total, line) => total + round2(line.amount * (line.quantity ?? 1)),
      0,
    ),
  )
  const discountAmount = round2(
    discountResult.perLine.reduce((total, value) => total + value, 0),
  )
  const scholarshipAmount = round2(
    scholarshipResult.perLine.reduce((total, value) => total + value, 0),
  )
  const taxAmount = round2(
    resultLines.reduce((total, line) => total + line.taxAmount, 0),
  )

  return {
    lines: resultLines,
    subtotalAmount,
    discountAmount,
    scholarshipAmount,
    taxAmount,
    totalAmount: round2(
      subtotalAmount - discountAmount - scholarshipAmount + taxAmount,
    ),
    appliedDiscountCodes: discountResult.appliedCodes,
    appliedScholarshipCodes: scholarshipResult.appliedCodes,
  }
}

export interface InstallmentPlanRow {
  sequence: number
  dueDate: Date
  amount: number
}

// Splits a total into N monthly installments. Rounding remainder lands on the
// final row so the schedule always sums exactly to the invoice total.
export function buildInstallmentPlan(
  totalAmount: number,
  installmentCount: number,
  firstDueDate: Date,
  dueDayOfMonth?: number | null,
): Array<InstallmentPlanRow> {
  const count = Math.max(1, Math.floor(installmentCount))
  const per = round2(totalAmount / count)
  const rows: Array<InstallmentPlanRow> = []

  for (let index = 0; index < count; index += 1) {
    const dueDate = new Date(firstDueDate.getTime())
    dueDate.setUTCMonth(dueDate.getUTCMonth() + index)
    if (dueDayOfMonth) {
      const lastDay = new Date(
        Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth() + 1, 0),
      ).getUTCDate()
      dueDate.setUTCDate(Math.min(dueDayOfMonth, lastDay))
    }

    const isLast = index === count - 1
    rows.push({
      sequence: index + 1,
      dueDate,
      amount: isLast ? round2(totalAmount - per * (count - 1)) : per,
    })
  }

  return rows
}

export interface PenaltyRuleConfig {
  graceDays: number
  valueType: ValueType
  valueAmount: number
  chargeFrequency: 'once' | 'daily' | 'weekly' | 'monthly'
  maxAmount: number | null
}

// Late fee for an overdue balance. Returns 0 while inside the grace window.
export function computePenalty(
  outstandingAmount: number,
  daysOverdue: number,
  rule: PenaltyRuleConfig,
): number {
  const chargeableDays = daysOverdue - rule.graceDays
  if (outstandingAmount <= 0 || chargeableDays <= 0) {
    return 0
  }

  const periods =
    rule.chargeFrequency === 'once'
      ? 1
      : rule.chargeFrequency === 'daily'
        ? chargeableDays
        : rule.chargeFrequency === 'weekly'
          ? Math.ceil(chargeableDays / 7)
          : Math.ceil(chargeableDays / 30)

  const perPeriod =
    rule.valueType === 'percentage'
      ? (outstandingAmount * rule.valueAmount) / 100
      : rule.valueAmount
  const raw = perPeriod * periods

  return round2(rule.maxAmount === null ? raw : Math.min(raw, rule.maxAmount))
}

export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'overpaid'

export function resolvePaymentStatus(
  totalAmount: number,
  paidAmount: number,
): PaymentStatus {
  if (paidAmount <= 0) return 'unpaid'
  if (round2(paidAmount) < round2(totalAmount)) return 'partial'
  if (round2(paidAmount) > round2(totalAmount)) return 'overpaid'

  return 'paid'
}

export interface AgingBuckets {
  current: number
  days1To30: number
  days31To60: number
  days61To90: number
  over90: number
}

export function bucketAging(
  rows: ReadonlyArray<{ balanceAmount: number; daysOverdue: number }>,
): AgingBuckets {
  return rows.reduce<AgingBuckets>(
    (buckets, row) => {
      if (row.daysOverdue <= 0) {
        return {
          ...buckets,
          current: round2(buckets.current + row.balanceAmount),
        }
      }
      if (row.daysOverdue <= 30) {
        return {
          ...buckets,
          days1To30: round2(buckets.days1To30 + row.balanceAmount),
        }
      }
      if (row.daysOverdue <= 60) {
        return {
          ...buckets,
          days31To60: round2(buckets.days31To60 + row.balanceAmount),
        }
      }
      if (row.daysOverdue <= 90) {
        return {
          ...buckets,
          days61To90: round2(buckets.days61To90 + row.balanceAmount),
        }
      }

      return { ...buckets, over90: round2(buckets.over90 + row.balanceAmount) }
    },
    { current: 0, days1To30: 0, days31To60: 0, days61To90: 0, over90: 0 },
  )
}
