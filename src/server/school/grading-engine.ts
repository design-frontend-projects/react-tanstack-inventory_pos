// Pure grading math for the School module: percentage → band/GPA resolution,
// weighted aggregation across subjects, and report-card ranking. No Prisma and
// no I/O so the rules stay unit-testable in isolation.

export interface GradingBand {
  gradeLabel: string
  minPercent: number
  maxPercent: number
  gpaPoint: number | null
  isPassing: boolean
  remark?: string | null
}

export interface GradingScaleConfig {
  passMark: number
  decimalPlaces: number
  roundingMode: 'half_up' | 'half_down' | 'floor' | 'ceil'
  bands: Array<GradingBand>
}

export interface SubjectMark {
  subjectId: string
  subjectName: string
  maxMark: number
  obtainedMark: number | null
  weightPercent: number
  isAbsent?: boolean
  isExempt?: boolean
}

export interface GradedSubject extends SubjectMark {
  percentage: number
  gradeLabel: string | null
  gpaPoint: number | null
  isPassing: boolean
}

export interface AggregateResult {
  subjects: Array<GradedSubject>
  totalMax: number
  totalObtained: number
  averagePercent: number
  gpa: number | null
  gradeLabel: string | null
  subjectsPassed: number
  subjectsFailed: number
  isPassing: boolean
}

export function roundTo(
  value: number,
  decimalPlaces: number,
  mode: GradingScaleConfig['roundingMode'] = 'half_up',
): number {
  const factor = 10 ** Math.max(0, decimalPlaces)
  const scaled = value * factor

  if (mode === 'floor') return Math.floor(scaled) / factor
  if (mode === 'ceil') return Math.ceil(scaled) / factor
  if (mode === 'half_down') return -Math.round(-scaled) / factor

  return Math.round(scaled) / factor
}

// A mark of 0/0 is treated as 0% rather than NaN so an unweighted or
// placeholder subject never poisons the aggregate.
export function toPercentage(
  obtainedMark: number | null,
  maxMark: number,
  decimalPlaces = 2,
): number {
  if (obtainedMark === null || maxMark <= 0) {
    return 0
  }

  return roundTo((obtainedMark / maxMark) * 100, decimalPlaces)
}

// Bands are inclusive on both ends; the highest matching band wins so
// overlapping tenant configuration degrades predictably instead of throwing.
export function resolveBand(
  percentage: number,
  bands: ReadonlyArray<GradingBand>,
): GradingBand | null {
  const matches = bands.filter(
    (band) => percentage >= band.minPercent && percentage <= band.maxPercent,
  )

  if (matches.length === 0) {
    return null
  }

  return matches.reduce((best, band) =>
    band.minPercent > best.minPercent ? band : best,
  )
}

export function gradeSubject(
  mark: SubjectMark,
  scale: GradingScaleConfig,
): GradedSubject {
  const percentage = mark.isAbsent
    ? 0
    : toPercentage(mark.obtainedMark, mark.maxMark, scale.decimalPlaces)
  const band = resolveBand(percentage, scale.bands)

  return {
    ...mark,
    percentage,
    gradeLabel: band?.gradeLabel ?? null,
    gpaPoint: band?.gpaPoint ?? null,
    // Band verdict wins when configured; otherwise fall back to the pass mark.
    isPassing: band ? band.isPassing : percentage >= scale.passMark,
  }
}

// Weighted aggregate across a student's subjects. `weightPercent` scales each
// subject's contribution; exempt subjects drop out of both numerator and
// denominator so they cannot drag an average down.
export function aggregateSubjects(
  marks: ReadonlyArray<SubjectMark>,
  scale: GradingScaleConfig,
): AggregateResult {
  const graded = marks.map((mark) => gradeSubject(mark, scale))
  const counted = graded.filter((subject) => !subject.isExempt)

  const totals = counted.reduce(
    (accumulator, subject) => {
      const weight = subject.weightPercent > 0 ? subject.weightPercent / 100 : 1

      return {
        max: accumulator.max + subject.maxMark * weight,
        obtained: accumulator.obtained + (subject.obtainedMark ?? 0) * weight,
        gpaSum: accumulator.gpaSum + (subject.gpaPoint ?? 0),
        gpaCount: accumulator.gpaCount + (subject.gpaPoint === null ? 0 : 1),
      }
    },
    { max: 0, obtained: 0, gpaSum: 0, gpaCount: 0 },
  )

  const averagePercent = toPercentage(
    totals.obtained,
    totals.max,
    scale.decimalPlaces,
  )
  const overallBand = resolveBand(averagePercent, scale.bands)
  const subjectsFailed = counted.filter((subject) => !subject.isPassing).length

  return {
    subjects: graded,
    totalMax: roundTo(totals.max, scale.decimalPlaces),
    totalObtained: roundTo(totals.obtained, scale.decimalPlaces),
    averagePercent,
    gpa:
      totals.gpaCount === 0
        ? null
        : roundTo(totals.gpaSum / totals.gpaCount, 2),
    gradeLabel: overallBand?.gradeLabel ?? null,
    subjectsPassed: counted.length - subjectsFailed,
    subjectsFailed,
    isPassing: overallBand
      ? overallBand.isPassing && subjectsFailed === 0
      : averagePercent >= scale.passMark && subjectsFailed === 0,
  }
}

// Dense ranking (1, 2, 2, 3) so tied averages share a position without
// consuming the next rank — the convention schools print on report cards.
export function rankByAverage<T extends { id: string; averagePercent: number }>(
  rows: ReadonlyArray<T>,
): Array<{ id: string; rankInSection: number }> {
  const sorted = [...rows].sort(
    (left, right) => right.averagePercent - left.averagePercent,
  )

  const ranks: Array<{ id: string; rankInSection: number }> = []
  let currentRank = 0
  let previousAverage: number | null = null

  for (const row of sorted) {
    if (previousAverage === null || row.averagePercent !== previousAverage) {
      currentRank += 1
      previousAverage = row.averagePercent
    }
    ranks.push({ id: row.id, rankInSection: currentRank })
  }

  return ranks
}

export function attendancePercent(counts: {
  present: number
  late: number
  excused: number
  absent: number
}): number {
  const total = counts.present + counts.late + counts.excused + counts.absent

  if (total === 0) {
    return 0
  }

  // Late and excused days still count as attended for reporting purposes.
  const attended = counts.present + counts.late + counts.excused

  return roundTo((attended / total) * 100, 2)
}
